// r24 (research.md R2/R13): `Factory.wikiWorkshopIngest`/`wikiWorkshopQuery`/`wikiWorkshopLint`/`wikiWorkshopRevert`
// are bound to `workshopVaultPath`, never `vaultPath` — the SAME injected `WikiApi` port, called with a
// different vault each time (no second port implementation). A fake port that just echoes back the
// `vaultPath` it was called with is enough to prove the wiring; `knowledge`'s own tests prove the port itself
// works against a real vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import type { JSON as KilnJSON } from "#durable/types.ts";

function fakeWikiPort() {
  return {
    ingest: async (_f: unknown, vaultPath: string, _storeDir: unknown, _model: unknown, _slug: unknown, _content: unknown, _focus: unknown, _by: unknown, vault: string) => ({ vaultPath, vault }) as unknown as KilnJSON,
    query: async (_f: unknown, vaultPath: string, _model: unknown, _q: unknown, _featureId: unknown, _fileAs: unknown, _by: unknown, vault: string) => ({ vaultPath, vault }) as unknown as KilnJSON,
    lint: async (_f: unknown, vaultPath: string, _model: unknown, _by: unknown, vault: string) => ({ vaultPath, vault }) as unknown as KilnJSON,
    findings: async () => ({ findings: [] }) as unknown as KilnJSON,
    resolveFinding: async () => ({ resolved: true }) as unknown as KilnJSON,
    revert: async (_f: unknown, vaultPath: string, _ingestUnit: unknown, _by: unknown, vault: string) => ({ vaultPath, vault }) as unknown as KilnJSON,
    proposeLearning: async (_f: unknown, factoryVaultPath: string, workshopVaultPath: string) => ({ factoryVaultPath, workshopVaultPath }) as unknown as KilnJSON,
  };
}

test("wikiIngest/wikiQuery/wikiLint/wikiRevert use the factory vault; wikiWorkshopIngest/Query/Lint/Revert use the workshop vault", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k24-dual-vault-"));
  const vaultPath = join(dir, "factory-vault");
  const workshopVaultPath = join(dir, "workshop-vault");
  const f = await openFactory({ store: join(dir, "s"), wiki: fakeWikiPort(), vaultPath, workshopVaultPath });
  try {
    await f.ready;
    assert.deepEqual(await f.wikiIngest("s1", "# a source\n", undefined, "human@test"), { vaultPath, vault: "factory" });
    assert.deepEqual(await f.wikiQuery("q", undefined, undefined, "human@test"), { vaultPath, vault: "factory" });
    assert.deepEqual(await f.wikiLint("human@test"), { vaultPath, vault: "factory" });
    assert.deepEqual(await f.wikiRevert("1", "human@test"), { vaultPath, vault: "factory" });
    assert.deepEqual(await f.wikiWorkshopIngest("s1", "# a source\n", undefined, "human@test"), { vaultPath: workshopVaultPath, vault: "workshop" });
    assert.deepEqual(await f.wikiWorkshopQuery("q", undefined, undefined, "human@test"), { vaultPath: workshopVaultPath, vault: "workshop" });
    assert.deepEqual(await f.wikiWorkshopLint("human@test"), { vaultPath: workshopVaultPath, vault: "workshop" });
    assert.deepEqual(await f.wikiWorkshopRevert("1", "human@test"), { vaultPath: workshopVaultPath, vault: "workshop" });
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("wikiWorkshopIngest refuses with no wiki port configured, exactly like wikiIngest", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k24-dual-vault-noport-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    assert.deepEqual(await f.wikiWorkshopIngest("s1", "# x\n", undefined, "human@test"), { refused: "invalid-move", detail: "no wiki port is configured for this factory" });
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
