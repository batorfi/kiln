// r60 T043 (research.md R11): where a factory's worktree stands, as it is written down at admission and at the Merge gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeRealRebasePort } from "#server/rebase-port.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { commitAll, gitIn, put, withRepo } from "../../scan/tests/support/repo.ts";

test("the head and the base of the factory's own worktree; null when it has none, or it is gone", () => withRepo({ "a.js": "a\n" }, async (repo, first) => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k60head-"))), tree = join(root, "tree"), host = join(root, "host");
  try {
    gitIn(repo, "branch", "-M", "main");
    gitIn(repo, "worktree", "add", "-q", "-b", "alpha", tree);
    put(tree, { "b.js": "b\n" });
    const head = commitAll(tree), port = makeRealRebasePort(host, "alpha");
    assert.equal(await port.head!(), null, "not registered");
    const store = new WorkshopStore(join(host, "workshop"));
    try { store.createWorktree("alpha", tree, 1); } finally { store.close(); }
    assert.deepEqual(await port.head!(), { head: head.trim(), base: first.trim() });
    assert.equal(await makeRealRebasePort(host, "beta").head!(), null);
    rmSync(tree, { recursive: true });
    assert.equal(await port.head!(), null, "the folder was removed");
  } finally { rmSync(root, { recursive: true, force: true }); }
}));
