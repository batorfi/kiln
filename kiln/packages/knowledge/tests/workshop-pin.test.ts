// `packages/knowledge/src/workshop-pin.ts` (r24 T024): against a REAL throwaway workshop vault AND factory
// vault — never mocked. The consumer copies the workshop vault's own working tree into the factory vault's
// `workshop/` subdirectory and commits it there, exactly once per admission (`gate0` settling), even under
// effect-mode redelivery.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { addRawSource, commitUnitWork, ensureVault } from "#knowledge/vault.ts";
import { makeWorkshopPinConsumer } from "#knowledge/workshop-pin.ts";

async function withTwoVaults(run: (f: Factory, vaultPath: string, workshopVaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-workshop-pin-"));
  const vaultPath = join(dir, "vault");
  const workshopVaultPath = join(dir, "workshop");
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run(f, vaultPath, workshopVaultPath);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function settleAdmission(f: Factory, gateId: string): Promise<void> {
  const brief = { title: "a brief" };
  const opened = await f.gates.open("o1", { gateId, gateKey: "gate0", flow: "v2", brief, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const shown = await f.brief(gateId);
  const outcome = await f.gates.submit(gateId, "m1", { kind: "approve", decidedBy: "human@test", briefRef: briefRef(brief), stateVersion: shown!.stateVersion } as never);
  assert.equal(outcome.status, "committed");
}

test("the pin consumer copies the workshop wiki's pages into the factory vault's own workshop/ at admission", () =>
  withTwoVaults(async (f, vaultPath, workshopVaultPath) => {
    await ensureVault(workshopVaultPath);
    await addRawSource(workshopVaultPath, "s1", "# a workshop fact\n");
    await commitUnitWork(workshopVaultPath, "1", ["raw/s1.md"], "ingest: s1");

    const gateId = "gate:feat1:gate0:1";
    await settleAdmission(f, gateId);
    const consumer = makeWorkshopPinConsumer(vaultPath, workshopVaultPath);
    const settled = { type: "gate.settled", subject: gateId, data: { key: "gate0" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);

    assert.equal(readFileSync(join(vaultPath, "workshop", "raw", "s1.md"), "utf8"), "# a workshop fact\n");
  }));

test("redelivering the same admission's gate.settled pins exactly once (effect-mode idempotency)", () =>
  withTwoVaults(async (f, vaultPath, workshopVaultPath) => {
    await ensureVault(workshopVaultPath);
    const gateId = "gate:feat1:gate0:1";
    await settleAdmission(f, gateId);
    const consumer = makeWorkshopPinConsumer(vaultPath, workshopVaultPath);
    const settled = { type: "gate.settled", subject: gateId, data: { key: "gate0" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    const { execSync } = await import("node:child_process");
    const firstLog = execSync("git log --oneline", { cwd: vaultPath }).toString();
    await consumer.deliver!([settled], new AbortController().signal);
    const secondLog = execSync("git log --oneline", { cwd: vaultPath }).toString();
    assert.equal(firstLog, secondLog, "a redelivery must never produce a second pin commit");
  }));

test("a gate.settled for a gate other than gate0 is never pinned", () =>
  withTwoVaults(async (_f, vaultPath, workshopVaultPath) => {
    await ensureVault(workshopVaultPath);
    await addRawSource(workshopVaultPath, "s1", "# a workshop fact\n");
    await commitUnitWork(workshopVaultPath, "1", ["raw/s1.md"], "ingest: s1");
    const consumer = makeWorkshopPinConsumer(vaultPath, workshopVaultPath);
    const settled = { type: "gate.settled", subject: "gate:feat1:9-pr:1", data: { key: "9-pr" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    const { existsSync } = await import("node:fs");
    assert.ok(!existsSync(join(vaultPath, "workshop")), "only gate0 (admission) settling pins the workshop wiki");
  }));
