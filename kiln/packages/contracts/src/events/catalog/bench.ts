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
  entry("bench.research-stopped", obj({ sessionId: nonEmpty, stopCode: oneOfStr("cap-time", "cap-spend", "model-unavailable", "egress-blocked", "round-limit", "timeout", "cancelled", "internal") })),
  entry("bench.note-promoted", obj({ promotionId: nonEmpty, tier: oneOfStr("factory", "workshop", "team"), pages: arrayOf(nonEmpty), origins: arrayOf(nonEmpty) })),
  // r35 (FR-080): that a spike was begun, given more time, ended, and that a command was decided. Never the question, a command, its output or the branch's name, which its owner may have chosen.
  entry("bench.spike-started", obj({ spikeId: nonEmpty, factory: nonEmpty, minutes: count })),
  entry("bench.spike-extended", obj({ spikeId: nonEmpty, minutes: count })),
  entry("bench.spike-concluded", obj({ spikeId: nonEmpty, answer: oneOfStr("yes", "no", "partly"), minutes: count })),
  entry("bench.spike-abandoned", obj({ spikeId: nonEmpty, minutes: count })),
  entry("bench.command-decided", obj({ spikeId: nonEmpty, commandId: nonEmpty, decision: oneOfStr("allowed", "refused") })),
];
