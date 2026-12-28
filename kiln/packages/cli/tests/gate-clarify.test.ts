// r65 T019, T020 (design c5): the questions of a clarification in the terminal, for a person and for a script.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { clarifyArgs, clarifyGate } from "../src/gate-clarify-command.ts";
import { paper } from "../src/gate-paper-commands.ts";
import { openPlayed, whole } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { walkTo } from "../../durable/tests/walk/support.ts";

const ME = "human@anna", SPEC = "# Specification: Retry\n\nA payment is tried again.\n\n## User Scenarios\n\nSomebody pays.\n\n### Edge Cases\n\n- The card is gone.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: The page says so.\n\n## Success Criteria\n\n- **SC-001**: 9 of 10 payments go through.\n";
const q = (name: string, suggested = 1) => ({ name, asks: `What is ${name}?`, why: "Two people would build two things.", options: ["3 minutes", "90 seconds"], suggested, because: "people wait that long" }), says = (questions: object[], changes?: object[]): string => JSON.stringify({ ...(changes ? { changes } : {}), questions });
interface X { f: Factory; heard: string[]; file(): string; run(a: string[], answers?: string[] | null): Promise<{ code: number; text: string }>; paper(...a: string[]): Promise<{ code: number; text: string }> }
async function shop(replies: string[], run: (x: X) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k65t-")), base = whole(dir), left = [...replies], heard: string[] = [], store = join(dir, "s");
  const f = await openPlayed(dir, { ...base, writes: (role, n) => (role === "spec-writer" ? { "spec.md": SPEC } : base.writes(role, n)), turn: (async (role: string, n: number) => { if (role !== "spec-clarifier") return base.turn(role, n); const r = left.shift(); if (r === undefined) throw new Error("nobody answers"); return { results: [r] }; }) as never, clarifier: async () => ({ model: "asker", roleVersion: 1, where: "remote", same: false }) as never });
  const x: X = { f, heard, file: () => readFileSync(join(dir, "copy/retry/specs/001-retry/spec.md"), "utf8"), run: (a, answers = null) => { const rest = answers && [...answers]; return clarifyGate({ client: { clarify: f.clarify, drafts: f.drafts }, store, me: ME, pause: 10, say: (t) => { heard.push(t); }, ask: rest && (async (t) => { heard.push(t); return rest.shift() ?? null; }) }, a); },
    paper: (sub, ...a) => paper({ client: { drafts: f.drafts, brief: (g) => f.brief(g as never) as never, submit: (g, k, m) => f.gates.submit(g as never, k, m), lookAgain: (g, k, by) => f.lookAgain(g, k, by), clarify: f.clarify }, store, me: ME, ask: null }, sub!, a) };
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "3-spec"); await run(x); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const has = (t: string, ...w: string[]): void => { for (const y of w) assert.ok(t.includes(y), `${y}\n${t}`); };

test("a person is told who asks, answers with a letter and with own words, takes a proposal and stops; then takes an answer back and approves", () => shop([says([q("the time"), q("the message"), q("the log")]), says([q("the message"), q("the log")], [{ part: "FR-001", text: "It tries 3 times within 90 seconds." }]), says([q("the log")], [{ part: "FR-002", text: "The page and an e-mail say so." }])], async (x) => {
  has((await x.paper("read")).text, "kiln gate clarify looks for what is unclear"); assert.equal((await x.paper("comment", "FR-1", "Always?")).code, 0);
  const none = await x.run([], ["n"]); assert.deepEqual([none.code, none.text], [1, "Nothing was begun."]); assert.equal(x.file(), SPEC);
  await x.f.drafts.save("gate:retry:3-spec:1", ME, { kind: "words", file: "spec.md", part: "FR-002", text: "The page says so at once." });
  const r = await x.run([], ["y", "", "z", "a", "An e-mail", "y", "stop"]), all = x.heard.join("\n"); assert.equal(r.code, 0, r.text);
  has(all, "Asks: asker, elsewhere. The writer was another model.", "are left for this feature. Begin? [y/N]", "Question 1 of at most 5\nWhat is the time?\nWhy it matters: Two people would build two things.\n  [a] 90 seconds (suggested)\n      because people wait that long\n  [b] 3 minutes", "Written into spec.md:\n  FR-001  It tries 3", "within 90 seconds.", "Your comment on FR-001 is still there.", "FR-002 is in your words, so KILN left it alone. Proposed:", "Take it for FR-002? [y/n]", "Question 3 of at most 5"); assert.ok(x.heard.filter((t) => /Question 1/.test(t)).length >= 2, "an empty line asks again");
  assert.equal(r.text, "2 answers are in the document.\nClear now: the time, the message\nNot asked any more: the log"); has((await x.paper("read")).text, "Clarified: What is the time?\n      90 seconds", "you, not sent yet (the text has changed since): Always?", "your words, not sent yet: The page and an e-mail say so.");
  const u = await x.run(["--undo", "1"]); assert.equal(u.code, 0, u.text); has(u.text, "FR-001 is as it was before answer 1."); assert.match(x.file(), /It tries 3 times\.\n/); const again = await x.run(["--undo", "1"]); assert.equal(again.code, 1); has(again.text, "taken back already");
  const a = await x.paper("approve", "--yes"); assert.equal(a.code, 0, a.text); await x.f.walks.next("retry", "gate:retry:3-spec:1"); assert.match(x.file(), /The page and an e-mail say so\./);
}));
test("a script does one step at a time and gets data; without --yes nothing begins, and what is wrong is said with its own exit code", () => shop([says([q("the time"), q("the log")]), says([q("the log")], []), says([])], async (x) => {
  const no = await x.run([]); assert.equal(no.code, 2); has(no.text, "nothing was begun. --yes begins", "usage:"); assert.equal((await x.f.clarify.of("gate:retry:3-spec:1"))!.now, null); for (const [a, say] of [[["--answer", "a"], "No question is open"], [["--stop"], "No clarification is running"], [["--take", "FR-9"], "no proposal waits for FR-9"], [["--undo", "3"], "There is no such answer"], [["--gate", "gate:retry:1-concept:1"], "only a specification"]] as const) { const r = await x.run([...a]); assert.equal(r.code, 1, r.text); has(r.text.toLowerCase(), say.toLowerCase()); }
  for (const a of [["word"], ["--colour"], ["--answer"], ["--stop", "--again"], ["--undo", "x"]]) assert.equal((await x.run(a)).code, 2, a.join(" ")); assert.throws(() => clarifyArgs(["--stop", "--suggested"]), /one step at a time/);
  const s = JSON.parse((await x.run(["--yes", "--json"])).text); assert.deepEqual([s.gateId, s.now.state, s.now.question.asks, s.most], ["gate:retry:3-spec:1", "asking", "What is the time?", 5]); assert.deepEqual(x.heard, []); has((await x.run([])).text, "Question 1 of at most 5"); // goes on where it stood
  const t = await x.run(["--answer", "b"]); assert.equal(t.code, 0, t.text); has(t.text, "It stands in spec.md under Clarifications only", "Question 2 of at most 5"); assert.match(x.file(), /→ A: 3 minutes/); has((await x.run(["--stop"])).text, "1 answer is in the document.", "Not asked any more: the log");
  has((await x.run(["--yes"])).text, "1 answer is in the document."); const f = await x.run(["--yes"]); assert.equal(f.code, 1); has(f.text, "asker did not answer", "--again tries it again"); const z = await x.run(["--stop"]); assert.equal(z.code, 0, z.text); assert.equal((await x.run(["--yes"])).code, 1, "three times in one round");
}));
