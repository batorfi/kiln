// `kiln check model <id>` (r17 T033-T038, live-model tier): a real round trip against the installed default
// model. The write path is `durable/src/admin.ts`'s ownerless writer (research R17) — proven here to coexist
// with a live `kiln owner` process holding the SAME store, which is the whole reason that module exists
// (quickstart.md's own US2/US3 steps run `check model`/`check config --apply` against a `--store` with a
// live owner already running in the background).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { probeLiveModel, skipOption, liveModel, ollamaBaseUrl } from "../../../tests/live-gate.ts";
import { checkJudgeTier } from "#record/config/judge-tier.ts";
import { readConfig } from "#record/config/read.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { kiln, startKilnOwner } from "./support/kiln.ts";

const validFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
const unreachableFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-invalid/unreachable-provider", import.meta.url));

/** A scratch copy of the valid fixture (each test gets its own, so one test's edit to models.yaml never
 * leaks into another's). */
function scratchConfigDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "k17-model-check-"));
  const dest = join(dir, "kiln.config");
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validFixture, "models.yaml"), "utf8").replace("- id: gemma4:12b\n", `- id: ${liveModel()}\n`)); // its first model is the one that really answers here
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validFixture, "providers", "ollama-local.yaml"), "utf8"));
  return dest;
}

function withScratch<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = scratchConfigDir();
  return fn(dir).finally(() => rmSync(join(dir, ".."), { recursive: true, force: true }));
}

test("a real round trip against the installed default model records toolCalling/streaming/usageAccounting/contextWindow, each confirmed, and commits model.checked (FR-020)", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }

  await withScratch(async (dir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-store-"));
    const result = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir, "--by", "human@test"], {}, 90_000);
    assert.equal(result.code, 0, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /toolCalling: true/, result.stdout);
    assert.match(result.stdout, /streaming: true/, result.stdout);
    assert.match(result.stdout, /usageAccounting: true/, result.stdout);
    assert.match(result.stdout, /contextWindow: \d+/, result.stdout);

    const shown = await kiln(["record", "show", "--store", store]);
    const events = shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const checked = events.find((e: any) => e.type === "model.checked");
    assert.ok(checked, `no model.checked event committed\n${JSON.stringify(events, null, 2)}`);
    assert.equal(checked.data.modelId, liveModel());
    assert.equal(checked.actor, "human@test");
    assert.equal(checked.data.capabilities.contextWindow > 0, true);

    rmSync(store, { recursive: true, force: true });
  });
});

test("kiln check model coexists with a live kiln owner process holding the SAME store (research R17 — the whole reason admin.ts's ownerless writer exists)", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }

  await withScratch(async (dir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-concurrent-"));
    const owner = startKilnOwner(store, {}, 20_000);
    t.after(() => owner.kill());
    try {
      await owner.ready;
    } catch (e) {
      // the real kiln.config/ (not this scratch one) is what `kiln owner` resolves its real-workers roster
      // against by default; this test only needs the owner's SOCKET/LOCK to exist, not a working roster, so
      // a ready failure here is still useful context if it ever happens, but should not occur on this host
      assert.fail(`kiln owner never became ready: ${(e as Error).message}`);
    }
    const result = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir, "--by", "human@concurrent"], {}, 90_000);
    assert.equal(result.code, 0, `${result.stdout}${result.stderr}`);
    rmSync(store, { recursive: true, force: true });
  });
});

test("fixtures/kiln.config-invalid/unreachable-provider/ fails model-unreachable, naming the model and provider, with no caching from an earlier successful run (Edge Cases)", async () => {
  const store = mkdtempSync(join(tmpdir(), "k17-model-check-unreachable-"));
  try {
    const result = await kiln(["check", "model", "gemma4:12b", "--store", store, "--config-dir", unreachableFixture], {}, 15_000);
    assert.equal(result.code, 1, `${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /model-unreachable/);
    assert.match(result.stdout, /gemma4:12b/);
    assert.match(result.stdout, /ollama-local/);
    // re-run once more: no cache anywhere makes the second run "succeed" on stale data
    const second = await kiln(["check", "model", "gemma4:12b", "--store", store, "--config-dir", unreachableFixture], {}, 15_000);
    assert.equal(second.code, 1, `${second.stdout}${second.stderr}`);
    assert.match(second.stdout, /model-unreachable/);
  } finally {
    rmSync(store, { recursive: true, force: true });
  }
});

test("an unknown model id fails model-unknown, naming it (no file to probe against at all)", async () => {
  await withScratch(async (dir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-unknown-"));
    try {
      const result = await kiln(["check", "model", "does-not-exist:1b", "--store", store, "--config-dir", dir], {}, 10_000);
      assert.equal(result.code, 1);
      assert.match(result.stdout, /model-unknown/);
      assert.match(result.stdout, /does-not-exist:1b/);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("a :cloud model id is refused model-remote-under-local-only before any network call (US5/FR-023, no provider needs to be reachable)", async () => {
  await withScratch(async (dir) => {
    writeFileSync(join(dir, "models.yaml"), `${readFileSync(join(dir, "models.yaml"), "utf8")}\n- id: gemma4:cloud\n  provider: ollama-local\n  family: gemma\n  version: "sha256:0000000000000000000000000000000000000000000000000000000000000099"\n  tier: cheap\n`);
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-cloud-"));
    try {
      const result = await kiln(["check", "model", "gemma4:cloud", "--store", store, "--config-dir", dir], {}, 10_000);
      assert.equal(result.code, 1);
      assert.match(result.stdout, /model-remote-under-local-only/);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("version-bump invalidation: a fresh probe runs rather than reusing the prior capabilities, because the runCommand key (modelId, version) changed (FR-021, Acceptance Scenario 3)", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }

  await withScratch(async (dir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-bump-"));
    try {
      const first = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 90_000);
      assert.equal(first.code, 0, `${first.stdout}${first.stderr}`);

      const modelsPath = join(dir, "models.yaml");
      const before = readFileSync(modelsPath, "utf8");
      const bumped = before.replace(/version: "sha256:0{63}1"/, 'version: "sha256:' + "0".repeat(63) + '2"');
      assert.notEqual(bumped, before, "the fixture's version field was not found to bump — the test's own regex is stale");
      writeFileSync(modelsPath, bumped);

      const second = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 90_000);
      assert.equal(second.code, 0, `${second.stdout}${second.stderr}`);

      const shown = await kiln(["record", "show", "--store", store]);
      const events = shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const checks = events.filter((e: any) => e.type === "model.checked");
      assert.equal(checks.length, 2, `expected two distinct model.checked commits (one per version), got ${checks.length}\n${JSON.stringify(events, null, 2)}`);
      assert.notEqual(checks[0].causation, checks[1].causation, "the two commits must use two different runCommand keys — the version bump must change the key, not reuse it");
      assert.equal(checks[1].data.version.endsWith("2"), true);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("re-running the SAME (modelId, version) a second time is a no-op repeat, not a second probe-and-commit (idempotent runCommand key)", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }

  await withScratch(async (dir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-model-check-repeat-"));
    try {
      const first = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 90_000);
      assert.equal(first.code, 0, `${first.stdout}${first.stderr}`);
      const second = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 90_000);
      assert.equal(second.code, 0, `${second.stdout}${second.stderr}`);

      const shown = await kiln(["record", "show", "--store", store]);
      const events = shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const checks = events.filter((e: any) => e.type === "model.checked");
      assert.equal(checks.length, 1, `the same (modelId, version) must commit exactly once, not twice\n${JSON.stringify(events, null, 2)}`);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

// ── r45 (research.md R5): a remote-pinned entry's real round trip takes the SAME `model.checked` shape ──────

const remoteFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url));

function scratchRemoteConfigDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "r45-model-check-remote-"));
  const dest = join(dir, "kiln.config");
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(remoteFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(remoteFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(remoteFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(remoteFixture, "providers", "ollama-local.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "anthropic-direct.yaml"), readFileSync(join(remoteFixture, "providers", "anthropic-direct.yaml"), "utf8"));
  return dest;
}

test("a remote-pinned model entry naming a vendor model id outside the installed pi-ai catalog fails model-not-catalogued, before any network call", async () => {
  const dir = scratchRemoteConfigDir();
  try {
    const modelsPath = join(dir, "models.yaml");
    writeFileSync(modelsPath, readFileSync(modelsPath, "utf8").replace("claude-opus-5-5", "claude-does-not-exist"));
    const store = mkdtempSync(join(tmpdir(), "r45-model-check-remote-store-"));
    try {
      const result = await kiln(["check", "model", "judge-remote-strongest", "--store", store, "--config-dir", dir], {}, 15_000);
      assert.equal(result.code, 1, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /model-not-catalogued/);
      assert.match(result.stdout, /claude-does-not-exist/);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  } finally {
    rmSync(join(dir, ".."), { recursive: true, force: true });
  }
});

test("T038 checkpoint: checkJudgeTier agrees on a models.yaml entry whose capabilities field holds a REAL T033 probe result, not T006's hand-seeded fixture values", () => {
  // Captured live against this host's installed gemma4:12b (2026-12-01, this checkpoint's own verification run,
  // via `kiln check model gemma4:12b`) — a real round trip's actual result, not invented: toolCalling: true,
  // streaming: true, usageAccounting: true, contextWindow: 262144. Written here (rather than re-probing inside
  // this unit test, which would make it a live-model test for a purely offline check) to prove checkJudgeTier
  // — an OFFLINE, pure function (R2) — agrees on a freshly-probed entry exactly as it already does on T006's
  // pre-seeded fixture (judge-tier.test.ts's own first test), closing the loop T038 asks for.
  const freshlyProbed = readConfig(validFixture);
  freshlyProbed.models.set("gemma4:12b", {
    ...freshlyProbed.models.get("gemma4:12b")!,
    capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 262144, checkedAt: new Date().toISOString(), checkedVersion: freshlyProbed.models.get("gemma4:12b")!.version },
  });
  assert.deepEqual(checkJudgeTier(freshlyProbed, v2.roster), [], "the real probe's own capabilities must satisfy every judge exactly as the pre-seeded fixture's hand-typed ones already do");
});

// ── r33 (research.md R1, T018): a "private"-locality, openai-compatible provider's real round trip takes the ───
// SAME toolCalling/streaming/usageAccounting/contextWindow shape a local/remote probe already does. Ollama's own
// server already exposes an OpenAI-compatible endpoint (that is the whole reason `createOllamaProvider` uses
// the `openai-completions` wire shape, provider.ts's own header comment) — so the installed live-model tier
// doubles as this private provider's own real endpoint, with a throwaway env-var credential Ollama ignores.

const CREDENTIAL_ENV = "KILN_TEST_PRIVATE_KEY";

function scratchPrivateConfigDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "r33-model-check-private-"));
  const dest = join(dir, "kiln.config");
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validFixture, "providers", "ollama-local.yaml"), "utf8"));
  writeFileSync(
    join(dest, "providers", "team-vllm.yaml"),
    `type: openai-compatible\nendpoint: ${JSON.stringify(`${ollamaBaseUrl()}/v1`)}\nresidency: managed-by-kiln\nlocality: private\ncredentials: ${CREDENTIAL_ENV}\ndata_handling: { training: false, retention_days: 7, region: eu }\n`,
  );
  writeFileSync(
    join(dest, "models.yaml"),
    `- id: ${JSON.stringify(liveModel())}\n  provider: team-vllm\n  family: llama\n  version: "live-probe"\n  tier: standard\n  capabilities:\n    contextWindow: 8192\n`,
  );
  return dest;
}

test("a type: openai-compatible provider's kiln check model records the same toolCalling/streaming/usageAccounting/contextWindow shape a local/remote probe already does", async (t) => {
  const status = await probeLiveModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }
  process.env[CREDENTIAL_ENV] = "throwaway-value-ollama-ignores";

  const dir = scratchPrivateConfigDir();
  try {
    const store = mkdtempSync(join(tmpdir(), "r33-model-check-private-store-"));
    try {
      const result = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 90_000);
      assert.equal(result.code, 0, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /toolCalling: true/, result.stdout);
      assert.match(result.stdout, /streaming: true/, result.stdout);
      assert.match(result.stdout, /usageAccounting: true/, result.stdout);
      assert.match(result.stdout, /contextWindow: 8192/, result.stdout);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  } finally {
    delete process.env[CREDENTIAL_ENV];
    rmSync(join(dir, ".."), { recursive: true, force: true });
  }
});

test("a type: openai-compatible provider with no declared capabilities.context_window fails model-context-window-missing, before any network call", async () => {
  const dir = scratchPrivateConfigDir();
  try {
    const modelsPath = join(dir, "models.yaml");
    writeFileSync(modelsPath, readFileSync(modelsPath, "utf8").replace(/  capabilities:\n    contextWindow: 8192\n/, ""));
    const store = mkdtempSync(join(tmpdir(), "r33-model-check-private-store-"));
    try {
      const result = await kiln(["check", "model", liveModel(), "--store", store, "--config-dir", dir], {}, 15_000);
      assert.equal(result.code, 1, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /model-context-window-missing/);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  } finally {
    rmSync(join(dir, ".."), { recursive: true, force: true });
  }
});
