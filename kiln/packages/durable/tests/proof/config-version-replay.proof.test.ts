// r17 T052 (US6, quickstart §6, research R13): a step runs with `agents/worker.md` at version 1; the file is
// edited and bumped to 2 (via `--apply`, T041); another step runs; reading both steps' records back shows
// each names the exact role version it ran (`unit.started`'s `roleVersion`, T050/T051), and version 1's
// content is still readable via the T040 blob store, byte for byte, even though the file on disk now shows
// version 2.
//
// No live Ollama needed, the same precedent `walk/real-worker-record-shape.test.ts` already set (T028's own
// comment there): `createWorkers`'s test-only `complete` seam stands in for the model — the REAL lane (real
// `lane.acquired`/`released`) and the REAL role resolution (`config-roster.ts`, against a real, checked,
// scratch `kiln.config/` tree) are what this test actually proves; a live generation's own content is
// unrelated to whether `roleVersion`/the blob store round-trip correctly.
//
// Deliberately uses a FRESH, short-lived factory per step, closed before the NEXT one opens — never one
// long-lived factory held open across `applyConfigChange`'s own commits (research R19, found during this
// task's own first draft): `admin.ts`'s writer and an ALREADY-OPEN factory's own stale in-memory id counter
// collide reliably the moment the factory creates anything AFTER the admin writer has committed to the same
// store — not only under genuine concurrency, confirmed empirically while writing this test. A step's own
// commit does not depend on any OTHER step's factory staying open (CORE-4's own "a half-done step never
// commits" already implies no two steps share in-process state), so this costs this test nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { fileHistory } from "#durable/record/config-events.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane } from "#lane/lane-task.ts";
import { createWorkers } from "#workers/conversation.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { applyConfigChange } from "#cli/config-commands.ts";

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

const FAKE_RESULT = {
  role: "assistant" as const, content: [{ type: "text" as const, text: "done" }], api: "openai-completions" as const,
  provider: "kiln-ollama", model: "fake-model",
  usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
  stopReason: "stop" as const, timestamp: Date.now(),
};

/** Opens a fresh factory against `store`, creates ONE role-bound unit, waits for it to settle, closes the
 * factory — never left open across a later `applyConfigChange` call on the same store (see the file header). */
async function runWorkerStep(store: string, id: string, workspace: string, roleVersion: number): Promise<void> {
  const lane = createLane(); // no residency configured: a fake complete() stands in for the model, the lease itself is real
  const kilnProvider = createKilnProvider(lane.api);
  const workers = createWorkers({ kilnProvider, complete: async () => FAKE_RESULT as never });
  const f: Factory = await openFactory({ store, lane: lane.api, tasks: lane.kinds, workers });
  try {
    await f.ready;
    const r = await f.tasks.create(id, "kiln.unit", { label: id, steps: 1, needsLane: true, model: "fake-model", role: "worker", workspace, roleVersion } as never, { kind: "factory" });
    assert.equal(r.status, "created", JSON.stringify(r));
    for (let i = 0; i < 200; i++) {
      if ((await f.inspect()).outbox.some((e: any) => e.type === "unit.settled")) return;
      await new Promise((res) => setTimeout(res, 10));
    }
    throw new Error(`timed out waiting for unit "${id}" to settle`);
  } finally {
    await f.close().catch(() => {});
  }
}

test("a real step's unit.started names the role version it ran; after --apply bumps the file, the next step names the new one; both are still readable from the record alone (US6)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k17-version-replay-"));
  const configDir = join(dir, "cfg");
  const store = join(dir, "s");
  const workspace = mkdtempSync(join(tmpdir(), "k17-version-replay-ws-"));
  scratchConfigDir(configDir);
  try {
    // establish version 1 in the record FIRST — fileHistory can only reconstruct a version that was actually
    // applied at some point; the file's own disk content before any --apply is not, by itself, part of the
    // record (constitution VII: the record is the primary source, never the file's own history on disk).
    const baseline = await applyConfigChange(store, configDir, "human@baseline");
    assert.ok("applied" in baseline && baseline.applied.some((a) => a.file === "agents/worker.md"), JSON.stringify(baseline));

    // step 1: agents/worker.md is at its real, un-touched version (1)
    const parsed1 = loadConfigRoster(configDir, v2.roster);
    const v1 = Number(parsed1.roles.get("worker")!.version);
    assert.equal(v1, 1, "the valid fixture's worker.md must start at version 1 for this test to mean anything");
    await runWorkerStep(store, "u1", workspace, v1);

    // bump: content changes AND version bumps together (R6) — applied with NO factory open on this store
    const workerFile = join(configDir, "agents", "worker.md");
    const v1Content = readFileSync(workerFile, "utf8");
    writeFileSync(workerFile, v1Content.replace("You are a KILN worker.", "You are a KILN worker. MARKER-V2.").replace("version: 1", "version: 2"));
    const applied = await applyConfigChange(store, configDir, "human@version-replay");
    assert.ok("applied" in applied && applied.applied.some((a) => a.file === "agents/worker.md" && a.event === "agent.version-changed"), JSON.stringify(applied));

    // step 2: a FRESH resolution against the now-bumped tree (simulating what config-watch's poller, T043,
    // would already have refreshed in a live kiln owner) — never re-derived from step 1's own value
    const parsed2 = loadConfigRoster(configDir, v2.roster);
    const v2version = Number(parsed2.roles.get("worker")!.version);
    assert.equal(v2version, 2);
    await runWorkerStep(store, "u2", workspace, v2version);

    const reader = await openReader(store);
    let events;
    try {
      events = await collect(readRecord(fromReader(reader)));
    } finally {
      await reader.close();
    }
    const started = events.filter((e) => e.type === "unit.started");
    assert.equal(started.length, 2, JSON.stringify(started));
    assert.deepEqual(started.map((e) => (e.data as { roleVersion: number }).roleVersion), [1, 2], "each step's unit.started must name the EXACT version it ran, in order");

    // and the record alone (no git, no disk) still reconstructs version 1's content byte for byte — FR-042,
    // even though the file on disk has since moved to version 2
    const history = await fileHistory(store, "agents/worker.md");
    assert.equal(history.length, 2);
    assert.equal(history[0].content, v1Content, "version 1's content is still readable from the record, byte for byte, even though the file on disk now shows version 2");
    assert.equal(history[1].content, readFileSync(workerFile, "utf8"), "version 2's content, the latest applied");
    assert.ok(!history[0].content.includes("MARKER-V2") && history[1].content.includes("MARKER-V2"));

    // one further bump, to prove this holds for MORE than one historical version, not just "the first and the latest"
    const v2Content = readFileSync(workerFile, "utf8");
    writeFileSync(workerFile, v2Content.replace("MARKER-V2", "MARKER-V3").replace("version: 2", "version: 3"));
    await applyConfigChange(store, configDir, "human@version-replay-2");
    const fullHistory = await fileHistory(store, "agents/worker.md");
    assert.equal(fullHistory.length, 3);
    assert.equal(fullHistory[0].content, v1Content);
    assert.equal(fullHistory[1].content, v2Content, "version 2's content is still readable from the record, byte for byte, even though the file on disk has since moved to version 3");
    assert.ok(fullHistory[1].content.includes("MARKER-V2") && !fullHistory[1].content.includes("MARKER-V3"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(workspace, { recursive: true, force: true });
  }
});
