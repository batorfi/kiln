import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitIn } from "../../explore/tests/support/world.ts";
import { commitAll, put } from "../../scan/tests/support/repo.ts";
import { repositoryFacts } from "../src/repository-facts.ts";

test("a planner is told the files and the TODOs, and nothing that a person left out", async () => {
  const repo = mkdtempSync(join(tmpdir(), "kfacts-"));
  try {
    put(repo, { "src/a.js": "// TODO: show the opening hours\nconst TODOS = 1;\n", "secret/b.js": "// FIXME: the hidden thing\n", ".kilnignore": "secret/\n" });
    gitIn(repo, "init", "-q"); commitAll(repo, "first");
    const said = await repositoryFacts(repo);
    assert.match(said, /- src\/a\.js\n/);
    assert.match(said, /TODOs in them: \n- src\/a\.js:1: \/\/ TODO: show the opening hours$/);
    assert.doesNotMatch(said, /hidden|secret\/|TODOS/);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});
test("a folder that is no repository has none, and does not fail", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kfacts-"));
  try { assert.equal(await repositoryFacts(dir), "Files: none\nTODOs in them: none"); } finally { rmSync(dir, { recursive: true, force: true }); }
});
