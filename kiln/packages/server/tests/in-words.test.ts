// r69: found in the trial with real models: the step that answers a judge was shown with KILN's own name for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inWords, kindOf } from "#server/in-words.ts";

test("each kind of step that a walk makes has words, and no name of KILN's own is shown", () => {
  assert.equal(inWords("answer:2-architecture:1"), "answers the judge: Architecture"); assert.equal(kindOf("answer:2-architecture:1"), "answers the judge"); assert.equal(inWords("again:3-spec:2"), "judges again: Specification"); assert.equal(inWords("workers:6-review:T001"), "builds a task of the plan");
  const names = new Set(["author", "judge", "check", "workers", "again", "clarify"]); for (const m of readFileSync(new URL("../../durable/src/walk/walk.ts", import.meta.url), "utf8").matchAll(/`([a-z]+)\.\$\{/g)) names.add(m[1]!); // "answer.0": the first writer of a gate, asked to answer
  assert.ok(names.has("answer"), "the walk makes steps that answer"); for (const n of names) assert.doesNotMatch(inWords(`${n}:2-architecture:1`), /works on|:2-/, n);
});
