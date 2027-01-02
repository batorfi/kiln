// r27 (FR-024/FR-025, data-model.md §5, contracts/kiln-health-cli.md): `kiln health bundle` prints its full
// manifest to the terminal BEFORE writing anything; the written file's `formatVersion` is `1`; its contents
// hold no prompts, code, transcripts, or secrets — only host-level signals, heartbeats, config hashes, and a
// bounded window of host.*/workshop.* events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore, type RaiseSignalInput } from "#workshop/store.ts";
import { kiln } from "./support/kiln.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k27bundle-"));
  const hostDir = join(dir, "host");
  const configDir = join(dir, "config");
  const outPath = join(dir, "bundle.json");
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, "health.yaml"), "rules: []\n");
  writeFileSync(join(configDir, "tiers.yaml"), "worker: standard\n");
  return { dir, hostDir, configDir, outPath, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const SIGNAL: RaiseSignalInput = {
  domain: "bench", conditionKey: "orphaned-worktree", subject: "factory:alpha", headline: "factory alpha's worktree was never cleaned up",
  severity: "warning", whyItMatters: "disk fills with abandoned checkouts", evidence: { path: "/tmp/factory-a/.worktree" },
  clearsWhen: "the worktree is removed", brokenGuarantee: false,
};

test("kiln health bundle prints its manifest before writing the file; the written file's formatVersion is 1", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.hostDir);
    store.raiseSignal(SIGNAL, 1000);
    store.writeHeartbeat("watcher", 1500);
    store.close();

    assert.ok(!existsSync(w.outPath), "must not exist before the command runs");
    const r = await kiln(["health", "bundle", "--host-dir", w.hostDir, "--config-dir", w.configDir, "--out", w.outPath]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.stdout.includes('"formatVersion": 1'), "the manifest must be printed to the terminal");
    assert.ok(r.stdout.includes(SIGNAL.headline));

    assert.ok(existsSync(w.outPath));
    const written = JSON.parse(readFileSync(w.outPath, "utf8"));
    assert.equal(written.formatVersion, 1);
    assert.equal(written.signals.length, 1);
    assert.equal(written.signals[0].headline, SIGNAL.headline);
    assert.equal(written.heartbeats.length, 1);
    assert.ok(typeof written.configHashes["health.yaml"] === "string" && written.configHashes["health.yaml"].length === 64, "a real sha256 hex digest");
    assert.ok(typeof written.configHashes["tiers.yaml"] === "string");
    assert.ok(Array.isArray(written.recentSystemEvents));
    assert.ok(typeof written.generatedAt === "string");
    assert.match(written.kilnVersion, /^kiln \S+ \([0-9a-f]{7}, from source\)$/, "the same words as kiln --version (r32)");
  } finally {
    w.cleanup();
  }
});

test("the bundle's contents contain no prompts, code, transcripts, or secrets — only host-level fields", async () => {
  const w = world();
  try {
    const r = await kiln(["health", "bundle", "--host-dir", w.hostDir, "--config-dir", w.configDir, "--out", w.outPath]);
    assert.equal(r.code, 0, r.stderr);
    const written = JSON.parse(readFileSync(w.outPath, "utf8"));
    assert.deepEqual(Object.keys(written).sort(), ["configHashes", "formatVersion", "generatedAt", "heartbeats", "host", "kilnVersion", "recentSystemEvents", "signals"]);
    // the config hash is a digest, not file content — the source text never appears in the bundle
    assert.ok(!JSON.stringify(written).includes("worker: standard"));
  } finally {
    w.cleanup();
  }
});

test("a missing kiln.config/ directory is valid — no config hashes, not a failure", async () => {
  const w = world();
  try {
    const r = await kiln(["health", "bundle", "--host-dir", w.hostDir, "--config-dir", join(w.dir, "no-such-config"), "--out", w.outPath]);
    assert.equal(r.code, 0, r.stderr);
    const written = JSON.parse(readFileSync(w.outPath, "utf8"));
    assert.deepEqual(written.configHashes, {});
  } finally {
    w.cleanup();
  }
});
