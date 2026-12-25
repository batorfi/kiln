// r33 (T036/T039, data-model.md §11, research.md R8): `makeNeedsApi`'s new fold over `store.listSignals()`
// for this row's own conditions (a reached factory/row budget, an egress refusal, a non-judge role
// unreachable with no fallback) — a FOCUSED unit test against `makeNeedsApi` directly, never the heavyweight
// real-subprocess `web-front-door.test.ts` harness: `gate-commands.ts`'s own `startOwner` call never wires a
// `health:` port or passes `pauseRules` to `makeNeedsApi` at all (confirmed by reading it — the SAME
// "absent degrades to never acting" gap `createHealthApi`'s own real, supervised wiring already has,
// notes.md T030, not this row's own task list to fix), so a real subprocess could only ever show these items
// as "worth-knowing" (never "waiting-on-you") and would also need to write into the shared, repo-relative
// `kiln.host/` directory (`durable/src/paths.ts`'s `DEFAULT_HOST_STORE_PATH`) rather than a test-scoped one.
// This test exercises the SAME `makeNeedsApi`/`WorkshopStore`/`raiseSignal` machinery directly instead,
// against a scratch host directory, which is both faster and isolates every assertion precisely.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { raiseSignal } from "#workshop/health-telemetry.ts";
import { REMOTE_JUDGE_BUDGET_CONDITION_KEY } from "#server/health/pause-rules.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { makeNeedsApi } from "#server/needs.ts";
import { newReadModel, fold, type ReadModel } from "#server/read-model.ts";
import { FACTORY_BUDGET_CONDITION_KEY, EGRESS_BLOCKED_CONDITION_KEY, type PauseRule } from "#server/health/pause-rules.ts";

function withHost<T>(run: (hostDir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "r33-needs-"));
  const hostDir = join(dir, "host");
  try {
    return run(hostDir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function raiseBudgetReached(hostDir: string): void {
  const store = new WorkshopStore(hostDir);
  try {
    raiseSignal(hostDir, store, {
      domain: "models", conditionKey: FACTORY_BUDGET_CONDITION_KEY, subject: "factory:billing",
      headline: `factory "billing"'s own configured budget ($0.10) has been reached ($0.12 spent)`,
      severity: "warning", whyItMatters: "a step that would spend against this pauses", evidence: {},
      clearsWhen: "a person raises the budget", brokenGuarantee: false,
    }, 1000);
  } finally {
    store.close();
  }
}

function raiseEgressBlocked(hostDir: string): void {
  const store = new WorkshopStore(hostDir);
  try {
    raiseSignal(hostDir, store, {
      domain: "egress", conditionKey: EGRESS_BLOCKED_CONDITION_KEY, subject: "role:architecture-critic",
      headline: `role "architecture-critic"'s own request was blocked by the factory's egress policy`,
      severity: "warning", whyItMatters: "no declared egress rule allowed it", evidence: {},
      clearsWhen: "the signal is resolved", brokenGuarantee: false,
    }, 2000);
  } finally {
    store.close();
  }
}

test("a reached budget signal surfaces as worth-knowing when no pauseRule names its conditionKey", () =>
  withHost((hostDir) => {
    raiseBudgetReached(hostDir);
    const api = makeNeedsApi(newReadModel(), hostDir);
    return api.worthKnowing().then((items) => {
      const item = items.find((i) => i.headline.includes("billing"));
      assert.ok(item, "the reached-budget signal is visible");
      assert.equal(item!.section, "worth-knowing");
      assert.equal(item!.blocks, "factory:billing");
    });
  }));

test("a reached budget signal surfaces as waiting-on-you when health.yaml's own rule for it is action: pause", () =>
  withHost((hostDir) => {
    raiseBudgetReached(hostDir);
    const pauseRules: PauseRule[] = [{ name: "pause-on-factory-budget", when: FACTORY_BUDGET_CONDITION_KEY, action: "pause" }];
    const api = makeNeedsApi(newReadModel(), hostDir, pauseRules);
    return api.worthKnowing().then((items) => {
      const item = items.find((i) => i.headline.includes("billing"));
      assert.ok(item);
      assert.equal(item!.section, "waiting-on-you");
    });
  }));

test("a reached budget for judges surfaces, and waits on the person while it pauses the work; the rules are read each time (r45 FR-021)", () =>
  withHost((hostDir) => {
    const store = new WorkshopStore(hostDir);
    raiseSignal(hostDir, store, { domain: "remote-judge", conditionKey: REMOTE_JUDGE_BUDGET_CONDITION_KEY, subject: "budget", headline: "the judges' budget ($5) is reached", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false }, 1000);
    store.close();
    let rules: PauseRule[] = [];
    const api = makeNeedsApi(newReadModel(), hostDir, () => rules), section = async () => (await api.worthKnowing()).find((i) => i.headline.includes("$5"))?.section;
    const before = section();
    rules = [{ name: "r", when: REMOTE_JUDGE_BUDGET_CONDITION_KEY, action: "pause" }];
    return Promise.all([before, section()]).then((s) => assert.deepEqual(s, ["worth-knowing", "waiting-on-you"]));
  }));

test("an egress-blocked signal surfaces too, named and attributed to its own role", () =>
  withHost((hostDir) => {
    raiseEgressBlocked(hostDir);
    const api = makeNeedsApi(newReadModel(), hostDir);
    return api.worthKnowing().then((items) => {
      const item = items.find((i) => i.headline.includes("architecture-critic"));
      assert.ok(item);
      assert.equal(item!.section, "worth-knowing");
      assert.equal(item!.blocks, null);
    });
  }));

test("a resolved signal (never open) is never folded in at all", () =>
  withHost((hostDir) => {
    const store = new WorkshopStore(hostDir);
    const signal = raiseSignal(hostDir, store, {
      domain: "models", conditionKey: FACTORY_BUDGET_CONDITION_KEY, subject: "factory:billing",
      headline: "reached", severity: "warning", whyItMatters: "w", evidence: {}, clearsWhen: "c", brokenGuarantee: false,
    }, 1000);
    store.resolveSignal(signal.id, 2000);
    store.close();
    const api = makeNeedsApi(newReadModel(), hostDir);
    return api.worthKnowing().then((items) => {
      assert.equal(items.find((i) => i.headline === "reached"), undefined);
    });
  }));

test("the new fold integrates alongside r20's own existing settled-gate items, disturbing neither", () =>
  withHost((hostDir) => {
    raiseBudgetReached(hostDir);
    const model: ReadModel = newReadModel();
    fold(model, { type: "gate.opened", subject: "gate0", correlation: "run:r61", time: new Date(Date.now() - 600_000).toISOString(), data: { gateKey: "gate0" } } as never);
    fold(model, { type: "gate.settled", subject: "gate0", correlation: "run:r61", time: new Date(Date.now() - 300_000).toISOString(), data: { move: "approve", decidedBy: "human@x" } } as never);
    fold(model, { type: "gate.opened", subject: "gate:old", correlation: "run:old", time: "2026-01-01T00:00:00.000Z", data: { gateKey: "gate0" } } as never);
    fold(model, { type: "gate.settled", subject: "gate:old", correlation: "run:old", time: "2026-01-01T00:05:00.000Z", data: { move: "approve", decidedBy: "human@x" } } as never);
    const api = makeNeedsApi(model, hostDir);
    return api.worthKnowing().then((items) => {
      assert.ok(items.some((i) => i.headline.includes("billing")), "the new budget fold is present");
      assert.ok(items.some((i) => i.gateId === "gate0"), "the existing settled-gate fold is still present, unchanged");
      assert.ok(!items.some((i) => i.gateId === "gate:old"), "what was decided long ago is no news");
    });
  }));

test("a feature that stopped on a failed step waits on a person, with the reason, until a later step starts", async () => {
  const model = newReadModel();
  const step = (type: string, unit: number, extra: object = {}) => fold(model, { type, subject: `unit:${unit}`, time: "2026-12-24T10:00:00.000Z", correlation: "run:billing", data: { unit, label: "author:2-architecture:1", owner: "task:1", ...extra } } as never);
  step("unit.started", 5);
  assert.deepEqual(await makeNeedsApi(model).worthKnowing(), []);
  step("unit.failed", 5, { reason: "the model did not answer" });
  const [item, ...others] = await makeNeedsApi(model).worthKnowing();
  assert.deepEqual(others, []);
  assert.deepEqual([item.section, item.blocks, item.headline], ["waiting-on-you", "billing", "billing has stopped: the step author:2-architecture:1 failed (the model did not answer)"]);
  step("unit.started", 6);
  assert.deepEqual(await makeNeedsApi(model).worthKnowing(), []);
});
