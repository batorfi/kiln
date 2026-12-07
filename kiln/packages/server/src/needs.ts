// r20 (DIR-6, data-model.md §6, research.md R9): the "worth knowing" projection over r19's own read model
// (FeatureHistory) — reused unchanged, never a second fold of the record. `durable` cannot import `server`
// (checks/boundaries.json), so this logic lives HERE and is injected into `durable` through the `NeedsApi`
// port (types.ts) — `ownerCommand` builds this ONE object, closing over the SAME `model` instance `webRoutes`
// also reads, so the browser and `kiln needs`/`kiln status` (via the channel) never see two independently
// folded copies.
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import type { NeedsApi, NeedsYouItem } from "#durable/types.ts";
import { workshopStatusOf, type ReadModel } from "./read-model.ts";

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

export function makeNeedsApi(model: ReadModel): NeedsApi {
  return {
    async worthKnowing(): Promise<NeedsYouItem[]> {
      const items: NeedsYouItem[] = [];
      for (const history of model.features.values()) {
        for (const g of history.gates) {
          if (g.decision === undefined) continue; // still open: that's "waiting on you", not "worth knowing"
          items.push({
            section: "worth-knowing",
            headline: `${gateNameOf(g.gateKey)} — ${history.feature}: ${g.decision}`,
            blocks: null,
            stakes: STAKES_EMPHASIS.has(g.gateKey) ? 3 : 1,
            blockingOthers: false,
            waitingSince: g.decidedAt ?? 0,
            gateId: g.gateId,
          });
        }
      }
      return items;
    },
    async workshopStatus() {
      return workshopStatusOf(model) as never;
    },
  };
}
