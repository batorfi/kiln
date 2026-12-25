// r61 T018 (FR-020 to FR-024, FR-027, SC-004): a gate as a page reads it, and every decision made through the same acts as in the terminal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import type { WalkInput } from "#durable/walk/input.ts";
import { GateService } from "../src/gate-service.ts";
import { partsOf } from "../src/gate-words.ts";
import { flowOf } from "#contracts/flow/index.ts";
import { drive, INTERFACE, PLAIN } from "../../durable/tests/walk/support.ts";

const ME = "human@anna", CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
const real = (ws: string): WalkInput => ({ ...PLAIN, triage: { skip: true, reasoning: "a small change" }, script: { real: { roles: { author: { role: "worker", model: "gemma4:4b" }, check: { role: "worker", model: "gemma4:4b" }, judge: { role: "code-reviewer", model: "judge-remote-strongest" } }, workspace: ws } } });
interface X { f: Factory; g: GateService; store: string; configDir: string; asked: TurnInput[]; turn: { next: (i: TurnInput) => TurnResult | Promise<TurnResult> }; at(feature: string, key: string, by?: string): Promise<any>; n(): string; open(): Promise<void> }
async function shop(run: (x: X) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-gate-")), store = join(dir, "s"), hostDir = join(dir, "host"), configDir = join(dir, "kiln.config"), asked: TurnInput[] = [], fine = (i: TurnInput): TurnResult => ({ kind: "done", result: { label: i.role!, results: ["fine"], ...(i.role === "code-reviewer" ? { verdict: "approve" } : {}) } }), turn: X["turn"] = { next: fine }; let k = 0;
  mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true }); { const p = join(configDir, "tiers.yaml"), s = readFileSync(p, "utf8"); writeFileSync(p, s.replace("worker: standard\n", "worker: standard\nplanner: standard\n")); }
  const x = { store, configDir, asked, turn, n: () => `key-number-${++k}` } as X;
  x.open = async () => {
    await x.f?.close().catch(() => {});
    x.f = await openFactory({ store, configDir, factoryId: "billing", lane: lane(), policy: { resolveModelFor: (r: string) => (r === "code-reviewer" ? "judge-remote-strongest" : "gemma4:4b") } as never, workers: { async runTurn(i) { asked.push(i); return turn.next(i); } } }); await x.f.ready;
    x.g = new GateService({ f: x.f, storeDir: store, hostDir, configDir, repoPath: "/the/repo", me: () => ME });
  };
  x.at = async (feature, key, by = ME) => { const d = await drive(x.f, feature, (g) => (g.gateKey === key ? undefined : { decidedBy: by, ...(g.gateKey === "gate0" ? { admit: {} } : {}) })); return x.g.gate(d.last.openGate!.gateId); };
  try { await x.open(); await run(x); } finally { await x.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const decide = (x: X, v: any, more: object): Promise<any> => x.g.decide({ act: "move", gateId: v.gateId, key: x.n(), briefRef: v.briefRef, stateVersion: v.stateVersion, ...more });
const moves = async (store: string): Promise<any[]> => (await showRecord(store)).filter((e) => e.type === "gate.settled").map((e) => ({ gate: e.subject, ...(e.data as object) }));
const RAW = /[{}]|"[a-z]+":|\b(?:human|task|script)[@:]|\b[0-9a-f]{16,}\b|\b(?:1-concept|2-architecture|3-spec|6-review|gate0|9-pr)\b|\/private\/|\/the\/repo|undefined|\[object/;

test("a gate is read in parts and in words, with what is missing named, at every gate of a feature with an interface", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", INTERFACE); const seen: string[] = [];
  for (const g of flowOf("v2").gates) { const v = await x.at("f", g.key); assert.equal(v.state, "open"); assert.equal(v.gate, g.name); assert.deepEqual(v.parts.map((p: any) => p.n), [1, 2, 3, 4, 5, 6, 7, 8]); assert.doesNotMatch(JSON.stringify(v.parts.flatMap((p: any) => p.blocks.flatMap((b: any) => [b.text, b.items, b.rows, b.gates].filter(Boolean).flat().map((t: any) => (typeof t === "string" ? t : Object.values(t).flat().map((z) => (typeof z === "object" ? Object.values(z as object).join(" ") : z)).join(" | ")))))), RAW, g.key); assert.ok(v.parts.every((p: any) => p.blocks.length > 0), g.key); assert.ok(v.moves.every((m: any) => m.name && m.leads && !RAW.test(m.leads))); seen.push(v.parts[0].blocks[0].gates.find((r: any) => r.state === "now").name); }
  assert.equal(seen.length, 12);
}));
test("everything that a brief can carry as evidence has words on the page", () => {
  const src = readFileSync(new URL("../../durable/src/walk/full-brief.ts", import.meta.url), "utf8"), names = [...src.matchAll(/^\s*(?:if \([^)]*\) )?evidence\.([a-zA-Z]+) = /gm)].map((m) => m[1]!), words = readFileSync(new URL("../src/gate-words.ts", import.meta.url), "utf8"); assert.ok(names.length > 20);
  assert.deepEqual([...new Set(names)].filter((n) => !new RegExp(`^    ${n}: \\(v\\)`, "m").test(words) && !new RegExp(`"${n}"`).test(words)), []);
  const def = flowOf("v2").gates.find((g) => g.key === "6-review")!, mean = `<img src=x onerror=1> ${String.fromCharCode(27)}[31mred`;
  const b = { headline: { gateId: "gate:f:6-review:1" }, orientation: { round: 1 }, decision: { question: "q" }, work: { steps: [] }, yardstick: { judge: "code-reviewer" }, risks: { fixCap: null, recross: null }, provenance: { openedAt: 1, openedBy: "task:1" }, evidence: { judgeVerdict: { verdict: "objection", note: mean, basisNamed: true, findings: [{ text: "no test", basis: ["a concept"], restsOnlyOnBackground: true }] }, claims: [{ claimId: "c", workshop: "w", paths: ["src/a"], kind: "exclusive" }], overlap: [{ claim: { paths: ["src/a"], workshop: "w" }, blocking: true }], requests: [{ kind: "opinion", to: "human@mara", revoked: false, late: true }], ciResult: [{ name: "build", status: "failed" }], queuePosition: { position: 2, total: 5 }, requiredReviews: [{ paths: ["src"], reviewer: "human@mara", satisfied: false }], baseline: { tests: [{ name: "a", status: "failing" }], buildWarnings: [], lintFindings: [], untestedAreas: ["src/b"] }, cleanClone: { result: "fail", steps: [{ name: "build", ok: false, command: "make", tail: "" }] }, fromFeed: [{ itemId: "i", attachedBy: ME, attachedAt: 1, title: "t", text: mean }], codeOwners: [{ pattern: "*", owners: ["@x"] }], somethingNew: { a: 1 } } };
  const said = JSON.stringify(partsOf(b, { flow: flowOf("v2"), def, record: null, me: ME, name: "f" })); for (const w of ["The code reviewer objects", "Only on a concept", "for them alone", "Blocks", "mara", "came late", "Number 2 of 5", "1, of which 1 failed already", "It does not build", "Put here by you", "no words for it yet"]) assert.ok(said.includes(w), w);
  assert.ok(!said.includes("\\u001b") && said.includes("<img src=x"), "it stays text, and the page shows it as text");
});
test("a decision: as in the terminal, with a target and a note, bound to the brief that was read, and only what this gate takes", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", PLAIN); let v = await x.at("f", "3-spec"); const reject = v.moves.find((m: any) => m.kind === "reject");
  assert.deepEqual(reject.targets.map((t: any) => t.name), ["Specification: this gate again", "Concept", "Architecture"]); assert.equal(reject.note, true); assert.equal(v.moves.find((m: any) => m.kind === "approve").leads, "The work goes on to Work plan."); assert.deepEqual(v.not, ["Build it again", "Split it and revise"]);
  for (const [more, status, say] of [[{ kind: "reject", target: "1-concept" }, 400, /write a note/], [{ kind: "reject", note: "n" }, 400, /where the work goes/], [{ kind: "reject", note: "n", target: "9-pr" }, 422, /cannot send/], [{ kind: "restart", note: "n" }, 422, /does not take/], [{ kind: "approve", briefRef: undefined }, 400, /whole brief/], [{ kind: "approve", decider: "mara" }, 400, /does not know decider/], [{ kind: "approve", settings: { profile: "hybrid" } }, 422, /when a feature begins/], [{ kind: "approve", stateVersion: "x" }, 409, /changed since you read/]] as const) await assert.rejects(decide(x, v, more), (e: any) => e.status === status && say.test(e.message), JSON.stringify(more));
  assert.equal((await moves(x.store)).length, 3, "nothing was decided by any of them");
  const old = v; assert.equal((await decide(x, v, { kind: "reject", target: "1-concept", note: "the limit is missing" })).status, "committed"); const [last] = (await moves(x.store)).slice(-1); assert.deepEqual([last.gate, last.move, last.decidedBy], [v.gateId, "reject", ME]);
  v = await x.g.gate(old.gateId); assert.deepEqual([v.state, v.by, v.move, v.target, v.note], ["decided", "you", "rejected", "Concept", "the limit is missing"]); await assert.rejects(decide(x, old, { kind: "approve" }), (e: any) => e.status === 409); await assert.rejects(x.g.gate("gate:nobody:3-spec:1"), (e: any) => e.status === 404); await assert.rejects(x.g.gate("nonsense"), (e: any) => e.status === 404);
  v = await x.at("f", "3-spec"); assert.equal(v.round, 2); assert.match(JSON.stringify(v.parts[7]), /the limit is missing/);
}));
test("the Roadmap gate: settings that change are said once more, checked first, and written as the terminal does", () => shop(async (x) => {
  await x.f.tasks.create("first", "kiln.roadmap", { factory: "billing" }, { kind: "factory" }); let own: any; for (let i = 0; i < 100 && !own; i++) { await new Promise((r) => setTimeout(r, 30)); const e = (await showRecord(x.store)).find((y) => y.type === "gate.opened"); if (e) own = await x.g.gate(e.subject); } assert.deepEqual([own.question, own.round], ["Is the roadmap of billing right?", 1]);
  await x.f.walks.admit("a", "f", INTERFACE); const v = await x.at("f", "gate0"); assert.equal(v.question, "May f begin?"); assert.deepEqual([v.roadmap, v.settings.profile, v.settings.budgetUsd, v.settings.fixRounds], [true, "hybrid", 10, 2]); assert.ok(v.moves.some((m: any) => m.kind === "reject" && !m.targets));
  for (const settings of [{ profile: "anywhere" }, { budgetUsd: -1 }, { fixRounds: 9 }, { require: ["3-spec"] }, { tierOverrides: {} }]) await assert.rejects(decide(x, v, { kind: "approve", settings }), (e: any) => e.status === 400, JSON.stringify(settings)); await assert.rejects(decide(x, v, { kind: "approve", settings: { profile: "local-only" } }), (e: any) => e.status === 422 && !/egress|tier_/.test(e.message));
  const settings = { budgetUsd: 12.5, fixRounds: 1, profile: "hybrid" }, first = await decide(x, v, { kind: "approve", settings }); assert.deepEqual(first.seen.says, ["This factory may spend $12.50 in all. Until now: $10.00."]); assert.equal((await moves(x.store)).length, 0);
  await assert.rejects(decide(x, v, { kind: "approve", settings: { ...settings, budgetUsd: 11 }, confirmed: first.digest }), (e: any) => e.status === 409);
  const file = join(x.configDir, "factories", "billing.yaml"), was = readFileSync(file, "utf8"); writeFileSync(file, was.replace("factory_usd: 10.00", "factory_usd: 11.00")); await assert.rejects(decide(x, v, { kind: "approve", settings, confirmed: first.digest }), (e: any) => e.status === 409 && /Until now: \$11\.00/.test(JSON.stringify(e.more)), "somebody changed it meanwhile: what was shown is not true any more"); writeFileSync(file, was);
  assert.equal((await decide(x, v, { kind: "approve", settings, confirmed: first.digest })).status, "committed"); assert.match(readFileSync(join(x.configDir, "factories", "billing.yaml"), "utf8"), /12\.5/);
}));
test("Merge is said once more, and a plain approval is not", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", PLAIN); const v = await x.at("f", "9-pr"), first = await decide(x, v, { kind: "approve" }); assert.equal(first.seen.title, "Merge f?"); assert.equal((await decide(x, v, { kind: "approve", confirmed: first.digest })).status, "committed");
}));
test("more evidence and an opinion: the model, its place and its price first, no folder asked and none told", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", real("/work/of/f")); const v = await x.at("f", "6-review"); assert.deepEqual([v.evidence.can, v.evidence.model, v.evidence.place, v.evidence.price], [true, "judge-remote-strongest", "elsewhere, at anthropic-direct", "KILN does not know its price"]); assert.deepEqual([v.opinion.model, v.opinion.place, v.opinion.price], ["gemma4:4b", "on this machine", "nothing"]);
  x.asked.length = 0; const ev = { act: "more-evidence", gateId: v.gateId, key: x.n() }, first: any = await x.g.act(ev); assert.equal(first.seen.model.left, true); assert.equal(x.asked.length, 0, "nothing ran yet"); assert.equal(((await x.g.act({ ...ev, confirmed: first.digest })) as any).ready, true); assert.equal(x.asked.at(-1)!.workspace, "/work/of/f");
  assert.match(JSON.stringify((await x.g.gate(v.gateId) as any).parts[4]), /Evidence you asked for/); await assert.rejects(x.g.act({ ...ev, workspace: "/etc" }), (e: any) => e.status === 400);
  x.turn.next = (i) => ({ kind: "done", result: { label: i.role!, results: ["I would look at the limit."] } }); const op = { act: "opinion", gateId: v.gateId, key: x.n() }, o: any = await x.g.act(op); assert.equal(((await x.g.act({ ...op, confirmed: o.digest })) as any).text, "I would look at the limit.");
}));
test("handing over: only by who approved the Specification, once, and it can be ended", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", PLAIN); let v = await x.at("f", "3-spec"); await decide(x, v, { kind: "approve" }); v = await x.g.gate(v.gateId); assert.equal(v.handOver.state, "can"); assert.ok(!v.handOver.covers.includes("Merge") && v.handOver.withMerge.includes("Merge"));
  const h = { act: "hand-over", feature: "f", key: x.n() }, first: any = await x.g.act(h); assert.match(first.seen.says.join(" "), /The merge stays with you/); await assert.rejects(x.g.act({ ...h, merge: true, confirmed: first.digest }), (e: any) => e.status === 409); await x.g.act({ ...h, confirmed: first.digest });
  const now: any = await x.g.now(); assert.equal(now.features[0].handOver.state, "on"); await x.g.act({ act: "end-hand-over", feature: "f", key: x.n() }); assert.match(((await x.g.now()) as any).features[0]?.handOver.why ?? "you ended it", /you ended it/); await assert.rejects(x.g.act({ ...h, key: x.n() }), (e: any) => e.status === 409);
  await x.f.walks.admit("b", "g", PLAIN); const o = await x.at("g", "3-spec", "human@mara"); await drive(x.f, "g", (g) => (g.gateKey === "3-spec" ? { decidedBy: "human@mara" } : undefined)); assert.equal((await x.g.gate(o.gateId) as any).handOver.state, "cannot"); await assert.rejects(x.g.act({ act: "hand-over", feature: "g", key: x.n() }), /only the person who approved/);
}));
test("a command that waits: shown whole, allowed only as it was shown, and the step can be steered unless it judges", () => shop(async (x) => {
  const call = { id: "c1", name: "shell", arguments: { command: "rm -rf build\u202e # dliub" } }; let paused = false, hold!: (r: TurnResult) => void; const done = (i: TurnInput): TurnResult => ({ kind: "done", result: { label: i.role!, results: ["ok"] } });
  x.turn.next = (i) => { if (!paused) { paused = true; return { kind: "awaiting-approval", checkpoint: { ...i.checkpoint, awaitingDecision: call }, call }; } return new Promise((r) => { hold = r; }); };
  await x.f.walks.admit("a", "f", real("/w")); await drive(x.f, "f", (g) => (g.gateKey === "gate0" ? { decidedBy: ME } : undefined), 1).catch(() => {});
  const until = async (ok: (f: any) => boolean): Promise<any> => { for (let i = 0; i < 400; i++) { const f = ((await x.g.now()) as any).features[0]; if (f && ok(f)) return f; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`it did not come: ${JSON.stringify(((await x.g.now()) as any)).slice(0, 1500)} ${JSON.stringify(await withReader(x.store, async (r) => (await r.tasks({ kind: "kiln.unit" })))).slice(0, 900)}`); };
  const f = await until((y) => y.command); assert.deepEqual(f.command.says, [{ name: "command", text: "rm -rf build<U+202E> # dliub" }]); assert.equal(f.command.hidden, 1, "nothing in a command can hide"); assert.equal(f.step.role, "worker"); assert.equal(f.step.judge, false); assert.equal(f.step.place, "on this machine"); const a = { act: "command", unit: f.command.unit, callId: "c1", tool: "shell", decision: "allow", digest: f.command.digest };
  await assert.rejects(x.g.decide({ ...a, digest: "other" }), (e: any) => e.status === 409 && /Nothing was allowed/.test(e.message)); await assert.rejects(x.g.decide({ ...a, decision: "maybe" }), (e: any) => e.status === 400); await x.g.decide(a); const g = await until((y) => !y.command && y.step && hold !== undefined);
  await x.g.act({ act: "steer", unit: g.step.unit, text: "use the setting" }); assert.equal(await withReader(x.store, async (r) => (await r.snapshot<any>("kiln.steer" as never, String(g.step.unit))).entries[0].by), ME); await assert.rejects(x.g.act({ act: "steer", unit: g.step.unit, text: " " }), (e: any) => e.status === 400); hold(done({ role: "worker" } as never)); x.turn.next = done;
}));
test("sending a feature back at any time: only to places before, with a note, said once more; the open gate is withdrawn and not decided", () => shop(async (x) => {
  await x.f.walks.admit("a", "f", PLAIN); await x.at("f", "4-plan"); const f = ((await x.g.now()) as any).features[0]; assert.deepEqual(f.sendBack.map((s: any) => s.name), ["Concept", "Architecture", "Specification"]); assert.equal(f.gate.name, "Work plan"); assert.deepEqual(f.next, ["Implementation", "Code review", "Verification"]);
  const a = { act: "send-back", feature: "f", key: x.n(), target: "2-architecture", note: "too big" }; await assert.rejects(x.g.decide({ ...a, note: "" }), (e: any) => e.status === 400); await assert.rejects(x.g.decide({ ...a, target: "8-docs" }), (e: any) => e.status === 422);
  const first: any = await x.g.decide(a); assert.match(first.seen.says.join(" "), /withdrawn/); await x.g.decide({ ...a, confirmed: first.digest }); const v = await x.at("f", "2-architecture"); assert.equal(v.round, 2); assert.match(JSON.stringify(v.parts[7]), /too big/); assert.equal((await moves(x.store)).filter((m) => /4-plan/.test(m.gate)).length, 0);
}));
test("a gate is handed to another Decider of this workshop, and to nobody else; whoever could decide still can", () => shop(async (x) => {
  const file = join(x.configDir, "workshop.yaml"), roster = (all: string): void => writeFileSync(file, `name: w\nowner: anna\nroster:\n${all}`); roster("  - person: anna\n    roles: [Decider]\n"); await x.f.walks.admit("a", "f", real(x.configDir)); const alone = await x.at("f", "3-spec"); assert.deepEqual([alone.others.can, alone.others.to, alone.others.team], [[], null, false]);
  roster("  - person: anna\n    roles: [Decider]\n  - person: human@mara\n    roles: [Decider]\n  - person: human@ben\n    roles: [Observer]\n"); const v = await x.g.gate(alone.gateId); assert.deepEqual(v.others.can.map((p: any) => p.name), ["mara"]);
  const to = (who: unknown): Promise<any> => x.g.act({ act: "to-colleague", gateId: v.gateId, key: x.n(), to: who }); for (const no of ["human@ben", "human@anna", "nobody", undefined]) await assert.rejects(to(no), (e: any) => e.status === 400); assert.equal((await to("human@mara")).to, "mara");
  const now = await x.g.gate(v.gateId); assert.deepEqual([now.others.to, now.others.by], ["mara", "you"]); const ev = (await showRecord(x.store)).filter((e) => e.type === "gate.hand-over"); assert.deepEqual(ev.map((e) => [e.actor, (e.data as any).to]), [[ME, "human@mara"]]); assert.equal((await decide(x, now, { kind: "approve" })).done, "approve");
}));
