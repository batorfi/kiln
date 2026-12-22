// r39 (PPL-1/HITL-4, T035): in-workshop hand-over — routing only, authorized by PPL-1's own roster, never a
// signed grant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeWorkshopConfig } from "#record/config/read.ts";
import type { Refusal } from "#durable/types.ts";
import { PLAIN, walkTo, withConfiguredFactory, withFactory } from "../walk/support.ts";

test("r39 (PPL-1/HITL-4): no workshop.yaml at all (a one-person workshop, no team space) — the roster check is a no-op, hand-over always applies", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const v = await walkTo(f, "f", "gate0" as never, 1);
  const g = v.openGate!;
  const out = await f.handOver(g.gateId, "ho1", "human@zsolt", "human@anyone");
  assert.equal(out.status, "applied", "no workshop.yaml at all: the roster check is a no-op, never a refusal");
}));

test("r39 (PPL-1/HITL-4): hand-over to a listed Decider succeeds and is recorded; to someone not on the roster is refused by name", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-hand-over-"));
  try {
    const configDir = join(dir, "config");
    cpSync(new URL("../../../../fixtures/kiln.config-valid", import.meta.url).pathname, configDir, { recursive: true });
    writeWorkshopConfig(configDir, { name: "w", owner: "human@zsolt", roles: ["Decider"], keyId: "k1", publicKey: "pk", privateKeyPath: "/pk" });
    // grant a second Decider directly (a real `kiln roster grant` would do the same write).
    const { writeRoster } = await import("#record/config/read.ts");
    writeRoster(configDir, [{ person: "human@zsolt", roles: ["Decider"] }, { person: "human@mira", roles: ["Decider"] }, { person: "human@other", roles: ["Operator"] }]);

    await withConfiguredFactory(configDir, async (f) => {
      await f.walks.admit("k1", "f", PLAIN);
      const v = await walkTo(f, "f", "gate0" as never, 1);
      const g = v.openGate!;

      const refused = await f.handOver(g.gateId, "ho1", "human@zsolt", "human@other");
      assert.equal(refused.status, "refused");
      assert.equal((refused as Refusal).reason, "not-authorized");
      assert.match((refused as Refusal).detail ?? "", /does not hold the Decider role/);

      const ok = await f.handOver(g.gateId, "ho2", "human@zsolt", "human@mira");
      assert.equal(ok.status, "applied");
      assert.equal((ok as { status: "applied"; to: string }).to, "human@mira");

      const repeat = await f.handOver(g.gateId, "ho2", "human@zsolt", "human@mira");
      assert.equal(repeat.status, "repeat");
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
