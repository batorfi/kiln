// "Waiting on you" (data-model.md §6): one item per currently-open gate — the SAME enumeration mechanism
// `factory.ts`'s own `converge()` already uses (`store.tasks({kind:"kiln.decision"})` filtered to
// non-terminal), never a second, independently-derived notion of "which gates are open".
import { gateExists, type GateDocData } from "../gate/documents.ts";
import { pinnedFlowOfGate } from "../gate/flow.ts";
import { readConcepts, type Snapshot } from "../concept/documents.ts";
import type { Services } from "../services.ts";
import type { NeedsYouItem, WaitDocData } from "../types.ts";
import { standsWaiting } from "../walk/wait.ts";
import type { SpendDocData } from "../spend.ts";
import { OVER, type WalkDoc } from "../walk/doc.ts";
import type { StopDocData } from "../walk/stop.ts";
import { standsAs, type MergeDocData } from "../walk/merge.ts";

const featureOf = (gateId: string): string | undefined => /^gate:([^:]+):/.exec(gateId)?.[1];

/** BRIEF-4's own named-emphasis gates (Roadmap, Merge) — see needs/README note in order.ts for why this
 * doesn't generalize into a phase-weighting scheme. */
const STAKES_EMPHASIS = new Set(["gate0", "9-pr"]);

export async function waitingOnYou(s: Services): Promise<NeedsYouItem[]> {
  const decisions = (await s.store.tasks({ kind: "kiln.decision" })).filter((t) => t.status !== "terminal");
  // `blockingOthers` (data-model.md §6): the one real, observable signal available without a cross-feature
  // dependency graph the system doesn't model yet (spec Assumptions) — more than one gate open at once means
  // each is, in that sense, blocking the others' person from attending to it.
  const blockingOthers = decisions.length > 1;
  const items: NeedsYouItem[] = [];
  for (const t of decisions) {
    const gateId = String((t.input as { gateId?: unknown } | null)?.gateId ?? "");
    if (!gateId) continue;
    const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
    if (!gateExists(g)) continue;
    if (standsWaiting(await s.store.snapshot<WaitDocData>("kiln.wait", gateId))) continue; // r66: a person let it wait for another feature
    const feature = featureOf(gateId) ?? gateId;
    const flow = await pinnedFlowOfGate(s, g, gateId);
    const def = flow?.gates.find((x) => x.key === g.gateKey);
    items.push({
      section: "waiting-on-you",
      headline: `${def?.name ?? g.gateKey} — ${feature}`,
      blocks: feature,
      stakes: STAKES_EMPHASIS.has(g.gateKey as string) ? 3 : 1,
      blockingOthers,
      waitingSince: g.openedAt ?? 0,
      gateId,
      ...(def?.judge ? { through: "judged" as const } : {}),
    });
  }
  // r63 (FR-043, FR-050): a feature that stands still, or that has reached its limit, goes on only when a person says how
  const live = async (feature: string): Promise<boolean> => { const w = await s.store.snapshot<WalkDoc>("kiln.walk", feature); return w !== undefined && !w.pending && !(OVER as readonly string[]).includes(w.status ?? ""); };
  for (const { key, value: d } of await s.store.docs<StopDocData>("kiln.stop")) if (d.standing && !d.way && (await live(key))) items.push({ section: "waiting-on-you", headline: `${key} stands still at "${d.what ?? ""}": ${(d.why ?? "").split("\n")[0]!.slice(0, 200)}`, blocks: key, stakes: 2, blockingOthers: false, waitingSince: d.at ?? 0, about: { kind: "halted", what: d.what ?? "" } });
  for (const { key, value: d } of await s.store.docs<SpendDocData>("kiln.spend")) if (d.stopped && (await live(key))) items.push({ section: "waiting-on-you", headline: `${key} has reached its limit of $${(d.limitUsd ?? 0).toFixed(2)}`, blocks: key, stakes: 2, blockingOthers: false, waitingSince: d.stopped.at, about: { kind: "limit" } });
  // r63 (FR-037): approved at Merge, and it is a person's turn: all is there, a check failed, somebody pushed, main moved. While the code host works, nobody is asked
  for (const { key, value: d } of await s.store.docs<MergeDocData>("kiln.merge")) if (d.standing && !d.merged && (await live(key))) { const x = standsAs(d); if (x.turn === "you") items.push({ section: "waiting-on-you", headline: `${key} waits to be merged: ${x.says}`, blocks: key, stakes: 3, blockingOthers: false, waitingSince: d.changedAt ?? d.approvedAt ?? 0, about: { kind: "merge", what: x.says } }); }
  // r60 (FR-055): of concepts, only a draft that somebody shared waits for a person. A private draft, a suggestion, an open question and a difference never do. It holds nobody up, so it stands below the gates.
  for (const c of await readConcepts(((name: never, key: string) => s.store.snapshot(name, key)) as Snapshot))
    if (c.sharedDraft) items.push({ section: "waiting-on-you", headline: `Read and approve a concept: ${c.conceptId}, shared as a draft by ${c.sharedDraft.by.replace(/^human@/, "")}`, blocks: null, stakes: 0, blockingOthers: false, waitingSince: c.sharedDraft.at, conceptId: c.conceptId });
  return items;
}
