// r63 T015 (FR-011, SC-003): 20 faulty documents, each kind of fault at least twice, and none gets through. And documents that are right are left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDocument, neededBy, numbersIn, type FaultKind, type ToCheck } from "#contracts/documents/check.ts";

const ROOT = fileURLToPath(new URL("../../../../../", import.meta.url)), TEMPLATE = readFileSync(join(ROOT, ".specify/templates/spec-template.md"), "utf8");
const SPEC = `# Feature Specification: Retry\n\n## User Scenarios & Testing *(mandatory)*\n\n### User Story 1 - It works on a second try (Priority: P1)\n\nThe shop tries again.\n\n### Edge Cases\n\n- The bank never answers.\n\n## Requirements *(mandatory)*\n\n### Functional Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: It waits longer each time.\n\n## Success Criteria *(mandatory)*\n\n- **SC-001**: 80 of 100 orders are kept.\n`;
const CONCEPT = "# Concept: Retry\n\n## The problem\n\nOrders are lost.\n\n## Premises\n\nMost failures are short.\n\n## In scope and out of scope\n\nCards only.\n";
const TASKS = "# Tasks: Retry\n\n- [ ] T001 Save each try in `src/tries.ts` (FR-001)\n- [ ] T002 Wait longer each time in src/retry.ts (FR-002)\n";
const spec = (text: string | null): ToCheck => ({ file: "spec.md", text, template: TEMPLATE }), tasks = (text: string | null): ToCheck => ({ file: "tasks.md", text, spec: SPEC }), concept = (text: string | null): ToCheck => ({ file: "concept.md", text });
const FAULTY: [FaultKind, string, ToCheck][] = [
  ["missing", "the specification was not written", spec(null)], ["missing", "nor the tasks", tasks(null)],
  ["empty", "a file without a word", concept("\n \n")], ["empty", "a requirement that says nothing", spec(SPEC.replace("It waits longer each time.", ""))],
  ["too-long", "too long to read", concept(CONCEPT + "x".repeat(400_001))], ["too-long", "too long, all in lines", spec(SPEC + "a line\n".repeat(70_000))],
  ["template", "the name of the feature was left", spec(SPEC.replace("Retry", "[FEATURE NAME]"))], ["template", "a line of the template was left", spec(SPEC.replace("The shop tries again.", "[Describe this user journey in plain language]"))], ["template", "the whole template", spec(TEMPLATE)],
  ["section", "a needed section is gone", spec(SPEC.replace(/## Success[\s\S]*/, ""))], ["section", "a needed section is empty", spec(SPEC.replace("- **SC-001**: 80 of 100 orders are kept.\n", ""))], ["section", "a concept without premises", concept(CONCEPT.replace("## Premises", "## Thoughts"))],
  ["number", "a number twice", spec(SPEC.replace("FR-002", "FR-001"))], ["number", "a number twice, written otherwise", spec(SPEC.replace("FR-002", "FR-1"))], ["number", "no number at all", spec(SPEC.replace(/\*\*FR-\d+\*\*: /g, ""))],
  ["unclear", "unclear, and nobody is asked", spec(SPEC.replace("3 times.", "[NEEDS CLARIFICATION: how often?]"))], ["unclear", "two are unclear, and one is asked", spec(`${SPEC.replace("3 times.", "[NEEDS CLARIFICATION: how often?]").replace("longer each time.", "[NEEDS CLARIFICATION: how long?]")}\n## Questions\n\n- Q: How often? → suggested: 3 times\n`)],
  ["question", "four questions", concept(`${CONCEPT}\n## Open questions\n\n${[1, 2, 3, 4].map((n) => `- Q: Which ${n}? → suggested: this`).join("\n")}\n`)], ["question", "a question without a suggestion", concept(`${CONCEPT}\n## Open questions\n\n- Q: Which one?\n`)],
  ["task", "a requirement without a task", tasks(TASKS.replace("(FR-002)", ""))], ["task", "a task without a file", tasks(TASKS.replace("`src/tries.ts`", "the shop"))], ["task", "a task for a requirement that does not exist", tasks(TASKS.replace("(FR-002)", "(FR-002, FR-009)"))], ["task", "no task", tasks("# Tasks\n\nWe will see.\n")],
];
test("none of the faulty documents gets through, each kind at least twice, and the writer is told what and where", () => {
  assert.ok(FAULTY.length >= 20); const n = new Map<string, number>();
  for (const [kind, name, d] of FAULTY) { const { faults } = checkDocument(d); assert.ok(faults.some((f) => f.kind === kind), `${name}: ${JSON.stringify(faults)}`); for (const f of faults) assert.doesNotMatch(f.says, /undefined|null|\n/); n.set(kind, (n.get(kind) ?? 0) + 1); }
  assert.ok([...n.values()].every((x) => x >= 2), JSON.stringify([...n])); assert.equal(n.size, 9);
});
test("what is right passes, and it is said what was looked at", () => {
  assert.deepEqual(checkDocument(spec(SPEC)), { faults: [], fine: ["all needed sections are there, and nothing is left of the template", "2 requirements, each with a number of its own"] }); assert.deepEqual(checkDocument(concept(CONCEPT)).faults, []); assert.deepEqual(checkDocument(tasks(TASKS)), { faults: [], fine: ["each of the 2 requirements has a task", "2 tasks, each with its files"] });
  assert.deepEqual(checkDocument(concept(`${CONCEPT}\n## Open questions\n\n- Q: Cards only? → suggested: Yes | No\n- Q: Which bank? → A: All\n`)).faults, []);
  const quoted = CONCEPT.replace("Cards only.", "Cards only [see the list](https://example.com), as in [1] and [TODO]: `[FEATURE NAME]`.\n\n```\n[FEATURE NAME]\n```"); assert.deepEqual(checkDocument(concept(quoted)).faults, []);
  assert.deepEqual(neededBy(TEMPLATE), ["User Scenarios & Testing", "Requirements", "Success Criteria"]); assert.deepEqual([...numbersIn("FR-003 to FR-005, FR-0009", "FR")], ["FR-3", "FR-4", "FR-5", "FR-9"]); assert.ok(numbersIn("FR-1 to FR-99999", "FR").size < 300);
});
test("the specifications of this repository, which people approved, have no fault but those that are really there", () => {
  let n = 0; const found: string[] = []; for (const d of readdirSync(join(ROOT, "specs"))) { const p = join(ROOT, "specs", d, "spec.md"); if (!existsSync(p)) continue; n++; for (const f of checkDocument({ file: "spec.md", text: readFileSync(p, "utf8"), template: TEMPLATE }).faults) found.push(`${d}: ${f.kind} ${f.line} ${f.says}`); }
  assert.ok(n > 40); assert.deepEqual(found, []);
});
test("a hostile text is checked in little time", () => { const t0 = performance.now(); for (const s of ["- [ ] T001 " + "a- ".repeat(100_000), "- [ ] T001 " + "`".repeat(300_000), "[A".repeat(150_000), "FR-1 to ".repeat(45_000), "[Describe ".repeat(35_000), "`".repeat(300_000), "- [ ] T001 " + "a/".repeat(150_000), "- [ ] T001 " + "a-".repeat(150_000)]) { const t = performance.now(); checkDocument({ file: "tasks.md", text: s, spec: SPEC }); assert.ok(performance.now() - t < 1000, `${s.slice(0, 20)}: ${performance.now() - t} ms`); } assert.ok(performance.now() - t0 < 3000, `${performance.now() - t0} ms`); });
test("the lines of a diagram are not counted as words; a diagram that is never closed, and other code, are", () => {
  const of = (picture: string) => checkDocument({ file: "design.md", text: `# Design\n\n## Parts\n\none two three\n\n${picture}\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n`, mostWords: 20 }).faults.filter((f) => f.kind === "too-long").map((f) => f.says), many = "a --> b\n".repeat(30);
  assert.deepEqual(of(`\`\`\`mermaid\n${many}\`\`\``), []); assert.match(of(`\`\`\`mermaid\n${many}`)[0]!, /design\.md has \d+ words; write at most 20/); assert.equal(of(`\`\`\`js\n${many}\`\`\``).length, 1); assert.equal(of(`\`\`\`mermaid\n${many}\`\`\`\n\n${"word ".repeat(20)}`).length, 1, "what stands after it counts");
  const began = Date.now(); of("```mermaid\n".repeat(30_000)); assert.ok(Date.now() - began < 1000);
});
