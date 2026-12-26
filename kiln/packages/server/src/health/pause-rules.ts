// r27 (FR-027, data-model.md §6, research.md R4/R8): `shouldHold`'s own real logic — a configured rule's
// `when` is a bare conditionKey (§1); the rule applies whenever a signal with that conditionKey is currently
// open (raised, not resolved/snoozed) in THIS host's own store (§6: "never against the GLOBAL set" — a
// WorkshopStore is already one host's own, so simply reading it already satisfies that scoping; nothing here
// filters across hosts because there is nothing here to cross). `rules` is read AFTER `checkHealth` has
// already validated its shape (`record/src/config/schema.ts`) — `parsePauseRules` trusts that, the same way
// every other post-`checkConfig` consumer in this codebase trusts its own already-checked config.
import { join } from "node:path";
import type { HealthApi } from "#durable/types.ts";
import type { HealthConfigFile } from "#record/config/read.ts";
import type { WorkshopStore } from "#workshop/store.ts";
import { raiseSignal, resolveSignal } from "#workshop/health-telemetry.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";
import { appendEvent, readEvents } from "#durable/record/simple-log.ts";
import { ageOut, noteTool } from "../insight/tools-file.ts";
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

/** What may be spent, as the configuration says at this moment. */
export interface Limits { judgesUsd?: number; factoryUsd?: number; rows?: Record<string, number> }
/** Given: limits are read anew each time, so that a person who raises one is heard while the factory runs, and what judges spent is counted from the record, so that a restart does not begin again at nothing. */
export interface LiveLimits { factory: string; limits(): Limits; rules(): readonly PauseRule[]; isJudge(role: string): boolean }

/** A limit that a person set stops the work also when nobody wrote a rule for it (r45 FR-020). A rule for the same condition goes first. */
export function rulesWith(rules: readonly PauseRule[], l: Limits): PauseRule[] {
  const own = ([[l.judgesUsd, REMOTE_JUDGE_BUDGET_CONDITION_KEY, "the budget for judges"], [l.factoryUsd, FACTORY_BUDGET_CONDITION_KEY, "the budget of the factory"], [l.rows && Object.keys(l.rows).length > 0 ? 1 : undefined, ROW_BUDGET_CONDITION_KEY, "the budget of a feature"]] as const)
    .filter(([limit, when]) => limit !== undefined && !rules.some((r) => r.when === when));
  return [...rules, ...own.map(([, when, name]): PauseRule => ({ name, when, action: "pause" }))];
}

/** What judges on models elsewhere have cost, in every factory of this workshop: their limit is one for all (r45 FR-020). */
export function judgesSpent(logPath: string, isJudge: (role: string) => boolean): number {
  let usd = 0;
  for (const e of readEvents(logPath)) {
    const d = e.data as { role?: unknown; locality?: unknown; costUsd?: unknown };
    if (e.type === "model.request-settled" && d.locality === "remote" && typeof d.costUsd === "number" && isJudge(String(d.role))) usd += d.costUsd;
  }
  return usd;
}

/** The real `HealthApi` a factory's `Services.health` needs — host-scoped to `store`/`hostDir`. `kiln owner` has
 * it since 2026-12-24 (`cli/src/real-workers.ts`); before that only tests did, and a limit stopped nothing.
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

// r33 (T033, data-model.md §9, research.md R6/R8): the generalized, per-factory-and-per-row budget this row
// adds, tracked INDEPENDENTLY of r45's own single, global, judge-only ceiling above (kept, unchanged). Each is
// a FIXED, global conditionKey (mirroring REMOTE_JUDGE_BUDGET_CONDITION_KEY's own precedent) — not one
// parameterized per factory/row name, since `health.yaml`'s own `rules:` list is authored once, ahead of
// time, and cannot enumerate every future factory/row. A reached ceiling's own factory/row identity is still
// carried on the signal's `subject`/`evidence`, so crossing one is still correctly ATTRIBUTED (visible in
// Needs You, T036) even though — a DELIBERATE, DOCUMENTED SIMPLIFICATION, open to revision — `shouldHold`'s
// own existing match-by-conditionKey mechanism (unchanged) pauses host-wide once either fires, not scoped to
// only the one factory/row that actually crossed it.
export const FACTORY_BUDGET_CONDITION_KEY = "factory-budget-reached";
export const ROW_BUDGET_CONDITION_KEY = "row-budget-reached";
// r33 (T036, research.md R8): the egress-blocked and unreachable-with-no-fallback conditions the Needs You
// fold reads for — raised here, read there, never a second signal-raising mechanism.
export const EGRESS_BLOCKED_CONDITION_KEY = "egress-blocked";
export const MODEL_UNREACHABLE_CONDITION_KEY = "model-unreachable-no-fallback";

/** Every `model.request-settled` event in `logPath`, summed by `costUsd`, scoped to `factory` and `row`
 * independently — a pure read-side projection (Principle VII/IX), never a mutable counter. Rebuilding this
 * from scratch on every call is exactly what "survives a restart" means: nothing is held in memory between
 * calls, so a fresh `createHealthApi` reading the SAME log sees the SAME cumulative figures immediately. */
export function spendFor(logPath: string, factory: string, row: string): { factoryUsd: number; rowUsd: number } {
  let factoryUsd = 0;
  let rowUsd = 0;
  for (const e of readEvents(logPath)) {
    if (e.type !== "model.request-settled") continue;
    const d = e.data as { factory?: unknown; row?: unknown; costUsd?: unknown };
    const cost = typeof d.costUsd === "number" ? d.costUsd : 0;
    if (d.factory !== factory) continue; // two factories of one workshop can both have a row of this name
    factoryUsd += cost;
    if (d.row === row) rowUsd += cost;
  }
  return { factoryUsd, rowUsd };
}

/** `spendFor` above, but taking the host dir rather than the log path directly — `cli` cannot import
 * `#workshop/registry.ts` for `EVENTS_LOG_NAME` itself (checks/boundaries.json), so S9's own "Budgets and
 * spend" region (data-model.md §12) goes through this, never a second, boundary-violating resolution of the
 * SAME file name. */
export function spendForHost(hostDir: string, factory: string, row: string): { factoryUsd: number; rowUsd: number } {
  return spendFor(join(hostDir, EVENTS_LOG_NAME), factory, row);
}

export function createHealthApi(
  hostDir: string,
  store: WorkshopStore,
  rules: readonly PauseRule[],
  log: (line: string) => void = console.log,
  remoteJudgeBudgetUsd?: number,
  // r33 (T033): a factory's own `budget.factoryUsd`/`budget.rows` (already parsed/validated, T034) — absent
  // means no ceiling applies at all, the SAME "never a silently-assumed default" discipline every other
  // optional budget config here already follows.
  fixed?: { factoryUsd?: number; rows?: Record<string, number> },
  live?: LiveLimits,
): HealthApi {
  const limits = (): Limits => live?.limits() ?? { judgesUsd: remoteJudgeBudgetUsd, ...fixed };
  const logPath = join(hostDir, EVENTS_LOG_NAME);
  /** Whether a limit that was reached still holds this feature. One that has been raised above what was spent is settled by that. */
  const holds = (s: { id: string; conditionKey: string; subject: string }, feature: string): boolean => {
    if (!live) return true;
    const l = limits();
    if (s.conditionKey === REMOTE_JUDGE_BUDGET_CONDITION_KEY) return l.judgesUsd !== undefined && over(s.id, judgesSpent(logPath, live.isJudge), l.judgesUsd);
    if (s.conditionKey === FACTORY_BUDGET_CONDITION_KEY) return s.subject === `factory:${live.factory}` && over(s.id, spendFor(logPath, live.factory, feature).factoryUsd, l.factoryUsd);
    if (s.conditionKey === ROW_BUDGET_CONDITION_KEY) return s.subject === `row:${feature}` && over(s.id, spendFor(logPath, live.factory, feature).rowUsd, l.rows?.[feature]);
    return true;
  };
  const over = (id: string, spent: number, limit: number | undefined): boolean => { if (limit !== undefined && spent >= limit) return true; resolveSignal(hostDir, store, id, Date.now()); return false; };
  let lastLogged: string | null = null;
  let cumulativeCost = 0, aged = 0;
  return {
    shouldHold: (feature) => {
      const all = live ? rulesWith(live.rules(), limits()) : rules, open = all.length === 0 ? [] : store.listSignals().filter((s) => all.some((r) => r.when === s.conditionKey) && holds(s, feature));
      const rule = all.find((r) => open.some((s) => s.conditionKey === r.when)) ?? null;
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
      cumulativeCost = live ? judgesSpent(logPath, live.isJudge) : cumulativeCost + record.cost; // `recordModelRequest` has written this one already
      const remoteJudgeBudgetUsd = limits().judgesUsd;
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
    // r33 (T032/T033, data-model.md §8/§9, research.md R6): every request, every role, local or not —
    // commits the durable event, then re-queries this SAME log for the factory's and the row's own
    // cumulative spend, raising a signal (idempotently, the same dedup REMOTE_JUDGE_BUDGET_CONDITION_KEY
    // already relies on) for WHICHEVER ceiling the request just crossed — independently, since a factory's
    // own ceiling and a row's own ceiling are two separate things (Clarifications).
    recordToolUse: (r) => { // r36: beside the log, which is read whole at each entry; tools are many
      if (Date.now() - aged > 86_400_000) { aged = Date.now(); ageOut(hostDir, r.factory, aged); }
      noteTool(hostDir, r);
    },
    recordModelRequest: (record) => {
      const budget = limits();
      appendEvent(logPath, { type: "model.request-settled", subject: `factory:${record.factory}`, actor: "system", data: record }, Date.now);
      log(`model request: role "${record.role}" served "${record.servedModel}" via "${record.provider}" (${record.locality}), cost ${record.costUsd}${record.mismatch ? " (MISMATCH)" : ""}`);
      if (budget.factoryUsd === undefined && !budget.rows) return;
      const spend = spendFor(logPath, record.factory, record.row);
      if (budget.factoryUsd !== undefined && spend.factoryUsd >= budget.factoryUsd) {
        raiseSignal(hostDir, store, {
          domain: "models",
          conditionKey: FACTORY_BUDGET_CONDITION_KEY,
          subject: `factory:${record.factory}`,
          headline: `factory "${record.factory}"'s own configured budget ($${budget.factoryUsd}) has been reached ($${spend.factoryUsd.toFixed(4)} spent)`,
          severity: "warning",
          whyItMatters: "a step that would spend against this factory's own budget pauses rather than skip, downgrade, or silently retry (FR-040/041)",
          evidence: { factory: record.factory, factoryBudgetUsd: budget.factoryUsd, spentUsd: spend.factoryUsd },
          directorAction: null,
          clearsWhen: "a person raises the budget or the signal is resolved — it never resets on a schedule",
          brokenGuarantee: false,
        }, Date.now());
      }
      const rowBudgetUsd = budget.rows?.[record.row];
      if (rowBudgetUsd !== undefined && spend.rowUsd >= rowBudgetUsd) {
        raiseSignal(hostDir, store, {
          domain: "models",
          conditionKey: ROW_BUDGET_CONDITION_KEY,
          subject: `row:${record.row}`,
          headline: `row "${record.row}"'s own configured budget ($${rowBudgetUsd}) has been reached ($${spend.rowUsd.toFixed(4)} spent)`,
          severity: "warning",
          whyItMatters: "a step that would spend against this row's own budget pauses rather than skip, downgrade, or silently retry (FR-040/041)",
          evidence: { row: record.row, rowBudgetUsd, spentUsd: spend.rowUsd },
          directorAction: null,
          clearsWhen: "a person raises the budget or the signal is resolved — it never resets on a schedule",
          brokenGuarantee: false,
        }, Date.now());
      }
    },
    // r33 (T029/T036, data-model.md §7, research.md R8): visibility only — the block itself already happened
    // (workers' own checkEgress, synchronously, before any request left the machine); this signal is what
    // later makes it findable in Needs You, never a second gate.
    reportEgressBlocked: (details) => {
      raiseSignal(hostDir, store, {
        domain: "egress",
        conditionKey: EGRESS_BLOCKED_CONDITION_KEY,
        subject: `role:${details.role}`,
        headline: `role "${details.role}"'s own request was blocked by the factory's egress policy`,
        severity: "warning",
        whyItMatters: details.reason,
        evidence: { role: details.role, reason: details.reason },
        directorAction: null,
        clearsWhen: "the signal is resolved — the block itself was immediate; this signal exists only for visibility (FR-032)",
        brokenGuarantee: false,
      }, Date.now());
    },
    // r33 (T035/T036, research.md R7/R8): a non-judge role's own request failed with no fallback configured
    // (or its fallback also failed) — the step itself already failed (the uncaught error, unchanged); this
    // signal is visibility only, never a second hold.
    reportModelUnreachable: (details) => {
      raiseSignal(hostDir, store, {
        domain: "models",
        conditionKey: MODEL_UNREACHABLE_CONDITION_KEY,
        subject: `role:${details.role}`,
        headline: `role "${details.role}" bound to model "${details.model}" is unreachable, with no fallback configured (or its own fallback also failed)`,
        severity: "warning",
        whyItMatters: details.reason,
        evidence: { role: details.role, model: details.model, reason: details.reason },
        directorAction: null,
        clearsWhen: "the signal is resolved — the step itself already failed; this is visibility, not a hold",
        brokenGuarantee: false,
      }, Date.now());
    },
    // r33 (T035, data-model.md §10, research.md R7): the committed `model.fallback` event — a NORMAL,
    // policy-sanctioned switch, never itself a signal (a disallowed fallback target is refused at
    // `kiln check config` time, data-model.md §10 — never discovered at request time).
    reportModelFallback: (record) => {
      appendEvent(join(hostDir, EVENTS_LOG_NAME), { type: "model.fallback", subject: `role:${record.role}`, actor: "system", data: record }, Date.now);
      log(`model fallback: role "${record.role}" fell back from tier "${record.fromTier}" ("${record.fromModel}") to "${record.toTier}" ("${record.toModel}") — ${record.reason}`);
    },
  };
}
