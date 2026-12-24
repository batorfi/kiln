// r35 T012 (FR-007 to FR-009, research.md R4): what a command gets, what ends it, and what KILN can say afterwards. Real shells, in temporary folders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { endGroup, environmentFor, inPlain, processesIn, runInSpike, runShell, type SpikeRun } from "#bench/spike/command.ts";
import { withLab, type Lab } from "./support/spike.ts";
import { until, wait } from "./support/factory.ts";

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function inSpike(l: Lab, command: string, o: { ms?: number; signal?: AbortSignal; from?: NodeJS.ProcessEnv; variables?: string[]; onStart?(p: number): void } = {}): Promise<SpikeRun> {
  const s = await l.begin();
  return runInSpike(command, { folder: s.folder, repo: l.repo, branch: s.branch, ms: 20_000, ...o });
}

test("a command runs in the spike's folder with a shell, and its time, exit code and both outputs are kept", () => withLab(async (l) => {
  const r = await inSpike(l, "echo one && cat a.txt && echo bad >&2; exit 3");
  assert.deepEqual([r.exit, r.ended, r.cut], [3, null, false]); assert.match(r.output, /one\none\n/); assert.match(r.output, /bad/); assert.ok(r.ms > 0 && r.ms < 20_000);
  assert.deepEqual([r.moved, r.left], [[], []]);
}));
test("it gets a short list of variables and a temporary folder that goes; KILN's keys are not among them, and a named one is", () => withLab(async (l) => {
  const from = { PATH: process.env.PATH, HOME: "/h", ANTHROPIC_API_KEY: "no-1", OPENROUTER_API_KEY: "no-2", PARALLEL_API_KEY: "no-3", KILN_X: "no-4", WANTED: "yes" };
  const r = await inSpike(l, "env; touch $TMPDIR/x", { from, variables: ["WANTED"] });
  assert.doesNotMatch(r.output, /no-\d/); assert.match(r.output, /^WANTED=yes$/m); assert.match(r.output, /^HOME=\/h$/m);
  const temporary = /^TMPDIR=(.*)$/m.exec(r.output)![1]!; assert.equal((await runShell(`ls ${temporary}`, { cwd: "/", env: { PATH: process.env.PATH! } })).exit === 0, false);
  assert.deepEqual(Object.keys(environmentFor([], from, "/t")).sort(), ["CI", "HOME", "PATH", "TMPDIR"]);
}));
test("over its time it ends, with the children and grandchildren it started", () => withLab(async (l) => {
  const r = await inSpike(l, "(sleep 60 & echo child $!; sh -c 'sleep 61 & echo grand $!; wait') ", { ms: 700 });
  assert.deepEqual([r.ended, r.exit], ["time", null]);
  const pids = [...r.output.matchAll(/(?:child|grand) (\d+)/g)].map((m) => Number(m[1])); assert.equal(pids.length, 2);
  await until("both are gone", () => !pids.some(alive)); assert.deepEqual(r.left, []);
}));
test("stopped by the person it ends the same way, and something left in the background does not outlive a command that ended well", () => withLab(async (l) => {
  const stop = new AbortController(); setTimeout(() => stop.abort(), 300);
  assert.equal((await inSpike(l, "sleep 60", { signal: stop.signal })).ended, "stopped");
  const r = await inSpike(l, "sleep 60 & echo $!"); assert.equal(r.exit, 0); assert.ok(r.ms < 5000);
  await until("it is gone", () => !alive(Number(r.output)));
}));
test("a process with a session of its own survives: it is not waited for, and it is named", () => withLab(async (l) => {
  const at = performance.now(), r = await inSpike(l, `${JSON.stringify(process.execPath)} -e 'const c=require("node:child_process").spawn("sleep",["60"],{detached:true,stdio:"inherit"});console.log(c.pid);c.unref()'`);
  const pid = Number(r.output);
  try { assert.equal(r.exit, 0); assert.ok(performance.now() - at < 15_000); assert.deepEqual(r.left, [{ pid, name: "sleep" }]); } finally { process.kill(pid, "SIGKILL"); }
}));
test("a long output keeps its beginning and its end, and says what is missing", async () => {
  const r = await runShell("i=0; while [ $i -lt 4000 ]; do echo line $i; i=$((i+1)); done", { cwd: "/", env: { PATH: process.env.PATH! }, most: 4000 });
  assert.equal(r.cut, true); assert.ok(r.output.length < 4200); assert.match(r.output, /^line 0\n/); assert.match(r.output, /line 3999\n$/); assert.match(r.output, /\d+ bytes were left out here/);
});
test("a branch that moved, came or went while it ran is reported with where it stood; the spike's own is not", () => withLab(async (l) => {
  const before = l.git(l.repo, "rev-parse", "main"); l.git(l.repo, "branch", "old");
  const r = await inSpike(l, "git -c user.name=x -c user.email=x@x commit -q --allow-empty -m x && git update-ref refs/heads/main HEAD && git branch -q new && git branch -q -D old");
  assert.equal(r.exit, 0, r.output);
  assert.deepEqual(r.moved.map((m) => [m.ref, m.from, m.to === null]), [["refs/heads/main", before, false], ["refs/heads/new", null, false], ["refs/heads/old", before, true]]);
}));
test("after KILN was ended, what is left of a command is found by its group and ended; another group is left alone", () => withLab(async (l) => {
  const s = await l.begin(); let group = 0;
  const running = runShell("sleep 60", { cwd: s.folder, env: { PATH: process.env.PATH! }, onStart: (p) => { group = p; } });
  await until("it runs", async () => group > 0 && (await processesIn(s.folder)).length > 0);
  assert.equal(await endGroup(s.folder, group + 1), false); await wait(50); assert.ok(alive(group));
  assert.equal(await endGroup(s.folder, group), true); await running;
  assert.equal(await endGroup(join(l.root, "nothing"), group), false);
}));
test("characters that do not print or that turn the reading order are shown as their codes", () => {
  assert.deepEqual(inPlain("npm test && node 'é ü'\nls"), { text: "npm test && node 'é ü'\nls", hidden: 0 });
  for (const [c, code] of [["\u200b", "200B"], ["\u202e", "202E"], ["\u0007", "0007"], ["\u00a0", "00A0"], ["\r", "000D"], ["\u001b", "001B"], ["\u3164", "3164"], ["\ufe0f", "FE0F"], ["\u2028", "2028"], ["\t", "0009"], ["\u{e0061}", "E0061"]] as const) assert.deepEqual(inPlain(`a${c}b`), { text: `a<U+${code}>b`, hidden: 1 }, code);
});
