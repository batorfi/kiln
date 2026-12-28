// r66 T024: KILN ends in the middle of a wait, a warning or a trial, between its record and the board of this machine. After the next start both say the same, and nothing was done twice.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { events, ME } from "../../durable/tests/walk/support-child/building.ts";
import { FOR, MERGE, mine, openMeet, PLAN, theirs } from "./support/meet-owner.ts";

const until = async (is: () => boolean | Promise<boolean>, what: string): Promise<void> => { for (let i = 0; i < 500; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`it did not come: ${what}`); };
async function killed(at: string, what: string, then: (f: Factory, dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k66k-"));
  try {
    await new Promise<void>((yes, no) => { const c = spawn(process.execPath, [join(import.meta.dirname, "support/meet-owner.ts"), dir, at, what], { stdio: ["ignore", "ignore", "pipe"] }); let err = ""; c.stderr.on("data", (d) => (err += d)); const late = setTimeout(() => c.kill("SIGKILL"), 60_000); c.on("exit", () => { clearTimeout(late); if (existsSync(join(dir, "killed"))) yes(); else no(new Error(`it did not come to ${at}: ${err.slice(-1500)}`)); }); });
    const f = await openMeet(dir); try { await f.ready; await then(f, dir); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const waitsFor = async (dir: string): Promise<string | null> => (await mine(dir).see()).all.find((o) => o.store === "/me" && o.feature === "retry")!.waitsFor?.feature ?? null, inNeeds = async (f: Factory, gate = PLAN): Promise<boolean> => (await f.needs()).some((n) => n.gateId === gate);
describe("ended in the middle", { concurrency: 4 }, () => {
  test("on the board already, and not in the record: nothing waits, and the same key lets it wait", () => killed("gate.wait-told", "wait", async (f, dir) => { await until(async () => (await waitsFor(dir)) === null, "the board"); assert.ok(await inNeeds(f)); assert.equal((await f.meetAct(PLAN, "k", ME, { do: "wait", for: FOR })).status, "applied"); assert.equal(await waitsFor(dir), "vouchers"); assert.equal((await events(f, "gate.waits")).length, 1); }));
  test("a person ended the waiting, and the board had not heard", () => killed("gate.wait-recorded", "end", async (f, dir) => { await until(async () => (await waitsFor(dir)) === null, "the board"); assert.ok(await inNeeds(f)); assert.equal((await events(f, "gate.wait-ended")).length, 1); }));
  test("the other feature was merged, and the board had not heard that nothing waits any more", () => killed("gate.wait-recorded", "merged", async (f, dir) => { await until(async () => (await waitsFor(dir)) === null, "the board"); assert.ok(await inNeeds(f)); assert.deepEqual((await events(f, "gate.wait-ended")).map((e) => (e.data as { what: string }).what), ["merged"]); }));
  test("a warning was taken off in the record only: the same key puts it on the board", () => killed("warning.recorded", "quiet", async (f, dir) => { assert.deepEqual((await mine(dir).see()).quiet, []); assert.equal((await f.meetAct(null, "k", ME, { do: "quiet", path: "src", on: true })).status, "repeat"); assert.deepEqual((await mine(dir).see()).quiet, ["src"]); assert.equal((await events(f, "warning.set")).length, 1); }));
  test("a trial had ended and was in no record: it is made again, once", () => killed("pair.tried", "pair", async (f, dir) => { await until(async () => (await events(f, "pair.tried")).length === 1, "the result"); assert.equal(readFileSync(join(dir, "tried.txt"), "utf8"), "xx"); assert.ok(await inNeeds(f, MERGE)); await until(async () => (await theirs(dir).foundBy("vouchers")).length === 1, "the board"); }));
  test("a trial was in the record and the other feature had not heard of it: it hears of it, and nothing is tried again", () => killed("pair.recorded", "pair", async (f, dir) => { await until(async () => (await theirs(dir).foundBy("vouchers"))[0]?.trial.state === "fails", "the board"); assert.equal(readFileSync(join(dir, "tried.txt"), "utf8"), "x"); assert.equal((await events(f, "pair.tried")).length, 1); }));
});
