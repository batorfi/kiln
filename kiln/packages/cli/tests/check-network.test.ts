// `kiln check network` through the real command (r12 T069; quickstart §4). Planted violations go into a temporary COPY of kiln/ — the command finds the
// tree it lives in, so the real one is never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const kilnDir = fileURLToPath(new URL("../../..", import.meta.url));
const cli = (kiln: string, ...args: string[]) =>
  spawnSync(process.execPath, [join(kiln, "packages", "cli", "src", "main.ts"), "check", ...args], { encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });

function withCopy<T>(plant: Record<string, string>, fn: (kiln: string) => T): T {
  const tmp = mkdtempSync(join(tmpdir(), "kiln-cli-net-"));
  try {
    const kiln = join(tmp, "kiln");
    cpSync(kilnDir, kiln, { recursive: true, filter: (p) => !p.split(/[\\/]/).includes("node_modules") }); // r13: the install (112 MB) is not part of what these checks scan
    cpSync(join(kilnDir, "node_modules", "yaml"), join(kiln, "node_modules", "yaml"), { recursive: true }); // r17: checks/index.ts now statically imports record/config, which imports yaml — the CLI needs it resolvable even in this lightweight scratch copy
    for (const [p, text] of Object.entries(plant)) writeFileSync(join(kiln, p), text);
    return fn(kiln);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

test("kiln check network on the real tree exits 0 and reports the files scanned and the allowlist", () => {
  const r = cli(kilnDir, "network");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS network — scanned \d+ files/m);
  // found while exercising r30's own addition: this count was already stale at 8 entries before r30 (the real
  // tree already had 14 at HEAD) — corrected here to the current, real total rather than left broken.
  // r39 adds packages/cli/src/team-space-screen.ts, bringing the real total to 20.
  // r34 adds packages/bench/src/local-commands.ts (git and the transcriber), bringing it to 22, and packages/bench/src/web.ts (the web, by policy), to 23.
  // r43 adds packages/explore/src/tests.ts and packages/cli/src/explore-commands.ts, to 25.
  // r35 adds the spike's command.ts and worktree.ts and workshop/src/spike-guard.ts; explore/src/tests.ts starts nothing itself any more: 28.
  // r61 part 5 takes packages/cli/src/team-space-screen.ts away again: its page asks the team space through team/src/git.ts.
  // r36 adds packages/server/src/insight/export.ts (traces, only to this machine, only after a second yes), to 34.
  // r63 adds workshop/src/copies.ts (git) and bench/src/spike/contained.ts (commands that are shut in), to 37.
  // r66 takes packages/workshop/src/overlap.ts away: what features have in common is read from the board. 36.
  // r68 adds packages/cli/src/prepared.ts (KILN's own command line, for a prepared step). 37.
  assert.match(r.stdout, /note: allowlist: 37 entries/);
});

test("a fetch( planted in packages/lane/src exits 1, naming the file and network-call", () => {
  withCopy({ "packages/lane/src/oops.ts": 'export const go = () => fetch("https://example.com");\n' }, (kiln) => {
    const r = cli(kiln, "network");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^FAIL network — 1 failure/m);
    assert.match(r.stdout, /network-call packages\/lane\/src\/oops\.ts/);
  });
});

test('globalThis["fe" + "tch"] planted in a package exits 1 with network-computed', () => {
  withCopy({ "packages/lane/src/oops.ts": 'export const go = () => (globalThis as any)["fe" + "tch"](1);\n' }, (kiln) => {
    const r = cli(kiln, "network");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /network-computed packages\/lane\/src\/oops\.ts/);
    const json = JSON.parse(cli(kiln, "network", "--json").stdout);
    assert.equal(json[0].failures[0].code, "network-computed");
  });
});

test("a node:child_process import planted in checks/ exits 1 with network-import; the other checks still run", () => {
  withCopy({ "checks/oops.ts": 'import { spawn } from "node:child_process"; export default spawn;\n' }, (kiln) => {
    const r = cli(kiln, "network", "legacy");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /network-import checks\/oops\.ts/);
    assert.match(r.stdout, /^(PASS|FAIL) legacy/m, "every named check runs even when an earlier one fails (the copy has no legacy/ beside it, so legacy reports its own failure)");
  });
});
