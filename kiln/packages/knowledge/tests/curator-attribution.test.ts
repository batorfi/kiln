// r23 T037 (contracts/lint-and-curator.md): a Curator's direct, un-trailered vault commit becomes a real
// `wiki.page-edited`/`wiki.schema-changed` fact the next time any `kiln wiki *` operation runs — never
// silently unrecorded, never a second cursor (idempotent purely via `commands.run`'s own commit-keyed dedup).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { detectCuratorEdits } from "#knowledge/operations.ts";
import { ensureVault, writeVaultFile } from "#knowledge/vault.ts";

const run = promisify(execFile);

async function withFactoryAndVault(run_: (f: Factory, vaultPath: string, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-curator-"));
  const store = join(dir, "s");
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run_(f, vaultPath, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A direct, un-trailered commit — exactly what a Curator editing the vault by hand (never through the
 * keeper's own `commitUnitWork`) would leave behind. */
async function curatorCommit(vaultPath: string, message: string): Promise<void> {
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", message], { cwd: vaultPath });
}

test("ensureVault's own scaffold commit is never mistaken for a Curator edit (found running T040's manual quickstart)", () => withFactoryAndVault(async (f, vaultPath, store) => {
  // withFactoryAndVault already ran ensureVault once; detecting against that SAME fresh vault is the case under test.
  await detectCuratorEdits(f.commands, vaultPath);
  const reader = await openReader(store);
  const events = await collect(readRecord(fromReader(reader))).finally(() => reader.close());
  assert.equal(events.filter((e) => e.type === "wiki.schema-changed" || e.type === "wiki.page-edited").length, 0);
}));

test("a direct edit to a page is reported as wiki.page-edited, attributed to its own committer", () => withFactoryAndVault(async (f, vaultPath, store) => {
  await writeVaultFile(vaultPath, "pages/hand-edited.md", "# hand edited\n");
  await curatorCommit(vaultPath, "curator: hand-edit a page");
  await detectCuratorEdits(f.commands, vaultPath);
  const reader = await openReader(store);
  const events = await collect(readRecord(fromReader(reader))).finally(() => reader.close());
  const edited = events.find((e) => e.type === "wiki.page-edited");
  assert.ok(edited);
  assert.equal((edited!.data as { page: string }).page, "hand-edited");
}));

test("a direct edit to AGENTS.md is reported as wiki.schema-changed", () => withFactoryAndVault(async (f, vaultPath, store) => {
  await writeVaultFile(vaultPath, "AGENTS.md", "# changed schema\n");
  await curatorCommit(vaultPath, "curator: change the schema");
  await detectCuratorEdits(f.commands, vaultPath);
  const reader = await openReader(store);
  const events = await collect(readRecord(fromReader(reader))).finally(() => reader.close());
  assert.ok(events.some((e) => e.type === "wiki.schema-changed"));
}));

test("re-running detection on the same history never produces a second event for the same commit", () => withFactoryAndVault(async (f, vaultPath, store) => {
  await writeVaultFile(vaultPath, "pages/once.md", "# once\n");
  await curatorCommit(vaultPath, "curator: edit once");
  await detectCuratorEdits(f.commands, vaultPath);
  await detectCuratorEdits(f.commands, vaultPath);
  const reader = await openReader(store);
  const events = await collect(readRecord(fromReader(reader))).finally(() => reader.close());
  assert.equal(events.filter((e) => e.type === "wiki.page-edited").length, 1);
}));

test("a commit the keeper itself made (carrying the kiln-unit trailer) is never reported as a Curator edit", () => withFactoryAndVault(async (f, vaultPath, store) => {
  await writeVaultFile(vaultPath, "pages/by-keeper.md", "# by the keeper\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "ingest: by-keeper\n\nkiln-unit: 1"], { cwd: vaultPath });
  await detectCuratorEdits(f.commands, vaultPath);
  const reader = await openReader(store);
  const events = await collect(readRecord(fromReader(reader))).finally(() => reader.close());
  assert.equal(events.filter((e) => e.type === "wiki.page-edited").length, 0);
}));
