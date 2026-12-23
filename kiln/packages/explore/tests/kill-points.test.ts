// r43 T032 (SC-002, SC-009, SC-011): KILN is killed at many moments of opening and scanning. Afterwards one more command ends with the same pages as a run that nothing disturbed: nothing twice, nothing lost, nothing half written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { readLock } from "#durable/owner-lock.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { scan } from "../src/serve.ts";
import { findSpace, listSpaces, type Space } from "../src/space.ts";
import { at, MAIN, played, SHOP, withWorld, type World } from "./support/world.ts";

const pages = (s: Space): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (dir: string): void => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (n === ".git") continue; if (statSync(p).isDirectory()) walk(p); else out[relative(s.knowledge, p)] = readFileSync(p, "utf8").replace(/Duration: .*|\d+ ?ms|[\d.]+ seconds/g, ""); } };
  walk(s.knowledge);
  return out;
};
/** Killed so many milliseconds after its work has begun: starting Node takes a different time on each machine. */
const run = (w: World, args: string[], kill?: { begun: (pid: number) => boolean; after: number }): Promise<number | null> => new Promise((resolve) => {
  const p = spawn(process.execPath, [MAIN, "explore", ...args, ...at(w)], { stdio: ["ignore", "ignore", kill ? "ignore" : "pipe"], env: { ...process.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv });
  let t: NodeJS.Timeout | undefined;
  p.stderr?.on("data", (d: Buffer) => console.error(String(d))); // an undisturbed run has nothing to complain about
  const look = kill && setInterval(() => { if (kill.begun(p.pid!)) { clearInterval(look); t = setTimeout(() => p.kill("SIGKILL"), kill.after); } }, 2);
  p.once("exit", (code) => { clearInterval(look); clearTimeout(t); resolve(code); });
});
const homeEntries = (w: World): string[] => (existsSync(w.home.home) ? readdirSync(w.home.home) : []);

test("killed at ten moments of a scan, and every time gone on with: the pages are those of an undisturbed run", () => withWorld(SHOP, async (w) => {
  const calm = await w.open({ name: "calm", repository: w.repo });
  await scan(w.home, "calm", { by: "ana", noModel: true });
  const expected = pages(calm);
  await withWorld(SHOP, async (v) => {
    const s = await v.open();
    let midway = 0;
    for (let after = 0; after <= 270; after += 30) {
      const code = await run(v, ["scan", "--no-model"], { begun: (pid) => existsSync(join(s.store, "owner.lock")) && readLock(s.store)?.pid === pid, after });
      if (code !== 0) midway++;
    }
    assert.ok(midway >= 3, `${midway} kills came while it worked`);
    assert.equal(await run(v, ["scan", "--no-model"]), 0);
    const mine = pages(s), names = (p: Record<string, string>): string[] => Object.keys(p).map((n) => n.replace(/[0-9a-f]{40}/g, "C")).sort();
    assert.deepEqual(names(mine), names(expected));
    assert.deepEqual(Object.keys(mine).filter((n) => n.includes(".partial")), []);
    const passes = (await showRecord(s.store)).filter((e) => e.type === "scan.pass-completed").map((e) => `${e.correlation}:${(e.data as { pass: string }).pass}`);
    assert.equal(new Set(passes).size, passes.length, "no part of a scan is recorded twice");
    const scans = await withReader(s.store, (r) => r.tasks({ kind: "kiln.scan" }));
    assert.equal(scans.length, 1, "an interrupted scan is gone on with, not begun again");
  });
}));

test("killed at eight moments of opening: there is one space or none, and it is recorded as opened once", () => withWorld(SHOP, async (w) => {
  for (let after = 0; after <= 350; after += 50) {
    const before = homeEntries(w).length;
    await run(w, ["open", w.repo], { begun: () => homeEntries(w).length > before, after });
    const all = await listSpaces(w.home), opened = readEvents(join(w.home.hostDir, "events.jsonl")).filter((e) => e.type === "explore.opened").length;
    assert.ok(all.length <= 1 && opened === all.length, `after ${after} ms: ${all.length} spaces, ${opened} times recorded`);
    assert.deepEqual(homeEntries(w).filter((n) => n.startsWith(".")), [], "nothing half made is left");
  }
  if ((await listSpaces(w.home)).length === 0) assert.equal(await run(w, ["open", w.repo]), 0);
  assert.equal(await run(w, ["scan", "--no-model"]), 0, "one command to open, one to scan, and no question about a factory");
}));

test("a module that a model described is not described again by a later scan of the same commit; one that failed is", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), asked: string[] = [];
  const flaky = played((m) => { asked.push(m); if (m === "prices" && asked.filter((x) => x === m).length === 1) throw new Error("the model went away"); return `# ${m}\n\nWhat ${m} is for.\n`; });
  const first = await scan(w.home, "shop", { by: "ana", model: async () => flaky });
  assert.equal(first.result.modulesWritten, first.result.modulesWritten && new Set(asked).size - 1);
  const before = asked.length, second = await scan(w.home, "shop", { by: "ana", model: async () => flaky });
  assert.deepEqual(asked.slice(before), ["prices"]);
  assert.equal(second.result.modulesWritten, first.result.modulesWritten + 1);
  assert.match(readFileSync(join(s.knowledge, "pages/codebase/modules/orders.md"), "utf8"), /What orders is for/);
  assert.equal((await scan(w.home, "shop", { by: "ana", model: async () => flaky })).upToDate, true);
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).upToDate, true);
}));

test("a scan without a model, then with one: the model describes every module, and what it wrote stays", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), page = join(s.knowledge, "pages/codebase/modules/orders.md");
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).result.modulesWritten, 0);
  assert.doesNotMatch(readFileSync(page, "utf8"), /Written later/);
  const r = await scan(w.home, "shop", { by: "ana", model: async () => played((m) => `# ${m}\n\nWritten later about ${m}.\n`) });
  assert.ok(r.result.modulesWritten >= 2);
  assert.match(readFileSync(page, "utf8"), /Written later about orders/);
  assert.equal((await findSpace(w.home)).state, "ready");
}));
