// r43 T008: the baseline ran `npm run test (node --test)`, text in brackets included. No shell accepts that, so every such suite was reported as failing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBaseline } from "#durable/tasks/baseline.ts";
import { makeRealBaselinePort } from "../src/baseline-port.ts";

test("a repository whose npm tests pass has a passing baseline", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r43-baseline-port-"));
  try {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", scripts: { test: "node -e 0" } }));
    execFileSync("git", ["init", "-q"], { cwd: dir });
    execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"], { cwd: dir });
    const inventory = await makeRealBaselinePort(dir).inventory();
    assert.deepEqual(inventory.testCommands, ["npm run test"]);
    assert.equal((await runBaseline(dir, inventory)).tests[0].status, "passing");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
