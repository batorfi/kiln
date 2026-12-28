// r64 T011 (research R4): the process is killed outright at each point of a decision. Whoever comes next finds it done once and whole, in both files, in the store and in the record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { showRecord } from "#durable/record/tools.ts";
import { asChange, change, decideRelated, follow, RELATED_KILL_POINTS, standOf, type Doing } from "#knowledge/related/decide.ts";
import { lookNow, LOOK_KILL_POINTS } from "#knowledge/related/look.ts";
import { placesFor, relationKey } from "#knowledge/related/view.ts";
import { relatedBase } from "../support/related-base.ts";
import { room, type Room } from "../support/related-room.ts";
import { git } from "../support/vaults.ts";

const CHILD = fileURLToPath(new URL("../support/related-child.ts", import.meta.url)), FILES = relatedBase(), PAGES = ["payment-retries", "bank-rules"] as const, key = relationKey("factory", ...PAGES);
const run = (r: Room, point: string, name: string, doing: string): Promise<string | number | null> => new Promise((done) => spawn(process.execPath, [CHILD, r.store, r.vaults.factory, r.vaults.workshop, point, name, doing], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, stdio: ["ignore", "ignore", "inherit"] }).on("exit", (code, signal) => done(signal ?? code)));
const place = (r: Room) => ({ f: r.f, vaults: r.vaults, scope: "factory" as const, storeDir: r.store });
async function suggested(r: Room): Promise<void> {
  const v = await follow(place(r)); await change(place(r), v, { decision: "t0", what: "found", by: "factory", person: false, summary: "x" }, [asChange({ key, a: "bank-rules", b: "payment-retries", kind: "is the ground for", reason: "Three tries.", quotes: { a: "at most three times", b: "after 1, 5 and 30" }, places: placesFor(v, ...PAGES) }, "look-1")]);
}
const clean = (r: Room): void => assert.equal(git(r.vaults.factory, ["status", "--porcelain"]), "");
const decided = async (r: Room): Promise<string[]> => (await showRecord(r.store)).filter((e) => e.type === "wiki.related-decided").map((e) => (e.data as { what: string }).what);
for (const what of ["accept", "remove"] as const) for (const point of RELATED_KILL_POINTS) for (const next of ["again", "follow"] as const) test(`${what}, killed at ${point}, then ${next === "again" ? "asked again" : "KILN goes on by itself"}`, { concurrency: true, timeout: 60_000 }, () => room({ factory: FILES }, async (r) => {
  await suggested(r); if (what === "remove") await decideRelated(place(r), "before", "human@ben", { do: "accept", relations: [{ key }] });
  await r.f.close(); const doing = JSON.stringify({ do: what, relations: [{ key }] } satisfies Doing), commits = r.log().length, had = what === "remove" ? 1 : 0;
  assert.equal(await run(r, point, "k1", doing), "SIGKILL", "it really was killed there");
  assert.equal(await run(r, "-", "k1", next === "again" ? doing : "follow"), 0);
  const s = standOf((await r.view()).docs.get(key)!); assert.equal(s.state, what === "accept" ? "set" : "turned-down"); assert.equal(r.log().length, commits + 1); clean(r);
  for (const p of PAGES) { const text = r.page(p); assert.equal(text.split("## Related").length - 1, what === "accept" ? 1 : 0); if (what === "remove") assert.equal(text, FILES[`pages/${p}.md`]); }
  if (next === "again") assert.deepEqual((JSON.parse(readFileSync(`${r.store}.answers`, "utf8")) as { done: string[] }).done, [key]);
  assert.equal((await decided(r)).length, had + 1);
}));
test("killed with the files written; then somebody else writes on one of them: nothing of theirs is lost, and the suggestion still waits for the other page", { timeout: 60_000 }, () => room({ factory: FILES }, async (r) => {
  await suggested(r); await r.f.close(); assert.equal(await run(r, "related.written", "k1", JSON.stringify({ do: "accept", relations: [{ key }] })), "SIGKILL");
  const mine = `${r.page("bank-rules")}\nMine.\n`; writeFileSync(join(r.vaults.factory, "pages/bank-rules.md"), mine); assert.equal(await run(r, "-", "k1", "follow"), 0);
  assert.equal(r.page("bank-rules"), mine); assert.equal(r.page("payment-retries"), FILES["pages/payment-retries.md"]); // what only KILN had written is as before
  assert.deepEqual(standOf((await r.view()).docs.get(key)!), { state: "open", lines: [], wants: ["payment-retries"], down: [] }); // the other page has the line already, in what they are writing assert.deepEqual(await decided(r), []);
}));

// T019 (SC-004): a look, killed at each of its points and at each point of keeping what it found. It goes on by itself, asks nothing twice, and decides nothing.
const LOOKS = fileURLToPath(new URL("../support/look-child.ts", import.meta.url)), SIX = Object.fromEntries(["payment-retries", "bank-rules", "card-rules-2024", "refunds", "returns", "canteen"].map((n) => [`pages/${n}.md`, FILES[`pages/${n}.md`]]));
const look = (r: Room, point: string, nth: number): Promise<string | number | null> => new Promise((done) => spawn(process.execPath, [LOOKS, r.store, r.vaults.factory, r.vaults.workshop, point, String(nth)], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, stdio: ["ignore", "ignore", "inherit"] }).on("exit", (code, signal) => done(signal ?? code)));
const CASES: [string, number][] = [...LOOK_KILL_POINTS.map((p): [string, number] => [p, p === "look.started" || p === "look.ended" ? 1 : 2]), ...RELATED_KILL_POINTS.filter((p) => p !== "related.written") /* a look writes no file */.map((p): [string, number] => [p, 1])];
for (const [point, nth] of CASES) test(`a look, killed at ${point}`, { concurrency: true, timeout: 90_000 }, () => room({ factory: SIX }, async (r) => {
  const commits = r.log().length; await r.f.close(); assert.equal(await look(r, point, nth), "SIGKILL", "it really was killed there"); assert.equal(await look(r, "-", 1), 0);
  const l = (await lookNow(r.store, "factory"))!; assert.deepEqual([l.state, l.pages, l.read, l.found], ["done", 6, 6, 3]);
  const asked = readFileSync(`${r.store}.asked`, "utf8").trim().split("\n"); assert.equal(new Set(asked).size, asked.length, "nothing was asked twice");
  const docs = [...(await r.view()).docs.values()]; assert.equal(docs.length, 3); assert.ok(docs.every((x) => standOf(x).state === "open" && standOf(x).lines.length === 0 && !x.writing)); assert.equal(r.log().length, commits); clean(r);
  const all = await showRecord(r.store), of = (type: string): number => all.filter((e) => e.type === type).length; assert.deepEqual([of("wiki.related-look-started"), of("wiki.related-look-completed"), of("wiki.related-decided")], [1, 1, 0]);
}));
