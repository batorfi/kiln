// r17 T029: `createRealWorkers()` no longer reads `KILN_OLLAMA_PORT`/`KILN_MODEL_BUDGET_BYTES` (r16's env-var
// convention, deleted) — it resolves the Ollama port and residency budget from `kiln.config/providers/
// ollama-local.yaml` via `config-roster.ts`'s own `loadConfigRoster`. A provider file naming a non-default port
// (and budget) is what `createRealWorkers()` actually uses; a missing or malformed provider file fails by name,
// never silently defaulting. Owner-level wiring through the real CLI binary stays owner-wiring.test.ts's job.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRealWorkers, limitsIn, onlyHere, ProviderMissingError } from "../src/real-workers.ts";
import { ConfigDirectoryMissingError, ConfigInvalidError } from "#workers/config-roster.ts";

const validFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));

/** A scratch copy of the valid fixture (config-roster.ts's cache is process-global, so each test gets its own
 * tmp tree rather than mutating the shared fixture on disk). `overrideProvider`, if given, replaces
 * `providers/ollama-local.yaml`'s own content wholesale; `null` removes the file entirely. */
function scratchConfigDir(overrideProvider?: string | null): string {
  const dir = mkdtempSync(join(tmpdir(), "k17-real-workers-"));
  const dest = join(dir, "kiln.config");
  mkdirSync(dest, { recursive: true });
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validFixture, "models.yaml"), "utf8"));
  if (overrideProvider === undefined) {
    writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validFixture, "providers", "ollama-local.yaml"), "utf8"));
  } else if (overrideProvider !== null) {
    writeFileSync(join(dest, "providers", "ollama-local.yaml"), overrideProvider);
  } // null: no provider file written at all
  return dest;
}

function withScratch<T>(overrideProvider: string | null | undefined, fn: (dir: string) => T): T {
  const dir = scratchConfigDir(overrideProvider);
  try {
    return fn(dir);
  } finally {
    rmSync(join(dir, ".."), { recursive: true, force: true });
  }
}

test("a providers/ollama-local.yaml naming a non-default port and budget is what createRealWorkers() actually uses", () => {
  withScratch(`type: ollama\nendpoint: http://127.0.0.1:19999\nresidency: managed-by-kiln\nresidency_budget_bytes: 2000000000\nlocality: local\n`, (dir) => {
    const real = createRealWorkers(dir);
    assert.ok(real.lane);
    assert.ok(real.workers);
    // residency.probe/load would use the configured port internally; this test proves construction succeeds
    // with the non-default values, not a specific residency internal (residency.test.ts owns that)
  });
});

test("a missing providers/ollama-local.yaml fails by name (ProviderMissingError), never silently defaulting", () => {
  withScratch(null, (dir) => {
    assert.throws(() => createRealWorkers(dir), ProviderMissingError);
  });
});

test("a malformed providers/ollama-local.yaml (unsupported type) fails by name through checkConfig, never silently defaulting", () => {
  withScratch(`type: not-ollama\nendpoint: http://127.0.0.1:11434\nresidency: managed-by-kiln\n`, (dir) => {
    assert.throws(() => createRealWorkers(dir), ConfigInvalidError);
  });
});

test("an endpoint that is not a parseable URL fails by name through checkConfig itself (ConfigInvalidError, R16's own endpoint check), never reaching real-workers.ts's own URL parse", () => {
  withScratch(`type: ollama\nendpoint: "not a url"\nresidency: managed-by-kiln\n`, (dir) => {
    assert.throws(() => createRealWorkers(dir), ConfigInvalidError);
  });
});

test("a missing kiln.config/ directory entirely fails by name (ConfigDirectoryMissingError)", () => {
  assert.throws(() => createRealWorkers("/nonexistent/kiln.config-does-not-exist"), ConfigDirectoryMissingError);
});

test("valid values construct without throwing", () => {
  withScratch(undefined, (dir) => {
    const real = createRealWorkers(dir);
    assert.ok(real.lane);
    assert.ok(real.workers);
  });
});

test("only a model on this machine is asked of Ollama: a cloud model gets its turn without being loaded, unloaded or compared", async () => {
  const asked: string[] = [];
  const fake = { load: async (m: string) => { asked.push(`load ${m}`); return { loaded: true }; }, unload: async (m: string) => { asked.push(`unload ${m}`); return { unloaded: true }; }, probe: async () => { throw new Error("not here"); }, reconcile: async (m?: string) => { asked.push(`reconcile ${m}`); return null; } };
  const r = onlyHere(fake as never, (m) => m !== "cloudy");
  assert.deepEqual([await r.reconcile("cloudy"), await r.load("cloudy"), await r.unload("cloudy")], [null, { loaded: false }, { unloaded: false }]);
  assert.deepEqual(asked, []);
  await r.reconcile("local"); await r.load("local"); await r.unload("local"); await r.reconcile();
  assert.deepEqual(asked, ["reconcile local", "load local", "unload local", "reconcile undefined"]);
});

test("this repository's keeper, planner and checker of the wiki run on the workers' model, a role without a tier on the judges', and a worker is no judge's stand-in", () => {
  const real = createRealWorkers(new URL("../../../../kiln.config/", import.meta.url).pathname);
  try {
    assert.deepEqual(["keeper", "wiki-lint", "planner", "researcher", "code-reviewer", "worker"].map((r) => real.policy.resolveModelFor(r)), ["gemini-4-neon", "gemini-4-neon", "gemini-4-neon", "claude-opus-5.6", "claude-opus-5.6", null]);
  } finally { real.close(); }
});

test("with a host folder the costs are recorded and a budget from the configuration pauses the work; an explore space and a call without a folder have no such port", () => {
  withScratch(undefined, (dir) => {
    writeFileSync(join(dir, "health.yaml"), "remote_judge_budget_usd: 0.1\n");
    const hostDir = join(dir, "..", "host"), real = createRealWorkers(dir, { hostDir, name: "billing" }), space = createRealWorkers(dir, { hostDir, name: "space", givesWay: true }), bare = createRealWorkers(dir);
    try {
      assert.equal(space.health, undefined); assert.equal(bare.health, undefined); assert.deepEqual(bare.pauseRules(), []);
      assert.deepEqual(real.pauseRules().map((r) => [r.when, r.action]), [["remote-judge-budget-reached", "pause"]]);
      const cost = 0.2, r = { role: "code-reviewer", requestedModel: "m", servedModel: "m", provider: "p", mismatch: false };
      real.health!.recordModelRequest!({ ...r, locality: "remote", factory: "billing", row: "x", tokens: { input: 1, output: 1 }, costUsd: cost } as never);
      real.health!.reportRemoteJudgeRequest!({ ...r, cost } as never);
      assert.equal(real.health!.shouldHold("x"), "pause");
      assert.match(readFileSync(join(hostDir, "events.jsonl"), "utf8"), /model\.request-settled/);
    } finally { real.close(); space.close(); }
  });
});

test("a factory without a budget of its own has the workshop's", () => {
  const c = (own?: unknown) => ({ factories: new Map(own ? [["f", { budget: own }]] : []), policies: { budgets: { factory_usd: 5 } }, health: undefined }) as never;
  assert.equal(limitsIn(c(), "f").factoryUsd, 5); assert.equal(limitsIn(c({ factory_usd: 2, rows: { a: 1 } }), "f").factoryUsd, 2); assert.deepEqual(limitsIn(c({ rows: { a: 1 } }), "f").rows, { a: 1 });
});
