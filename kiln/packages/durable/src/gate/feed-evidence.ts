// r53 (data-model.md §6, research.md R3): a person's own explicit routing of a fed item to a named, still
// open gate — a NEW, narrow, additive fact, deliberately NOT a re-run of `evidence.ts`'s own `kiln.evidence`
// grant mechanism (that one re-runs a judge role; this one attaches external material a person chose, no
// judge is ever triggered or bypassed — constitution Principle II, independence). One `kiln.feed-evidence`
// document per gate, append-only (FR-017-style: never replaces or hides a prior attachment).
import { runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type CommandOutcome, type GateId, type Key } from "../types.ts";
import { gateExists, type GateDocData, type MoveDocData } from "./documents.ts";

export interface FeedEvidenceFact {
  itemId: string;
  attachedBy: string;
  attachedAt: number;
}
export interface FeedEvidenceDocData {
  facts: FeedEvidenceFact[];
}

export interface FeedEvidenceResult {
  gateId: GateId;
  itemId: string;
}

/** Refuses outright when the gate does not exist, or is no longer waiting on a decision (settled/withdrawn)
 * — the SAME two checks `requestEvidence` already makes, since attaching evidence to a gate that can no
 * longer be moved would be silently pointless. */
export async function attachFeedEvidence(s: Services, gateId: GateId, key: Key, itemId: string, by: string): Promise<CommandOutcome<FeedEvidenceResult>> {
  const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
  if (!gateExists(g)) return refused("unknown-gate");
  const m = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
  if (m?.record || m?.withdrawn) return refused("stale", { detail: "this gate is no longer open: evidence is only ever attached to a gate still waiting on a decision" });

  return runCommand(
    s,
    key,
    "feed.evidence-attached",
    { gateId, itemId },
    async (tx) => {
      const doc = await tx.doc<FeedEvidenceDocData>("kiln.feed-evidence", gateId, { facts: [] });
      const attachedAt = s.now();
      doc.facts.push({ itemId, attachedBy: by, attachedAt });
      await appendEvent(tx, { type: "feed.evidence-attached", subject: gateId, at: attachedAt, actor: by, cause: key, data: { itemId } });
      return { gateId, itemId };
    },
    by,
  );
}

/** The gate brief's own read of every fact a person ever attached here — `full-brief.ts`'s own evidence
 * part, read-only, display-only (constitution Principle X). */
export async function feedEvidenceOf(s: Services, gateId: GateId): Promise<FeedEvidenceFact[]> {
  return (await s.store.snapshot<FeedEvidenceDocData>("kiln.feed-evidence", gateId))?.facts ?? [];
}
