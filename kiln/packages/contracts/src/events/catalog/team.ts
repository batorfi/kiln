// Team events (r38, data-model.md §8, research.md R7): `web-front-door.md` §6.4 already names all fourteen
// `team.*` events in prose; no catalog file existed for any of them before this row. The seven this row's own
// scope (TEAM-1/2/3/8) actually commits are `emitted: true`; the other seven — claim/overlap/request-shaped,
// TEAM-4/TEAM-5, row r39's own scope — are registered here too, `emitted: false`, so r39 extends ONE already-
// agreed list rather than inventing a second one, following the exact precedent `model.request-settled`/
// `model.fallback` (r33) set for a deferred commit site; their own field shapes are this row's own best-
// reasoned guess at what r39 will need, not a commitment r39 must honor unchanged.
//
// Found during implementation: the concept doc's own prose names these with underscores
// (`team.roadmap_vote`, `team.claim_made`, ...) but `catalog.test.ts`'s own, already-enforced naming rule
// ("lower-case words: <group>.<verb>, HYPHENS inside a word group") refuses an underscore — every other
// multi-word verb in the real catalog already uses one (`agent.version-changed`, `model.request-settled`,
// `roadmap-gate.decided`). The real, committed names below use hyphens; the concept doc's own prose is the
// one that is stale here, not this file (T036's own "update docs only if diverged" — this is that divergence).
//
// Also found during implementation: `events/grammar.ts`'s own `FORBIDDEN_KEYS` refuses a literal `remote`
// field anywhere in an event's data (R5's own "the first program's forbidden endpoint keys") — the committed
// record never names a specific remote URL as a first-class fact; `kiln.config/team.yaml` already holds that,
// and duplicating it into a permanently-replayed event would be the literal thing R5 forbids. `team.subscribed`/
// `team.published` accordingly name no remote at all — what changed or was pushed is the fact that matters.
import { arrayOf, bool, entry, int, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const teamEntries: CatalogEntry[] = [
  // --- this row's own seven (TEAM-1/2/3/8) ---
  entry("team.subscribed", obj({ changed: obj({ roadmap: bool, rules: bool, members: arrayOf(nonEmpty) }) })),
  entry("team.published", obj({ published: arrayOf(nonEmpty) })),
  entry("team.roadmap-vote", obj({ proposalId: nonEmpty, by: nonEmpty })),
  entry("team.roadmap-changed", obj({ proposalId: nonEmpty, contentDigest: nonEmpty, signedBy: arrayOf(nonEmpty) })),
  entry("team.rules-changed", obj({ proposalId: nonEmpty, contentDigest: nonEmpty, signedBy: arrayOf(nonEmpty) })),
  entry("team.member-joined", obj({ memberId: nonEmpty, decider: bool })),
  entry("team.key-revoked", obj({ memberId: nonEmpty })),
  // --- r39's own nine (TEAM-4/TEAM-5): the first seven were already named and shaped by r38 above, emitted
  // for real now that their own commit sites land (research.md R1/R5); the last two are genuinely new, added
  // by r39's own 2026-12-22 clarifications (opinion-request expiry, revocation) that r38 could not have
  // anticipated ---
  entry("team.claim-made", obj({ claimId: nonEmpty, itemId: nonEmpty, by: nonEmpty })),
  entry("team.claim-refined", obj({ claimId: nonEmpty, by: nonEmpty })),
  entry("team.claim-released", obj({ claimId: nonEmpty, by: nonEmpty })),
  entry("team.claim-expired", obj({ claimId: nonEmpty })),
  entry("team.overlap-detected", obj({ itemId: nonEmpty, claimIds: arrayOf(nonEmpty) })),
  entry("team.request-sent", obj({ requestId: nonEmpty, to: nonEmpty, kind: nonEmpty })),
  entry("team.request-received", obj({ requestId: nonEmpty, from: nonEmpty })),
  entry("team.response-signed", obj({ requestId: nonEmpty, by: nonEmpty, decision: nonEmpty })),
  entry("team.request-expired", obj({ requestId: nonEmpty })),
  entry("team.request-revoked", obj({ requestId: nonEmpty, by: nonEmpty })),
  entry("team.knowledge-published", obj({ feature: nonEmpty, page: nonEmpty })),
  // r60 stage 3 (R20): the shared concept set. In a workshop's log: what it sent and what it saw agreed; in a factory's record, `team.concept-agreed` is a version it took in. Never a sentence of a concept.
  entry("team.concept-shared", obj({ conceptId: nonEmpty, version: int, digest: nonEmpty, by: nonEmpty })),
  entry("team.concept-revision-announced", obj({ conceptId: nonEmpty, version: { type: "integer", minimum: 0 }, member: nonEmpty })),
  entry("team.concept-agreed", obj({ conceptId: nonEmpty, version: int, digest: nonEmpty, signedBy: arrayOf(nonEmpty) })),
  // r60 stage 3 (R23): a person took the team's deciders, their quorum and their keys as the ones to go by; `keys` are short forms, in the order of `deciders`
  entry("team.trust-confirmed", obj({ deciders: arrayOf(nonEmpty), quorum: int, keys: arrayOf(nonEmpty) })),
];
