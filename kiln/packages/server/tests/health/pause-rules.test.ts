// r27 (FR-027, data-model.md §6, T038): `shouldHold`'s real logic — a rule's `when` (a bare conditionKey)
// matches whenever a signal with that conditionKey is currently open in this host's own store; the first
// matching rule's `action` wins; with no match, or no rules at all, `shouldHold` never holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { createHealthApi, parsePauseRules, REMOTE_JUDGE_BUDGET_CONDITION_KEY, shouldHoldFor, type PauseRule } from "#server/health/pause-rules.ts";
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
