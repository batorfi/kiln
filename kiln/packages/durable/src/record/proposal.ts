// `durable/src/record/proposal.ts` (r18 T028, research R8, contracts/director-proposal.md): a person's own
// accept/reject of a specific, named proposal — the one genuinely new DIR-3 command. Lives in `durable`, not
// `director`, because it is reached through the OWNER'S LIVE CHANNEL (`durable/src/owner.ts`, `channel/
// server.ts`), which `durable` already owns and `director` must never be imported into (`checks/
// boundaries.json`: `durable: imports: [contracts, record]` — `director` is not, and must not become, one of
// them). It shares `contracts/src/director/draft.ts`'s types (a type-only, zero-runtime-cost import — the
// SAME reason r17's own `agent.version-changed` and this row's `director.ts` catalog entries both work without
// `contracts` needing anything from `durable`).
//
// Reuses two existing mechanisms verbatim, never a new primitive: `runCommand`'s exactly-once ledger (the
// SAME key+requestHash discipline `model.checked`/`config.changed` already use), and `config-blob.ts`'s
// write-once, content-addressed blob store (originally built for `kiln.config/`'s own before/after content —
// generic enough, by construction, to hold a proposal's "proposed" text too, with no change to that file).
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "./append.ts";
import { digestFromRef, digestOf } from "#record/config/blob.ts";
import type { ConfigBlob } from "./config-blob.ts";
import { sha256Hex } from "../canonical.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type CommandOutcome, type Key } from "../types.ts";
import type { Draft, DraftProposal } from "#contracts/director/draft.ts";

/** `kiln.draft-target`: a MUTABLE stand-in for "wherever an engineer's row actually lives" (data-model.md §4's
 * `targetRef`). This row never wires a proposal's target into a real gate's brief or `specs/ROADMAP.md`
 * (Clarifications: "unwired, like the roadmap proposal") — this is the generic, bounded mechanism that lets
 * accept/reject be proven end to end (FR-022, SC-002) without inventing or touching any specific row store.
 * Unlike `kiln.config-blob` (write-once by content hash), this document's `content` field is mutated in place:
 * it is literally the "current value" a later accept changes. `content: null` is the seed's own "never
 * seeded at all" value — distinct from a target whose real, live content happens to be the empty string
 * (code review finding: the two must not collapse into the same "missing" case, or a legitimately empty
 * target can never pass its own staleness check again). */
export interface DraftTarget {
  content: string | null;
}

function placeholderDraft(draftId: string): Draft {
  return { draftId, kind: "work-plan", unit: "", role: "planner", tier: "", choices: [], citations: [], proposals: [], references: {}, appliedChanges: [], checked: null };
}

async function liveTargetDigest(tx: Tx, targetRef: string): Promise<string | undefined> {
  const existing = await tx.doc<DraftTarget>("kiln.draft-target", targetRef, { content: null });
  return existing.content === null ? undefined : sha256Hex(existing.content);
}

export type ProposalDecisionResult = { proposalId: string; draftId: string; decision: "accepted" | "rejected" };

/**
 * contracts/director-proposal.md: `"applied"` changes exactly the proposal's own target (on accept) or leaves
 * it untouched (on reject — FR-022), both inside the SAME commit as `director.proposal-decided`; `"repeat"`
 * on an identical retry (FR-021); `refused: "stale"` (an existing `RefusalReason`, no new one needed) when, on
 * accept, the target's live content digest no longer matches the proposal's own `originalDigest` — the target changed
 * directly since the draft (spec Edge Cases). A missing draft or proposal, or one already decided, is refused
 * `invalid-move` by name, never silently treated as a no-op.
 */
export async function decideProposal(s: Services, key: Key, draftId: string, proposalId: string, decision: "accepted" | "rejected", decidedBy: string): Promise<CommandOutcome<ProposalDecisionResult>> {
  return runCommand(
    s,
    key,
    "proposal.decide",
    { draftId, proposalId, decision },
    async (tx: Tx) => {
      const stored = await tx.doc<Draft>("kiln.draft", draftId, placeholderDraft(draftId));
      const proposal = stored.proposals.find((p: DraftProposal) => p.proposalId === proposalId);
      if (!proposal) throw new Refuse(refused("invalid-move", { detail: `draft ${draftId} has no proposal "${proposalId}"` }));
      if (proposal.decision !== "pending") {
        throw new Refuse(refused("invalid-move", { detail: `proposal ${proposalId} is already ${proposal.decision}, never retried automatically` }));
      }
      const liveDigest = await liveTargetDigest(tx, proposal.targetRef);
      if (decision === "accepted" && liveDigest !== proposal.originalDigest) { // r61: only accepting changes the target. Declining what is out of date leaves nothing to lose, and refusing it left a draft that nobody could ever finish
        throw new Refuse(refused("stale", { detail: `"${proposal.targetRef}" changed since the draft (originalDigest ${proposal.originalDigest}, now ${liveDigest ?? "missing"})` }));
      }
      proposal.decision = decision;
      if (decision === "accepted") {
        const digest = digestFromRef(proposal.proposedRef);
        if (!digest) throw new Refuse(refused("invalid-move", { detail: `proposal ${proposalId}'s proposedRef "${proposal.proposedRef}" is malformed` }));
        const blob = await tx.doc<ConfigBlob>("kiln.config-blob", digest, { content: "" });
        // `tx.doc` creates-from-seed when absent (code review finding): a dangling proposedRef that was
        // never actually written would otherwise silently resolve to the empty seed and wipe the target's
        // content on "success." Checked by recomputing the seed's own hash, never by trusting its presence.
        if (digestOf(blob.content) !== digest) {
          throw new Refuse(refused("invalid-move", { detail: `proposal ${proposalId}'s proposedRef "${proposal.proposedRef}" names a blob that was never written` }));
        }
        const target = await tx.doc<DraftTarget>("kiln.draft-target", proposal.targetRef, { content: null });
        target.content = blob.content;
      }
      await appendEvent(tx, {
        type: "director.proposal-decided",
        subject: `draft:${draftId}`,
        at: s.now(),
        actor: decidedBy,
        cause: key,
        data: { proposalId, draftId, decision, decidedBy },
      });
      return { proposalId, draftId, decision };
    },
    decidedBy,
  );
}
