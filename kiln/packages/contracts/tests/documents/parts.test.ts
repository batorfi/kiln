// r63 T014 (FR-012, FR-014, FR-015): the parts of a document, and two rounds next to each other.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { linesOf, openQuestions, PartError, partsOf, withAnswer, withWords } from "#contracts/documents/parts.ts";
import { alike, changedWords, compare, pieces } from "#contracts/documents/compare.ts";

const SPEC = `# Feature Specification: Retry

An order must not be lost.

## Requirements *(mandatory)*

Said first.

### Functional Requirements

- **FR-001**: The shop tries again,
  3 times at most.
  - not for a refusal
- **FR-002**: It waits longer each time.

After the list.

\`\`\`
# no heading
- **FR-009**: no point
\`\`\`

<!-- a note
- **FR-010**: no point either
-->

## Questions

- Q: How often does it try? → suggested: 3 times | 5 times
- Q: Which bank? → A: All of them

## Tasks

- [ ] T001 [P] Save each try in \`src/tries.ts\`
- [x] T002 Wait
`;
const by = (t: string, key: string) => partsOf(t).find((p) => p.key === key)!;

test("headings, numbered points, tasks and questions are parts, each with its own words; code and notes hold none", () => {
  const all = partsOf(SPEC); assert.deepEqual(all.map((p) => p.n), all.map((_, i) => i + 1)); assert.deepEqual(all.map((p) => p.id ?? p.title), ["Feature Specification: Retry", "Requirements", "Functional Requirements", "FR-001", "FR-002", "Functional Requirements", "Questions", "How often does it try?", "Which bank?", "Tasks", "T001", "T002"]);
  assert.equal(by(SPEC, "FR-001").text, "The shop tries again,\n3 times at most.\n- not for a refusal"); assert.equal(by(SPEC, "FR-002").text, "It waits longer each time."); assert.deepEqual(by(SPEC, "FR-001").under, ["Feature Specification: Retry", "Requirements", "Functional Requirements"]);
  assert.deepEqual(openQuestions(all).map((p) => p.question), [{ asks: "How often does it try?", options: ["3 times", "5 times"], answer: null }]); assert.equal(by(SPEC, "T002").done, true); assert.equal(by(SPEC, "T001").text, "[P] Save each try in `src/tries.ts`");
  assert.deepEqual(partsOf(SPEC.replaceAll("\n", "\r\n")), all); assert.deepEqual(partsOf(""), []); assert.equal(partsOf("only words")[0]!.text, "only words");
});
test("what stands twice has two keys", () => { const all = partsOf("## A\n\n- **FR-001**: a\n- **FR-001**: b\n\n## A\n"); assert.equal(new Set(all.map((p) => p.key)).size, all.length); assert.equal(all[2]!.key, "FR-001#2"); });
test("words are changed in one part alone, and words that would make another part are refused", () => {
  const out = withWords(SPEC, "FR-001", "Twice at most.\nNever for a refusal."); assert.equal(by(out, "FR-001").text, "Twice at most.\nNever for a refusal."); assert.ok(out.includes("- **FR-001**: Twice at most.\n  Never for a refusal.\n- **FR-002**: It waits")); assert.deepEqual(partsOf(out).filter((p) => p.key !== "FR-001").map((p) => p.text), partsOf(SPEC).filter((p) => p.key !== "FR-001").map((p) => p.text));
  assert.equal(by(withWords(SPEC, "T001", "Other"), "T001").text, "Other"); const s = by(SPEC, "feature-specification-retry"); assert.equal(by(withWords(SPEC, s.key, "New."), s.key).text, "New.");
  for (const bad of ["a\n\n## Own heading", "", "  \n"]) assert.throws(() => withWords(SPEC, s.key, bad), PartError, bad); assert.throws(() => withWords(SPEC, "FR-077", "x"), PartError); assert.throws(() => withWords(SPEC, s.key, "x\n- **FR-050**: y"), PartError);
});
test("an answer is written into the document, and the question is no longer open", () => { const k = openQuestions(partsOf(SPEC))[0]!.key, out = withAnswer(SPEC, k, " 4\n times "); assert.ok(out.includes("- Q: How often does it try? → A: 4 times\n- Q: Which bank?")); assert.deepEqual(openQuestions(partsOf(out)), []); assert.throws(() => withAnswer(SPEC, k, " "), PartError); });
test("in the next round a part is found by its number, else by its words; the rest is new or gone", () => {
  const next = SPEC.replace("It waits longer each time.", "It waits longer each time, 50 seconds together.").replace("- Q: Which bank? → A: All of them\n", "").replace("- [x] T002 Wait", "- [x] T002 Wait\n- [ ] T003 Show it on the page");
  const all = compare(partsOf(SPEC), partsOf(next)), of = (c: string) => all.filter((p) => p.change === c).map((p) => (p.now ?? p.before)!.key); assert.deepEqual([of("changed"), of("added"), of("gone")], [["FR-002"], ["T003"], ["Q:which-bank"]]); assert.equal(all.findIndex((p) => p.change === "gone"), 8);
  const a = "- **FR-001**: The first one says this here\n- **FR-002**: Another thing is wanted there\n", b = "- **FR-001**: Something wholly new stands before\n- **FR-002**: The first one says this here\n- **FR-003**: Another thing is wanted there\n";
  assert.deepEqual(compare(partsOf(a), partsOf(b)).map((p) => [p.change, p.before?.id, p.now?.id]), [["added", undefined, "FR-001"], ["changed", "FR-001", "FR-002"], ["changed", "FR-002", "FR-003"]]);
  assert.ok(alike("one two three four five", "one two three four six") >= 0.8); assert.equal(alike("a", ""), 0);
});
test("the difference is shown by word, and both sides can be read from it", () => {
  const a = "It waits 10, 20 and 40 seconds before the tries.", b = "It waits 5, 15 and 30 seconds before the tries.", d = pieces(a, b); assert.equal(d.filter((p) => p.kind !== "added").map((p) => p.text).join(""), a); assert.equal(d.filter((p) => p.kind !== "gone").map((p) => p.text).join(""), b); assert.equal(d[0]!.text, "It waits "); assert.deepEqual(pieces("x", "x"), [{ kind: "same", text: "x" }]); assert.deepEqual(pieces("", ""), []);
  const long = "w ".repeat(5000); assert.deepEqual(pieces(long, `${long}x`).map((p) => p.kind), ["gone", "added"]);
});
test("a changed word of a person is named, also when its part is gone; a new number alone is no change", () => { const own = [{ key: "FR-001", text: "Mine." }, { key: "FR-002", text: "Also mine." }, { key: "FR-003", text: "Gone." }]; assert.deepEqual(changedWords(own, partsOf("- **FR-001**: Mine.\n- **FR-002**: Also mine!\n")), [{ key: "FR-002", was: "Also mine.", now: "Also mine!" }, { key: "FR-003", was: "Gone.", now: null }]); assert.deepEqual(changedWords([own[0]!], partsOf("- **FR-009**: Mine.\n")), []); });
test("every document of this repository's own features is read whole: no line is lost, no key stands twice, and each part can be written back unchanged", () => {
  const specs = fileURLToPath(new URL("../../../../../specs/", import.meta.url)); let n = 0;
  for (const d of readdirSync(specs)) for (const f of ["spec.md", "plan.md", "tasks.md", "research.md"]) { const p = join(specs, d, f); if (!existsSync(p)) continue; const t = readFileSync(p, "utf8"), all = partsOf(t), lines = linesOf(t); n++; assert.equal(new Set(all.map((x) => x.key)).size, all.length, p); let at = 0; for (const x of all) { assert.ok(lines.slice(at, x.from).every((l) => l.trim() === ""), `${p}:${at + 1} belongs to no part`); assert.ok(x.end > x.from); at = x.end; if (n < 40 && x.kind !== "question" && x.text !== "" && !/^\s|^ {2,}/m.test(x.text)) assert.deepEqual(partsOf(withWords(t, x.key, x.text)).map((y) => y.text), all.map((y) => y.text), `${p} ${x.key}`); } assert.ok(lines.slice(at).every((l) => l.trim() === ""), p); }
  assert.ok(n > 100);
});
test("a hostile text is read in little time", () => { const t0 = performance.now(); for (const s of ["- Q: " + " ->".repeat(60_000), "#".repeat(200_000), "- **".repeat(60_000), "`".repeat(200_000), "<!--".repeat(50_000), ("# a" + " #".repeat(60_000)), "# " + "*(".repeat(60_000), "- **FR-001**: " + " ".repeat(200_000) + "x"]) partsOf(s); partsOf("- **FR-001**: a\n".repeat(20_000)); assert.ok(performance.now() - t0 < 2000, `${performance.now() - t0} ms`); });
test("a document in which every point is another one does not hold KILN up", () => {
  const all = (c: string) => partsOf(Array.from({ length: 1500 }, (_, i) => `- **FR-${i + 1}**: ${Array.from({ length: 60 }, (_, k) => `${c}${(i * 60 + k) % 99991}`).join(" ")}`).join("\n")), a = all("a"), b = all("b"), t0 = performance.now(), r = compare(a, b); assert.equal(r.length, 1500); assert.ok(performance.now() - t0 < 3000, `${performance.now() - t0} ms`);
});
