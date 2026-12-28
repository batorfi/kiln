// r63: every kind of entry that KILN builds a feature with is told in a sentence, without an address or the name of a kind.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Event } from "#contracts/events/types.ts";
import { entrySays, TELLS } from "#server/entry-words.ts";
import { EXAMPLES } from "../../record/tests/support/examples.ts";

test("the entries of a feature that begins and of its limit are sentences", () => {
  const say = (type: string): string => entrySays({ type, seq: 1, subject: "photo-notes", time: "2026-12-26T10:00:00Z", actor: "human@anna", data: EXAMPLES[type] } as unknown as Event, { me: "human@anna" });
  assert.equal(say("spend.raised"), "You raised the limit from $5.00 to $8.00."); assert.equal(say("spend.stopped"), "The feature reached its limit: it has cost $4.61 of at most $5.00, and the next request can cost up to $0.72.");
  for (const t of ["feature.begun", "feature.not-begun", "step.not-made", "document.checked", "gate.answered", "comments.replied", "judge.answered", "requirements.judged", "criteria.looked", "judge.asked-again", "gate.clarify-started", "gate.clarified", "gate.clarify-taken-back", "commands.allowed", "task.committed", "task.stopped", "task.resumed", "commands.ran", "judge.not-seen", "objections.answered", "objection.accepted", "document.committed", "spend.stopped", "spend.raised", "branch.pushed", "request.opened", "main.brought", "merge.asked", "private.cleared", "remark.decided", "feature.merged", "feature.closed"]) { assert.match(t, TELLS); assert.match(say(t), /^[A-Z].*\.$/); assert.doesNotMatch(say(t), /human@|undefined|NaN/); } assert.doesNotMatch("step.told", TELLS);
});
