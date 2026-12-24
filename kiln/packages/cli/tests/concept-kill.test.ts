// r60 T050 (SC-015): the process is killed outright during a comparison, a resolution and an approval. Afterwards there is one of each, and nothing that was saved is lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BENCH_KILL_POINTS } from "#bench/session-task.ts";
import { readConcept } from "#durable/concept/documents.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { EXPLORER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { merged, withFactory, type C } from "./support/concept.ts";
import { json, type Ran } from "./support/kiln.ts";

const CHILD = fileURLToPath(new URL("./support/concept-child.ts", import.meta.url));
const child = (c: C, what: string, point: string, nth: number, log: string): ChildProcess => spawn(process.execPath, [CHILD, JSON.stringify(c.w), what, point, String(nth), log], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, stdio: ["pipe", "pipe", "inherit"] });
const ended = (p: ChildProcess): Promise<string | number | null> => new Promise((r) => (p.exitCode !== null || p.signalCode !== null ? r(p.signalCode ?? p.exitCode) : p.once("exit", (code, signal) => r(signal ?? code))));
const count = async (c: C, type: string): Promise<number> => (await showRecord(c.w.storeDir)).filter((e) => e.type === type).length;
/** Merged, and nothing compared yet: there is no explorer until the child has one. */
const due = (run: (c: C) => Promise<void>) => withFactory(async (c) => { await merged(c); await c.live.close(); writeFileSync(join(c.w.config, "agents", "explorer.md"), EXPLORER_ROLE_TEMPLATE); await run(c); }, { explorer: false });

for (const [point, nth] of [...BENCH_KILL_POINTS.map((p) => [p, 1] as const), ["record.append-after-write", 1] as const, ["record.append-after-write", 5] as const]) test(`a comparison killed at ${point}, time ${nth}: one difference, one page, one event`, { concurrency: true, timeout: 90_000 }, () => due(async (c) => {
  const log = join(c.w.root, "replies");
  assert.equal(await ended(child(c, "compare", point, nth, log)), "SIGKILL", "it really was killed there");
  assert.equal(await ended(child(c, "compare", "-", 1, log)), 0);
  const all = await c.settled();
  assert.equal(all.length, 1);
  assert.deepEqual([await count(c, "concept.drift-found"), await count(c, "concept.compared")], [1, 1]);
  assert.equal(gitIn(join(c.w.root, "wiki"), "log", "--format=%H", "--", "pages/concept/differences").trim().split("\n").length, 1);
  assert.ok(existsSync(join(c.w.root, "wiki", "pages", "concept", "differences", `${all[0].id}.md`)));
}));

/** The factory runs in the child and is killed while it writes what the command asked for. Then it runs again, and so does the command. */
async function killedDuring(c: C, args: string[]): Promise<{ first: Ran; again: Ran }> {
  const log = join(c.w.root, "replies"), serve = async (point: string): Promise<ChildProcess> => { const p = child(c, "serve", point, 1, log); await new Promise<void>((r, no) => { p.stdout!.once("data", () => r()); p.once("exit", () => no(new Error("the child ended"))); }); return p; };
  const dying = await serve("record.append-after-write"), first = await c.concept(...args);
  assert.equal(await ended(dying), "SIGKILL");
  assert.notEqual(first.code, 0, "the person is not told that it was done");
  const p = await serve("-"), again = await c.concept(...args);
  p.stdin!.end(); await ended(p);
  return { first, again };
}
for (const [how, ...more] of [["accept", "--reason", "it may stay"], ["propose"], ["revise"]]) test(`a resolution killed while it is recorded: ${how}`, { concurrency: true, timeout: 90_000 }, () => withFactory(async (c) => {
  await merged(c);
  const [d] = await c.settled();
  await c.live.close();
  const { again } = await killedDuring(c, ["resolve", d.id, how, ...more]);
  assert.equal(again.code, 0, again.stderr);
  assert.deepEqual([await count(c, "concept.drift-resolved"), await count(c, "roadmap.row-proposed")], [1, how === "propose" ? 1 : 0]);
  const page = readFileSync(join(c.w.root, "wiki", "pages", "concept", "differences", `${d.id}.md`), "utf8");
  assert.equal(page.split("## Decision").length, 2);
}));

test("an approval killed while it is recorded: one version, and the draft is not lost", { concurrency: true, timeout: 90_000 }, () => withFactory(async (c) => {
  await merged(c);
  const [d] = await c.settled();
  assert.equal((await c.concept("resolve", d.id, "revise")).code, 0);
  const { path } = json(await c.concept("show", "capture", "--json"));
  writeFileSync(path, readFileSync(path, "utf8").replace("30 days", "10 days"));
  const digest = json(await c.concept("check", "capture", "--json")).digest.slice(0, 12);
  await c.live.close();
  const { again } = await killedDuring(c, ["approve", "capture", "--digest", digest]);
  assert.equal(again.code, 0, again.stderr);
  const now = await withReader(c.w.storeDir, (r) => readConcept((n, k) => r.snapshot(n, k), "capture"));
  assert.equal(now!.versions!.length, 2);
  assert.match(readFileSync(join(c.w.root, "wiki", "pages", "concept", "docs", "capture.md"), "utf8"), /10 days/);
}));
