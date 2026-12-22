// `kiln roster show|grant|revoke` (r39, PPL-1, T024): the real CLI as a subprocess, against a real
// `workshop.yaml` written directly (never through the heavier `kiln init` flow this test does not need).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeWorkshopConfig } from "#record/config/read.ts";
import { kiln } from "./support/kiln.ts";

function events(hostDir: string): any[] {
  try {
    return readFileSync(join(hostDir, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

test("show reads the synthetic owner-derived roster; grant/revoke by a Decider edit it for real; a non-Decider's grant is refused and recorded", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-roster-cli-"));
  try {
    const configDir = join(dir, "config");
    const hostDir = join(dir, "host");
    mkdirSync(configDir, { recursive: true });
    writeWorkshopConfig(configDir, { name: "w", owner: "zsolt", roles: ["Decider", "Operator"], keyId: "k1", publicKey: "pk", privateKeyPath: "/pk" });

    const show1 = await kiln(["roster", "show", "--config-dir", configDir]);
    assert.equal(show1.code, 0, show1.stdout + show1.stderr);
    assert.deepEqual(JSON.parse(show1.stdout), [{ person: "zsolt", roles: ["Decider", "Operator"] }]);

    const grant = await kiln(["roster", "grant", "mira", "--role", "Operator", "--by", "zsolt", "--config-dir", configDir, "--host-dir", hostDir]);
    assert.equal(grant.code, 0, grant.stdout + grant.stderr);
    assert.ok(events(hostDir).some((e) => e.type === "roster.edited" && e.data.person === "mira" && e.data.action === "grant"));

    const show2 = await kiln(["roster", "show", "--config-dir", configDir]);
    const entries2 = JSON.parse(show2.stdout);
    assert.ok(entries2.some((e: any) => e.person === "mira" && e.roles.includes("Operator")));

    const refused = await kiln(["roster", "grant", "stranger", "--role", "Decider", "--by", "mira", "--config-dir", configDir, "--host-dir", hostDir]);
    assert.equal(refused.code, 1, refused.stdout + refused.stderr);
    assert.match(refused.stderr, /refused/);
    assert.ok(events(hostDir).some((e) => e.type === "roster.action-refused" && e.data.actor === "mira" && e.data.action === "roster-edit"));

    const revoke = await kiln(["roster", "revoke", "mira", "--role", "Operator", "--by", "zsolt", "--config-dir", configDir, "--host-dir", hostDir]);
    assert.equal(revoke.code, 0, revoke.stdout + revoke.stderr);
    const show3 = await kiln(["roster", "show", "--config-dir", configDir]);
    const entries3 = JSON.parse(show3.stdout);
    assert.ok(!entries3.some((e: any) => e.person === "mira" && e.roles.includes("Operator")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
