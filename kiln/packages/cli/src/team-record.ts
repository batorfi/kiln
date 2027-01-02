// What the team commands and the shared concept set (concept-team.ts) both need: the workshop's own log of the team (r38: a host-level file, never a factory's store), and the words for a publication that did not arrive.
import { join } from "node:path";
import { appendEvent, readEvents } from "#durable/record/simple-log.ts";
import { stepsOf, type ConceptStep } from "#team/concepts.ts";
import type { PublishResult } from "#team/publish.ts";
import type { Found } from "#team/subscribe.ts";
import { decidersOf, needTrust, type TeamState } from "#team/trust.ts";

// Same literal name `workshop/src/registry.ts`'s own `EVENTS_LOG_NAME` uses — `cli` may import `durable` but
// not `workshop` (`checks/boundaries.json`), so this is the one host-level events file named twice, not two
// different files.
const EVENTS_LOG_NAME = "events.jsonl";
// This row's own seven real `team.*` events (data-model.md §8) — named here, not just at each call site, so
// `checks/record.ts`'s own static "is every emitted catalog type actually committed somewhere" scan can see
// them through `record`'s own indirection (its own comment: "a helper that takes the type as a parameter
// declares what it may be given").
export type TeamEventType =
  | "team.trust-confirmed"
  | "team.subscribed"
  | "team.published"
  | "team.roadmap-vote"
  | "team.roadmap-changed"
  | "team.rules-changed"
  | "team.member-joined"
  | "team.key-revoked"
  | "team.claim-made"
  | "team.claim-refined"
  | "team.claim-released"
  | "team.claim-expired"
  | "team.overlap-detected"
  | "team.request-sent"
  | "team.request-received"
  | "team.response-signed"
  | "team.request-expired"
  | "team.request-revoked"
  | "team.knowledge-published"
  | "team.concept-shared"
  | "team.concept-revision-announced"
  | "team.concept-agreed"
  | "concept.owner-changed";

export async function record(hostDir: string, type: TeamEventType, subject: string, actor: string, data: unknown): Promise<void> {
  await appendEvent(join(hostDir, EVENTS_LOG_NAME), { type, subject, actor, data });
}
/** Whether somebody of this name has founded or joined a team in this workshop before. */
export const ownNameBefore = (hostDir: string, member: string): boolean => readEvents(join(hostDir, EVENTS_LOG_NAME)).some((e) => e.type === "team.member-joined" && (e.data as { memberId?: unknown }).memberId === member);
const ownerBefore = (s: TeamState, x: ConceptStep): string => stepsOf(s, x.concept).find((y) => y.step === x.step - 1)?.owner ?? x.by;
// a file name comes from whoever published it: it must not steer the terminal
export const conflictText = (files: string[]): string => `changed here and by the team: ${files.map((n) => n.replace(/[\x00-\x1f\x7f]/g, "?")).join(", ")}\nnothing was touched. Say which version goes on: --keep mine or --keep theirs. Yours is saved beside the team space either way.`;
export const innerText = (repoPath: string, folders: string[]): string => folders.map((d) => `${d}/ is a git repository of its own (an earlier KILN made one there), so its pages cannot reach the team. Move ${join(repoPath, d, ".git")} to a place outside the team space, then publish again.`).join("\n");

/** Says why a publication did not arrive; `null` when it did. */
export function notPublished(repoPath: string, result: PublishResult): string | null {
  if (result.status === "refused") return `publish refused by policy: ${result.disallowed.join(", ")}`;
  if (result.status === "inner-repository") return innerText(repoPath, result.folders);
  if (result.status === "conflict") return `publish conflict: ${result.files.length > 0 ? conflictText(result.files) : result.detail}`;
  if (result.status === "stopped") return result.detail;
  return null;
}

/** Records what a fetch brought, as this workshop accepted it. */
export async function recordFound(hostDir: string, repoPath: string, by: string, found: Found): Promise<void> {
  const trust = needTrust(repoPath);
  for (const mismatch of found.mismatches) await record(hostDir, "team.subscribed", "team", by, { mismatch });
  for (const c of found.followed) await record(hostDir, c.target === "roadmap" ? "team.roadmap-changed" : "team.rules-changed", "team", by, { proposalId: c.proposalId, contentDigest: c.contentDigest, signedBy: c.signedBy });
  for (const { step: x, signedBy } of found.concepts) {
    if (x.kind === "version") await record(hostDir, "team.concept-agreed", `concept:${x.concept}`, by, { conceptId: x.concept, version: x.version, digest: x.digest, signedBy });
    else await record(hostDir, "concept.owner-changed", `concept:${x.concept}`, by, { conceptId: x.concept, from: ownerBefore(trust, x), to: x.owner, by: x.by });
  }
  for (const id of found.newlyRevoked) await record(hostDir, "team.key-revoked", `member:${id}`, by, { memberId: id });
  for (const id of found.newMembers) await record(hostDir, "team.member-joined", `member:${id}`, by, { memberId: id, decider: decidersOf(trust).includes(id) });
  // r39 (TEAM-4/TEAM-5): each workshop's log is its own, so this is the one place a workshop records having seen another's claim or request
  for (const claim of found.claimsChanged.added) await record(hostDir, "team.claim-made", `claim:${claim.claimId}`, by, { claimId: claim.claimId, itemId: claim.itemId, by: claim.workshop });
  for (const claim of found.claimsChanged.updated) await record(hostDir, claim.releasedAt ? "team.claim-released" : "team.claim-refined", `claim:${claim.claimId}`, by, { claimId: claim.claimId, by: claim.workshop, kind: claim.kind, paths: claim.paths });
  for (const req of found.requestsAdded) await record(hostDir, "team.request-received", `request:${req.requestId}`, by, { requestId: req.requestId, kind: req.kind, from: req.from, to: req.to });
}
export const mismatchText = (found: Found): string => [...found.mismatches.map((m) => `mismatch: ${m}`), ...(found.mismatches.some((m) => /stays in use$/.test(m)) ? [`a decider can put the agreed version back with "kiln team trust restore" and "kiln team publish"; "kiln team trust" shows both`] : [])].join("\n");
