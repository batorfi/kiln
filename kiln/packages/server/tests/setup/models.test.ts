// r28 (US1, T017/T018, SETUP-3): the models step's own pure gating logic, plus a real round trip against the
// installed default model — the SAME live-model tier (`tests/live-gate.ts`) `model-commands.test.ts` already
// uses, so this suite skips by name (never silently) on a host with no Ollama/no live model installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeLiveModel, skipOption, liveModel } from "../../../../tests/live-gate.ts";
import { readConfig } from "#record/config/read.ts";
import { validateShape } from "#record/config/schema.ts";
import {
  checkCapabilityForRole,
  checkModel,
  ensureOllamaProvider,
  ModelStepError,
  recommendModels,
  withRoom,
  registerRemoteProvider,
  requireJudgeOnStrongest,
  writeModelBindings,
  type CheckedModel,
} from "#server/setup/models.ts";
import type { MachineReport } from "#server/setup/machine.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28models-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function reportWithBudget(memoryBudgetGB: number): MachineReport {
  return { checks: [], recommendation: { maxFactories: 1, modelSizeHint: "", memoryBudgetGB, concurrency: 1 } };
}

test("recommendModels offers an already-installed model first, never a fresh download when one will do (FR-020)", () => {
  const rec = recommendModels(reportWithBudget(64), ["qwen2.5-coder:32b", "some-other-model:1b"]);
  assert.equal(rec.strongest, "qwen2.5-coder:32b");
  assert.equal(rec.standard, "some-other-model:1b");
});

test("recommendModels falls back to a hardware-appropriate default when nothing is installed (FR-020)", () => {
  const big = recommendModels(reportWithBudget(64), []);
  assert.equal(big.strongest, "llama3.1:70b");
  const small = recommendModels(reportWithBudget(16), []);
  assert.equal(small.strongest, "llama3.1:8b");
});

test("a model that needs more memory than this machine can give is not offered; one of unknown size is", () => {
  assert.deepEqual(withRoom([{ id: "small", bytes: 36e9 }, { id: "huge", bytes: 104e9 }, { id: "unknown", bytes: null }, { id: "just-too-large", bytes: 54e9 }], reportWithBudget(64)), ["small", "unknown"]);
});

test("checkCapabilityForRole refuses a model missing tool calling or streaming, by name (FR-022)", () => {
  assert.throws(() => checkCapabilityForRole("judge", { toolCalling: false, streaming: true, usageAccounting: true, contextWindow: 8192, checkedAt: "x", checkedVersion: "x" }), ModelStepError);
  assert.doesNotThrow(() => checkCapabilityForRole("judge", { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192, checkedAt: "x", checkedVersion: "x" }));
});

test("requireJudgeOnStrongest refuses to finish without a checked strongest-tier binding (FR-023)", () => {
  const checked: CheckedModel[] = [{ id: "m1", provider: "ollama-local", family: "m", version: "v1", capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192, checkedAt: "x", checkedVersion: "v1" } }];
  assert.throws(() => requireJudgeOnStrongest(checked, [{ role: "worker", modelId: "m1", tier: "standard" }]), /no role is bound to the "strongest" tier/);
  assert.throws(() => requireJudgeOnStrongest(checked, [{ role: "judge", modelId: "unchecked-model", tier: "strongest" }]), /has not been checked/);
  assert.doesNotThrow(() => requireJudgeOnStrongest(checked, [{ role: "judge", modelId: "m1", tier: "strongest" }]));
});

test("a real round trip against the installed default model checks its real capabilities and writes tiers.yaml/models.yaml (FR-022/FR-024)", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    ensureOllamaProvider(w.dir);
    const checked = await checkModel({ id: liveModel(), provider: { name: "ollama-local", type: "ollama" } });
    assert.equal(checked.capabilities.checkedVersion, checked.version);
    checkCapabilityForRole("judge", checked.capabilities);
    const bindings = [{ role: "judge", modelId: checked.id, tier: "strongest" }];
    requireJudgeOnStrongest([checked], bindings);
    writeModelBindings(w.dir, [checked], bindings);

    const parsed = readConfig(w.dir);
    assert.equal(parsed.tiers["code-reviewer"], "strongest");
    const entry = parsed.models.get(checked.id);
    assert.ok(entry);
    assert.equal(entry!.tier, "strongest");
    assert.equal(entry!.capabilities!.checkedVersion, entry!.version);

    const providerText = readFileSync(join(w.dir, "providers", "ollama-local.yaml"), "utf8");
    assert.match(providerText, /type: ollama/);
  } finally {
    w.cleanup();
  }
});

test("registerRemoteProvider writes a pointer, never a raw credential, in the shape kiln check config validates (FR-025/026, research.md R5)", () => {
  const w = world();
  try {
    registerRemoteProvider(w.dir, { name: "my-anthropic", type: "anthropic", credentials: "MY_ANTHROPIC_KEY", dataHandling: { training: false, retentionDays: 0, region: "us" } });
    const text = readFileSync(join(w.dir, "providers", "my-anthropic.yaml"), "utf8");
    assert.match(text, /type: anthropic/);
    assert.match(text, /locality: remote/);
    assert.match(text, /credentials: env:MY_ANTHROPIC_KEY/);
    assert.doesNotMatch(text, /sk-/); // never a raw vendor key shape, only the pointer name
    const parsed = readConfig(w.dir);
    const provider = parsed.providers.get("my-anthropic");
    assert.equal(provider?.credentials, "env:MY_ANTHROPIC_KEY");
    assert.deepEqual(provider?.dataHandling, { training: false, retentionDays: 0, region: "us" });
  } finally {
    w.cleanup();
  }
});

test("checkModel against an unregistered remote model id is refused before any network call (FR-022, same precedent as provider.test.ts)", async () => {
  await assert.rejects(() => checkModel({ id: "claude-does-not-exist", provider: { name: "my-anthropic", type: "anthropic" } }), { name: "ModelStepError", code: "model-not-catalogued" });
});

test("setup refuses an OpenRouter model without named hosts, before any network call", async () => {
  for (const hosts of [undefined, [], [" "]]) await assert.rejects(() => checkModel({ id: "anthropic/claude-opus-5.6", provider: { name: "or", type: "openrouter", ...(hosts ? { hosts } : {}) } }), /--remote-hosts/);
});

test("what setup writes for an OpenRouter model passes the configuration check's rules for such a model", () => {
  const w = world();
  try {
    registerRemoteProvider(w.dir, { name: "or", type: "openrouter", credentials: "OPENROUTER_API_KEY", dataHandling: { training: false, retentionDays: 90, region: "global" } });
    const id = "anthropic/claude-opus-5.6";
    writeModelBindings(w.dir, [{ id, provider: "or", family: "claude", version: id, capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 1000, checkedAt: "2026-12-24T00:00:00Z", checkedVersion: id }, pinning: { providers: [{ name: "or", modelId: id, only: ["anthropic"] }], allowFallbacks: false, dataCollection: "deny", zdr: false, requireParameters: true } }], [{ role: "judge", modelId: id, tier: "strongest" }]);
    assert.deepEqual(validateShape(readConfig(w.dir)).filter((f) => f.code.startsWith("model-") || f.code.startsWith("provider-")), []);
  } finally {
    w.cleanup();
  }
});
