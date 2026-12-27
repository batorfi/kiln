// After the paid walk of r63: a plan that is short to read, answers that reach whoever builds, tasks that open only the files in their own list, and boxes that show what is built. Git and the commands are real, and only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { moveHere } from "../../durable/tests/walk/support.ts";
import { documentOf } from "../src/document-view.ts";
import { git, put, type Shop, type Turn } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";

const skip = means() === null ? "commands cannot be shut in on this machine" : false, ME = "human@anna", DOCS = "specs/001-retry-a-payment", GATE = "gate:retry:4-plan:1";
const PLAN = "# Plan\n\nOne file.\n\n## Open questions\n\n- Q: How long does it wait? → suggested: 200 ms | 1 second\n";
const TASKS = "# Tasks: Retry\n\n- [ ] T001 Try a failed payment again\n  Files: `src/retry.mjs` (new; leave `src/pay.mjs` alone)\n  Serves: FR-001\n  Done when: the tests pass. Do not touch `src/pay.mjs`.\n- [ ] T002 Say it in the notes\n  Files: `notes.txt`\n  Serves: FR-001\n  Done when: the file names the 3 tries.\n";
async function at(turn: (t: Turn) => void, run: (b: Built & Shop) => Promise<void>, files: Record<string, string> = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k49p-"))), path = process.env.PATH; let b: (Built & Shop) | undefined;
  try { b = await toMerge(dir, { to: "4-plan", files, turn: (t) => { turn(t); return undefined; } }); await run(b); } finally { await b?.f.close(); process.env.PATH = path; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const works = (t: Turn): void => {
  if (t.role === "plan-writer") put(t.docs, { "plan.md": PLAN, "tasks.md": TASKS });
  if (t.role === "worker") put(t.at, { "src/pay.mjs": "export const pay = () => ({ ok: true, mine: true });\n", ...(t.brief.includes("the task T002") ? { "src/retry.mjs": readFileSync(join(t.at, "src/retry.mjs"), "utf8"), "notes.txt": "3 tries\n" } : {}) });
};

test("an answer that comes with the approval reaches each worker; a file that a task leaves alone stays as it was; each task ticks its box in its own commit", { skip, timeout: 90_000 }, () => at(works, async ({ f, copy, turns, walkOn }) => {
  const was = readFileSync(join(copy, "src/pay.mjs"), "utf8"), q = (await documentOf({ f, storeDir: join(copy, "../../s"), me: ME }, GATE))!.files.find((x) => x.name === "plan.md")!.rows.find((r) => r.kind === "question")!;
  const d = await f.drafts.save(GATE, ME, { kind: "answer", file: "plan.md", part: q.key, text: "1 second" }); assert.equal(d.status, "saved");
  const r = await moveHere(f, "retry", await f.walks.next("retry"), { kind: "approve", decidedBy: ME, answers: (d as { draft: { digest: string } }).draft.digest } as never, "a1"); assert.equal(r.outcome.status, "committed", JSON.stringify(r.outcome));
  await f.walks.next("retry", GATE); await walkOn();
  const mine = turns().filter((t) => t.role === "worker"); assert.equal(mine.length, 2); for (const t of mine) assert.match(t.brief, /Remarks with an approval[\s\S]*plan\.md, the question “How long does it wait\?” is answered: 1 second/); assert.match(mine[0]!.brief, /Write only these files: src\/retry\.mjs\./);
  assert.equal(readFileSync(join(copy, "src/pay.mjs"), "utf8"), was);
  const built = git(copy, "log", "--reverse", "--format=%H", "--grep=^KILN-Step: task:").split("\n"), of = (c: string): string[] => git(copy, "show", "--format=", "--name-only", c).split("\n").sort(), boxes = (c: string): string[] => git(copy, "show", `${c}:${DOCS}/tasks.md`).split("\n").filter((l) => l.startsWith("- [")).map((l) => l.slice(0, 10));
  assert.deepEqual(built.map(of), [[`${DOCS}/tasks.md`, "src/retry.mjs"].sort(), ["notes.txt", `${DOCS}/tasks.md`].sort()]); assert.deepEqual(built.map(boxes), [["- [x] T001", "- [ ] T002"], ["- [x] T001", "- [x] T002"]]);
  assert.deepEqual((await f.inspect()).outbox.filter((e) => e.type === "task.committed").map((e) => (e.data as { files: number }).files), [1, 1], "the list itself is not counted as built");
}));
test("a plan and a task that are too long go back before a person sees them, and the writer of the tasks is told to ask nothing", { skip, timeout: 60_000 }, () => at((t) => {
  if (t.role === "plan-writer") put(t.docs, { "plan.md": t.n === 1 ? `${PLAN}\n${"word ".repeat(700)}\n` : PLAN, "tasks.md": t.n === 3 ? TASKS.replace("the tests pass.", "word ".repeat(200)) : TASKS });
}, async ({ turns, f }) => {
  const mine = turns().filter((t) => t.role === "plan-writer").map((t) => t.brief); assert.equal(mine.length, 4); assert.match(mine[1]!, /plan\.md has 7\d\d words; write at most 600/); assert.match(mine[3]!, /T001 has 2\d\d words without its files and numbers; write at most 120/);
  assert.match(mine[0]!, /Ask at most three questions/); assert.doesNotMatch(mine[2]!, /Ask at most three questions/); assert.match(mine[2]!, /Ask no question in it: they stand in plan\.md[\s\S]*may change only the files and folders in the line `Files:`[\s\S]*its first line at most 80 letters/); assert.equal((await f.walks.next("retry")).openGate!.gateId, GATE);
}));
test("what is known goes back when it is too long, before the concept is written from it, and so do the concept and the design, before a person reads them", { skip, timeout: 60_000 }, () => at((t) => {
  if (t.role === "feature-researcher") put(t.docs, { "known.md": `# Known\n\n## In short\n\n${t.n === 1 ? "word ".repeat(450) : "Most failures are short."}\n` }); if (t.role === "concept-writer") put(t.docs, { "concept.md": `# Concept: Retry\n\n## In short\n\n${t.n === 1 ? "word ".repeat(650) : "Orders are lost."}\n\n## The problem\n\nA buyer has to pay again.\n\n## Premises\n\n- Most failures are short: not proven.\n\n## In scope and out of scope\n\nCards only.\n` }); if (t.role === "spec-writer") put(t.docs, { "spec.md": `# Feature Specification: Retry\n\n## In short\n\n${t.n === 1 ? "word ".repeat(1050) : "It tries 3 times."}\n\n## User Scenarios & Testing\n\nA buyer pays.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n\n## Success Criteria\n\n- **SC-001**: No order is lost.\n\n## Open questions\n\n- Q: How often? → A: 3 times\n` }); if (t.role === "architecture-designer") put(t.docs, { "design.md": `# Design\n\n## In short\n\n${t.n === 1 ? "word ".repeat(750) : "One part."}\n\n## Picture\n\n\`\`\`mermaid\n${"a --> b\n".repeat(400)}\`\`\`\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n` }); works(t);
}, async ({ turns }) => {
  const spec = turns().filter((t) => t.role === "spec-writer").map((t) => t.brief); assert.equal(spec.length, 2); assert.match(spec[0]!, /# The rules of the project[^#]*constitution\.md[\s\S]*spec\.md: at most 1000 words/); assert.match(spec[1]!, /spec\.md has 1\d\d\d words; write at most 1000/); assert.doesNotMatch(spec[1]!, /In short.*(missing|template)/);
  const all = turns().map((t) => t.role), mine = turns().filter((t) => t.role === "feature-researcher").map((t) => t.brief); assert.deepEqual(all.slice(0, 5), ["feature-researcher", "feature-researcher", "concept-writer", "concept-writer", "architecture-designer"]); const second = turns().filter((t) => t.role === "concept-writer")[1]!.brief; assert.match(second, /concept\.md has 6\d\d words; write at most 600/); const design = turns().filter((t) => t.role === "architecture-designer").map((t) => t.brief); assert.equal(design.length, 2, "the diagram is not counted"); assert.match(design[1]!, /design\.md has 7\d\d words; write at most 700/);
  assert.match(design[0]!, /# The rules of the project[^#]*\n- \.specify\/memory\/constitution\.md\n- \.specify\/memory\/design-system\/\n- \.specify\/memory\/experience-charter\.md\n/); for (const t of turns().filter((t) => !["architecture-designer", "spec-writer"].includes(t.role))) assert.doesNotMatch(t.brief, /# The rules of the project\n/, t.role);
  assert.match(mine[0]!, /known\.md: at most 400 words, unless the person asks for more/); assert.match(mine[1]!, /known\.md has 4\d\d words; write at most 400/);
}, { ".specify/memory/constitution.md": "# Constitution\n", ".specify/memory/experience-charter.md": "# Charter\n", ".specify/memory/design-system/tokens/a.json": "{}\n", ".specify/memory/design-system/b.md": "# B\n", ".specify/memory/other.md": "# Other\n" }));
