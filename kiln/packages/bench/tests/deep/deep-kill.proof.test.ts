// r67 T016, SC-004: the process is ended outright at every point of every step of a research, from its approval to a revision. After a restart it comes to the same page, and nothing is searched,
// read or paid for twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BENCH_KILL_POINTS } from "#bench/session-task.ts";
import { BenchStore } from "#bench/store.ts";
import { withSites } from "../support/site.ts";
import { sites } from "../support/deep.ts";

const CHILD = fileURLToPath(new URL("../support/deep-child.ts", import.meta.url));
interface End { steps: string[]; web: string[]; parts: string; spent: number; kills: number; findings: number }
/** Carries one research to its end. `point`: ended there each time it is reached for the nth time in a process. */
async function research(point: string, nth: number): Promise<End> {
  const root = mkdtempSync(join(tmpdir(), "k67kill-")), log = join(root, "replies");
  let out!: End;
  try {
    await withSites(sites(), async (web) => {
      const { port } = web.net.dial("x") as { port: number }; let kills = 0;
      const run = (p: string): Promise<string | number | null> => new Promise((done) => { let said = ""; const c = spawn(process.execPath, [CHILD, root, String(port), p, String(nth), log], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, stdio: ["ignore", "ignore", "pipe"] }); c.stderr.on("data", (d) => { said += d; }); c.on("exit", (code, signal) => { if (code) console.error(said.slice(0, 2_000)); done(signal ?? code); }); });
      for (let end = await run(point); end !== 0; end = await run(point)) { assert.equal(end, "SIGKILL"); assert.ok(++kills < 80, "it moves on after each restart"); }
      const store = new BenchStore(join(root, "home")), r = store.deep.all()[0]!;
      assert.equal(r.state, "review", r.says ?? "");
      out = { steps: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [], web: web.asked.filter((a) => a.path !== "/robots.txt").map((a) => `${a.host}${a.path}${a.body}`), parts: JSON.stringify(store.deep.versions(r.id).map((v) => v.parts)), spent: store.deep.spent(r.id), kills, findings: store.deep.findings(r.id).length };
      store.close();
    });
  } finally { rmSync(root, { recursive: true, force: true }); }
  return out;
}
const TIMES: Record<string, number[]> = { "bench.finished-privately": [1], "bench.reply-received": [2, 4] }; // ended at every reply, it would never have one
test("ended outright, again and again", { concurrency: 4, timeout: 170_000 }, async (t) => {
  const whole = research("-", 1);
  await Promise.all(BENCH_KILL_POINTS.flatMap((point) => (TIMES[point] ?? [1, 4]).map((nth) => t.test(`at ${point}, each ${nth}. time`, async () => {
    const [a, b] = [await whole, await research(point, nth)];
    assert.ok(b.kills > (nth < 3 ? 5 : 2), `it was ended ${b.kills} times`);
    assert.equal(b.parts, a.parts, "the same page, and the same revision");
    assert.equal(b.findings, a.findings);
    assert.equal(new Set(b.web).size, b.web.length, "nothing was searched or read twice"); assert.deepEqual(b.web.toSorted(), a.web.toSorted());
    if (point === "bench.reply-received") assert.ok(b.steps.length <= a.steps.length + b.kills, "only a reply that was not saved is asked for again"); else assert.deepEqual(b.steps, a.steps, "no reply is asked for twice");
    assert.ok(b.spent >= a.spent - 1e-9 && b.spent <= a.spent + b.kills * 0.01 + 1e-9);
  }))));
});
