// r20 (DIR-6, data-model.md §6, research.md R9): the "worth knowing" projection over r19's own read model
// (FeatureHistory) — reused unchanged, never a second fold of the record. `durable` cannot import `server`
// (checks/boundaries.json), so this logic lives HERE and is injected into `durable` through the `NeedsApi`
// port (types.ts) — `ownerCommand` builds this ONE object, closing over the SAME `model` instance `webRoutes`
// also reads, so the browser and `kiln needs`/`kiln status` (via the channel) never see two independently
// folded copies.
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import type { NeedsApi, NeedsYouItem } from "#durable/types.ts";
import { workshopStatusOf, type ReadModel } from "./read-model.ts";
import { inWords } from "./in-words.ts";
import { WorkshopStore } from "./feed-store.ts";
import { EGRESS_BLOCKED_CONDITION_KEY, FACTORY_BUDGET_CONDITION_KEY, MODEL_UNREACHABLE_CONDITION_KEY, REMOTE_JUDGE_BUDGET_CONDITION_KEY, ROW_BUDGET_CONDITION_KEY, type PauseRule } from "./health/pause-rules.ts";

/** r33 (T036, data-model.md §11, research.md R8): this row's own new health-signal conditions, folded into
 * Needs You — and r45's `remote-judge-budget-reached` (its FR-021): the ONLY `conditionKey`s this fold recognizes; any
 * other open signal is left to `kiln health`/S15, never duplicated here. */
const MODEL_HEALTH_CONDITION_KEYS = new Set([REMOTE_JUDGE_BUDGET_CONDITION_KEY, FACTORY_BUDGET_CONDITION_KEY, ROW_BUDGET_CONDITION_KEY, EGRESS_BLOCKED_CONDITION_KEY, MODEL_UNREACHABLE_CONDITION_KEY]);

/** BRIEF-4's own named-emphasis gates (Roadmap, Merge) — the spec text supports weighting exactly these two,
 * not a general phase-weighting scheme it never describes (data-model.md §6's own "e.g." is non-exhaustive,
 * but nothing else in the spec/PRD names a further case). */
const STAKES_EMPHASIS = new Set(["gate0", "9-pr"]);

/** Best-effort display name only (a headline string, never a move control): a gate opened under a flow this
 * lookup can't resolve still shows its own key — the same "degrade honestly" discipline full-brief.ts uses
 * for the knowledge-base gaps (BRIEF-4). */
function gateNameOf(gateKey: string): string {
  return flowOf(CURRENT_FLOW).gates.find((x) => x.key === gateKey)?.name ?? gateKey;
}

/** r53 (data-model.md §6, research.md R4): a person's own routing of a fed item to "suggestion" — read
 * directly from the workshop's own store (`hostDir`, the SAME `kiln health`-style offline precedent), never
 * a channel round trip. `kiln-v1` has one engineer (no team mode, r39 still queued) — "the named owner" is
 * simply the one person `worthKnowing()` already serves; no owner-routing is added here. */
function feedSuggestionsOf(hostDir: string | undefined): NeedsYouItem[] {
  if (!hostDir) return [];
  const store = new WorkshopStore(hostDir);
  try {
    const items: NeedsYouItem[] = [];
    for (const destination of store.listActiveRoutings("suggestion")) {
      const item = store.getItem(destination.itemId);
      const proposal = store.getProposal(destination.itemId);
      if (!item) continue;
      items.push({
        section: "worth-knowing",
        headline: `From your feed: ${proposal?.gist ?? destination.detail.title ?? `a ${item.kind} item`} (kiln feed item --id ${item.id})`,
        blocks: null,
        stakes: 1,
        blockingOthers: false,
        waitingSince: destination.routedAt,
        about: { kind: "feed", itemId: item.id },
      });
    }
    return items;
  } finally {
    store.close();
  }
}

/** r33 (T036, data-model.md §11, research.md R8): this row's own new conditions (a reached factory/row
 * budget, an egress refusal, a non-judge role unreachable with no fallback) — read from the SAME
 * `store.listSignals()` r45's own `raiseSignal`/`raiseBrokenGuarantee` already write to, never a second
 * signal-raising mechanism. `section: "waiting-on-you"` only when `pauseRules` names a rule for this exact
 * conditionKey whose `action` is `pause`/`hold` (it is ACTUALLY blocking a step right now) — `pauseRules`
 * absent (the SAME gap `createHealthApi`'s own real, supervised wiring has today, notes.md T030) means every
 * one of these degrades to "worth-knowing" rather than falsely claiming something is blocking when there is
 * no way yet to know that for certain. */
function modelHealthSignalsOf(hostDir: string | undefined, pauseRules: readonly PauseRule[]): NeedsYouItem[] {
  if (!hostDir) return [];
  const store = new WorkshopStore(hostDir);
  try {
    const items: NeedsYouItem[] = [];
    for (const signal of store.listSignals()) {
      if (!MODEL_HEALTH_CONDITION_KEYS.has(signal.conditionKey)) continue;
      const rule = pauseRules.find((r) => r.when === signal.conditionKey);
      const blocking = rule?.action === "pause" || rule?.action === "hold";
      items.push({
        section: blocking ? "waiting-on-you" : "worth-knowing",
        headline: signal.headline,
        blocks: signal.conditionKey === FACTORY_BUDGET_CONDITION_KEY || signal.conditionKey === ROW_BUDGET_CONDITION_KEY ? signal.subject : null,
        stakes: 2,
        blockingOthers: false,
        waitingSince: signal.since,
        about: { kind: "policy" },
        ...(signal.conditionKey === MODEL_UNREACHABLE_CONDITION_KEY ? {} : { through: "policy" as const }), // r35: a budget that is reached and an address that is not allowed are rules; a model that does not answer is none
      });
    }
    return items;
  } finally {
    store.close();
  }
}

/** How long a decision is worth telling. After that it is in the record. */
const NEWS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

export function makeNeedsApi(model: ReadModel, hostDir?: string, pauseRules: readonly PauseRule[] | (() => readonly PauseRule[]) = []): NeedsApi {
  return {
    async worthKnowing(): Promise<NeedsYouItem[]> {
      const items: NeedsYouItem[] = [];
      for (const history of model.features.values()) {
        for (const g of history.gates) {
          if (g.decision === undefined || (g.decidedAt ?? 0) < Date.now() - NEWS_FOR_MS) continue; // r61: the whole record is in the model now, and what was decided long ago is no news. still open: that's "waiting on you", not "worth knowing"
          items.push({
            section: "worth-knowing",
            headline: `${gateNameOf(g.gateKey)} — ${history.feature}: ${g.decision}`,
            blocks: null,
            stakes: STAKES_EMPHASIS.has(g.gateKey) ? 3 : 1,
            blockingOthers: false,
            waitingSince: g.decidedAt ?? 0,
            gateId: g.gateId,
            ...(g.decidedBy ? { decidedBy: g.decidedBy } : {}),
          });
        }
      }
      for (const { feature, steps } of model.features.values()) {
        const last = steps.at(-1); // a feature does one step at a time: one that failed ended the walk, unless another started after it
        if (last?.status !== "failed") continue;
        items.push({ section: "waiting-on-you", headline: `${feature} has stopped: the step ${last.label} failed${last.reason ? ` (${last.reason})` : ""}`, blocks: feature, stakes: 2, blockingOthers: false, waitingSince: last.failedAt ?? 0, about: { kind: "stopped" } });
      }
      // r61 (FR-020): a call that a rule holds back. The step stands until a person has said yes or no
      for (const r of model.factory.running) if (r.awaitingApproval) items.push({ section: "waiting-on-you", headline: `A step wants to use ${r.awaitingApproval.tool}: ${inWords(r.label)}${r.feature ? `, for ${r.feature}` : ""}`, blocks: r.feature ?? null, stakes: 2, blockingOthers: false, waitingSince: r.awaitingApproval.since ?? 0, through: "policy", about: { kind: "risky", unit: Number(r.unit), tool: r.awaitingApproval.tool } });
      items.push(...feedSuggestionsOf(hostDir));
      items.push(...modelHealthSignalsOf(hostDir, typeof pauseRules === "function" ? pauseRules() : pauseRules));
      return items;
    },
    async workshopStatus() {
      return workshopStatusOf(model) as never;
    },
  };
}
