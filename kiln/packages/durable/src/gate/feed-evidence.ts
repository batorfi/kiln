// r53 (data-model.md §6): what a person put on an open gate from their Feed. Not `evidence.ts`, which runs a judge again: no judge is started here, and no verdict changes (constitution, Principle II).
//
// r54 (R4, FR-008, FR-012): it carries its title and its text, because the people who decide cannot open somebody else's Feed. Until the gate is decided it can be taken back, and its text goes with it.
import { MOST_FED } from "#contracts/feed.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type CommandOutcome, type GateId, type Key } from "../types.ts";
import { gateExists, type GateDocData, type MoveDocData } from "./documents.ts";

export interface FeedEvidenceFact {
  itemId: string;
  attachedBy: string;
  attachedAt: number;
  /** The command that put it there: what taking it back names. A fact of r53 has none, and no text. */
  key?: Key;
  title?: string;
  text?: string;
  takenBack?: { by: string; at: number };
}
export interface FeedEvidenceDocData { facts: FeedEvidenceFact[] }
export type FeedEvidenceResult = { gateId: GateId; itemId: string };

/** Looked at inside the commit, so a decision that comes first wins. A document that this reads into being goes again with the refusal. */
async function mustBeOpen(tx: Tx, gateId: GateId, else_: string): Promise<void> {
  if (!gateExists(await tx.doc<GateDocData>("kiln.gate", gateId, {}))) throw new Refuse(refused("unknown-gate"));
  const m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null });
  if (m.record || m.withdrawn) throw new Refuse(refused("stale", { detail: `this gate is ${m.record ? "decided" : "withdrawn"}: ${else_}` }));
}
const fault = (what: { title: unknown; text: unknown }): string | null =>
  typeof what.text !== "string" || what.text.trim() === "" ? "it has no text that people at the gate could read" : what.text.length > MOST_FED ? `its text is ${what.text.length} characters long: a gate takes at most ${MOST_FED}` : typeof what.title !== "string" || what.title.length > 400 ? "its title is missing or too long" : null;

export async function attachFeedEvidence(s: Services, gateId: GateId, key: Key, what: { itemId: string; title: string; text: string }, by: string): Promise<CommandOutcome<FeedEvidenceResult>> {
  const bad = fault(what);
  if (bad) return refused("invalid-move", { detail: bad });
  return runCommand(s, key, "feed.evidence-attached", { gateId, itemId: what.itemId }, async (tx) => {
    await mustBeOpen(tx, gateId, "evidence is only put on a gate that still waits for a decision");
    const doc = await tx.doc<FeedEvidenceDocData>("kiln.feed-evidence", gateId, { facts: [] });
    if (doc.facts.some((f) => f.itemId === what.itemId && !f.takenBack)) throw new Refuse(refused("invalid-move", { detail: "this item is at this gate already" }));
    const attachedAt = s.now();
    doc.facts.push({ itemId: what.itemId, attachedBy: by, attachedAt, key, title: what.title, text: what.text });
    await appendEvent(tx, { type: "feed.evidence-attached", subject: gateId, at: attachedAt, actor: by, cause: key, data: { itemId: what.itemId } });
    return { gateId, itemId: what.itemId };
  }, by);
}

/** FR-008: refused once the gate is decided, because the decision was made with it. Asked twice, it is done once. */
export async function takeBackFeedEvidence(s: Services, gateId: GateId, choice: Key, itemId: string, by: string): Promise<CommandOutcome<FeedEvidenceResult>> {
  return runCommand(s, `${choice}:back`, "feed.evidence-taken-back", { gateId }, async (tx) => {
    const doc = await tx.doc<FeedEvidenceDocData>("kiln.feed-evidence", gateId, { facts: [] });
    const fact = doc.facts.find((f) => f.key === choice) ?? doc.facts.find((f) => f.key === undefined && f.itemId === itemId && !f.takenBack);
    if (!fact) throw new Refuse(refused("unknown-target", { detail: "it is not at this gate" }));
    await mustBeOpen(tx, gateId, "what it was decided with stays there");
    const at = s.now();
    fact.takenBack = { by, at };
    delete fact.text;
    delete fact.title;
    await appendEvent(tx, { type: "feed.evidence-taken-back", subject: gateId, at, actor: by, cause: `${choice}:back`, data: { itemId: fact.itemId } });
    return { gateId, itemId: fact.itemId };
  }, by);
}

/** What stands at a gate now. What was taken back is in the record, and not here. */
export async function feedEvidenceOf(s: Pick<Services, "store">, gateId: GateId): Promise<FeedEvidenceFact[]> {
  return ((await s.store.snapshot<FeedEvidenceDocData>("kiln.feed-evidence", gateId))?.facts ?? []).filter((f) => !f.takenBack);
}
