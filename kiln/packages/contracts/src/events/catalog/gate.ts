// Gate events (data-model §2). `gate.settled` and `move.committed` REQUIRE a decider (FR-014): there is no way to write a settlement that names nobody.
import { bool, contentPair, entry, hexDigest, int, legacyEntry, legacyGate, nonEmpty, obj, oneOfStr, reasonSchema, str, strOrNull, type CatalogEntry } from "./builder.ts";

const cost = obj({ switches: int, wallClock: str });

export const gateEntries: CatalogEntry[] = [
  // r26: `flow` widens from the closed "v1"/"v2" enum to any non-empty string — a custom, loaded flow's own
  // name (research.md R5, narrowed: the field itself stays a plain string, never a FlowRef object). Additive:
  // every value "v1"/"v2" already produced still validates, so no new version or upcaster is needed.
  entry("gate.opened", obj({ briefRef: nonEmpty, gateKey: nonEmpty, flow: nonEmpty, round: int }, ["briefRef", "gateKey"])),
  legacyEntry("gate.waiting", obj({ gate: str, token: str, deadline: str })),
  // the first program's `gate-completion`: unlike gate.settled it MAY lack a decider (the stream the first program kept because it fails) — and for that reason it can never be committed
  legacyEntry("gate.completed", obj({ gate: legacyGate, move: nonEmpty, cost, decidedBy: nonEmpty, preDelegation: obj({ of: nonEmpty, by: nonEmpty, at: nonEmpty, reviewer: str }, ["of", "by", "at"]), flow: oneOfStr("v1", "v2") }, ["gate", "move", "cost"])),
  entry("move.committed", obj({ kind: nonEmpty, decidedBy: nonEmpty, briefRef: str, scope: oneOfStr("feature"), target: str, gate: legacyGate, ...contentPair("note") }, ["kind", "decidedBy"])),
  entry("gate.answered", obj({ comments: int, words: int, questions: int, digest: hexDigest })), // r63: what a person wrote beside a document went out with their move. The texts are not in the event
  // r65: a person had the specification questioned. The questions and answers are in the document, never here
  entry("gate.clarify-started", obj({ feature: nonEmpty, gate: nonEmpty, round: int, run: int, model: nonEmpty, same: bool })),
  entry("gate.clarified", obj({ feature: nonEmpty, gate: nonEmpty, round: int, run: int, asked: int, answered: int, suggested: int, entryOnly: int, how: nonEmpty })),
  entry("gate.clarify-taken-back", obj({ feature: nonEmpty, gate: nonEmpty, round: int, n: int })),
  entry("gate.settled", obj({ key: str, move: nonEmpty, decidedBy: nonEmpty, preparedWith: nonEmpty, cost }, ["key", "move", "decidedBy"])),
  entry("gate.withdrawn", obj({ target: nonEmpty, ...contentPair("note") })),
  entry("gate.not-applicable", obj({ gate: nonEmpty, reason: reasonSchema })),
  entry("gate.became-applicable", obj({ gate: nonEmpty, reason: reasonSchema })),
  entry("gate.skipped", obj({ gate: nonEmpty, ...contentPair("reasoning") })),
  // r20 US6 (BRIEF-6, data-model.md §4, contracts/more-evidence.md): "request more evidence" is additive —
  // the request is announced BEFORE the unit runs (cost already shown), the grant once it settles. Neither
  // ever replaces or hides an earlier grant (FR-017): each is its own event, appended, never rewritten.
  entry("gate.evidence-requested", obj({ requestId: nonEmpty, model: nonEmpty, estimatedUnits: int })),
  entry("gate.evidence-granted", obj({ requestId: nonEmpty, unit: int })),
  // r39 (PPL-1/HITL-4, data-model.md §3, research.md R5): the IN-workshop hand-over — routing only, never a
  // grant (PPL-1's own roster already authorizes any listed Decider to decide any gate). `gateId`/`to` name
  // what the next brief's own "waiting on" shows; `from` is whoever handed it over.
  entry("gate.hand-over", obj({ gateId: nonEmpty, from: nonEmpty, to: nonEmpty }, ["gateId", "to"])),
  // r66 (WORK-7): a person lets this feature wait for another one at a gate
  entry("gate.waits", obj({ gate: nonEmpty, feature: nonEmpty, other: strOrNull, factory: nonEmpty, by: nonEmpty }, ["gate", "feature", "other", "factory", "by"])),
  entry("gate.wait-ended", obj({ gate: nonEmpty, feature: nonEmpty, what: oneOfStr("merged", "dropped", "stopped", "sent-back", "decided", "person"), by: strOrNull }, ["gate", "feature", "what", "by"])),
];
