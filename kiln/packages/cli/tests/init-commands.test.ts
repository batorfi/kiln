// r28 (Foundational checkpoint, tasks.md Phase 2): `kiln init --no-browser` and `kiln init` (browser) both
// walk all seven step names in order as no-op placeholders, resuming correctly after a kill; `--step` reruns
// one alone. Real per-step behavior lands in US1-US5; this suite only proves the walk, resumability, and
// browser/terminal dispatch this Foundational phase owns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { kiln, MAIN } from "./support/kiln.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28init-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("kiln init --no-browser walks all seven step names in order, then marks team reachable (FR-001)", async () => {
  const w = world();
  try {
    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir]);
    assert.equal(r.code, 0);
    const lines = r.stdout.trim().split("\n");
    assert.deepEqual(lines, ["done: machine", "done: models", "done: workshop_storage", "done: first_factory", "done: knowledge", "done: first_roadmap", "setup complete — run `kiln team` any time to add a team space"]);
    const state = readFileSync(join(w.dir, "setup.yaml"), "utf8");
    assert.match(state, /team:\s*\n\s*status: reachable/);
  } finally {
    w.cleanup();
  }
});

test("a second kiln init --no-browser resumes: every step is already done, so every step is skipped (FR-001)", async () => {
  const w = world();
  try {
    await kiln(["init", "--no-browser", "--config-dir", w.dir]);
    const r2 = await kiln(["init", "--no-browser", "--config-dir", w.dir]);
    assert.equal(r2.code, 0);
    const lines = r2.stdout.trim().split("\n");
    assert.ok(lines.slice(0, 6).every((l) => l.includes("already done")));
  } finally {
    w.cleanup();
  }
});

test("kiln init --step <name> reruns exactly that one step, regardless of its recorded status (FR-003)", async () => {
  const w = world();
  try {
    await kiln(["init", "--no-browser", "--config-dir", w.dir]);
    const r = await kiln(["init", "--step", "models", "--config-dir", w.dir]);
    assert.equal(r.code, 0);
    assert.equal(r.stdout.trim(), "done: models");
  } finally {
    w.cleanup();
  }
});

test("kiln init --step <unknown> is refused by name, never silently ignored", async () => {
  const w = world();
  try {
    const r = await kiln(["init", "--step", "not-a-real-step", "--config-dir", w.dir]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /not one of this row's own seven setup steps/);
  } finally {
    w.cleanup();
  }
});

test("kiln init (browser mode) prints a one-time URL, then ready, and stops cleanly on SIGTERM", async () => {
  const w = world();
  const proc = spawn(process.execPath, [MAIN, "init", "--config-dir", w.dir], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  proc.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`init was not ready in time\n${out}`)), 10_000);
      proc.stdout.on("data", () => {
        if (/^ready$/m.test(out)) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    assert.match(out, /open http:\/\/127\.0\.0\.1:\d+\/\?secret=[0-9a-f]+ in your browser/);
    const exited = new Promise<number | null>((resolve) => proc.once("exit", (code) => resolve(code)));
    proc.kill("SIGTERM");
    assert.equal(await exited, 0);
  } finally {
    proc.kill("SIGKILL");
    w.cleanup();
  }
});
