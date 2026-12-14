// r25 (HOST-1/WORK-6): `kiln workshop start|register|list|retire` as REAL separate processes — the same
// separate-process discipline `channel.test.ts` already holds `kiln owner`/`kiln gate` to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { kiln, json, startKilnWorkshop, type KilnOwner } from "./support/kiln.ts";

const run = promisify(execFile);

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k25wsch-"));
  return {
    dir,
    hostDir: join(dir, "host"),
    repoRoot: join(dir, "repo"),
    cleanup() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("register, list, and retire a factory through the real workshop channel, across three separate kiln processes", async () => {
  const w = world();
  await run("git", ["init", "-q", w.repoRoot]);
  let workshop: KilnOwner | undefined;
  try {
    workshop = startKilnWorkshop(w.hostDir, w.repoRoot);
    await workshop.ready;

    const registered = json(await kiln(["workshop", "register", "--host-dir", w.hostDir, "--store", "/tmp/factory-a", "--name", "alpha"]));
    assert.equal(registered.factoryId, "alpha");
    assert.equal(registered.status, "active");

    const listed = json(await kiln(["workshop", "list", "--host-dir", w.hostDir]));
    assert.deepEqual(listed.map((f: { factoryId: string }) => f.factoryId), ["alpha"]);

    const retired = json(await kiln(["workshop", "retire", "--host-dir", w.hostDir, "--factory-id", "alpha"]));
    assert.equal(retired.status, "retired");

    const listedAfter = json(await kiln(["workshop", "list", "--host-dir", w.hostDir]));
    assert.equal(listedAfter[0].status, "retired");
  } finally {
    workshop?.kill();
    w.cleanup();
  }
});

test("a second `kiln workshop start` on the SAME host dir refuses, rather than racing the first", async () => {
  const w = world();
  await run("git", ["init", "-q", w.repoRoot]);
  let first: KilnOwner | undefined;
  try {
    first = startKilnWorkshop(w.hostDir, w.repoRoot);
    await first.ready;
    const second = await kiln(["workshop", "start", "--host-dir", w.hostDir, "--repo-root", w.repoRoot], {}, 5000);
    assert.notEqual(second.code, 0);
    assert.match(second.stderr, /owned by pid/);
  } finally {
    first?.kill();
    w.cleanup();
  }
});

test("a workshop command against a host dir with no running supervisor reports unreachable, not a crash", async () => {
  const w = world();
  const r = json(await kiln(["workshop", "list", "--host-dir", w.hostDir]));
  assert.equal(r.error, "unreachable");
  w.cleanup();
});
