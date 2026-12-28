// r34 (data-model.md §7, research.md R13): the bench's own events. Identifiers, counts, codes and policy names ONLY — never a question, a note, a takeaway, a draft or a full
// address: what a person writes at their bench is private, and an event is not. `note-captured`, `research-requested` and `web-read` go to the workshop's log, the last before each request; the others to the factory's
// (`note-promoted` to the workshop's for the team tier).
import { arrayOf, bool, entry, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const count = { type: "integer", minimum: 0 };
const amount = { type: "number", minimum: 0 };

export const benchEntries: CatalogEntry[] = [
  entry("bench.note-captured", obj({ noteId: nonEmpty, source: nonEmpty })),
  entry("bench.research-requested", obj({ sessionId: nonEmpty, factory: nonEmpty })),
  entry("bench.research-confirmed", obj({ sessionId: nonEmpty, role: nonEmpty, model: nonEmpty, locality: oneOfStr("local", "private", "remote"), web: bool })),
  entry("bench.web-read", obj({ sessionId: nonEmpty, noteId: nonEmpty, host: nonEmpty, policy: nonEmpty }, ["host", "policy"])),
  entry("bench.research-completed", obj({ sessionId: nonEmpty, minutes: amount, usd: amount, sources: count, searches: count }, ["sessionId", "minutes", "usd", "sources"])),
  entry("bench.research-stopped", obj({ sessionId: nonEmpty, stopCode: oneOfStr("cap-time", "cap-spend", "model-unavailable", "egress-blocked", "round-limit", "timeout", "limit", "cancelled", "internal") })),
  entry("bench.note-promoted", obj({ promotionId: nonEmpty, tier: oneOfStr("factory", "workshop", "team"), pages: arrayOf(nonEmpty), origins: arrayOf(nonEmpty) })),
  // r67 (FR-030): a deep research. Its number, who, how many and what it cost. Never its brief, a section's title, search words or text; the page is named when it is in the knowledge base.
  entry("research.started", obj({ researchId: nonEmpty, factory: nonEmpty, length: oneOfStr("short", "standard", "deep") })),
  entry("research.plan-approved", obj({ researchId: nonEmpty, factory: nonEmpty, sections: count, searches: count, sources: count, mostUsd: amount, model: nonEmpty, locality: oneOfStr("local", "private", "remote") })),
  entry("research.stopped", obj({ researchId: nonEmpty, factory: nonEmpty, why: oneOfStr("person", "search", "model", "policy", "cap", "internal") })),
  entry("research.went-on", obj({ researchId: nonEmpty, factory: nonEmpty, mostUsd: amount })),
  entry("research.revised", obj({ researchId: nonEmpty, factory: nonEmpty, version: count, parts: count })),
  entry("research.completed", obj({ researchId: nonEmpty, factory: nonEmpty, page: nonEmpty, industrial: count, academic: count, findings: count, dropped: count, searches: count, minutes: amount, usd: amount })),
  entry("research.dropped", obj({ researchId: nonEmpty, factory: nonEmpty })),
  // r35 (FR-080): that a spike was begun, given more time, ended, and that a command was decided. Never the question, a command, its output or the branch's name, which its owner may have chosen.
  entry("bench.spike-started", obj({ spikeId: nonEmpty, factory: nonEmpty, minutes: count })),
  entry("bench.spike-extended", obj({ spikeId: nonEmpty, minutes: count })),
  entry("bench.spike-concluded", obj({ spikeId: nonEmpty, found: oneOfStr("yes", "no", "partly"), minutes: count })),
  entry("bench.spike-abandoned", obj({ spikeId: nonEmpty, minutes: count })),
  entry("bench.spike-handed-on", obj({ spikeId: nonEmpty, minutes: count })),
  // r35 (FR-080): something of a bench was told to the team: what kind, and its identifier there
  entry("bench.shared", obj({ kind: oneOfStr("claim", "note", "research", "report", "candidate"), id: nonEmpty })),
  entry("bench.command-decided", obj({ spikeId: nonEmpty, commandId: nonEmpty, decision: oneOfStr("allowed", "refused") })),
  // r35 (FR-080): what happens to a candidate, which is the factory's. Its words are in `kiln.candidate`. A new total of work says nobody's name (FR-045).
  entry("bench.candidate-proposed", obj({ candidateId: nonEmpty, from: oneOfStr("note", "research", "spike", "page", "feed", "gap", "person"), by: nonEmpty })),
  entry("bench.candidate-evidenced", obj({ candidateId: nonEmpty, page: nonEmpty, by: nonEmpty })),
  entry("bench.candidate-changed", obj({ candidateId: nonEmpty, what: oneOfStr("edited", "merged", "work", "proposed", "on-roadmap", "declined"), into: nonEmpty, by: nonEmpty }, ["candidateId", "what"])),
  entry("bench.candidate-closed", obj({ candidateId: nonEmpty, by: nonEmpty })),
  entry("bench.candidate-reopened", obj({ candidateId: nonEmpty, by: nonEmpty })),
];
