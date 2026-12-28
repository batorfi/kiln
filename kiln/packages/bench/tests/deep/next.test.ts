// r67 T008: which step comes next, for every state, and never one before a person said yes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { firstToRun, nextOf, type Known } from "#bench/deep/next.ts";
import type { DeepState } from "#bench/deep/records.ts";

const at = (state: DeepState, steps: string[] = [], over: Partial<Known> = {}): Known => ({ research: { state }, brief: 1, plans: 0, questions: [], sections: 2, meaning: true, revision: 1, steps: steps.map((s) => { const [name, st] = s.split(" "); return { name: name!, state: (st ?? "done") as "done" }; }), ...over });

test("a brief, a plan and a review wait for a person", () => { for (const s of ["brief", "plan", "review"] as const) assert.deepEqual(nextOf(at(s)), { wait: "person" }); });
test("KILN asks once for each brief, waits for the answers, and then plans", () => {
  assert.deepEqual(nextOf(at("asking")), { do: "ask/1" });
  assert.deepEqual(nextOf(at("asking", ["ask/1"], { brief: 2 })), { do: "ask/2" });
  assert.deepEqual(nextOf(at("asking", ["ask/1"], { questions: [{ decided: "person" }, { decided: null }] })), { wait: "person" });
  assert.deepEqual(nextOf(at("asking", ["ask/1"], { questions: [{ decided: "skipped" }] })), { move: "planning" });
  assert.deepEqual(nextOf(at("planning", [], { plans: 2 })), { do: "plan/3" });
});
test("section after section; one that runs is gone on with, and one that the limit closed is passed over", () => {
  assert.deepEqual(nextOf(at("researching", ["section/1 running"])), { do: "section/1" });
  assert.deepEqual(nextOf(at("researching", ["section/1"])), { do: "section/2" });
  assert.deepEqual(nextOf(at("researching", ["section/1", "section/2 closed"])), { move: "writing" });
  assert.deepEqual(nextOf(at("researching", ["section/1"], { limited: true })), { move: "writing" }, "at the limit no other section is begun");
});
test("only what was researched gets a chapter; then the rest of the page, and what it means for the factory if there is one", () => {
  const found = ["section/1", "section/2 closed"];
  assert.deepEqual(nextOf(at("writing", found)), { do: "write/1" });
  assert.deepEqual(nextOf(at("writing", [...found, "write/1"])), { do: "read-again" });
  assert.deepEqual(nextOf(at("writing", [...found, "write/1", "read-again", "around"])), { do: "meaning" });
  assert.deepEqual(nextOf(at("writing", [...found, "write/1", "read-again", "around"], { meaning: false })), { move: "review" });
});
test("a revision is one step, and then a person reads again", () => {
  assert.deepEqual(nextOf(at("revising", ["revise/1"], { revision: 2 })), { do: "revise/2" });
  assert.deepEqual(nextOf(at("revising", ["revise/1"])), { move: "review" });
});
test("of two researches the older one goes on, unless it waits for a person", () => {
  const all = [{ id: "b", state: "researching" as const, createdAt: 2 }, { id: "a", state: "plan" as const, createdAt: 1 }, { id: "c", state: "writing" as const, createdAt: 3 }];
  assert.equal(firstToRun(all, (d) => nextOf(at(d.state)))!.id, "b");
});
