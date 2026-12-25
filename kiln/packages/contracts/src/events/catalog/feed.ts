// r53 (data-model.md §4): the Feed's own events — most commit to the workshop's own `events.jsonl` (`workshop/src/feed-events.ts`); those of evidence and questions commit
// to a factory's own durable log (`durable/src/gate/feed-evidence.ts`, `durable/src/walk/feed-question.ts`) — listed together here since all are the Feed's.
//
// r54 (FR-060): none has a field that could hold a word of an item. r53 wrote the drafted sentence and the path of a file into the workshop's log. These lines stay as they are, and can still be read: that log is not
// versioned, and nothing checks an old line of it against this list. Who acted is the event's actor.
import { SORT_FAILURES } from "../../feed.ts";
import { bool, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const step = oneOfStr("specify", "plan", "verify");
export const feedEntries: CatalogEntry[] = [
  entry("feed.captured", obj({ itemId: nonEmpty, kind: nonEmpty, way: oneOfStr("terminal", "screen", "editor", "folder"), secretFlagged: bool, duplicate: bool })),
  entry("feed.sorted", obj({ itemId: nonEmpty, drafts: int, model: nonEmpty, locality: nonEmpty })),
  entry("feed.sort-failed", obj({ itemId: nonEmpty, reason: oneOfStr(...SORT_FAILURES) })),
  entry("feed.routed", obj({ itemId: nonEmpty, destination: nonEmpty, choice: nonEmpty })),
  entry("feed.unrouted", obj({ itemId: nonEmpty, destination: nonEmpty, choice: nonEmpty })),
  entry("feed.put-aside", obj({ itemId: nonEmpty })),
  entry("feed.cleared", obj({ itemId: nonEmpty })),
  entry("feed.sorting-changed", obj({ to: oneOfStr("local", "elsewhere", "off") })),
  entry("feed.folder-changed", obj({ to: oneOfStr("on", "off") })), // not which folder: others read this
  entry("feed.shared", obj({ itemId: nonEmpty, version: int })),
  entry("feed.evidence-attached", obj({ itemId: nonEmpty })), // its subject is the gate
  entry("feed.evidence-taken-back", obj({ itemId: nonEmpty })),
  entry("feed.question-asked", obj({ questionId: nonEmpty, step })),
  entry("feed.question-read", obj({ questionId: nonEmpty, step, unit: int })),
  entry("feed.question-taken-back", obj({ questionId: nonEmpty, step })),
];
