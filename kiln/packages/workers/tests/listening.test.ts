// r69 T003, T004, T006: what is written down of a reply while it comes, and what never is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changedBetween, type CourseLine } from "#contracts/course.ts";
import { before, Discretion, listened, told, wordsOf } from "#workers/listening.ts";
import { LEFT_OUT, Sieve, sieved, sievedLines } from "#record/config/sieve.ts";
import { inPieces, replyOf } from "./support/pieces.ts";

// made up, and put together here, so that no scanner takes this file for a leak
const KEY = ["sk", "or", "v1", "0123456789abcdef0123456789abcdef"].join("-"), HUB = ["ghp", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"].join("_");
const cut = (t: string, n: number): string[] => t.match(new RegExp(`[\\s\\S]{1,${n}}`, "g")) ?? [];
const run = (t: string, n: number): string => { const s = new Sieve(); return cut(t, n).map((p) => s.add(p)).join("") + s.end(); };

test("a text without a key comes out as it went in, in pieces of any size", () => { const t = "One line.\n\n  indented, with `code: x`\nand a last one without an end"; for (const n of [1, 2, 3, 7, 40, 1000]) assert.equal(run(t, n), t); });
test("no part of a key comes out, wherever it is cut", () => {
  for (const key of [KEY, HUB]) for (const n of [1, 2, 5, 11, 64]) { const out = run(`before ${key} after\nnext line`, n); for (let i = 0; i + 8 <= key.length; i++) assert.ok(!out.includes(key.slice(i, i + 8)), `${n}: ${out}`); assert.ok(out.includes(LEFT_OUT)); assert.ok(out.endsWith("\nnext line")); }
});
test("a password behind its name does not come out either", () => { for (const n of [1, 4, 100]) assert.ok(!run("user: anna\npassword: hunter2\nend", n).includes("hunt")); });
test("a text without any space goes on after a while", () => { const s = new Sieve(), out = cut("x".repeat(3000), 50).map((p) => s.add(p)).join(""); assert.ok(out.length > 2000); assert.equal(out + s.end(), "x".repeat(3000)); });
test("a private key does not come out, in pieces of any size, nor a part of it in changed lines", () => {
  const body = [..."abcdef"].map((c, i) => (`${c}Q7+/z${i}`.repeat(12)).slice(0, 64)), pem = ["-----BEGIN RSA PRIVATE KEY-----", ...body, "Ab3=", "-----END RSA PRIVATE KEY-----"].join("\n"), text = `before it\n${pem}\nafter it, with words`;
  const out = sieved(text).text; assert.ok(!/Q7|Ab3|PRIVATE/.test(out)); assert.match(out, /^before it\n/); assert.match(out, /\nafter it, with words$/); for (const n of [1, 3, 17, 64, 500]) { const got = run(text, n); assert.ok(!/Q7|Ab3|KEY-/.test(got), String(n)); assert.equal(got.replace("-----BEGIN RSA PRIVATE ", ""), out, String(n)); }
  assert.deepEqual(sievedLines(["one", body[2]!, "two"]), ["one", LEFT_OUT, "two"]); // a change in the middle of a key
  const says = "It begins with -----BEGIN PRIVATE KEY----- as always.\nThen the words go on here."; assert.match(sieved(says).text, /Then the words go on here\.$/); assert.match(run(says, 5), /Then the words go on here\.$/);
});
test("a password that is given its value with a sign or in quotes does not come out, and a reference does", () => {
  for (const l of ["DB_PASSWORD=correcthorse", "export STRIPE_API_KEY=abcd1234efgh", 'const token = "a1b2c3d4e5f6";', '{ "client_secret": "a1b2c3d4e5" }']) { assert.equal(sieved(l).text, LEFT_OUT, l); for (const n of [1, 4]) assert.ok(!/horse|1234efgh|c3d4/.test(run(l, n)), l); }
  for (const l of ["const token = readToken(file);", "API_KEY=$KEY", 'key: "env:API_KEY"', "The token is asked for again.", "tokens = 32000", "b".repeat(64)]) assert.equal(sieved(l).text, l);
});
test("only the line with the key is taken out of a whole text", () => assert.deepEqual(sieved(`a\nkey ${KEY}\nb`), { text: `a\n${LEFT_OUT}\nb`, left: true }));

const hear = async (said: Parameters<typeof inPieces>[0], o: Parameters<typeof inPieces>[1] & { quiet?: boolean; workspace?: string } = {}): Promise<{ lines: CourseLine[]; reply: Awaited<ReturnType<typeof listened>> }> => { const lines: CourseLine[] = []; const reply = await listened(inPieces(said, o), { n: 3, note: (l) => lines.push(l), quiet: o.quiet === true, workspace: o.workspace ?? tmpdir() }); return { lines, reply }; };
const joined = (lines: CourseLine[], k: string): string => lines.filter((l) => l.k === k).map((l) => (l as { add: string }).add).join("");

test("thinking, words and a file come as they are written, and the reply is the library's own", async () => {
  const said = [{ think: "First I look." }, { text: "I write it now." }, { call: { id: "c1", name: "write-file", arguments: { path: "src/a.ts", content: "export const a = 1;\n" } } }], { lines, reply } = await hear(said);
  assert.equal(joined(lines, "think"), "First I look."); assert.equal(joined(lines, "text"), "I write it now."); assert.equal(joined(lines, "file"), "export const a = 1;\n"); assert.ok(lines.every((l) => (l as { n: number }).n === 3)); assert.deepEqual(reply.content, replyOf(said).content);
});
test("words are written while they come, at most twice a second", async () => {
  const at: number[] = [], began = Date.now(); await listened(inPieces([{ text: "word ".repeat(60) }], { size: 5, ms: 25 }), { n: 0, note: () => at.push(Date.now() - began), quiet: false, workspace: tmpdir() });
  assert.ok(at.length >= 2 && at.length <= 6, String(at)); assert.ok(at[0]! < 1000, String(at));
});
test("of a step that has read something restricted no word is written", async () => { const { lines, reply } = await hear([{ think: "secret thought" }, { text: "secret word" }, { call: { id: "c", name: "write-file", arguments: { path: "concept.md", content: "secret line" } } }], { quiet: true }); assert.ok(lines.length > 0 && lines.every((l) => l.k === "sign")); assert.ok(!JSON.stringify(lines).includes("secret")); assert.equal(wordsOf(reply).text, "secret word"); });
test("a fault in writing a line does not end the reply", async () => assert.equal(wordsOf(await listened(inPieces([{ text: "all is well" }]), { n: 0, note: () => { throw new Error("the disk is full"); }, quiet: false, workspace: tmpdir() })).text, "all is well"));
test("a reply that is broken off gives its result, and what came is written", async () => { const stop = new AbortController(); setTimeout(() => stop.abort(), 60); const { lines, reply } = await hear([{ text: "one two three ".repeat(50) }], { ms: 10, signal: stop.signal }); assert.equal(reply.stopReason, "aborted"); assert.ok(joined(lines, "text").startsWith("one two")); });

const scratch = (): { dir: string; put(p: string, t: string): void; end(): void } => { const dir = mkdtempSync(join(tmpdir(), "kiln-listening-")); return { dir, put: (p, t) => { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), t); }, end: () => rmSync(dir, { recursive: true, force: true }) }; };
const called = (name: string, args: Record<string, unknown>, result = "", isError = false, id = `${name}-${JSON.stringify(args)}`) => ({ id, name, arguments: args, result, isError });

test("a read, a search and a change are told with what matters", async () => {
  const s = scratch(); try {
    s.put("src/a.ts", "one\ntwo\nthree\n"); const d = new Discretion(s.dir);
    assert.deepEqual(await told(d, s.dir, called("read-file", { path: "src/a.ts" }, "one\ntwo\nthree\n"), null), { k: "read", path: "src/a.ts", lines: 3 }); assert.deepEqual(await told(d, s.dir, called("read-file", { path: "no.ts" }, "read-file failed", true), null), { k: "read", path: "no.ts", failed: true });
    assert.deepEqual(await told(d, s.dir, called("find-in-files", { text: "two" }, "src/a.ts:2: two\nsrc/b.ts:9: two"), null), { k: "search", words: "two", found: 2, files: ["src/a.ts", "src/b.ts"] }); assert.deepEqual(await told(d, s.dir, called("find-in-files", { text: "zz" }, "\"zz\" was not found"), null), { k: "search", words: "zz", found: 0 });
    const call = { name: "edit-file", arguments: { path: "src/a.ts", old: "two", new: "2" } }, was = await before(s.dir, call); s.put("src/a.ts", "one\n2\nthree\n");
    assert.deepEqual(await told(d, s.dir, { ...call, id: "e", result: "changed", isError: false }, was), { k: "change", path: "src/a.ts", more: 1, less: 1, lines: [{ is: null, text: "one" }, { is: "gone", text: "two" }, { is: "new", text: "2" }, { is: null, text: "three" }] });
    s.put("env", `A=1\nkey ${KEY}\n`); const x = await told(d, s.dir, called("write-file", { path: "env" }), ""); assert.ok(!JSON.stringify(x).includes(KEY)); assert.equal((x as { left?: true }).left, true);
  } finally { s.end(); }
});
test("a restricted page has neither name nor text, and closes the mouth of the step, also after a restart", async () => {
  const s = scratch(); try {
    const page = "---\nrestricted: true\n---\n# Salaries\nMarked sentence.\n"; s.put("wiki/index.md", "# Index\n"); s.put("wiki/pages/salaries.md", page); s.put("wiki/pages/open.md", "# Open\nAll may read it.\n");
    const d = new Discretion(s.dir); assert.deepEqual(await told(d, s.dir, called("read-file", { path: "wiki/pages/open.md" }, "# Open\nAll may read it.\n"), null), { k: "read", path: "wiki/pages/open.md", lines: 2 }); assert.equal(d.quiet, false);
    const read = called("read-file", { path: "wiki/pages/salaries.md" }, page); assert.deepEqual(await told(d, s.dir, read, null), { k: "read", restricted: true }); assert.equal(d.quiet, true);
    assert.deepEqual(await told(d, s.dir, called("find-in-files", { text: "Marked" }, "src/x.ts:1: Marked"), null), { k: "search", found: 1, restricted: true }); s.put("concept.md", "Marked sentence.\n"); assert.ok(!JSON.stringify(await told(d, s.dir, called("write-file", { path: "concept.md" }), "")).includes("Marked"));
    const again = new Discretion(s.dir); await again.look([read]); assert.equal(again.quiet, true);
    const found = new Discretion(s.dir); await found.look([called("find-in-files", { text: "Marked" }, "wiki/pages/salaries.md:5: Marked sentence.")]); assert.equal(found.quiet, true);
    const failed = new Discretion(s.dir); assert.deepEqual(await told(failed, s.dir, called("write-file", { path: "wiki/pages/salaries.md" }, "refused", true), ""), { k: "tool", name: "write-file", failed: true });
  } finally { s.end(); }
});
test("a page of a knowledge base is not shown while it is written", async () => { const s = scratch(); try { s.put("wiki/index.md", "# Index\n"); s.put("wiki/pages/a.md", "x"); const { lines } = await hear([{ call: { id: "c", name: "write-file", arguments: { path: "wiki/pages/a.md", content: "---\nrestricted: true\n---\nMarked." } } }], { workspace: s.dir }); assert.ok(lines.every((l) => l.k === "sign" && l.path === undefined)); assert.ok(!JSON.stringify(lines).includes("Marked")); } finally { s.end(); } });

test("changed lines: nothing, all new, all gone, far apart, and too many", () => {
  assert.deepEqual(changedBetween("a\nb\n", "a\nb\n").lines, []); assert.deepEqual(changedBetween("", "a\nb\n"), { lines: [{ is: "new", text: "a" }, { is: "new", text: "b" }], more: 2, less: 0, cut: false }); assert.equal(changedBetween("a\nb\n", "").less, 2);
  const many = Array.from({ length: 100 }, (_, i) => `line ${i}`), other = many.map((l, i) => (i === 10 || i === 80 ? `${l}!` : l)), x = changedBetween(many.join("\n"), other.join("\n")); assert.equal(x.more, 2); assert.equal(x.less, 2); assert.equal(x.lines.length, 16);
  const big = changedBetween("", Array.from({ length: 1000 }, (_, i) => String(i)).join("\n")); assert.equal(big.lines.length, 400); assert.equal(big.cut, true); assert.equal(big.more, 1000);
});
