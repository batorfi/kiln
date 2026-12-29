// r69 T017, T018, T029 (FR-012 to FR-017, FR-021, design w9): `kiln watch` in the terminal: what works now, what it did, a word to it, stopping it, and how long its text is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { coursePath } from "#server/insight/course.ts";
import { meantBy } from "../src/command-list.ts";
import type { Acts } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { soon, watchRoom } from "./support/watch-room.ts";

const ask = (n: number, most = 60) => ({ k: "ask" as const, n, most, ms: 120_000, tokens: 32_000, model: "played" });
/** The first worker does one of each, and then waits for `go`. */
const oneOfEach = (go: Promise<void>): Acts => async ({ role, n, note, word, signal }) => {
  if (role === "code-reviewer") { note(ask(1, 20)); note({ k: "read", path: "src/bank.ts", lines: 10 }); note({ k: "think", n: 1, add: "SECRET THOUGHT" }); note({ k: "reply", n: 1, ms: 900, think: "SECRET THOUGHT", text: "SECRET WORDS", tokens: 9, usd: 0 }); return; }
  if (role === "worker" && n === 2) { note(ask(1)); await new Promise((r) => setTimeout(r, 300)); }
  if (role !== "worker" || n !== 1) return;
  note(ask(1)); note({ k: "think", n: 1, add: "How is it kept?" }); note({ k: "reply", n: 1, ms: 5000, thought: 4000, think: "How is it kept?", text: "I look at the bank first.", tokens: 20, usd: 0.01 });
  note({ k: "read", path: "src/bank.ts", lines: 40 }); note({ k: "read", path: "src/pay.ts", lines: 12 }); note({ k: "read", restricted: true }); note({ k: "search", words: "retry", found: 3, files: ["src/other.ts"] });
  note({ k: "change", path: "src/pay.ts", lines: [{ is: "gone", text: "old line" }, { is: "new", text: "new \u001b[31mline" }], more: 1, less: 1 }); note(ask(2)); note({ k: "text", n: 2, add: "Now the test " }); await Promise.race([go, new Promise((r) => signal.addEventListener("abort", r, { once: true }))]); if (signal.aborted) throw new Error("aborted"); await word(3);
};
const gate = (): { p: Promise<void>; go: () => void } => { let go!: () => void; const p = new Promise<void>((r) => (go = r)); return { p, go }; };

test("what works now, once, by the clock, and a word that is read; then the same step when it is over, by its own time, one kind of line, and every word", async () => {
  const g = gate(); let unit = 0; await watchRoom({ acts: oneOfEach(g.p) }, async (w) => {
    const all = await w.watch(["--step", String(unit)]); assert.equal(all.code, 0, all.err); assert.match(all.out, /^ {3}0:0\d {2}given {5}/m); assert.match(all.out, /says {6}I look at the bank first\./); assert.match(all.out, /ran {7}npm test {3}failed, exit 1/); assert.match(all.out, /1 test failed: it tries again/); assert.match(all.out, /finished {2}\d+ repl(y|ies), \$0\.00/); assert.match(all.out, /Its text is kept until \d+ \w+\. --all shows every word\./); assert.match(all.out, /anna {6}use the bank's own {3}read before reply 3/);
    const read = await w.watch(["--step", String(unit), "--lines", "read"]); assert.match(read.out, /searched {2}“retry” {3}3 places/); assert.doesNotMatch(read.out, /changed|npm test|says/); assert.doesNotMatch((await w.watch(["--step", String(unit), "--lines", "ran"])).out, /searched|src\/bank/);
    const every = (await w.watch(["--step", String(unit), "--all"])).out; assert.match(every, /The model's own account, not checked:\n +How is it kept\?/); assert.match(every, /- old line\n +\+ new/); assert.equal(every.includes("\u001b"), false, "nothing in it reaches the terminal as a command");
    const j = JSON.parse((await w.watch(["--step", String(unit), "--json"])).out); assert.equal(j.role, "worker"); assert.deepEqual(j.numbers.notOpened, ["src/other.ts"]); assert.equal((await w.watch([])).code, 1); assert.match((await w.watch([])).err, /No step works/); assert.equal((await w.watch(["--step", "9999"])).code, 1);
    const judge = await w.step(/^(judge|review):6-review/, "done"); assert.match((await w.watch(["--step", String(judge), "--all"])).out, /SECRET WORDS[\s\S]*decided {3}it approves/, "after its decision everybody may read them");
  }, async (w) => {
    unit = await w.step(/T001$/); await soon(async () => (await w.watch(["--once"])).out.includes("changed")); const r = await w.watch(["--once"]); assert.equal(r.code, 0);
    assert.match(r.out, /^Retry a payment: Task 1 of 3: A test that it tries again, in tests\/retry\.test\.ts {5}worker · played {3}\(step \d+\)\n {2}\d\d:\d\d {2}given/); assert.match(r.out, /read {6}src\/bank\.ts, src\/pay\.ts, a restricted page\n/); assert.match(r.out, /thought {3}for 0:04 {3}--all shows/); assert.match(r.out, /changed {3}src\/pay\.ts {3}\+1 -1/); assert.match(r.out, /● says {6}Now the test {3}for 0:0\d\nreplies 2 of 60 · money \$0\.00 of \$5\.00\n$/);
    assert.equal((await w.watch(["say", "use the bank's own"])).out, "It waits for the next reply of the worker.\n"); g.go();
  });
});
test("a terminal follows it: what comes is added once, the last lines are written anew, and it goes on with the next step until the person leaves", async () => {
  const g = gate(), end = new AbortController(); let out = ""; await watchRoom({ acts: oneOfEach(g.p) }, async () => {}, async (w) => {
    await w.step(/T001$/); const run = w.watch([], { out: { isTTY: true, write: (t) => { out += t; } }, every: 40, signal: end.signal }); await soon(() => out.includes("● says")); assert.match(out, /Ctrl-C leaves, the step goes on\n/); g.go(); await soon(() => /T002|\(step \d+\)[\s\S]*\(step \d+\)/.test(out)); end.abort(); assert.equal((await run).code, 0);
    const still = out.split("\u001b[J").map((x) => x.split("\n")).flat(); assert.equal(still.filter((l) => /changed {3}src\/pay\.ts/.test(l)).length, 1); assert.match(out, /finished/);
  });
});
test("a judge: that it judges, and no word of it; it cannot be told anything, and it can be stopped after one question", async () => {
  await watchRoom({ acts: oneOfEach(Promise.resolve()), hangs: (r, n) => r === "code-reviewer" && n === 1 }, async (w) => { const unit = await w.step(/6-review/, "ended"), r = await w.watch(["--step", String(unit), "--all"]); assert.match(r.out, /stopped {3}by anna\./); assert.doesNotMatch(r.out, /SECRET/); assert.doesNotMatch((await w.watch(["--step", String(unit), "--json"])).out, /SECRET/); }, async (w) => {
    const unit = await w.step(/^(judge|review):6-review/); await soon(async () => (await w.watch(["--once"])).out.includes("● judges")); const r = await w.watch(["--once", "--all"]); assert.match(r.out, /read {6}src\/bank\.ts/); assert.match(r.out, /its words come once it has decided/); assert.doesNotMatch(r.out, /SECRET/);
    const no = await w.watch(["say", "be kind"]); assert.equal(no.code, 1); assert.equal(no.out, ""); const asked: string[] = [], stop = await w.watch(["stop"]); assert.equal(stop.code, 1); assert.match(stop.out, /Stop the code reviewer\?\nIt has decided nothing\.[\s\S]*Nothing was done\. To agree: --yes/);
    assert.equal((await w.watch(["stop", "--step", String(unit)], { asker: { ask: async (q) => { asked.push(q); return "n"; } } })).code, 1); assert.match(asked[0]!, /\[y\/N\] $/); const yes = await w.watch(["stop", "--yes"]); assert.equal(yes.code, 0, yes.err); assert.match(yes.out, /The code reviewer is stopped\. Say how it goes on: kiln now/);
  });
});
test("how long the text is kept: shorter is asked when text goes, and what is gone is said", async () => {
  await watchRoom({ acts: oneOfEach(Promise.resolve()) }, async (w) => {
    const unit = await w.step(/T001$/, "done"), file = coursePath(w.hostDir, "default", "retry", unit); assert.equal(existsSync(file), true); assert.match((await w.watch(["keep"])).out, /for 14 days after their end\. Now: \d+ steps, \d+ KB\. It lies on this machine only\./); assert.equal((await w.watch(["keep", "30"])).code, 0); assert.equal((await w.watch(["keep", "91"])).code, 1); assert.equal((await w.watch(["keep", "x"])).code, 2);
    const r = await w.watch(["keep", "0"]); assert.equal(r.code, 1); assert.match(r.out, /only while the step runs\?\nThe text of \d+ steps of 1 feature is deleted now\. It cannot be brought back\./); assert.equal(existsSync(file), true); const yes = await w.watch(["keep", "0", "--yes"]); assert.equal(yes.code, 0, yes.err); assert.equal(existsSync(file), false, "it goes at once"); assert.match((await w.watch(["--step", String(unit)])).out, /were kept until[\s\S]*kiln feature trace retry --step/);
  });
});
test("wrong words are said with how it is written; and what Claude Code may do with it", async () => {
  await watchRoom({}, async (w) => { for (const a of [["else"], ["--lines", "all"], ["say"], ["say", " "], ["stop", "--all"], ["--step", "x"], ["keep", "1", "2"], ["--yes"]]) { const r = await w.watch(a); assert.equal(r.code, 2, a.join(" ")); assert.match(r.err, /usage: kiln watch/); } });
  assert.deepEqual(["watch", "watch --step 3 --lines ran --all --once", "watch say hello", "watch stop", "watch keep 3", "watch keep"].map((l) => meantBy(l.split(" ")).kind), ["reads", "reads", "person", "person", "person", "reads"]);
});
