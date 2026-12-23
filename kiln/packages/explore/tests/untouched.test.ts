// r43 T018 (FR-003, SC-001, SC-009): the explored repository is the same after everything a space does, also when it is killed: files, times, links, branches, settings. Its own hooks, filters and settings never run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hold, scan, withSpace } from "../src/serve.ts";
import { findSpace, listSpaces, removeSpace } from "../src/space.ts";
import { planTests, runTests } from "../src/tests.ts";
import { fingerprint } from "./support/fingerprint.ts";
import { at, commitAll, gitIn, MAIN, put, SHOP, withWorld, type World } from "./support/world.ts";

/** Everything that could be disturbed: open work, a stash, a second worktree, a hook, a filter, a remote. */
function crowded(w: World): string {
  const ran = join(w.root, "ran");
  gitIn(w.repo, "branch", "other");
  gitIn(w.repo, "tag", "-a", "v1", "-m", "one");
  put(w.repo, { "stashed.txt": "x\n" });
  gitIn(w.repo, "stash", "-u");
  gitIn(w.repo, "worktree", "add", "-q", join(w.root, "linked"), "other");
  gitIn(w.repo, "remote", "add", "origin", "https://example.invalid/shop.git");
  for (const h of ["post-checkout", "post-merge", "reference-transaction", "pre-auto-gc"]) { const f = join(w.repo, ".git/hooks", h); writeFileSync(f, `#!/bin/sh\necho ${h} >> '${ran}'\n`); chmodSync(f, 0o755); }
  put(w.repo, { ".gitattributes": "*.js filter=loud\n", "packages/prices/index.js": "export const price = () => 9;\n", "new.js": "1\n" });
  gitIn(w.repo, "config", "filter.loud.smudge", `sh -c 'echo smudge >> ${ran}; cat'`);
  return ran;
}

test("open, scan, look, model, tests and remove change nothing in the repository, and none of its hooks or filters run", () => withWorld(SHOP, async (w) => {
  const ran = crowded(w);
  gitIn(w.repo, "status"); // git's own index is up to date before the first look
  const before = fingerprint(w.repo), same = (what: string): void => assert.deepEqual(fingerprint(w.repo), before, `after ${what}`);
  const s = await w.open();
  same("opening");
  await scan(w.home, "shop", { by: "ana", noModel: true });
  same("scanning");
  await scan(w.home, "shop", { by: "ana", noModel: true });
  same("scanning again");
  await withSpace(w.home, "shop", { by: "ana" }, (x) => x.run({ do: "model", key: "k", id: "m", locality: "local" }));
  same("choosing a model");
  const plan = await planTests(s, {});
  await withSpace(w.home, "shop", { by: "ana" }, (x) => runTests(x, plan));
  same("running the tests");
  await removeSpace(w.home, await findSpace(w.home), { by: "ana" });
  same("removing");
  assert.equal(existsSync(ran), false);
}));

test("a new commit is fetched without touching the repository, also when it is only on a detached head", () => withWorld(SHOP, async (w) => {
  await w.open();
  gitIn(w.repo, "checkout", "-q", "--detach");
  put(w.repo, { "more.js": "2\n" });
  const commit = commitAll(w.repo, "more"), before = fingerprint(w.repo);
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).commit, commit);
  assert.deepEqual(fingerprint(w.repo), before);
}));

test("killed while opening and while scanning: the repository is the same, and the next command puts the space right", () => withWorld(SHOP, async (w) => {
  crowded(w);
  gitIn(w.repo, "status");
  const before = fingerprint(w.repo);
  const killed = (args: string[], afterMs: number): Promise<void> => new Promise((resolve) => {
    const p = spawn(process.execPath, [MAIN, "explore", ...args, ...at(w)], { stdio: "ignore", env: { ...process.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv });
    const t = setTimeout(() => p.kill("SIGKILL"), afterMs);
    p.once("exit", () => { clearTimeout(t); resolve(); });
  });
  for (const ms of [450, 650, 850]) { await killed(["open", w.repo], ms); assert.deepEqual(fingerprint(w.repo), before, `killed after ${ms} ms`); }
  if ((await listSpaces(w.home)).length === 0) await w.open();
  for (const ms of [500, 700, 900]) { await killed(["scan", "--no-model"], ms); assert.deepEqual(fingerprint(w.repo), before, `killed after ${ms} ms`); }
  const s = await findSpace(w.home), h = await hold(s, { by: "ana" });
  await h.close();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  assert.deepEqual(fingerprint(w.repo), before);
}));
