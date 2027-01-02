// `kiln check config --apply` (r17 T041/T044, contracts/config-apply.md): the real round trip through the
// CLI binary — checks the whole tree once (FR-031's all-or-nothing), then commits exactly one
// `config.changed`/`agent.version-changed` event per file that actually changed since the record's own
// last word on it, via `#durable/admin.ts`'s ownerless writer (research R17).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyConfigChange } from "#cli/config-commands.ts";
import { kiln } from "./support/kiln.ts";

const validFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
const notBumpedFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-invalid/agent-version-not-bumped", import.meta.url));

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

function withScratch<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k17-config-apply-"));
  const configDir = join(dir, "cfg");
  scratchConfigDir(configDir);
  return fn(configDir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

function notBumpedScratchConfigDir(dest: string): void {
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(notBumpedFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(notBumpedFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(notBumpedFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(notBumpedFixture, "providers", "ollama-local.yaml"), "utf8"));
}
function withNotBumpedScratch<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k17-config-apply-notbumped-"));
  const configDir = join(dir, "cfg");
  notBumpedScratchConfigDir(configDir);
  return fn(configDir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const configEvents = async (store: string) => {
  const shown = await kiln(["record", "show", "--store", store]);
  return shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
};

test("--apply's happy path commits exactly one event naming the file, actor, and before/after content (FR-040)", async () => {
  await withScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-store-"));
    try {
      writeFileSync(join(configDir, "tiers.yaml"), `${readFileSync(join(configDir, "tiers.yaml"), "utf8")}\n# a single, deliberate edit\n`);
      const result = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(result.code, 0, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /PASS config/);
      assert.match(result.stdout, /committed config\.changed for tiers\.yaml/);

      const events = await configEvents(store);
      const changed = events.filter((e: any) => e.type === "config.changed" && e.data.file === "tiers.yaml");
      assert.equal(changed.length, 1, `expected exactly one config.changed for tiers.yaml\n${JSON.stringify(events, null, 2)}`);
      assert.equal(changed[0].actor, "human@test");
      assert.equal(changed[0].data.beforeRef, undefined, "the file's own first recorded version has no before");
      assert.match(changed[0].data.afterRef, /^config-blob:[0-9a-f]{64}$/);
      assert.equal(changed[0].data.afterDigest, changed[0].data.afterRef.replace("config-blob:", ""));
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("a repeated --apply of identical content is a no-op — not a second event", async () => {
  await withScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-repeat-"));
    try {
      const first = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(first.code, 0, `${first.stdout}${first.stderr}`);
      const firstCount = (await configEvents(store)).filter((e: any) => e.type === "config.changed" || e.type === "agent.version-changed").length;
      assert.ok(firstCount > 0);

      const second = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(second.code, 0, `${second.stdout}${second.stderr}`);
      assert.doesNotMatch(second.stdout, /committed/, "nothing changed — nothing should be reported as committed");

      const secondCount = (await configEvents(store)).filter((e: any) => e.type === "config.changed" || e.type === "agent.version-changed").length;
      assert.equal(secondCount, firstCount, "a repeated apply of identical content must commit no new event");
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("two different edits racing the same runCommand key are refused key-conflict, not silently merged (generic runCommand mechanism, exercised through applyConfigChange's own keyOf seam)", async () => {
  await withScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-conflict-"));
    try {
      await applyConfigChange(store, configDir, "human@base"); // baseline, natural keys

      writeFileSync(join(configDir, "tiers.yaml"), `${readFileSync(join(configDir, "tiers.yaml"), "utf8")}\n# edit A\n`);
      const keyOf = (file: string) => (file === "tiers.yaml" ? "fixed-race-key" : `config-apply:${file}:natural`);
      const r1 = await applyConfigChange(store, configDir, "human@A", keyOf);
      assert.ok("applied" in r1 && r1.applied.some((a) => a.file === "tiers.yaml"), JSON.stringify(r1));

      writeFileSync(join(configDir, "tiers.yaml"), readFileSync(join(configDir, "tiers.yaml"), "utf8").replace("edit A", "edit B"));
      const r2 = await applyConfigChange(store, configDir, "human@B", keyOf);
      assert.ok("refused" in r2, `expected a refusal: ${JSON.stringify(r2)}`);
      assert.ok((r2 as any).refused.some((f: any) => f.code === "key-conflict"), JSON.stringify(r2));
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("a failing checkConfig (any fixtures/kiln.config-invalid case) applies NOTHING — no event, no blob write, even for a file that individually changed fine (FR-030/031)", async () => {
  await withScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-invalid-"));
    try {
      const base = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", configDir, "--by", "human@base"], {}, 15_000);
      assert.equal(base.code, 0, `${base.stdout}${base.stderr}`);
      const before = await configEvents(store);

      // break one file (a judge bound away from strongest) AND legitimately change another
      writeFileSync(join(configDir, "tiers.yaml"), readFileSync(join(configDir, "tiers.yaml"), "utf8").replace("architecture-critic: strongest", "architecture-critic: standard"));
      writeFileSync(join(configDir, "agents", "worker.md"), readFileSync(join(configDir, "agents", "worker.md"), "utf8").replace("version: 1", "version: 2"));

      const result = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(result.code, 1, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /FAIL config/);
      assert.match(result.stdout, /judge-tier/);

      const after = await configEvents(store);
      assert.equal(after.length, before.length, "a refused whole-tree check must commit nothing, not even for the OTHER file that individually changed fine");
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

// r17 T048 (research R6/R20): "an agents/<role>.md edit whose content changed but version did not" is a
// before/after comparison `checkConfig` (pure, single-snapshot) cannot make — the real refusal lives inside
// `applyConfigChange` itself, which already holds the record's prior state for exactly this purpose. Uses
// `fixtures/kiln.config-invalid/agent-version-not-bumped/` (T007) as the directive names, even though — taken
// as one snapshot on its own — it is a normal, internally-consistent tree with nothing wrong in it: the
// violation only exists ACROSS two applies of it, which is what this test drives.
test("an agents/<role>.md edit whose content changed but whose version field did not is refused agent-version-not-bumped, naming the file, and commits nothing (R6)", async () => {
  await withNotBumpedScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-not-bumped-"));
    try {
      // baseline: agents/worker.md at its real version (1)
      const base = await applyConfigChange(store, configDir, "human@base");
      assert.ok("applied" in base && base.applied.some((a) => a.file === "agents/worker.md"), JSON.stringify(base));
      const before = await configEvents(store);

      // content changes; version field does NOT (R6's own violation)
      const workerFile = join(configDir, "agents", "worker.md");
      writeFileSync(workerFile, readFileSync(workerFile, "utf8").replace("You are a KILN worker.", "You are a KILN worker. Be extra careful."));

      const result = await applyConfigChange(store, configDir, "human@test");
      assert.ok("refused" in result, `expected a refusal: ${JSON.stringify(result)}`);
      const refusal = (result as { refused: { code: string; file?: string }[] }).refused;
      assert.ok(refusal.some((r) => r.code === "agent-version-not-bumped" && r.file === "agents/worker.md"), JSON.stringify(refusal));

      const after = await configEvents(store);
      assert.equal(after.length, before.length, "a refused apply must commit nothing at all — not even for a DIFFERENT file that would otherwise have changed cleanly");
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

test("the SAME edit, with version bumped too, is accepted as a normal agent.version-changed — the refusal above is about the missing bump, not the content edit itself", async () => {
  await withNotBumpedScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k17-config-apply-bumped-ok-"));
    try {
      await applyConfigChange(store, configDir, "human@base");
      const workerFile = join(configDir, "agents", "worker.md");
      writeFileSync(workerFile, readFileSync(workerFile, "utf8").replace("You are a KILN worker.", "You are a KILN worker. Be extra careful.").replace("version: 1", "version: 2"));

      const result = await applyConfigChange(store, configDir, "human@test");
      assert.ok("applied" in result && result.applied.some((a) => a.file === "agents/worker.md" && a.event === "agent.version-changed"), JSON.stringify(result));
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});

// r33 (data-model.md §3, research.md R2, T021): "kiln factory set-profile" — a recorded command outside any
// gate, the SAME write-then-check-then-apply seam `--apply` and gate0 admission both use.
test("kiln factory set-profile writes factories/<name>.yaml, commits config.changed, and refuses an invalid profile exactly as a direct edit would", async () => {
  await withScratch(async (configDir) => {
    const store = mkdtempSync(join(tmpdir(), "k33-factory-cli-"));
    try {
      const result = await kiln(["factory", "set-profile", "billing", "hybrid", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(result.code, 0, `${result.stdout}${result.stderr}`);
      assert.match(result.stdout, /PASS factory/);
      assert.match(result.stdout, /committed config\.changed for factories\/billing\.yaml/);
      assert.match(readFileSync(join(configDir, "factories", "billing.yaml"), "utf8"), /profile:\s*hybrid/);

      const events = await configEvents(store);
      const committed = events.filter((e: any) => e.type === "config.changed" && e.data.file === "factories/billing.yaml");
      assert.equal(committed.length, 1);
      assert.equal(committed[0].actor, "human@test");

      const said = await kiln(["factory", "set-profile", "--help"], {}, 15_000); for (const p of ["local-only", "hybrid", "remote-first"]) assert.match(said.stdout, new RegExp(p)); assert.doesNotMatch(said.stdout, /remote-capable/);
      const bad = await kiln(["factory", "set-profile", "billing", "not-a-real-profile", "--store", store, "--config-dir", configDir, "--by", "human@test"], {}, 15_000);
      assert.equal(bad.code, 1);
      assert.match(bad.stdout, /factory-profile-invalid/);
    } finally {
      rmSync(store, { recursive: true, force: true });
    }
  });
});
