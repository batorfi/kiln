// r17 T046 (FR-042, quickstart §4's last line): "every past version is reconstructable from the record
// alone" — proven by actually reading each one back through `#durable/record/config-events.ts`'s
// `fileHistory`, byte for byte, not merely by asserting a ref string exists. No new CLI verb (the task
// text's own instruction) — this is `kiln record show`-style reading, reused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyConfigChange } from "#cli/config-commands.ts";
import { fileHistory } from "#durable/record/config-events.ts";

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

test("every past version of a file is reconstructable from the record alone, byte for byte, even after the file on disk has moved on (FR-042)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k17-file-history-"));
  const configDir = join(dir, "cfg");
  const store = join(dir, "s");
  scratchConfigDir(configDir);
  try {
    const workerFile = "agents/worker.md";
    const v1 = readFileSync(join(configDir, workerFile), "utf8");
    await applyConfigChange(store, configDir, "human@v1");

    const v2 = v1.replace("version: 1", "version: 2").replace("You are a KILN worker.", "You are a KILN worker. MARKER-V2.");
    assert.notEqual(v2, v1, "the test's own edit must actually change the file");
    writeFileSync(join(configDir, workerFile), v2);
    await applyConfigChange(store, configDir, "human@v2");

    const v3 = v2.replace("version: 2", "version: 3").replace("MARKER-V2", "MARKER-V3");
    writeFileSync(join(configDir, workerFile), v3);
    await applyConfigChange(store, configDir, "human@v3");

    // the file on disk now shows v3 — fileHistory must still produce v1 and v2 exactly, from the record alone.
    const history = await fileHistory(store, workerFile);
    assert.equal(history.length, 3, `expected 3 recorded versions\n${JSON.stringify(history.map((h) => h.event.data), null, 2)}`);
    assert.equal(history[0].content, v1);
    assert.equal(history[1].content, v2);
    assert.equal(history[2].content, v3);
    assert.equal((history[0].event.data as any).toVersion, 1);
    assert.equal((history[1].event.data as any).toVersion, 2);
    assert.equal((history[1].event.data as any).fromVersion, 1);
    assert.equal((history[2].event.data as any).toVersion, 3);
    assert.ok(history[0].content.includes("MARKER-V2") === false && history[0].content.includes("MARKER-V3") === false);
    assert.ok(history[1].content.includes("MARKER-V2") && !history[1].content.includes("MARKER-V3"));

    // an ordinary (non-agent) file gets the same treatment, under config.changed instead.
    const tiersFile = "tiers.yaml";
    const t1 = readFileSync(join(configDir, tiersFile), "utf8");
    const t2 = `${t1}\n# a second version\n`;
    writeFileSync(join(configDir, tiersFile), t2);
    await applyConfigChange(store, configDir, "human@t2");
    const tiersHistory = await fileHistory(store, tiersFile);
    assert.equal(tiersHistory.length, 2);
    assert.equal(tiersHistory[0].content, t1);
    assert.equal(tiersHistory[1].content, t2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
