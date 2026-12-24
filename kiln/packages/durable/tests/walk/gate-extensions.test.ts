// r14 T013 (+ T032): the gate's extended shape. A gate opened for a WALK stores what it was opened to accept (the kinds that need a note, the targets a reject may name) and `submitMove` judges a move
// against that stored document — by name, writing nothing on a refusal. A gate opened the r13 way behaves exactly as r13's (their tests run unchanged).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { briefRef, canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { checkRoadmap } from "#durable/tasks/validate.ts";
import type { GateSpec, Move, Refusal } from "#durable/types.ts";
import { checkInvariants } from "../proof/support/oracle.ts";
import { withConfiguredFactory } from "./support.ts";
import { latestConfigEventsByFile } from "#durable/record/config-events.ts";
import { readConfig } from "#record/config/read.ts";

const BRIEF = { title: "a brief" };
const REF = briefRef(BRIEF);
// r20: BRIEF is opaque (no `fix` field), so every non-gate0 gate this file opens has the SAME live-facts digest — liveFactsOf's own no-fix shape (walk/full-brief.ts), computed here the same way move.ts does.
const SV = sha256Hex(canonicalJson({ applicability: null, recross: null, triage: null, fix: null, evidenceGrants: [] }));
// r22: gate0's own stateVersion is bound to the latest passing roadmap version instead (FR-040-045) — both null here since no version is ever produced in this file's gate0 tests.
const SV0 = sha256Hex(canonicalJson({ roadmapVersionId: null, roadmapChecked: null }));
const mv = (over: Partial<Move> = {}): Move => ({ kind: "approve", decidedBy: "human@test", briefRef: REF, stateVersion: SV, ...over });
const mv0 = (over: Partial<Move> = {}): Move => ({ kind: "approve", decidedBy: "human@test", briefRef: REF, stateVersion: SV0, ...over });

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k14-ext-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
const open = (f: Factory, gateId: string, over: Partial<GateSpec>) => f.gates.open(`open:${gateId}`, { gateId, gateKey: "7-verification", flow: "v2", brief: BRIEF, openedBy: "factory", ...over });
const refusedWith = (r: { status: string }, reason: string, text: RegExp): void => {
  assert.equal(r.status, "refused", JSON.stringify(r));
  assert.equal((r as Refusal).reason, reason);
  assert.match((r as Refusal).detail ?? "", text);
};
const untouched = async (f: Factory, gateId: string): Promise<void> => {
  assert.deepEqual(await f.gates.state(gateId), { state: "waiting" }, "a refusal changes nothing");
  const i = await f.inspect(gateId);
  assert.deepEqual(i.records, []);
  assert.deepEqual(checkInvariants(i), []);
};

test("a walk gate stores noteRequired and returnsTo once, at opening; a gate opened the r13 way stores none", () => withFactory(async (f) => {
  const w = await open(f, "gate:f:7-verification:1", { returnsTo: ["3-spec", "@build"] });
  assert.equal(w.status, "opened");
  if (w.status === "opened") {
    assert.deepEqual(w.gate.noteRequired, ["reject"]);
    assert.deepEqual(w.gate.returnsTo, ["3-spec", "@build"]);
  }
  const old = await open(f, "gate:f:7-verification:2", {});
  if (old.status === "opened") assert.deepEqual([old.gate.noteRequired, old.gate.returnsTo], [[], []], "no walk semantics unless asked");
  assert.equal((await open(f, "gate:f:7-verification:3", { returnsTo: [""] as never })).status, "refused");
}));

test("a corrective move needs a note: missing, blank and non-string are refused by name; a real note commits and is stored", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: [] });
  for (const note of [undefined, "", "   "]) refusedWith(await f.gates.submit(G, "k", mv({ kind: "reject", note })), "invalid-move", /needs a note/);
  refusedWith(await f.gates.submit(G, "k", mv({ kind: "reject", note: 7 as never })), "invalid-move", /the note is a string/);
  await untouched(f, G);
  const ok = await f.gates.submit(G, "k", mv({ kind: "reject", note: "the verifier saw req 3 fail" }));
  assert.equal(ok.status, "committed");
  if (ok.status === "committed") assert.equal(ok.record.move.note, "the verifier saw req 3 fail");
}));

test("an approve may carry a note and it is still an approve (not a new kind)", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: [] });
  const ok = await f.gates.submit(G, "k", mv({ note: "ship it, minor nits" }));
  assert.equal(ok.status, "committed");
  if (ok.status === "committed") assert.deepEqual([ok.record.move.kind, ok.record.move.note], ["approve", "ship it, minor nits"]);
}));

test("a target belongs to a reject and must be one the gate was opened to accept (its own gate always may be named)", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: ["3-spec", "@build"] });
  refusedWith(await f.gates.submit(G, "k", mv({ target: "3-spec" })), "invalid-move", /a target belongs to a reject/);
  refusedWith(await f.gates.submit(G, "k", mv({ kind: "reject", note: "n", target: "1-concept" })), "invalid-move", /"1-concept" is not a place this gate can send work \(allowed: 7-verification, 3-spec, @build\)/);
  refusedWith(await f.gates.submit(G, "k", mv({ kind: "reject", note: "n", target: "roadmap" })), "invalid-move", /not a place this gate can send work/);
  refusedWith(await f.gates.submit(G, "k", mv({ kind: "reject", note: "n", target: 3 as never })), "invalid-move", /the target is a gate key/);
  await untouched(f, G);
  const ok = await f.gates.submit(G, "k", mv({ kind: "reject", note: "the yardstick is wrong", target: "3-spec" }));
  assert.equal(ok.status, "committed");
  if (ok.status === "committed") assert.equal(ok.record.move.target, "3-spec");
  const own = "gate:f:7-verification:9";
  await open(f, own, { returnsTo: [] });
  assert.equal((await f.gates.submit(own, "k2", mv({ kind: "reject", note: "again", target: "7-verification" }))).status, "committed", "naming the gate's own key is the same as naming nothing");
}));

test("admit belongs to the Roadmap gate's approve; its cap, flags and required gates are checked by name", () => withFactory(async (f) => {
  const V = "gate:f:7-verification:1";
  await open(f, V, { returnsTo: [] });
  refusedWith(await f.gates.submit(V, "k", mv({ admit: {} })), "invalid-move", /admit belongs to the Roadmap gate's approve/);
  const G = "gate:f:gate0:1";
  await open(f, G, { gateKey: "gate0", returnsTo: [] });
  refusedWith(await f.gates.submit(G, "k", mv0({ kind: "revise", note: "n", admit: {} })), "invalid-move", /admit belongs to the Roadmap gate's approve/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { fixRounds: 4 as never } })), "invalid-move", /fixRounds must be 0, 1, 2 or 3/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { fixRounds: -1 as never } })), "invalid-move", /fixRounds must be 0, 1, 2 or 3/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { overrideTriage: "yes" as never } })), "invalid-move", /overrideTriage is true or false/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { require: ["3-spec"] } })), "invalid-move", /"3-spec" is not a gate a person can require \(only the conditional gates: 2a-experience, 6a-ui-review\)/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { require: ["gate0"] } })), "invalid-move", /not a gate a person can require/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { require: "2a-experience" as never } })), "invalid-move", /require is a list/);
  refusedWith(await f.gates.submit(G, "k", mv0({ admit: { delegation: { to: "x" } } as never })), "invalid-move", /admit has no field delegation/);
  await untouched(f, G);
  const ok = await f.gates.submit(G, "k", mv0({ admit: { require: ["2a-experience"], overrideTriage: true, fixRounds: 1 } }));
  assert.equal(ok.status, "committed");
  if (ok.status === "committed") assert.deepEqual(ok.record.move.admit, { require: ["2a-experience"], overrideTriage: true, fixRounds: 1 });
}));

test("mitigate is the factory's: a person's attempt is refused with its own reason, wherever it is sent", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: [] });
  refusedWith(await f.gates.submit(G, "k", mv({ kind: "mitigate" })), "invalid-move", /"mitigate" is not a move a person can make/);
  await untouched(f, G);
}));

// r33 (data-model.md §3, research.md R2, T022): a factory's own profile, decided at admission, is a real,
// durable, attributed decision — not a theoretical field. An ISOLATED scratch `kiln.config/` (never the
// repository's own) so this file's own write of `factories/<name>.yaml` touches nothing but a tmp dir.
const validFixture = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url));
function scratchConfigDir(dest: string): void {
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validFixture, "providers", "ollama-local.yaml"), "utf8"));
}
async function withScratchFactory(run: (f: Factory, store: string, configDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k33-factory-settings-"));
  const configDir = join(dir, "cfg");
  scratchConfigDir(configDir);
  try {
    await withConfiguredFactory(configDir, (f, store) => run(f, store, configDir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("T022: a factory with no factories/<name>.yaml at all behaves as local-only (kiln check config passes with no factory file present)", () => withScratchFactory(async (_f, _store, configDir) => {
  assert.equal(existsSync(join(configDir, "factories")), false, "no factories/ dir at all yet");
  const parsed = readConfig(configDir);
  assert.equal(parsed.factories.size, 0, "absent means local-only — nothing to declare");
}));

test("T022: a gate0 approve move carrying factorySettings writes factories/<name>.yaml and commits config.changed; a later kiln factory set-profile changes it again, recorded identically", () => withScratchFactory(async (f, store, configDir) => {
  const G = "gate:f:gate0:1";
  await open(f, G, { gateKey: "gate0", returnsTo: [] });
  const ok = await f.gates.submit(G, "k", mv0({ admit: { factorySettings: { profile: "hybrid" } } }));
  assert.equal(ok.status, "committed", JSON.stringify(ok));
  if (ok.status === "committed") assert.deepEqual(ok.record.move.admit, { factorySettings: { profile: "hybrid" } });

  const written = readFileSync(join(configDir, "factories", "default.yaml"), "utf8");
  assert.match(written, /profile:\s*hybrid/);
  const parsedAfter = readConfig(configDir);
  assert.equal(parsedAfter.factories.get("default")?.profile, "hybrid");

  const events = await latestConfigEventsByFile(store);
  const committed = events.get(join("factories", "default.yaml"));
  assert.ok(committed, `expected a config.changed for factories/default.yaml\n${JSON.stringify([...events.keys()])}`);
  assert.equal(committed!.type, "config.changed");
  assert.equal(committed!.actor, "human@test");

  // T021: "a recorded command" outside any gate — the exact same write-then-check-then-apply path, called a
  // second time, directly (never a second seam).
  const { prepareFactorySettings } = await import("#record/config/factory-settings.ts");
  const { writeFactoryFile } = await import("#record/config/read.ts");
  const { applyConfigChange } = await import("#durable/record/config-apply.ts");
  const prepared = prepareFactorySettings(configDir, "default", { profile: "remote-first" });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  if (prepared.ok) writeFactoryFile(configDir, "default", prepared.file);
  const applied = await applyConfigChange(store, configDir, "human@cli");
  assert.ok("applied" in applied, JSON.stringify(applied));

  const parsedFinal = readConfig(configDir);
  assert.equal(parsedFinal.factories.get("default")?.profile, "remote-first");
  const eventsAfter = await latestConfigEventsByFile(store);
  const committedAfter = eventsAfter.get(join("factories", "default.yaml"));
  assert.equal(committedAfter!.actor, "human@cli", "the SAME seam, recorded identically — just a different actor this time");
}));

test("equality covers the new fields: a changed note under the same key is a key-conflict; an equal move with note and target is a repeat", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: ["3-spec"] });
  const move = mv({ kind: "reject", note: "first", target: "3-spec" });
  const a = await f.gates.submit(G, "k1", move);
  assert.equal(a.status, "committed");
  const again = await f.gates.submit(G, "k1", { target: "3-spec", note: "first", briefRef: REF, stateVersion: SV, decidedBy: "human@test", kind: "reject" });
  assert.equal(again.status, "repeat", "key order never matters");
  const changed = await f.gates.submit(G, "k1", mv({ kind: "reject", note: "second", target: "3-spec" }));
  assert.equal(changed.status, "refused");
  assert.equal((changed as Refusal).reason, "key-conflict");
  const other = await f.gates.submit(G, "k2", mv({ kind: "reject", note: "first", target: "3-spec" }));
  assert.equal((other as Refusal).reason, "stale", "another key after the gate settled is stale, as in r13");
}));

test("a gate opened the r13 way needs no note (r13's tests stay as they were)", () => withFactory(async (f) => {
  const G = "gate:old:gate0:1";
  await open(f, G, { gateKey: "gate0" });
  assert.equal((await f.gates.submit(G, "k", mv0({ kind: "reject" }))).status, "committed");
}));

test("there is no delegation anywhere on a move or on the Roadmap task (constitution VI)", () => {
  const types = readFileSync(new URL("../../src/types.ts", import.meta.url), "utf8");
  const move = /export interface Move \{[\s\S]*?\n\}/.exec(types)?.[0];
  const admit = /export interface Admit \{[\s\S]*?\n\}/.exec(types)?.[0];
  assert.ok(move && admit, "could not find the Move/Admit declarations — refusing to pass without them");
  assert.doesNotMatch(move!, /deleg/i);
  assert.doesNotMatch(admit!, /deleg/i);
  assert.match(checkRoadmap({ factory: "f", delegation: { to: "x" } }) ?? "", /unknown field: delegation.*accepts no delegation/);
});

test("an unknown field on a move is neither stored nor part of a repeat (a delegation smuggled in is dropped)", () => withFactory(async (f) => {
  const G = "gate:f:7-verification:1";
  await open(f, G, { returnsTo: [] });
  const ok = await f.gates.submit(G, "k", { ...mv(), delegation: { by: "x" } } as never);
  assert.equal(ok.status, "committed");
  if (ok.status === "committed") assert.deepEqual(Object.keys(ok.record.move).sort(), ["briefRef", "decidedBy", "kind", "stateVersion"]);
}));

// ── T032: a gate of a WALK is bound to its feature in the opening commit ───────────────────────────────────────────────────────────────────────────────────────────────────
import { mkdtempSync as mk2, rmSync as rm2 } from "node:fs";
import { tmpdir as tmp2 } from "node:os";
import { join as join2 } from "node:path";
import type { WalkDoc } from "#durable/walk/doc.ts";
import { WALK_SEED } from "#durable/walk/doc.ts";

test("opening a walk gate records it as the feature's open gate in the SAME commit — an injected failure inside the opening leaves neither", async () => {
  const dir = mk2(join2(tmp2(), "k14-bind-"));
  let armed = true;
  const f = await openFactory({ store: join2(dir, "s"), hooks: { at(p) { if (armed && p === "open.after-write") throw new Error("injected: the opening dies mid-commit"); }, fault() {} } });
  try {
    await f.ready;
    const spec = { gateId: "gate:w:1-concept:1", gateKey: "1-concept" as const, flow: "v2" as const, brief: BRIEF, openedBy: "factory", returnsTo: [] as never[], walk: { feature: "w" } };
    const first = await f.gates.open("o1", spec);
    assert.equal(first.status, "refused", "the opening failed");
    assert.equal((await f.gates.state(spec.gateId)).state, "unknown", "no gate");
    const after = await f.inspect();
    assert.equal(after.outbox.some((e) => e.type === "gate.opened"), false);
    // and no feature binding either: a probe reading the walk document through a command sees no openGateId
    const probe = await f.commands.run("probe1", "probe", {}, async (tx) => ({ id: (await tx.doc<WalkDoc>("kiln.walk", "w", WALK_SEED("w"))).openGateId ?? null }));
    assert.deepEqual(probe.status === "applied" ? probe.result : null, { id: null });
    armed = false;
    const second = await f.gates.open("o1", spec);
    assert.equal(second.status, "opened", "the same key opens it once the fault is gone");
    const p2 = await f.commands.run("probe2", "probe", {}, async (tx) => ({ id: (await tx.doc<WalkDoc>("kiln.walk", "w", WALK_SEED("w"))).openGateId ?? null }));
    assert.deepEqual(p2.status === "applied" ? p2.result : null, { id: spec.gateId });
  } finally {
    await f.close().catch(() => {});
    rm2(dir, { recursive: true, force: true });
  }
});

test("a feature-level move waiting to be consumed refuses the opening of the next walk gate (stale, naming the move's key) and leaves no gate", () => withFactory(async (f) => {
  const held = await f.commands.run("hold1", "walk.hold", {}, async (tx) => {
    const w = await tx.doc<WalkDoc>("kiln.walk", "w2", WALK_SEED("w2"));
    w.pending = { key: "feature-move-1", move: { kind: "reject", decidedBy: "human@test", target: "1-concept", note: "back" }, decidedAt: 1, effect: "recorded" };
    return { ok: true };
  });
  assert.equal(held.status, "applied");
  const r = await f.gates.open("o1", { gateId: "gate:w2:2-architecture:1", gateKey: "2-architecture", flow: "v2", brief: BRIEF, openedBy: "factory", returnsTo: [], walk: { feature: "w2" } });
  assert.equal(r.status, "refused");
  assert.equal((r as Refusal).reason, "stale");
  assert.equal((r as Refusal).winner, "feature-move-1");
  assert.match((r as Refusal).detail ?? "", /feature-moved/);
  assert.equal((await f.gates.state("gate:w2:2-architecture:1")).state, "unknown", "no gate was opened");
  // a gate opened WITHOUT `walk` is unaffected by the pending move
  assert.equal((await f.gates.open("o2", { gateId: "gate:other:gate0:1", gateKey: "gate0", flow: "v2", brief: BRIEF, openedBy: "factory" })).status, "opened");
}));

test("r35: the Merge gate is not approved while the branch holds a spike's code; a reject is, and what was settled before stays settled", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k35-gate-")), G = "gate:f:9-pr:1";
  let why: string | null = "this branch holds code from a spike";
  const asked: string[] = [], none = async () => [];
  const f = await openFactory({ store: join(dir, "s"), pullRequest: { spikeCode: async (feature) => { asked.push(feature); return why; }, open: async () => ({ status: "no-remote" }), teammateEdits: none, requiredChecks: none, postReview: async () => ({ status: "posted" }), queuePosition: async () => "no-queue" } });
  try {
    await f.ready;
    await open(f, G, { gateKey: "9-pr", returnsTo: [] });
    refusedWith(await f.gates.submit(G, "k", mv()), "invalid-move", /code from a spike/);
    await untouched(f, G);
    why = null;
    assert.equal((await f.gates.submit(G, "k", mv())).status, "committed");
    why = "a spike was found later";
    assert.notEqual((await f.gates.submit(G, "k", mv())).status, "refused", "the same move again gets the answer it had");
    assert.deepEqual(asked, ["f", "f"]);
    why = "this branch holds code from a spike";
    const H = "gate:g:9-pr:1"; await open(f, H, { gateKey: "9-pr", returnsTo: [] });
    assert.equal((await f.gates.submit(H, "k", mv({ kind: "reject", note: "it came from a spike" }))).status, "committed");
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
