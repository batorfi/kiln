// r63 T021, T022 (FR-012 to FR-016, SC-004, design 5): the document of a gate read, answered and decided in the terminal, over three rounds with twelve comments and a restart while they are written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import type { GateAnswersDocData } from "#durable/gate/answers.ts";
import { withReader } from "#durable/record/tools.ts";
import { documentOf } from "../src/document-view.ts";
import { paper, readText } from "../src/gate-paper-commands.ts";
import { GOOD, openPlayed, turnsIn, type Writes } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";

const ME = "human@anna", G = (n: number): string => `gate:retry:1-concept:${n}`, EXTRA = Array.from({ length: 12 }, (_, i) => `- **FR-${String(i + 1).padStart(3, "0")}**: The shop does thing number ${i + 1} for the customer.`);
const FIRST = `${GOOD["concept.md"]}\n## Points\n\n${EXTRA.join("\n")}\n\n## Open questions\n\n- Q: Cards only? → suggested: Yes | Invoices too\n`, SECOND = FIRST.replace("thing number 2 for", "thing number two, at once, for").replace("→ suggested: Yes | Invoices too", "→ A: Yes");
const writes: Writes = (role, n) => (role === "feature-researcher" ? { "known.md": "# Known\n\nShort.\n" } : role === "concept-writer" ? { "concept.md": n === 1 ? FIRST : SECOND } : { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" });
const turn = (role: string, n: number): object => (role !== "concept-writer" || n === 1 ? {} : { results: [Array.from({ length: 12 }, (_, i) => (n === 2 && i + 1 === 7 ? "" : `C${i + 1}: ${i % 2 ? "kept — no reason to" : "changed — done"}`)).join("\n")] });
interface X { dir: string; f: Factory; run(...a: string[]): Promise<{ code: number; text: string }>; again(): Promise<void> }
async function shop(go: (x: X) => Promise<void>, o: { writes: Writes; turn: typeof turn; admit?: object } = { writes, turn }): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63t-")), open = (): Promise<Factory> => openPlayed(dir, { writes: o.writes, turn: o.turn }), x = { dir, f: await open() } as X;
  x.run = (sub, ...a) => paper({ client: { drafts: x.f.drafts, brief: (g) => x.f.brief(g as never) as never, submit: (g, k, m) => x.f.gates.submit(g as never, k, m), lookAgain: (g, k, by) => x.f.lookAgain(g, k, by) }, store: join(dir, "s"), me: ME, ask: async (q) => (/^Approve/.test(q) ? "n" : "y") }, sub, a);
  x.again = async () => { await x.f.close(); x.f = await open(); await x.f.ready; };
  try { await x.f.ready; await withRows(x.f, [{ id: "retry", short: "Retry" }]); await openRoadmap(x.f); await approveRoadmap(x.f, "retry", o.admit); await x.f.walks.next("retry"); await go(x); } finally { await x.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const ok = (r: { code: number; text: string }): string => { assert.equal(r.code, 0, r.text); return r.text; }, no = (r: { code: number; text: string }, say: RegExp): void => { assert.notEqual(r.code, 0, r.text); assert.match(r.text, say); };

test("twelve comments in three rounds, with a restart in the middle of the writing: none is lost, each comes back with its answer, and a silent one is named", () => shop(async (x) => {
  const t = ok(await x.run("read")); for (const w of ["Concept, round 1: Is this worth building?", "Q1  Cards only?", "[a] Yes (suggested)  [b] Invoices too", "FR-002", "also here: known.md"]) assert.ok(t.includes(w), `${w}\n${t}`); assert.match(ok(await x.run("read", "fr-2")), /thing number 2/);
  for (let i = 1; i <= 6; i++) ok(await x.run("comment", `FR-${i}`, `Comment ${i}`)); await x.again(); for (let i = 7; i <= 12; i++) ok(await x.run("comment", `FR-${i}`, `Comment ${i}`)); assert.match(ok(await x.run("answer", "1", "A")), /^Kept\. 12 comments, 1 answer\. They are sent with your move\.$/);
  const own = join(x.dir, "own.md"); writeFileSync(own, "One order in 40 is lost.\n"); const problem = /^(\d+) +The problem$/m.exec(t)![1]!; assert.match(ok(await x.run("change", problem, "--with", own)), /1 changed part/); assert.equal(ok(await x.run("revise")), "Sent back to the writer with 12 comments, 1 changed part, 1 answer.");
  assert.equal((await x.f.walks.next("retry", G(1))).openGate?.gateId, G(2)); assert.match(turnsIn(x.dir).filter((r) => r.role === "concept-writer")[1]!.brief, /To answer: C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12\./);
  const c = ok(await x.run("read", "--changes")); for (const w of ["! 1 of 12 comments of the last round has no answer.", "you, round 1: Comment 7\n      writer: – no answer", "writer: Changed. done", "writer: Not changed. no reason to", "[-2-] {+two, at once,+}", "! The writer changed your own words at The problem"]) assert.ok(c.includes(w), `${w}\n${c}`); for (let i = 1; i <= 12; i++) assert.ok(c.includes(`Comment ${i}\n`), String(i));
  for (let i = 1; i <= 12; i++) ok(await x.run("comment", `FR-0${i}`, `Again ${i}`)); await x.again(); ok(await x.run("revise")); assert.equal((await x.f.walks.next("retry", G(2))).openGate?.gateId, G(3));
  const three = (await documentOf({ f: x.f, storeDir: join(x.dir, "s"), me: ME }, G(3)))!; assert.deepEqual(three.replies, { all: 12, changed: 6, kept: 6, silent: 0 }); assert.deepEqual(three.earlier.map((e) => [e.round, e.comments]), [[1, 12], [2, 12]]); assert.match(readText(three, { changes: true }), /Again 12/);
  const a = await withReader(join(x.dir, "s"), (r) => r.snapshot("kiln.gate-answers", G(1))) as GateAnswersDocData; assert.equal(a.comments!.length, 12, "the first round is still in the record"); assert.equal(ok(await x.run("approve", "--yes")), "Concept is approved."); assert.equal((await x.f.walks.next("retry", G(3))).openGate?.gateKey, "2-architecture");
}));
test("what cannot be is said, and nothing is decided", () => shop(async (x) => {
  no(await x.run("comment", "FR-99", "x"), /no part FR-99/); no(await x.run("comment", "FR-1", "two", "three"), /quotation marks/); no(await x.run("answer", "FR-1", "a"), /asks nothing/); no(await x.run("answer", "Q1", "c"), /no answer c/); no(await x.run("comment", "FR-1", "x", "--file", "other.md"), /this gate has known\.md, concept\.md/); no(await x.run("change", "FR-1"), /--with names/); no(await x.run("read", "--gate", "gate:none:1-concept:1"), /has no document/); no(await x.run("read", "--colour"), /not an option/);
  no(await x.run("revise"), /say what should change/); no(await x.run("reject"), /--target and --note/); no(await x.run("approve", "--yes"), /nothing was decided: 1 question is open/); ok(await x.run("comment", "FR-1", "x")); assert.match(ok(await x.run("comment", "FR-1", "")), /Nothing is written now/);
  ok(await x.run("answer", "Q1", "b")); const n = await x.run("approve"); assert.equal(n.code, 1); assert.match(n.text, /Nothing was decided/); assert.equal((await x.f.walks.next("retry")).openGate?.gateId, G(1)); assert.match(ok(await x.run("read")), /answered: Invoices too {2}\(not sent yet\)/);
}));
test("the command itself: a folder without a record, and an option that it does not know", () => {
  const main = join(import.meta.dirname, "../src/main.ts"), dir = mkdtempSync(join(tmpdir(), "k63u-")), kiln = (...a: string[]) => spawnSync(process.execPath, [main, "gate", ...a], { encoding: "utf8", timeout: 30_000 });
  try { const a = kiln("read", "--store", dir); assert.equal(a.status, 2); assert.match(a.stderr, /there is no record at/); const b = kiln("approve", "--stor", dir); assert.equal(b.status, 2); assert.match(b.stderr, /--stor is not an option[\s\S]*usage:/); } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("a file that the gate does not show, and that an approval would commit, is named", () => shop(async (x) => {
  const copy = join(x.dir, "copy/retry"); assert.doesNotMatch(ok(await x.run("read")), /does not show/); spawnSync("git", ["init", "-q"], { cwd: copy }); writeFileSync(join(copy, "specs/001-retry/extra \u001b[31m.sh"), "x"); writeFileSync(join(copy, "elsewhere.txt"), "x");
  const t = ok(await x.run("read")); assert.match(t, /Approving also commits 1 file that this gate does not show: specs\/001-retry\/extra/); assert.ok(!t.includes("elsewhere"));
}));
test("an objection is read with both sides, the judge looks again when asked, an approval over it needs a reason, and a drawing takes a comment at a place", () => shop(async (x) => {
  ok(await x.run("approve", "--yes")); const A = (await x.f.walks.next("retry", G(1))).openGate!.gateId; const t = ok(await x.run("read"));
  for (const w of ["! 1 objection of the architecture critic is open. An approval needs a reason for each: --accept \"O1: …\"", "O1   The page asks too often  (open)", "Architecture critic: Every 5 seconds.", "Architecture designer: I keep it. At most 12 people wait"]) assert.ok(t.includes(w), `${w}\n${t}`);
  no(await x.run("approve", "--yes"), /O1 is still open: The page asks too often\. An approval needs your reason/); no(await x.run("approve", "--accept", "because"), /names no objection/); no(await x.run("revise", "--accept", "O1: x"), /goes with approve/); no(await x.run("approve", "--yes", "--accept", "O1: fine", "--accept", "O7: x"), /O7 is not open/);
  assert.match(ok(await x.run("look-again")), /The architecture critic reads it again\./); for (let i = 0; i < 200 && !/It stays\. Still often/.test((await x.run("read")).text); i++) await new Promise((r) => setTimeout(r, 25)); assert.match(ok(await x.run("read")), /after the answer: It stays\. Still often/);
  assert.equal(ok(await x.run("approve", "--yes", "--accept", "O1: at most 12 wait")), "Architecture is approved."); const E = (await x.f.walks.next("retry", A)).openGate!; assert.equal(E.gateKey, "2a-experience");
  assert.match(ok(await x.run("read")), /You, who approved it all the same: at most 12 wait[\s\S]*S1 {3}Pay again {2}\(mockups\/pay-again\.html\)/); assert.match(ok(await x.run("read")), /The design critic has no objection\. Good\.\n {2}- Not blocking\. The button is small\./); no(await x.run("comment", "S1@120,5", "x"), /0 to 100/); no(await x.run("comment", "S2", "x"), /no part S2/); assert.match(ok(await x.run("comment", "s1@40,25", "Too small")), /^Kept\. 1 comment/); assert.match(ok(await x.run("read")), /you, not sent yet, at 40,25: Too small/); ok(await x.run("revise")); await x.f.walks.next("retry", E.gateId);
  assert.match(turnsIn(x.dir).filter((r) => r.role === "ux-designer").at(-1)!.brief, /40% from its left and 25% from its top/);
}, { admit: { require: ["2a-experience"] }, writes: (role, n) => (role === "concept-writer" ? { "concept.md": GOOD["concept.md"]! } : role === "ux-designer" ? { "experience.md": "# Experience\n\n## Screens\n\nOne.\n\n## States\n\nAll.\n", "mockups/pay-again.html": "<title>Pay again</title><p>Pay</p>" } : writes(role, n)),
  turn: (role, n) => (role === "architecture-critic" ? (n === 1 ? { verdict: "objection", note: "One.", findings: [{ text: "The page asks too often. Every 5 seconds.", basis: ["design"] }] } : { verdict: "objection", note: "It stays.", earlier: [{ n: 1, state: "stays", why: n > 2 ? "Still often" : "Hm" }] }) : role === "architecture-designer" ? { results: ["O1: I disagree, because at most 12 people wait"] } : /critic/.test(role) ? { verdict: "approve", note: "Good.", findings: [{ text: "Not blocking. The button is small.", basis: ["design"] }] } : {}) }));
