// r27 (FR-027, data-model.md §6, research.md R4/R8): `shouldHold`'s own real logic — a configured rule's
// `when` is a bare conditionKey (§1); the rule applies whenever a signal with that conditionKey is currently
// open (raised, not resolved/snoozed) in THIS host's own store (§6: "never against the GLOBAL set" — a
// WorkshopStore is already one host's own, so simply reading it already satisfies that scoping; nothing here
// filters across hosts because there is nothing here to cross). `rules` is read AFTER `checkHealth` has
// already validated its shape (`record/src/config/schema.ts`) — `parsePauseRules` trusts that, the same way
// every other post-`checkConfig` consumer in this codebase trusts its own already-checked config.
import type { HealthApi } from "#durable/types.ts";
import type { HealthConfigFile } from "#record/config/read.ts";
import type { WorkshopStore } from "#workshop/store.ts";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { raiseBrokenGuarantee } from "./broken-guarantee.ts";

export interface PauseRule {
  name: string;
  /** A bare conditionKey (data-model.md §1) — not an expression language. */
  when: string;
  action: "pause" | "hold";
}

export function parsePauseRules(health: HealthConfigFile | undefined): PauseRule[] {
  if (!health) return [];
  return (health.rules as Record<string, unknown>[]).map((r) => ({ name: r.name as string, when: r.when as string, action: r.action as "pause" | "hold" }));
}

/** The first rule whose `when` conditionKey is currently open wins (data-model.md §6's own ordering is not
 * specified beyond this — first match, same as a `rules:` list reads top to bottom everywhere else in this
 * config system). `feature` is accepted (the `HealthApi` port's own shape) but not matched against — a rule is
 * host-scoped, not feature-scoped (§6 only calls out never crossing hosts; it names no per-feature targeting). */
export function matchingRule(store: WorkshopStore, rules: readonly PauseRule[]): PauseRule | null {
  if (rules.length === 0) return null;
  const open = store.listSignals();
  return rules.find((rule) => open.some((s) => s.conditionKey === rule.when)) ?? null;
}

export function shouldHoldFor(store: WorkshopStore, rules: readonly PauseRule[]): "pause" | "hold" | null {
  return matchingRule(store, rules)?.action ?? null;
}

/** The real `HealthApi` a factory's `Services.health` needs — host-scoped to `store`/`hostDir`. Not yet
 * reachable from a REAL supervised factory process (T030's own note): `kiln workshop start`'s supervisor never
 * calls `openFactory`, so a supervised factory runs independently and would need new cross-process channel RPC
 * to reach this store at all. Exercised today only by this file's own unit tests and by a factory opened
 * in-process (`openFactory({..., health: createHealthApi(...)})`), the same as `durable/tests/
 * services-health-hook.test.ts` already exercises `shouldHold` with a fake object.
 *
 * Attribution (Acceptance Scenario US3.7 — "attributed to the director, by the Operator's own rule name"):
 * `shouldHold` itself returns only `"pause" | "hold" | null` (the already-committed `HealthApi` shape, T028) —
 * it has nowhere to carry a rule's name through. This logs the matched rule's own name, once, each time the
 * match CHANGES (a fresh hold, or a different rule taking over) — never on every poll of `awaitHold`'s 1s
 * loop, which would otherwise spam identically for as long as one hold lasts. */
/** r45 (data-model.md §7, FR-020/021): the single, global signal a reached remote-judge budget raises —
 * `health.yaml`'s own `rules:` list binds this conditionKey to `action: "pause"` (contracts/remote-judges.md),
 * the SAME `when`-a-bare-conditionKey-is-open mechanism every other pause rule already uses; nothing new on
 * the `shouldHold`/`tasks/row.ts` side of this (research.md R9). */
export const REMOTE_JUDGE_BUDGET_CONDITION_KEY = "remote-judge-budget-reached";

export function createHealthApi(hostDir: string, store: WorkshopStore, rules: readonly PauseRule[], log: (line: string) => void = console.log, remoteJudgeBudgetUsd?: number): HealthApi {
  let lastLogged: string | null = null;
  let cumulativeCost = 0;
  return {
    shouldHold: () => {
      const rule = matchingRule(store, rules);
      const key = rule ? `${rule.name}:${rule.action}` : null;
      if (key !== lastLogged) {
        if (rule) log(`health: "${rule.name}" (director rule, Operator-authored) is ${rule.action === "pause" ? "pausing" : "holding"} — ${rule.when} is currently open`);
        lastLogged = key;
      }
      return rule?.action ?? null;
    },
    reportBrokenGuarantee: (details) => raiseBrokenGuarantee(hostDir, store, details, Date.now()),
    // r45 (data-model.md §5/§7, research.md R8/R9, FR-020/021/030): accumulates cost toward the single,
    // global ceiling (Clarifications: never per-provider/per-judge-role, never auto-reset — this running
    // total lives only in this process's own memory, for as long as `kiln owner` keeps running); once
    // reached, raises REMOTE_JUDGE_BUDGET_CONDITION_KEY, idempotently (raiseSignal's own dedup updates the
    // same row rather than creating a second one), so the next judged phase `tasks/row.ts` dispatches is
    // held by the SAME `shouldHold` mechanism above, with no new call site of its own. `workers` never sees
    // the ceiling or the running total — only this host-side implementation does.
    reportRemoteJudgeRequest: (record) => {
      cumulativeCost += record.cost;
      log(`remote judge request: role "${record.role}" served "${record.servedModel}" via "${record.provider}", cost ${record.cost}, cumulative ${cumulativeCost}${record.mismatch ? " (MISMATCH)" : ""}`);
      if (remoteJudgeBudgetUsd !== undefined && cumulativeCost >= remoteJudgeBudgetUsd) {
        raiseSignal(hostDir, store, {
          domain: "remote-judge",
          conditionKey: REMOTE_JUDGE_BUDGET_CONDITION_KEY,
          subject: "budget",
          headline: `the configured remote-judge budget ($${remoteJudgeBudgetUsd}) has been reached ($${cumulativeCost.toFixed(4)} spent)`,
          severity: "warning",
          whyItMatters: "a judged step that would spend against this budget pauses rather than skip the judge, downgrade to a cheaper model, or silently retry (FR-020)",
          evidence: { budgetUsd: remoteJudgeBudgetUsd, cumulativeCost },
          directorAction: null,
          clearsWhen: "a person raises the budget or the signal is resolved — it never resets on a schedule (Assumptions)",
          brokenGuarantee: false,
        }, Date.now());
      }
    },
  };
}
