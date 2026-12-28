// r64 T011 (research R4): the process is killed outright at each point of a decision. Whoever comes next finds it done once and whole, in both files, in the store and in the record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { showRecord } from "#durable/record/tools.ts";
import { asChange, change, decideRelated, follow, RELATED_KILL_POINTS, standOf, type Doing } from "#knowledge/related/decide.ts";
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
