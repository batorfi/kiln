// r66 T003 (research.md R8, FR-016, FR-017): one after another over several processes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hasTurn, outsideTurns, takeTurn, whoHasTurn } from "#durable/turns.ts";

const src = fileURLToPath(new URL("../src/turns.ts", import.meta.url));
const place = async (run: (at: string, dir: string) => Promise<void>): Promise<void> => { const dir = mkdtempSync(join(tmpdir(), "turn-")); try { await run(join(dir, "kiln-turn"), dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const other = (code: string, ...args: string[]): ChildProcess => { const { NODE_OPTIONS: _, ...env } = process.env; return spawn(process.execPath, ["--expose-gc", "--input-type=module-typescript", "-e", `import { takeTurn, nameTurns } from ${JSON.stringify(src)}; const [,...a] = process.argv; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${code}`, ...args], { stdio: ["ignore", "pipe", "inherit"], env }); };
const says = async (c: ChildProcess): Promise<string> => String((await once(c.stdout!, "data"))[0]).trim();

test("inside of one process turns keep their order, and one that fails does not stop the next", () => place(async (at) => {
  const did: string[] = [], one = (n: string, ms: number, bad = false) => takeTurn(at, async () => { did.push(`${n}+`); await wait(ms); did.push(`${n}-`); if (bad) throw new Error(n); return n; });
  const all = await Promise.allSettled([one("a", 20), one("b", 5, true), one("c", 0)]);
  assert.deepEqual(did, ["a+", "a-", "b+", "b-", "c+", "c-"]);
  assert.deepEqual(all.map((x) => x.status), ["fulfilled", "rejected", "fulfilled"]);
  assert.equal(existsSync(at), false, "nothing says that somebody writes");
}));

test("a turn inside a turn goes on in it, two of them at once follow each other, and the outer one ends after them", () => place(async (at) => {
  const did: string[] = [], inner = (n: string) => takeTurn(at, async () => { did.push(`${n}+`); await wait(5); await takeTurn(at, async () => { did.push(`${n}!`); }); did.push(`${n}-`); });
  let loose: Promise<void> | undefined;
  await takeTurn(at, async () => { assert.equal(hasTurn(at), true); await Promise.all([inner("a"), inner("b")]); loose = inner("c"); });
  assert.deepEqual(did, ["a+", "a!", "a-", "b+", "b!", "b-", "c+", "c!", "c-"], "what was begun inside and not waited for is in it too");
  await loose;
  assert.equal(hasTurn(at), false);
}));

test("work that only began during a turn has turns of its own afterwards, and work outside waits for the end", () => place(async (at) => {
  const did: string[] = []; let later: Promise<void> | undefined, out: Promise<void> | undefined;
  await takeTurn(at, async () => {
    later = wait(30).then(() => { assert.equal(hasTurn(at), false); return takeTurn(at, async () => { did.push("later"); }); });
    out = outsideTurns(() => takeTurn(at, async () => { did.push("outside"); }));
    await wait(10); did.push("end");
  });
  await Promise.all([later, out]);
  assert.deepEqual(did, ["end", "outside", "later"]);
}));

test("four processes add to one number in a file, and no addition is lost", () => place(async (at, dir) => {
  const file = join(dir, "n"); writeFileSync(file, "0");
  const code = "import { readFileSync, writeFileSync } from 'node:fs'; await Promise.all(Array.from({ length: 25 }, () => takeTurn(a[0], async () => { const n = Number(readFileSync(a[1], 'utf8')); await wait(1); writeFileSync(a[1], String(n + 1)); })));";
  const ends = await Promise.all([1, 2, 3, 4].map(async () => (await once(other(code, at, file), "exit"))[0]));
  assert.deepEqual(ends, [0, 0, 0, 0]);
  assert.equal(readFileSync(file, "utf8"), "100");
}));

test("who has the turn is there to read while it lasts; a killed one is free at once, and the next hears of it", () => place(async (at) => {
  assert.equal(whoHasTurn(at), null);
  const c = other("nameTurns('The factory shop-web'); await takeTurn(a[0], async () => { console.log('mine'); await wait(60000); });", at);
  assert.equal(await says(c), "mine");
  assert.equal(whoHasTurn(at)?.who, "The factory shop-web");
  let got = 0; const mine = takeTurn(at, async () => { got = Date.now(); return whoHasTurn(at)?.who; }, { who: "me", onLeft: async (left) => { heard = left.who; } }); let heard = "";
  await wait(120); assert.equal(got, 0, "it waits, and does not fail");
  const killed = Date.now(); c.kill("SIGKILL");
  assert.equal(await mine, "me");
  assert.ok(got - killed < 5_000, `free after ${got - killed} ms`);
  assert.equal(heard, "The factory shop-web");
  assert.equal(whoHasTurn(at), null);
}));

test("a kill while the work of a killed one is put right: the next one hears of it again", () => place(async (at) => {
  const c = other("await takeTurn(a[0], async () => { console.log('mine'); await wait(60000); }, { who: 'first' });", at); await says(c); c.kill("SIGKILL"); await once(c, "exit");
  const d = other("await takeTurn(a[0], async () => {}, { who: 'second', onLeft: async () => { console.log('at it'); await wait(60000); } });", at); await says(d); d.kill("SIGKILL"); await once(d, "exit");
  let heard = ""; await takeTurn(at, async () => {}, { onLeft: async (l) => { heard = l.who; } });
  assert.equal(heard, "first");
}));

test("a turn stays taken while the memory of its process is cleaned up", () => place(async (at) => {
  const c = other("await takeTurn(a[0], async () => { console.log('mine'); for (let i = 0; i < 40; i++) { gc(); await wait(10); } console.log('done'); });", at);
  await says(c);
  let done = false; c.stdout!.on("data", () => { done = true; });
  await takeTurn(at, async () => { await wait(20); assert.equal(done, true); });
}));

test("a process with much to write lets others in between", () => place(async (at) => {
  const c = other("let stop = false; process.on('SIGTERM', () => { stop = true; }); await Promise.all(Array.from({ length: 400 }, (_, i) => takeTurn(a[0], async () => { if (i === 0) console.log('mine'); if (!stop) await wait(10); })));", at);
  await says(c);
  const from = Date.now(); await takeTurn(at, async () => {}); const ms = Date.now() - from; c.kill("SIGTERM"); await once(c, "exit");
  assert.ok(ms < 2_500, `${ms} ms, of the four seconds that the other one has to do`);
}));

test("when the work fails, what it left is put right before the next turn", () => place(async (at, dir) => {
  const log = join(dir, "log"), say = (t: string) => appendFileSync(log, `${t}\n`);
  await assert.rejects(Promise.all([takeTurn(at, async () => { say("work"); throw new Error("no"); }, { onFailed: async () => { await wait(10); say("put right"); } }), takeTurn(at, async () => { say("next"); })]), /no/);
  await takeTurn(at, async () => {});
  assert.equal(readFileSync(log, "utf8"), "work\nput right\nnext\n");
}));
