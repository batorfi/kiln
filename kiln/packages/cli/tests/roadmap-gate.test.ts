// r63 T012 (FR-001, FR-002, FR-050, design g01): the factory's Roadmap gate says which feature begins, what is missing, where models run and what it may cost; approving there begins it. On the page and in the terminal's words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Factory } from "#durable/factory.ts";
import type { FeatureStart } from "#durable/types.ts";
import { GateService } from "../src/gate-service.ts";
import { renderBrief } from "../src/brief-text.ts";
import { openPlayed, sentIn } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { openRoadmap, roadmapGate, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";

const ME = "human@anna", CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const LOOK: Partial<FeatureStart> = { who: [{ role: "worker", name: "Worker", model: "gemini-4-neon", where: "remote" }, { role: "verifier", name: "Verifier", model: "gemma4:12b", where: "local" }], leaves: ["designs", "specifications"], main: { name: "main", commit: "c0ffee" } };
const ROWS = [{ id: "refund", short: "Refund an order", deps: ["retry"] }, { id: "retry", short: "Retry a <b>payment</b>", serves: ["PAY-3"], readinessNote: "1 order in 40 is lost", why: "Money <i>is</i> lost" }];
interface X { f: Factory; g: GateService; dir: string; k(): string }
async function shop(run: (x: X) => Promise<void>, o: Parameters<typeof openPlayed>[1] = {}, rows: typeof ROWS = ROWS): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63g-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  const f = await openPlayed(dir, { look: LOOK, ...o }); let n = 0;
  try { await f.ready; await withRows(f, rows as never); await openRoadmap(f); await run({ f, dir, k: () => `key-number-${++n}`, g: new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => ME }) }); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const decide = (x: X, v: any, more: object): Promise<any> => x.g.decide({ act: "move", gateId: v.gateId, key: x.k(), briefRef: v.briefRef, stateVersion: v.stateVersion, ...more });

test("the page asks about the next feature that is ready, says all that the approval begins, and approving begins exactly that one with its limit", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)), said = JSON.stringify(v.parts);
  assert.equal(v.question, "Shall KILN build “Retry a <b>payment</b>” next?"); assert.deepEqual(v.settings.begins, { id: "retry", name: "Retry a <b>payment</b>", limitUsd: 5 }); assert.equal(v.parts[0].blocks[0].gates.length, 12); assert.deepEqual(v.parts.map((p: any) => p.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const w of ["1 order in 40", "Why the planner proposed it: Money", "PAY-3", "Everything it needs is there", "Refund an order", "needs Retry", "gemini-4-neon", "elsewhere", "this machine", "designs, specifications", "Your own files are not touched"]) assert.ok(said.includes(w), w); assert.doesNotMatch(said, /no words for it yet|undefined|human@/);
  assert.match(v.moves.find((m: any) => m.kind === "approve").leads, /The branch is made and the first step starts/); assert.deepEqual(v.not, []); assert.deepEqual(v.moves.map((m: any) => m.kind), ["approve", "revise", "reject"]);
  for (const [settings, say] of [[{}, /cannot begin: say which feature/], [{ row: "refund" }, /needs retry first/], [{ row: "retry", limitUsd: -1 }, /amount in dollars/], [{ row: 7 }, /which feature/]] as const) await assert.rejects(decide(x, v, { kind: "approve", settings }), (e: any) => say.test(e.message), JSON.stringify(settings));
  assert.equal((await decide(x, v, { kind: "approve", settings: { row: "retry", limitUsd: 2.5, fixRounds: 1 } })).status, "committed");
  const w = await x.f.walks.next("retry"); assert.equal(w.openGate?.gateKey, "1-concept"); assert.equal(w.spend?.limitUsd, 2.5);
  const c: any = await x.g.gate(w.openGate!.gateId); assert.match(JSON.stringify(c.parts[6]), /Cost so far.*of at most \$2\.50/);
}));
test("with something missing the approval is not offered, and each thing is named", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)); assert.ok(!v.moves.some((m: any) => m.kind === "approve")); assert.deepEqual(v.not, ["Approve"]); assert.match(JSON.stringify(v.parts[1]), /the key for openrouter is not set/);
  await assert.rejects(decide(x, v, { kind: "approve", settings: { row: "retry" } }), /cannot begin: the key for openrouter/);
}, { missing: ["the key for openrouter is not set (OPENROUTER_API_KEY)"] }));
test("when no feature is ready it is said, and nothing can be approved", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)); assert.match(v.question, /Is the roadmap of/); assert.match(JSON.stringify(v.parts[1]), /each one waits for another/); assert.equal(v.settings.begins, undefined); assert.deepEqual(v.not, ["Approve"]);
}, {}, [{ id: "a1", short: "A", deps: ["b1"] }, { id: "b1", short: "B", deps: ["a1"] }] as never));
test("the terminal says the same, with the command that begins it, and nothing in a title can act on the terminal", () => shop(async (x) => {
  const t = renderBrief((await x.f.brief(await roadmapGate(x.f))) as never); for (const w of ["Approving begins: Retry a <b>payment</b> (retry)", "Nothing is missing.", "Refund an order (refund): needs Retry", "Worker: gemini-4-neon, elsewhere", "--begin retry --limit 5"]) assert.ok(t.includes(w), `${w}\n${t.slice(0, 900)}`); assert.ok(!t.includes("\u001b"));
}, {}, [ROWS[0]!, { ...ROWS[1]!, readinessNote: "\u001b[31mred" }]));
test("at its limit the page of the factory says what it cost and what is needed, and a person raises it there", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)); await decide(x, v, { kind: "approve", settings: { row: "retry", limitUsd: 1.5 } });
  let l: any; for (let n = 0; n < 200 && !l?.stopped; n++) { await new Promise((r) => setTimeout(r, 25)); l = ((await x.g.now()) as any).features[0]?.limit; } assert.deepEqual([l.limitUsd, l.stopped.needsUsd], [1.5, 1]);
  const raise = (toUsd: unknown): Promise<any> => x.g.decide({ act: "raise-limit", feature: "retry", key: x.k(), toUsd }); await assert.rejects(raise(1), /higher one/); await assert.rejects(raise("9"), /amount in dollars/); assert.equal(sentIn(x.dir), 1);
  assert.deepEqual(await raise(4), { done: "raise-limit", limitUsd: 4 }); assert.equal((await x.f.walks.next("retry")).openGate?.gateKey, "1-concept");
}, { pays: { most: 1, real: 0.6 } }));

const THREE = [{ id: "retry", short: "Retry" }, { id: "refund", short: "Refund an order", serves: ["PAY-5"], why: "Support does 40 a week" }, { id: "part", short: "Refund a part", deps: ["refund"] }, { id: "pdf", short: "Invoices", pinned: true }] as never;
test("with several features ready the person chooses which one begins: each choice has its own question and words, and the chosen one begins", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)), c = v.choices; assert.deepEqual(c.map((o: any) => [o.id, o.n, o.says, o.question]), [["retry", 1, "the first one that is ready · needs nothing", "Shall KILN build “Retry” next?"], ["refund", 2, "needs nothing · serves PAY-5", "Shall KILN build “Refund an order” next?"], ["pdf", 4, "needs nothing · pinned", "Shall KILN build “Invoices” next?"]]);
  assert.deepEqual(v.notReady, [{ n: 3, name: "Refund a part", why: "needs “Refund an order” first" }]); const two = JSON.stringify(c[1].parts); assert.deepEqual(c[1].parts.map((p: any) => p.n), [2, 3]); assert.match(two, /Approving begins “Refund an order”/); assert.match(two, /Support does 40 a week/); assert.match(two, /1\. Retry.*3\. Refund a part.*4\. Invoices/); assert.doesNotMatch(two, /2\. Refund an order/); assert.deepEqual(c[0].parts, v.parts.filter((p: any) => p.n === 2 || p.n === 3));
  await assert.rejects(decide(x, v, { kind: "approve", settings: { row: "part" } }), /needs refund first/); assert.equal((await decide(x, v, { kind: "approve", settings: { row: "refund" } })).status, "committed"); assert.equal((await x.f.walks.next("refund")).openGate?.gateKey, "1-concept");
}, {}, THREE));
test("the terminal names the others that are ready, with the words that begin them", () => shop(async (x) => { const t = renderBrief((await x.f.brief(await roadmapGate(x.f))) as never); assert.match(t, /Ready too[^\n]*\n\s+- Refund an order: --begin refund\n\s+- Invoices: --begin pdf/); }, {}, THREE));
test("one that was dropped since the page was read does not begin", () => shop(async (x) => {
  const v: any = await x.g.gate(await roadmapGate(x.f)); assert.equal((await x.f.commands.run("drop", "roadmap.row.edit", {} as never, async (tx: any) => { (await tx.doc("kiln.roadmap-row", "refund", {})).dropped = { at: 1, when: 1, by: ME, neededBy: [] }; return {} as never; })).status, "applied");
  await assert.rejects(decide(x, v, { kind: "approve", settings: { row: "refund" } }), /changed|not on the roadmap/); const now: any = await x.g.gate(await roadmapGate(x.f)); assert.ok(!now.choices.some((c: any) => c.id === "refund"));
}, {}, THREE));
