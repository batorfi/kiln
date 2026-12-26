import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { v2 } from "#contracts/flow/v2.ts";
import { rolesNeeded, stepsAt } from "#contracts/flow/work.ts";

test("every gate that a feature goes through says who works there, and each judge is the one the flow names", () => {
  for (const g of v2.gates) {
    if (g.key === "gate0") continue;
    const steps = stepsAt(v2, g.key); assert.ok(steps, g.key);
    assert.equal(steps.find((s) => s.place === "judge")?.role, g.judge, g.key);
    // before the restore point the author named by the flow is the one who writes
    if (g.judge && ["2-architecture", "2a-experience"].includes(g.key)) assert.equal(steps.find((s) => s.place === "author")?.role, g.author);
    for (const s of steps) if (s.place === "author") assert.ok(s.documents.length > 0, `${g.key}: ${s.role} writes nothing`);
  }
});
test("whoever writes a document in a feature has the tools for it, in the file that KILN ships (r63: the researcher had none, and every feature with real models stood still at its first step)", () => {
  for (const g of v2.gates) for (const s of stepsAt(v2, g.key) ?? []) if (s.documents.length > 0) { const text = readFileSync(new URL(`../../../../kiln.config/agents/${s.role}.md`, import.meta.url), "utf8"), tools = /^tools: \[(.*)\]$/m.exec(text)![1]!.split(", "); for (const t of ["read-file", "list-files", "write-file"]) assert.ok(tools.includes(t), `${s.role}: ${t}`); }
});
test("every step that is no judge has files of its own to write, so none can change the code after it was verified (r63 T048)", () => { for (const g of v2.gates) for (const s of stepsAt(v2, g.key) ?? []) if (s.place !== "judge") assert.ok(s.documents.length > 0, `${g.key}: ${s.role}`); });
test("the roles of a feature, once each, and those of a gate that is left out are not asked for", () => {
  assert.deepEqual(rolesNeeded(v2), ["feature-researcher", "concept-writer", "architecture-designer", "architecture-critic", "ux-designer", "design-critic", "spec-writer", "plan-writer", "worker", "code-reviewer", "ui-reviewer", "verifier", "techwriter", "pr-writer"]);
  assert.equal(rolesNeeded(v2, new Set(["2a-experience", "6a-ui-review"])).some((r) => /ux|ui|design-critic/.test(r)), false);
});
test("a flow of the person's own: its judge counts, and work that KILN does not know is said", () => {
  const own = { ...v2, gates: v2.gates.map((g) => (g.key === "6-review" ? { ...g, judge: "our-reviewer" } : g)) };
  assert.equal(stepsAt(own, "6-review")![0].role, "our-reviewer"); assert.equal(stepsAt(v2, "x-legal" as never), null);
});
