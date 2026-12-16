// r27 (contracts/kiln-health-cli.md, contracts/health-signals.md): `kiln health` renders a raised signal's full
// ten-part anatomy; `ack`/`snooze` change `state` for an ORDINARY signal, each through a real separate process
// (the same discipline `workshop-channel.test.ts` already holds `kiln workshop` to) — the store is read/written
// directly, offline, with no supervisor needed (research.md R7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore, type RaiseSignalInput } from "#workshop/store.ts";
import { kiln, json } from "./support/kiln.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k27health-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const SIGNAL: RaiseSignalInput = {
  domain: "bench", conditionKey: "orphaned-worktree", subject: "factory:alpha", headline: "factory alpha's worktree was never cleaned up",
  severity: "warning", whyItMatters: "disk fills with abandoned checkouts", evidence: { path: "/tmp/factory-a/.worktree" },
  likelyCause: "the factory was retired without its worktree being removed", suggestedAction: "run kiln workshop worktree remove",
  clearsWhen: "the worktree is removed", brokenGuarantee: false,
};

test("kiln health renders a raised signal's full anatomy", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    store.raiseSignal(SIGNAL, 1000);
    store.close();

    const r = await kiln(["health", "--host-dir", w.dir]);
    assert.equal(r.code, 0, r.stderr);
    for (const part of ["subject:", "severity:", "since:", "why it matters:", "evidence:", "likely cause (guess):", "what you could do:", "clears when:"]) {
      assert.ok(r.stdout.includes(part), `missing anatomy part "${part}" in:\n${r.stdout}`);
    }
    assert.ok(r.stdout.includes(SIGNAL.headline));
  } finally {
    w.cleanup();
  }
});

test("a fresh host with no heartbeat yet reports no heartbeat recorded, never a false healthy", async () => {
  const w = world();
  try {
    const r = await kiln(["health", "--host-dir", w.dir]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.stdout.includes("no heartbeat recorded yet"));
  } finally {
    w.cleanup();
  }
});

test("a freshly acknowledged signal renders as a terse quiet line, never the full anatomy, until its digest is due (FR-026)", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    const raised = store.raiseSignal(SIGNAL, 1000);
    store.acknowledgeSignal(raised.id, Date.now()); // acknowledged just now — a real day has NOT passed yet
    store.close();

    const r = await kiln(["health", "--host-dir", w.dir]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.stdout.includes("acknowledged, quiet"));
    assert.ok(!r.stdout.includes("why it matters:"));
  } finally {
    w.cleanup();
  }
});

test("once a full day has passed since acknowledging, the signal renders with its full anatomy again, marked as today's digest (FR-026)", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    const raised = store.raiseSignal(SIGNAL, 1000);
    // acknowledged over a day before the REAL "now" the CLI subprocess will read — no clock override needed
    store.acknowledgeSignal(raised.id, Date.now() - 86_400_000 - 5000);
    store.close();

    const r = await kiln(["health", "--host-dir", w.dir]);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.stdout.includes("why it matters:"));
    assert.ok(r.stdout.includes("today's digest"));
  } finally {
    w.cleanup();
  }
});

test("ack changes an ordinary signal's state to acknowledged", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    const raised = store.raiseSignal(SIGNAL, 1000);
    store.close();

    const r = await kiln(["health", "ack", raised.id, "--host-dir", w.dir, "--by", "human@test"]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(json(r).state, "acknowledged");
  } finally {
    w.cleanup();
  }
});

test("snooze changes an ordinary signal's state to snoozed, with snoozedUntil in the future", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    const raised = store.raiseSignal(SIGNAL, 1000);
    store.close();

    const r = await kiln(["health", "snooze", raised.id, "--for", "30m", "--host-dir", w.dir, "--by", "human@test"]);
    assert.equal(r.code, 0, r.stderr);
    const result = json(r);
    assert.equal(result.state, "snoozed");
    assert.ok(result.snoozedUntil > Date.now());
  } finally {
    w.cleanup();
  }
});

test("snooze on a broken-guarantee signal is refused, exit 1, never silently acknowledged", async () => {
  const w = world();
  try {
    const store = new WorkshopStore(w.dir);
    const raised = store.raiseSignal({ ...SIGNAL, domain: "record", conditionKey: "two-store-owners", severity: "critical", brokenGuarantee: true }, 1000);
    store.close();

    const r = await kiln(["health", "snooze", raised.id, "--for", "30m", "--host-dir", w.dir]);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /never snoozed/);

    const after = new WorkshopStore(w.dir);
    assert.equal(after.getSignal(raised.id)!.state, "raised");
    after.close();
  } finally {
    w.cleanup();
  }
});
