// r69 T007, T008: the course of a step on the disk: how it is written, read and forgotten, and that a judge's words wait.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CourseLine } from "#contracts/course.ts";
import { courseDays, setCourseDays } from "#server/insight/course-settings.ts";
import { ageOutCourses, courseOf, coursePath, makeCourses, type CourseAsked } from "#server/insight/course.ts";

const DAY = 86_400_000, step = { factory: "shop", feature: "retry", unit: 7 };
const home = (): { dir: string; read(o?: Partial<CourseAsked>): ReturnType<typeof courseOf>; file: string; [Symbol.dispose](): void } => { const dir = mkdtempSync(join(tmpdir(), "kiln-courses-")); return { dir, file: coursePath(dir, step.factory, step.feature, step.unit), read: (o = {}) => courseOf(dir, { ...step, judge: false, decided: false, ended: null, ...o }), [Symbol.dispose]: () => rmSync(dir, { recursive: true, force: true }) }; };
const reply = (n: number, text: string, more: object = {}): CourseLine => ({ k: "reply", n, ms: 5, think: "", text, tokens: 3, usd: 0, ...more }) as CourseLine;
const ask = (n: number): CourseLine => ({ k: "ask", n, most: 20, ms: 1000, tokens: null, model: "m" });

test("what was written is read in its order, for this account only", () => {
  using h = home(); const c = makeCourses(h.dir); c.note(step, ask(1)); c.note(step, { k: "text", n: 1, add: "half" }); assert.deepEqual(h.read().lines.map((l) => l.k), ["ask", "text"]);
  c.note(step, reply(1, "half and whole")); assert.deepEqual(h.read().lines.map((l) => l.k), ["ask", "reply"]); assert.equal(statSync(h.file).mode & 0o777, 0o600); assert.equal(statSync(join(h.file, "..")).mode & 0o777, 0o700);
});
test("reading goes on from where it was, and a wrong place begins anew", () => {
  using h = home(); const c = makeCourses(h.dir); c.note(step, ask(1)); const one = h.read(); c.note(step, reply(1, "ä€😀")); const two = h.read({ after: one.next }); assert.deepEqual(two.lines.map((l) => l.k), ["reply"]); assert.equal(h.read({ after: two.next }).lines.length, 0);
  for (const after of [3, 99_999_999, -1, 1.5]) assert.equal(h.read({ after }).lines.length, 2, String(after));
});
test("a reply that was broken off keeps its pieces beside the new one", () => {
  using h = home(); const c = makeCourses(h.dir); c.note(step, ask(1)); c.note(step, { k: "text", n: 1, add: "lost" }); const again = makeCourses(h.dir); again.note(step, ask(1)); again.note(step, { k: "text", n: 1, add: "new" }); again.note(step, reply(1, "new"));
  assert.deepEqual(h.read().lines.map((l) => l.k), ["ask", "text", "ask", "reply"]);
});
test("half a line, from a stop in the middle of it, costs that line alone", () => { using h = home(); makeCourses(h.dir).note(step, ask(1)); appendFileSync(h.file, '{"at":5,"k":"te'); assert.equal(h.read().lines.length, 1); makeCourses(h.dir).note(step, ask(2)); assert.deepEqual(h.read().lines.map((l) => (l as { n: number }).n), [1, 2]); });
test("a judge's words are held until it has decided, and the answer says so", () => {
  using h = home(); const c = makeCourses(h.dir); c.note(step, ask(1)); c.note(step, { k: "think", n: 1, add: "Marked", held: true }); assert.ok(!JSON.stringify(h.read({ judge: true })).includes("Marked"));
  c.note(step, { ...reply(1, "Marked"), think: "Marked", held: true } as never); const before = h.read({ judge: true }); assert.equal(before.held, true); assert.ok(!JSON.stringify(before).includes("Marked")); assert.equal(before.lines.length, 2);
  const stopped = h.read({ judge: true, ended: Date.now() }); assert.ok(!JSON.stringify(stopped).includes("Marked")); const after = h.read({ judge: true, decided: true, ended: Date.now() }); assert.equal(after.held, false); assert.ok(JSON.stringify(after).includes("Marked"));
});
test("a disk that takes nothing costs the lines, and the course says from when on", { skip: process.getuid?.() === 0 ? "as root every folder can be written" : false }, () => {
  using h = home(); let t = 100; const c = makeCourses(h.dir, { now: () => t }); c.note(step, ask(1)); chmodSync(h.file, 0o400); t = 200; c.note(step, reply(1, "lost")); t = 300; c.note(step, ask(2)); chmodSync(h.file, 0o600); t = 400; c.note(step, ask(3));
  assert.deepEqual(h.read().lines.map((l) => [l.k, l.at]), [["ask", 100], ["gap", 400], ["ask", 400]]); assert.equal((h.read().lines[1] as { from: number }).from, 200);
});
test("a very long course goes on without words", () => {
  using h = home(); const c = makeCourses(h.dir, { most: 2000 }); for (let n = 1; n < 40; n++) { c.note(step, ask(n)); c.note(step, { k: "text", n, add: "x".repeat(200) }); c.note(step, reply(n, "x".repeat(200))); }
  const { lines } = h.read(); assert.equal(lines.filter((l) => l.k === "gap").length, 1); assert.equal(lines.filter((l) => l.k === "ask").length, 39); assert.equal((lines.at(-1) as { text: string }).text, "");
});
test("a long course comes in parts, and nothing is missing between them", () => {
  using h = home(); const c = makeCourses(h.dir); for (let n = 1; n <= 30; n++) c.note(step, reply(n, "y".repeat(100_000))); const seen: number[] = []; let after = 0, parts = 0; for (;;) { const p = h.read({ after }); seen.push(...p.lines.map((l) => (l as { n: number }).n)); after = p.next; parts++; if (!p.more) break; } assert.ok(parts > 2); assert.deepEqual(seen, Array.from({ length: 30 }, (_, i) => i + 1));
});
test("it is kept for 14 days after the end, or as long as a person says, and hidden before anybody took it away", () => {
  using h = home(); const c = makeCourses(h.dir), ended = Date.now(); c.note(step, ask(1)); assert.equal(courseDays(h.dir, "shop"), 14); assert.equal(h.read({ ended }).until, ended + 14 * DAY); assert.equal(h.read({ ended, now: ended + 14 * DAY }).state, "gone");
  setCourseDays(h.dir, "shop", 2, "human@anna"); assert.equal(h.read({ ended, now: ended + 2 * DAY }).state, "gone"); assert.equal(courseDays(h.dir, "other"), 14); assert.match(readFileSync(join(h.dir, "events.jsonl"), "utf8"), /course\.kept-changed.*"from":14.*"to":2/s); for (const d of [-1, 91, 1.5]) assert.throws(() => setCourseDays(h.dir, "shop", d, "human@anna"));
  const old = new Date(ended - 3 * DAY); utimesSync(h.file, old, old); assert.equal(ageOutCourses(h.dir, "shop"), 1); assert.equal(existsSync(h.file), false); assert.equal(h.read().state, "none");
});
test("with 0 days nothing is left once the step has ended", () => { using h = home(); setCourseDays(h.dir, "shop", 0, "human@anna"); const c = makeCourses(h.dir); c.note(step, ask(1)); assert.equal(h.read().lines.length, 1); c.note(step, { k: "end", how: "done" }); assert.equal(existsSync(h.file), false); });
test("names that a disk could confuse, or that lead elsewhere, get files of their own", () => {
  using h = home(); const of = (feature: string): string => coursePath(h.dir, "shop", feature, 1); assert.notEqual(of("Retry"), of("retry")); for (const f of ["../../x", "/etc/x", ".", "..", "a/b", "keep.json/.."]) assert.ok(of(f).startsWith(join(h.dir, "courses", "shop", "x-")), f); assert.notEqual(coursePath(h.dir, "a.b", "f", 1), coursePath(h.dir, "a_b", "f", 1));
});
