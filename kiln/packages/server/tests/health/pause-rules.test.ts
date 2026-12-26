// r27 (FR-027, data-model.md §6, T038): `shouldHold`'s real logic — a rule's `when` (a bare conditionKey)
// matches whenever a signal with that conditionKey is currently open in this host's own store; the first
// matching rule's `action` wins; with no match, or no rules at all, `shouldHold` never holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { type Limits, createHealthApi, EGRESS_BLOCKED_CONDITION_KEY, FACTORY_BUDGET_CONDITION_KEY, MODEL_UNREACHABLE_CONDITION_KEY, parsePauseRules, REMOTE_JUDGE_BUDGET_CONDITION_KEY, ROW_BUDGET_CONDITION_KEY, shouldHoldFor, type PauseRule } from "#server/health/pause-rules.ts";
import type { HealthConfigFile } from "#record/config/read.ts";

function withHost<T>(run: (hostDir: string, store: WorkshopStore) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "k27-pause-rules-"));
  const hostDir = join(dir, "host");
  const store = new WorkshopStore(hostDir);
  try {
    return run(hostDir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const PAUSE_ON_LOAD_TIMEOUT: PauseRule = { name: "pause-on-load-timeout", when: "slow-model-load", action: "pause" };
const HOLD_ON_ORPHAN: PauseRule = { name: "hold-on-orphan", when: "orphaned-worktree", action: "hold" };

test("with no rules at all, shouldHoldFor never holds, even with signals open", () =>
  withHost((hostDir, store) => {
    raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    assert.equal(shouldHoldFor(store, []), null);
  }));

test("with a rule configured but no matching signal open, shouldHoldFor never holds", () =>
  withHost((_hostDir, store) => {
    assert.equal(shouldHoldFor(store, [PAUSE_ON_LOAD_TIMEOUT]), null);
  }));

test("a rule whose conditionKey is currently open returns its own action", () =>
  withHost((hostDir, store) => {
    raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    assert.equal(shouldHoldFor(store, [PAUSE_ON_LOAD_TIMEOUT]), "pause");
  }));

test("once the signal resolves, shouldHoldFor stops holding — a live predicate, never a stored decision", () =>
  withHost((hostDir, store) => {
    const raised = raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    assert.equal(shouldHoldFor(store, [PAUSE_ON_LOAD_TIMEOUT]), "pause");
    store.resolveSignal(raised.id, 2);
    assert.equal(shouldHoldFor(store, [PAUSE_ON_LOAD_TIMEOUT]), null);
  }));

test("the first matching rule wins when several are configured", () =>
  withHost((hostDir, store) => {
    raiseSignal(hostDir, store, { domain: "bench", conditionKey: "orphaned-worktree", subject: "factory:f1", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    assert.equal(shouldHoldFor(store, [PAUSE_ON_LOAD_TIMEOUT, HOLD_ON_ORPHAN]), "hold");
  }));

test("parsePauseRules reads an already-validated HealthConfigFile's rules into typed PauseRule objects", () => {
  const health: HealthConfigFile = { rules: [{ name: "r1", when: "slow-model-load", action: "pause" }], tickIntervalMs: undefined, stillLearningBelow: undefined, farOutsideDeviations: undefined, unknownSinceMissedTicks: undefined, file: "health.yaml", raw: {} };
  assert.deepEqual(parsePauseRules(health), [{ name: "r1", when: "slow-model-load", action: "pause" }]);
});

test("parsePauseRules with no health.yaml at all returns no rules", () => {
  assert.deepEqual(parsePauseRules(undefined), []);
});

test("createHealthApi's shouldHold logs the matched rule's own name once per change, never once per poll (Acceptance Scenario US3.7)", () =>
  withHost((hostDir, store) => {
    const logged: string[] = [];
    const api = createHealthApi(hostDir, store, [PAUSE_ON_LOAD_TIMEOUT, HOLD_ON_ORPHAN], (line) => logged.push(line));
    assert.equal(api.shouldHold("f"), null);
    assert.deepEqual(logged, [], "nothing to attribute while nothing holds");

    raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    api.shouldHold("f");
    api.shouldHold("f"); // a second poll of the SAME still-held condition
    assert.equal(logged.length, 1, "logged once, not once per poll");
    assert.match(logged[0], /pause-on-load-timeout/);

    raiseSignal(hostDir, store, { domain: "bench", conditionKey: "orphaned-worktree", subject: "factory:f1", headline: "h2", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 2);
    // the first rule still matches (its own signal is still open) — the match has not changed, so no new log line
    api.shouldHold("f");
    assert.equal(logged.length, 1);
  }));

// ── r45 (data-model.md §7, FR-020/021): the single, global remote-judge budget ──────────────────────────────

test("reportRemoteJudgeRequest accumulates cost and raises REMOTE_JUDGE_BUDGET_CONDITION_KEY once the configured ceiling is reached", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, [], undefined, 0.05);
    api.reportRemoteJudgeRequest!({ role: "architecture-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-opus-5-5", provider: "anthropic", cost: 0.02, mismatch: false });
    assert.equal(store.listSignals().find((s) => s.conditionKey === REMOTE_JUDGE_BUDGET_CONDITION_KEY), undefined, "not reached yet");
    api.reportRemoteJudgeRequest!({ role: "design-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-opus-5-5", provider: "anthropic", cost: 0.04, mismatch: false });
    const signal = store.listSignals().find((s) => s.conditionKey === REMOTE_JUDGE_BUDGET_CONDITION_KEY);
    assert.ok(signal, "the ceiling was crossed (0.02 + 0.04 >= 0.05) but no signal was raised");
    assert.equal(signal!.domain, "remote-judge");
    assert.equal(signal!.subject, "budget");
    assert.equal(signal!.brokenGuarantee, false);
  }));

test("a pause rule bound to REMOTE_JUDGE_BUDGET_CONDITION_KEY holds the next judged phase once the budget is reached — the SAME shouldHold mechanism, no new call site", () =>
  withHost((hostDir, store) => {
    const rule: PauseRule = { name: "pause-on-remote-judge-budget", when: REMOTE_JUDGE_BUDGET_CONDITION_KEY, action: "pause" };
    const api = createHealthApi(hostDir, store, [rule], undefined, 0.01);
    assert.equal(api.shouldHold("gate"), null);
    api.reportRemoteJudgeRequest!({ role: "architecture-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-opus-5-5", provider: "anthropic", cost: 0.02, mismatch: false });
    assert.equal(api.shouldHold("gate"), "pause");
  }));

test("with no remoteJudgeBudgetUsd configured at all, reportRemoteJudgeRequest never raises anything, however much cost accrues", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []);
    for (let i = 0; i < 5; i++) api.reportRemoteJudgeRequest!({ role: "architecture-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-opus-5-5", provider: "anthropic", cost: 100, mismatch: false });
    assert.equal(store.listSignals().length, 0);
  }));

test("createHealthApi's shouldHold consults the SAME store live, and its reportBrokenGuarantee raises a real permanent signal", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, [PAUSE_ON_LOAD_TIMEOUT]);
    assert.equal(api.shouldHold("any-feature"), null);
    raiseSignal(hostDir, store, { domain: "models", conditionKey: "slow-model-load", subject: "model:x", headline: "h", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1);
    assert.equal(api.shouldHold("any-feature"), "pause");
    api.reportBrokenGuarantee({ condition: "model-outside-residency", subject: "model:y", headline: "h2", whyItMatters: "w2", evidence: {}, directorAction: null });
    const broken = store.listSignals().find((s) => s.conditionKey === "model-outside-residency");
    assert.ok(broken);
    assert.equal(broken!.brokenGuarantee, true);
    assert.equal(broken!.severity, "critical");
  }));

// ── r33 (T032/T033, data-model.md §8/§9, research.md R6): the general, per-factory-and-per-row budget ────────

const record = (over: Partial<Parameters<NonNullable<ReturnType<typeof createHealthApi>["recordModelRequest"]>>[0]> = {}) => ({
  role: "worker", requestedModel: "gemma4:12b", servedModel: "gemma4:12b", provider: "ollama-local",
  locality: "local" as const, factory: "billing", row: "r61", tokens: { input: 100, output: 50 }, costUsd: 0.02, mismatch: false,
  ...over,
});

test("a factory-level and a row-level budget are tracked independently — crossing one never raises the other's signal", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, [], undefined, undefined, { factoryUsd: 0.1, rows: { r61: 1000 } });
    api.recordModelRequest!(record({ costUsd: 0.06 }));
    api.recordModelRequest!(record({ costUsd: 0.06 }));
    assert.ok(store.listSignals().find((s) => s.conditionKey === FACTORY_BUDGET_CONDITION_KEY), "factory ceiling (0.1) was crossed (0.06 + 0.06)");
    assert.equal(store.listSignals().find((s) => s.conditionKey === ROW_BUDGET_CONDITION_KEY), undefined, "the row's own ceiling (1000) is nowhere close");
  }));

test("a row-level budget reached raises ROW_BUDGET_CONDITION_KEY independently of the factory's own, much higher ceiling", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, [], undefined, undefined, { factoryUsd: 1000, rows: { r61: 0.1 } });
    api.recordModelRequest!(record({ costUsd: 0.06 }));
    api.recordModelRequest!(record({ costUsd: 0.06 }));
    assert.ok(store.listSignals().find((s) => s.conditionKey === ROW_BUDGET_CONDITION_KEY));
    assert.equal(store.listSignals().find((s) => s.conditionKey === FACTORY_BUDGET_CONDITION_KEY), undefined);
  }));

test("a different row under the SAME factory never counts toward the first row's own ceiling", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, [], undefined, undefined, { rows: { r61: 0.1, r62: 0.1 } });
    api.recordModelRequest!(record({ row: "r61", costUsd: 0.06 }));
    api.recordModelRequest!(record({ row: "r62", costUsd: 0.06 }));
    assert.equal(store.listSignals().filter((s) => s.conditionKey === ROW_BUDGET_CONDITION_KEY).length, 0, "neither row alone reached its own 0.1 ceiling");
  }));

test("with no budget configured at all, recordModelRequest commits the event but never raises a budget signal", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []);
    api.recordModelRequest!(record({ costUsd: 1_000_000 }));
    assert.equal(store.listSignals().length, 0);
  }));

test("the pause survives a simulated restart — a fresh createHealthApi call, reading the SAME event log, sees the SAME cumulative spend", () =>
  withHost((hostDir, store) => {
    const budget = { factoryUsd: 0.1, rows: {} };
    const before = createHealthApi(hostDir, store, [], undefined, undefined, budget);
    before.recordModelRequest!(record({ costUsd: 0.06 }));
    // "restart": a brand-new createHealthApi call, no in-memory state carried over — only hostDir/store (the log) is shared.
    const after = createHealthApi(hostDir, store, [], undefined, undefined, budget);
    assert.equal(store.listSignals().find((s) => s.conditionKey === FACTORY_BUDGET_CONDITION_KEY), undefined, "not reached yet (0.06 of 0.1)");
    after.recordModelRequest!(record({ costUsd: 0.06 }));
    assert.ok(store.listSignals().find((s) => s.conditionKey === FACTORY_BUDGET_CONDITION_KEY), "the fresh instance's own query saw the FIRST instance's own committed spend (0.06 + 0.06 >= 0.1)");
  }));

test("reportEgressBlocked raises a named, attributed EGRESS_BLOCKED_CONDITION_KEY signal — visibility only, not a second gate", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []);
    api.reportEgressBlocked!({ role: "architecture-critic", reason: "egress.blocked: role \"architecture-critic\"'s request matches no declared egress rule" });
    const signal = store.listSignals().find((s) => s.conditionKey === EGRESS_BLOCKED_CONDITION_KEY);
    assert.ok(signal);
    assert.equal(signal!.subject, "role:architecture-critic");
  }));

test("reportModelUnreachable raises a named, attributed MODEL_UNREACHABLE_CONDITION_KEY signal", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []);
    api.reportModelUnreachable!({ role: "worker", model: "team-vllm-70b", reason: "unreachable: connect ECONNREFUSED" });
    const signal = store.listSignals().find((s) => s.conditionKey === MODEL_UNREACHABLE_CONDITION_KEY);
    assert.ok(signal);
    assert.equal(signal!.subject, "role:worker");
  }));

test("reportModelFallback commits a model.fallback-shaped log line, raising no signal of its own (a sanctioned switch, not a problem)", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []);
    api.reportModelFallback!({ role: "worker", fromTier: "standard", toTier: "cheap", fromModel: "gemma4:12b", toModel: "gemma4:4b", reason: "unreachable" });
    assert.equal(store.listSignals().length, 0);
  }));

// ── limits read while the factory runs (2026-12-24: until then nothing in `kiln owner` made this port, and a limit stopped nothing) ──
const live = (hostDir: string, store: WorkshopStore, limits: Limits, factory = "billing", rules: PauseRule[] = []) =>
  createHealthApi(hostDir, store, [], () => {}, undefined, undefined, { factory, limits: () => limits, rules: () => rules, isJudge: (role) => role === "code-reviewer" });
const judge = (costUsd: number, over = {}) => record({ role: "code-reviewer", locality: "remote", provider: "openrouter", costUsd, ...over });
const spend = (api: ReturnType<typeof live>, r: ReturnType<typeof record>) => { api.recordModelRequest!(r); if (r.locality === "remote") api.reportRemoteJudgeRequest!({ role: r.role, requestedModel: r.requestedModel, servedModel: r.servedModel, provider: r.provider, cost: r.costUsd, mismatch: false }); };

test("a reached budget for judges pauses without a rule, counts each cost once, and a restart does not begin again at nothing", () =>
  withHost((hostDir, store) => {
    const l: Limits = { judgesUsd: 0.1 }, a = live(hostDir, store, l);
    spend(a, judge(0.06));
    assert.equal(a.shouldHold("r61"), null, "0.06 of 0.1: counted twice it would be over");
    const b = live(hostDir, store, l); // a restart
    spend(b, judge(0.06));
    assert.equal(b.shouldHold("r61"), "pause");
    assert.equal(live(hostDir, store, l).shouldHold("r61"), "pause", "nor does a restart let it go");
  }));

test("raising a limit lets the work go on, and settles what was said about it", () =>
  withHost((hostDir, store) => {
    const l: Limits = { judgesUsd: 0.1 }, a = live(hostDir, store, l);
    spend(a, judge(0.2)); assert.equal(a.shouldHold("r61"), "pause");
    l.judgesUsd = 1;
    assert.equal(a.shouldHold("r61"), null); assert.deepEqual(store.listSignals(), []);
  }));

test("the judges' budget is one for the whole workshop, and other work on a model elsewhere does not count to it", () =>
  withHost((hostDir, store) => {
    const l: Limits = { judgesUsd: 0.1 }, a = live(hostDir, store, l), b = live(hostDir, store, l, "shop");
    spend(a, judge(5, { role: "researcher" })); assert.equal(a.shouldHold("r61"), null);
    spend(b, judge(0.06, { factory: "shop" })); spend(a, judge(0.06));
    assert.equal(a.shouldHold("r61"), "pause"); assert.equal(b.shouldHold("other"), "pause");
  }));

test("the budget of a factory holds that factory only, and the budget of a feature that feature only", () =>
  withHost((hostDir, store) => {
    const a = live(hostDir, store, { factoryUsd: 1, rows: { r61: 0.1 } }), b = live(hostDir, store, { factoryUsd: 1, rows: { r61: 0.1 } }, "shop");
    spend(a, record({ costUsd: 0.2 }));
    assert.equal(a.shouldHold("r61"), "pause"); assert.equal(a.shouldHold("r62"), null); assert.equal(b.shouldHold("r62"), null);
    spend(a, record({ row: "r62", costUsd: 1 }));
    assert.equal(a.shouldHold("r62"), "pause"); assert.equal(b.shouldHold("r62"), null);
    assert.equal(a.shouldHold("r62"), "pause", "nor does the look of another factory settle it");
  }));

test("a rule that a person wrote for a budget goes before KILN's own", () =>
  withHost((hostDir, store) => {
    const a = live(hostDir, store, { judgesUsd: 0.1 }, "billing", [{ name: "mine", when: REMOTE_JUDGE_BUDGET_CONDITION_KEY, action: "hold" }]);
    spend(a, judge(0.2)); assert.equal(a.shouldHold("r61"), "hold");
  }));

test("a request is recorded with the step that made it and how long it took; one without them is still valid", () =>
  withHost((hostDir, store) => {
    const api = createHealthApi(hostDir, store, []); api.recordModelRequest!(record({ unit: 41, ms: 1200 })); api.recordModelRequest!(record());
    const all = readEvents(join(hostDir, "events.jsonl")).filter((e) => e.type === "model.request-settled").map((e) => e.data as Record<string, unknown>);
    assert.deepEqual(all.map((d) => [d.unit, d.ms]), [[41, 1200], [undefined, undefined]]);
  }));
