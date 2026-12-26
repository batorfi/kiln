// r36 T011: `kiln feature journey`, in the terminal: the same numbers as the page, with nobody running the factory, and no character that could move the cursor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import { journeyText } from "../src/insight-commands.ts";
import { drive, PLAIN } from "../../durable/tests/walk/support.ts";
import { BEN, big } from "../../server/tests/support/big-story.ts";
import { told } from "../../server/tests/support/made-record.ts";
import { kiln } from "./support/kiln.ts";

test("the numbers of the design, worked out by hand, as text", async () => {
  const text = journeyText(await told(big())); assert.match(text, /^retry: merged, /); assert.ok(BEN);
  assert.match(text, /\n5 d 0 h: KILN worked 3 h 20, waited for a person 4 d 8 h, neither 12 h 40\n/); assert.match(text, /\n {2}neither: 12 h 00 in which KILN did not run\n/); assert.match(text, /\nMost of it is 2 waits: Code review; Verification\n/);
  assert.match(text, /\nCode review +worked 2 h 00 {3}waited 2 d 8 h {3}neither 10 min\n {2}1 {2}restarted, back to Building the code +you +\d+ \w+ \d\d:\d\d\n {2}2 {2}approved +ben /); assert.match(text, /\nExperience design +does not apply/);
});
test("by the name of its factory, without an owner; what is wrong is said in words, and nothing is written", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k36-jour-")), store = join(dir, "s"), host = join(dir, "host"), config = join(dir, "config"); mkdirSync(host); mkdirSync(config);
  try {
    const f = await openFactory({ store }); await f.ready; await f.walks.admit("a", "billing", PLAIN); await drive(f, "billing", (g) => (g.gateKey === "4-plan" ? undefined : g.gateKey === "3-spec" && g.round === 1 ? { kind: "revise", note: "say\u001b[2J for whom" } : {})); await f.close();
    { const s = new WorkshopStore(host); try { s.registerFactory("shop", store, "The shop", Date.now()); } finally { s.close(); } }
    const at = ["--host-dir", host, "--config-dir", config], before = (await showRecord(store)).length, files = (): string[] => (readdirSync(dir, { recursive: true }) as string[]).filter((x) => !/-(?:shm|wal)$|^s\/projections/.test(x) /* the factory still writes there after it was closed */).sort(), had = files(), run = (...a: string[]) => kiln(["feature", "journey", ...a, ...at]);
    const [ok, named, none, wrong, odd, bare] = await Promise.all([run("billing"), run("billing", "--in", "the shop"), run("nobody"), run("billing", "--in", "other"), run("billing", "--colour", "red"), run()]);
    assert.equal(ok.code, 0, ok.stderr); assert.equal(named.stdout.split("\n")[0], ok.stdout.split("\n")[0]); assert.match(ok.stdout, /billing: waits at Work plan/); assert.match(ok.stdout, /asked for a revision/); assert.match(ok.stdout, /Merge +ahead\n/); assert.doesNotMatch(ok.stdout, /\u001b|undefined/);
    assert.deepEqual([none.code, wrong.code, odd.code, bare.code], [1, 2, 2, 2]); assert.match(none.stderr, /has no feature "nobody"/); assert.match(wrong.stderr, /no factory "other"\. It has: The shop/); assert.match(odd.stderr, /--colour/); assert.match(bare.stderr, /name the feature/); assert.equal((await showRecord(store)).length, before); assert.deepEqual(files(), had);
    const empty = join(dir, "empty"); mkdirSync(empty); const nothing = await kiln(["feature", "journey", "billing", "--host-dir", empty, "--config-dir", empty]), gone = await kiln(["feature", "journey", "billing", "--store", join(empty, "s"), "--host-dir", join(empty, "h"), "--config-dir", empty]); assert.deepEqual([nothing.code, gone.code, readdirSync(empty)], [2, 2, []]); assert.match(nothing.stderr, /no factory/); assert.match(gone.stderr, /no record at/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
