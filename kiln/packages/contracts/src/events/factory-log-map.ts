// Which event types the factory-log projection turns into a line, and which record type (research R9). A DECLARED table, tested both ways: every catalog type is listed (a new type cannot slip in
// unmapped), and every listed type is in the catalog. `null` = the event produces no line. The line's contents are built by the reducer (record/src/projections/factory-log.ts).
export type LogRecordType = "transition" | "gate-completion" | "human-decision" | "cost" | "wait" | "pre-delegation";

export const FACTORY_LOG_MAP: Readonly<Record<string, LogRecordType | null>> = {
  // the first program\'s records, as events (read-only types) …
  "lane.transition": "transition",
  "lane.cost-recorded": "cost",
  "gate.completed": "gate-completion",
  "gate.waiting": "wait",
  "delegation.armed": "pre-delegation",
  // … and r13/r14\'s own: a person\'s move on a gate is a human-decision, a settlement a gate-completion
  "move.committed": "human-decision", // except a feature-level move (scope "feature"): not a gate\'s decision, no line
  "gate.settled": "gate-completion",
  // everything else is in the record and in no factory-log line (lane lease changes are not the first program\'s residency transitions; the walk\'s own outcomes have no counterpart there)
  "gate.opened": null, "gate.withdrawn": null, "gate.not-applicable": null, "gate.became-applicable": null, "gate.skipped": null,
  "walk.admitted": null, "walk.returned": null, "walk.split": null, "walk.left-lane": null, "walk.not-admitted": null, "walk.completed": null, "walk.move-ignored": null, "walk.fix-round": null,
  "unit.queued": null, "unit.started": null, "unit.settled": null, "unit.failed": null, "unit.aborted": null,
  "lane.acquired": null, "lane.swapped": null, "lane.released": null,
  "command.accepted": null, "command.refused": null,
  "feature.archived": null, "transcript.aged-out": null,
  "charter.approved": null, "charter.amended": null, "design-system.approved": null, "design-system.amended": null,
  "server.started": null, "server.recovered": null, "store.migrated": null,
  "roadmap.amended": null, "roadmap-gate.decided": null,
  "record.unknown": null,
  "model.checked": null, // r17: a model's probed readiness is a config fact, not a factory-log line (no transition/decision/cost the first program's log vocabulary names)
  "model.request-settled": null, "model.fallback": null, // r33: a per-request recording fact and a policy-named fallback are config/spend facts, not a factory-log line — same reasoning as model.checked above
  "config.changed": null, "agent.version-changed": null, // r17 Phase 7: a config/role-file edit is a config fact too, same reasoning as model.checked above
  "agent.try-run": null, // r26: a try-run is workshop-level activity about a role, never any one factory's own fact — same reasoning as the two above
  "director.draft-created": null, "director.draft-checked": null, "director.proposal-decided": null, // r18: a planner's draft and its checked outcome, and a person's decision on a proposal, are none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as model.checked above
  "gate.evidence-requested": null, "gate.evidence-granted": null, // r20: "more evidence" is additive context for a brief, none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as model.checked above
  "gate.hand-over": null, // r39: routing-only, never a transition/decision/cost — same reasoning as model.checked above
  "delegation.ended": null, "unit.steered": null, "tool-approval.requested": null, "tool-approval.decided": null, // r21: none of these is a gate's own transition/decision/cost — same reasoning as model.checked above; "delegation.armed" above stays the one pre-delegation line this table has always carried
  "roadmap.planner-asked": null, "roadmap.synthesis-answered": null, "roadmap.alternative-requested": null, // r22: a shaping session's own turns are none of the first program's log vocabulary — same reasoning as model.checked above
  "roadmap.row-edited": null, "roadmap.version-produced": null, // r22: a row edit and a version are facts about Pi Durable's own roadmap store, not the first program's log vocabulary — same reasoning as model.checked above
  "roadmap.first-draft-proposed": null, "roadmap.first-draft-accepted": null, // r28: a first-roadmap draft and its acceptance are facts about Pi Durable's own roadmap store too — same reasoning as roadmap.row-edited above
  "wiki.ingest-started": null, "wiki.ingest-completed": null, "wiki.lint-started": null, "wiki.lint-completed": null, "wiki.page-edited": null, "wiki.reverted": null, "wiki.query-answered": null, "wiki.answer-filed": null, "wiki.lint-finding": null, "wiki.finding-resolved": null, "wiki.schema-changed": null, // r23: the factory wiki's own facts (an ingest, a query, a finding) are none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as model.checked above
  "wiki.digest-proposed": null, "wiki.digest-added": null, "wiki.page-drifted": null, "wiki.conformance-failed": null, "wiki.learning-recorded": null, "wiki.workshop-updated": null, // r24: a gate's own digest, a drift/claims/conformance finding, a learning, and a workshop-vault op are each none of the first program's log vocabulary either — same reasoning as model.checked above
  "workshop.factory-registered": null, "workshop.factory-retired": null, "workshop.worktree-created": null, "workshop.worktree-removed": null, "workshop.overlap-detected": null, // r25: the supervisor's own registry/worktree/overlap facts are none of the first program's log vocabulary (no transition/decision/cost it names) and belong to the supervisor's own store, not any one factory's — same reasoning as model.checked above
  "host.lease-granted": null, "host.lease-queued": null, "host.lease-released": null, "host.model-loaded": null, "host.model-evicted": null, // r25: a lease/residency fact is a host-scheduler fact, not a factory-log line either — same reasoning as model.checked above
  "health.signal-raised": null, "health.signal-updated": null, "health.signal-resolved": null, "health.signal-acknowledged": null, "health.signal-snoozed": null, "health.watcher-heartbeat": null, "health.broken-guarantee": null, // r27: the watcher's own observation, kept with the host's or the record's own store, is none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as model.checked above
  "feed.captured": null, "feed.sorted": null, "feed.sort-failed": null, "feed.routed": null, "feed.unrouted": null, "feed.evidence-attached": null, // r53: a fed item's own capture/sort/routing lifecycle is none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as health.* above
  "team.subscribed": null, "team.published": null, "team.roadmap-vote": null, "team.roadmap-changed": null, "team.rules-changed": null, "team.member-joined": null, "team.key-revoked": null, // r38: a team-space fact is workshop-level, written to the host's own events.jsonl (never any one factory's own store) — none of the first program's log vocabulary either, same reasoning as workshop.* above
  "team.claim-made": null, "team.claim-refined": null, "team.claim-released": null, "team.claim-expired": null, "team.overlap-detected": null, "team.request-sent": null, "team.request-received": null, "team.response-signed": null, "team.request-expired": null, "team.request-revoked": null, "team.knowledge-published": null, "team.trust-confirmed": null, // r39's own nine (plus one more, T043), registered here for the same reason the catalog registers them (table completeness) though none names a first-program log transition/decision/cost
  "setup.step-completed": null, "factory.created": null, "speckit.adopted": null, "speckit.initialized": null, "constitution.approved": null, // r28: setup's own events are workshop/factory history, not a factory-log line of any of the first program's own kinds
  "codebase.profiled": null, "codebase.profile-corrected": null, "scan.estimated": null, "scan.started": null, "scan.pass-completed": null, "scan.module-written": null, "scan.completed": null, // r30: the codebase profile and full scan are knowledge-base history, not a factory-log line of any of the first program's own kinds — same reasoning as setup.* above
  "brief.approved": null, "decision.recorded": null, "decision.superseded": null, "skeleton.verified-from-clean-clone": null, // r29: framing/decision/skeleton facts — none is a first-program transition, decision or cost
  "baseline.refreshed": null, "pull-request.opened": null, "rebase.completed": null, "pull-request.review-posted": null, // r31/r39: a baseline refresh, a pull request opened or reviewed, and a rebase outcome are each none of the first program's log vocabulary (no transition/decision/cost it names) — same reasoning as codebase.* above
  "roster.edited": null, "roster.action-refused": null, // r39 (PPL-1): a roster edit or refusal is workshop-level config history, not a factory-log line — same reasoning as workshop.* above
  "concept.session-opened": null, "concept.draft-shared": null, "concept.suggestion-accepted": null, "concept.approved": null, "concept.superseded": null, "concept.owner-changed": null, "concept.source-chosen": null, "team.concept-shared": null, "team.concept-revision-announced": null, "team.concept-agreed": null, "prd.approved": null, "prd.amended": null, "prd.requirement-deferred": null, "concept.pinned": null, "concept.version-adopted": null, "concept.visual-added": null, "concept.compared": null, "concept.drift-found": null, "concept.drift-resolved": null, "roadmap.row-proposed": null, "roadmap.row-proposal-decided": null, // r59, r60: what a product should be is context, not a transition, a decision or a cost of the first program
  "explore.opened": null, "explore.removed": null, "explore.model-allowed": null, "explore.answer-kept": null, "explore.trace-kept": null, "explore.corrected": null, "explore.adopted": null, // r43: reading a codebase moves no feature, decides nothing and has no cost line of the first program's
  "bench.note-captured": null, "bench.research-requested": null, "bench.research-confirmed": null, "bench.web-read": null, "bench.research-completed": null, "bench.research-stopped": null, "bench.note-promoted": null, "wiki.maturity-changed": null, // r34: bench activity and a page's label are none of the first program's log vocabulary — same reasoning as wiki.* above
};
