// r32 T029 (FR-030): the trial of a package, on one that is made from this folder. It is the whole story once, with what was installed from the package and nothing of the repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../make.ts";
import { agentsHere, tryIt } from "../try.ts";
import { releaseAt, removed } from "./support/installed.ts";

test("installed, set up, a feature to Merge, updated, taken back, removed; and what was tried is written down", { timeout: 300_000 }, async () => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32try-")); try {
    const r = await releaseAt(dir, "1.0.0"), t = await tryIt({ folder: r.folder, agents: agentsHere() }); assert.deepEqual(t.steps, ["installed on an empty account", "set up", "a feature to Merge", "updated, and the factory runs", "taken back", "removed, and the workshop is as it was"]);
    assert.deepEqual(Object.keys(t.files).sort(), ["install.sh", "kiln-1.0.0.tgz", "release.json"]); for (const [f, sum] of Object.entries(t.files)) assert.equal(sha256(readFileSync(join(r.folder, f))), sum, f); assert.match(readFileSync(join(r.folder, "release.json"), "utf8"), /The package itself/);
  } finally { removed(dir); }
});
test("a package that is not the one of its list is not even installed", async () => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32try-")); try { const r = await releaseAt(dir, "1.0.0"); writeFileSync(r.file, "another"); await assert.rejects(tryIt({ folder: r.folder, agents: agentsHere() }), /is not the file that release\.json names/); } finally { removed(dir); }
});
