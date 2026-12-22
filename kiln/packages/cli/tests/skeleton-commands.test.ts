// r29 (T033, FR-004, FR-020..FR-026): `kiln skeleton init` is refused before framing; once framed it writes the
// foundation flow (accepted by r26's own flow reader), adds the skeleton row and the walk input.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import { commitConstitutionApproved, createKilnHome } from "#server/setup/registry.ts";
import { readFlowFiles } from "#record/config/flow-files.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { briefCommand } from "#cli/brief-commands.ts";
import { FOUNDATION_FLOW_YAML, skeletonCommand } from "#cli/skeleton-commands.ts";

async function world() {
  const dir = mkdtempSync(join(tmpdir(), "k29-skeleton-"));
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir);
  createKilnHome({ configDir, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
  const store = join(dir, "store");
  const f = await openFactory({ store });
  await f.ready;
  await f.close();
  const vault = join(dir, "vault");
  mkdirSync(vault);
  const run = async (sub: string, args: string[]) => {
    const [log, err] = [console.log, console.error];
    const out: string[] = [];
    console.log = (...a) => void out.push(a.join(" "));
    console.error = (...a) => void out.push(a.join(" "));
    try {
      return { code: await skeletonCommand(sub, args), out: out.join("\n") };
    } finally {
      console.log = log;
      console.error = err;
    }
  };
  const args = ["--store", store, "--config-dir", configDir, "--by", "zsolt", "--out", join(dir, "walk.json")];
  const approveBrief = async (iface: string) => {
    const file = join(dir, "brief.md");
    writeFileSync(file, BRIEF_HEADINGS.map((h) => `## ${h}\n- x\n`).join("\n"));
    const [log, err] = [console.log, console.error];
    console.log = () => {};
    console.error = () => {};
    try {
      await briefCommand("approve", ["--file", file, "--interface", iface, "--store", store, "--vault-path", vault, "--config-dir", configDir, "--by", "zsolt"]);
    } finally {
      console.log = log;
      console.error = err;
    }
  };
  return { dir, configDir, store, run, args, approveBrief, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("init is refused until a brief AND a constitution are approved; nothing is written meanwhile", async () => {
  const w = await world();
  try {
    assert.equal((await w.run("init", w.args)).code, 1);
    await w.approveBrief("false");
    assert.equal((await w.run("init", w.args)).code, 1);
    assert.equal(existsSync(join(w.configDir, "flows", "foundation.yaml")), false);
  } finally {
    w.cleanup();
  }
});

test("init writes the foundation flow r26's own reader accepts, adds the skeleton row, and writes the walk input", async () => {
  const w = await world();
  try {
    await w.approveBrief("true");
    await commitConstitutionApproved(w.store, { by: "human@zsolt", origin: "drafted", version: "1.0.0" });
    const r = await w.run("init", w.args);
    assert.equal(r.code, 0, r.out);
    assert.equal(readFileSync(join(w.configDir, "flows", "foundation.yaml"), "utf8"), FOUNDATION_FLOW_YAML);
    const flow = readFlowFiles(w.configDir, v2).get("foundation")!.flow;
    assert.equal(flow.noTriageSkip, true);
    assert.equal(flow.verifyFromCleanClone, true);
    const walk = JSON.parse(readFileSync(join(w.dir, "walk.json"), "utf8"));
    assert.equal(walk.flow, "foundation");
    assert.deepEqual(walk.facts.labels, ["ui"], "an interface product's skeleton walks the interface gates");
    const rows = await withReader(w.store, (r) => r.docs<{ id: string; short: string }>("kiln.roadmap-row"));
    assert.ok(rows.some((d) => d.key === "skeleton" && /Walking skeleton/.test(d.value.short)));
    assert.equal((await w.run("init", w.args)).code, 0, "re-running is idempotent");
  } finally {
    w.cleanup();
  }
});

test("verify with no worktree registered fails honestly and records the failing result", async () => {
  const w = await world();
  try {
    const r = await w.run("verify", ["--store", w.store, "--host-dir", join(w.dir, "host"), "--json"]);
    assert.equal(r.code, 1);
    assert.equal(JSON.parse(r.out).result, "fail");
  } finally {
    w.cleanup();
  }
});
