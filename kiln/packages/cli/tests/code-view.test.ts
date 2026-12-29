// r63 T036 (FR-021, FR-042, FR-043): a feature that stands still is told once, in "Needs you" and in the records; and what changed in a file is read by its plain name, whatever it is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { featuresOf } from "#server/records.ts";
import { diffOf, isTest, runView, unproven } from "../src/code-view.ts";
import { begun, ME, next } from "../../durable/tests/walk/support-child/building.ts";

test("a feature that stands still needs a person, once, until it goes on or is ended", () => begun(async (f, dir) => {
  const v = await next(f), mine = async () => (await f.needs()).filter((i) => i.blocks === "retry"), line = async () => (await featuresOf(join(dir, "s"), ME)).find((l) => l.feature === "retry")!;
  const one = await mine(); assert.deepEqual(one.map((i) => i.about?.kind), ["halted"], "the failed step is not told a second time"); assert.match(one[0]!.headline, /^retry stands still at "T002/); const l = await line(); assert.deepEqual([l.outcome, l.ended], ["stopped", null]); assert.match(l.now, /^stands still at “T002/);
  await f.goOn("retry", "g", ME, v.stop!.n!, { kind: "end" }); for (let i = 0; i < 200 && (await line()).ended === null; i++) await new Promise((r) => setTimeout(r, 20)); assert.deepEqual((await mine()).filter((i) => i.about?.kind === "halted"), []); assert.match((await line()).now, /^was ended at “T002/); assert.equal(await f.stopOf("retry"), null);
}, { says: (_t, n) => (n > 2 ? { exit: 1, output: "no" } : undefined) }));
test("the lines of one file, for any name, and for what is no text", async () => {
  const d = mkdtempSync(join(tmpdir(), "k63d-")), g = (...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: d, encoding: "utf8" }).trim();
  try {
    g("init", "-q"); const odd = ":(top)a*.txt", lines = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`); writeFileSync(join(d, odd), `${lines.join("\n")}\n`); writeFileSync(join(d, "aa.txt"), "x\n"); writeFileSync(join(d, "--output=here"), "x\n"); writeFileSync(join(d, "b.bin"), Buffer.from([0, 1, 2])); g("add", "-A", "."); g("commit", "-qm", "a"); const from = g("rev-parse", "HEAD");
    lines[19] = "-- changed\u202e"; writeFileSync(join(d, odd), `${lines.join("\n")}\n`); writeFileSync(join(d, "aa.txt"), "y\n"); writeFileSync(join(d, "--output=here"), "y\n"); writeFileSync(join(d, "b.bin"), Buffer.from([0, 3])); g("add", "-A", "."); g("commit", "-qm", "b"); const head = g("rev-parse", "HEAD");
    const r = await diffOf(d, from, head, odd); assert.deepEqual(r.lines.map((l) => [l.kind, l.was, l.now]), [["skip", null, null], ["same", 17, 17], ["same", 18, 18], ["same", 19, 19], ["gone", 20, null], ["new", null, 20], ["same", 21, 21], ["same", 22, 22], ["same", 23, 23]]); assert.equal(r.lines[5]!.text, "-- changed<U+202E>", "a sign that turns the text around is shown as its code");
    assert.deepEqual((await diffOf(d, from, head, "--output=here")).lines.map((l) => l.text), ["x", "y"]); assert.equal((await diffOf(d, from, head, "b.bin")).binary, true);
    writeFileSync(join(d, "aa.txt"), `${"z".repeat(5_000_000)}\n${"n\n".repeat(400_000)}`); g("commit", "-qam", "c"); const began = Date.now(), big = await diffOf(d, head, g("rev-parse", "HEAD"), "aa.txt"); assert.ok(Date.now() - began < 3000, "a long file keeps nobody waiting"); assert.equal(big.lines.length, 1500); assert.equal(big.more, 398_502); assert.ok(big.lines[1]!.text.length < 2100);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test("a command's end in words, and what is a test", () => {
  const r = (o: object) => runView({ kind: "check", text: "t", commit: "c", exit: 1, ms: 100_000, output: "\x1b[31mred\x1b[0m\tx", cut: false, ...o } as never, ["t"]); assert.deepEqual([r({}).how, r({}).output, r({}).before], ["failed, with exit code 1, after 2 minutes", "red    x", true]); assert.match(r({ exit: null, ended: "time" }).how, /took too long/); assert.equal(r({ exit: 0 }).before, undefined);
  assert.deepEqual(["tests/a.ts", "src/a.test.ts", "a/test_b.py", "x_test.go", "PayTests.cs", "src/latest.ts", "contest/a.ts"].map(isTest), [true, true, true, true, true, false, false]);
});
test("a command that may not start its own server is told from one that is wrong, and nothing is called proven that failed", () => {
  const of = (output: string, o: object = {}) => runView({ kind: "check", text: "npm test", commit: "c", exit: 1, ms: 3000, output, cut: false, refused: true, ...o } as never, ["npm test"]), server = (s: string): boolean => of(s).server === true;
  for (const s of ["Error: listen EPERM: operation not permitted 127.0.0.1\n    at Server.setupListenHandle", "listen EPERM: operation not permitted 0.0.0.0:3000", "listen tcp 127.0.0.1:0: bind: operation not permitted", "    self.socket.bind(self.server_address)\nPermissionError: [Errno 1] Operation not permitted"]) assert.equal(server(s), true, s);
  for (const s of ["listen EPERM: operation not permitted /tmp/a.sock", "listen unix /tmp/a: bind: operation not permitted", "connect EPERM 93.184.216.34:443", "EPERM: operation not permitted, open '/etc/x'", "getaddrinfo ENOTFOUND example.org", "expected 3, got 4"]) assert.equal(server(s), false, s);
  assert.equal(of("listen EPERM 127.0.0.1", { refused: undefined }).server, undefined); assert.equal(of("listen EPERM 127.0.0.1", { exit: 0 }).server, undefined);
  const good = of("", { exit: 0, text: "make" }), red = of("x"), now = of("x", { text: "make" }), packages = of("", { exit: 0, kind: "packages" });
  assert.equal(unproven(null), null); assert.equal(unproven([]), null); assert.equal(unproven([good, red]), null); assert.match(unproven([packages, red])!, /“npm test” failed before the build began, and it still fails/); assert.equal(unproven([red, now]), "“npm test”, “make” fail.");
});
