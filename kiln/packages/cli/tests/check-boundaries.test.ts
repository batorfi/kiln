// `kiln check boundaries` through the real command (r12 T076; quickstart §5). Planted violations go into a temporary COPY of kiln/ — the command finds
// the tree it lives in, so the real one is never touched.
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
  const tmp = mkdtempSync(join(tmpdir(), "kiln-cli-bound-"));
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

test("kiln check boundaries on the real tree exits 0 and reports the rules and the files checked", () => {
  const r = cli(kilnDir, "boundaries");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS boundaries — scanned \d+ files/m);
  // r12 said "0 external seams" (no dependency); r13 admitted the durable seam; r16 adds workers' own seam to pi-ai's request surface; r17 adds record's own seam to yaml — three external seams, and how many dependencies they hold; r30 adds the scan package as its own, 18th layer
  assert.match(r.stdout, /18 layers declared; 3 external seams;/);
  assert.match(r.stdout, /4 dependencies, exact and locked/);
});

test("record importing #lane/affinity.ts exits 1, naming the file and boundary-forbidden-import", () => {
  withCopy({ "packages/record/src/oops.ts": 'import "#lane/affinity.ts";\nexport const z = 1;\n' }, (kiln) => {
    const r = cli(kiln, "boundaries");
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^FAIL boundaries — 1 failure/m);
    assert.match(r.stdout, /boundary-forbidden-import packages\/record\/src\/oops\.ts: imports #lane\/affinity\.ts \(record may import: contracts\)/);
  });
});

test("contracts importing node:fs exits 1 with boundary-contracts-io", () => {
  withCopy({ "packages/contracts/src/oops.ts": 'import fs from "node:fs";\nexport const z = fs;\n' }, (kiln) => {
    const r = cli(kiln, "boundaries");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /boundary-contracts-io packages\/contracts\/src\/oops\.ts/);
    assert.equal(JSON.parse(cli(kiln, "boundaries", "--json").stdout)[0].failures[0].code, "boundary-contracts-io");
  });
});

test("all six checks together: the real tree passes npm run check's command and the exit code is 0 (three until r14 added `flow`, four until r15 added `record`, six until r17 added `config`)", () => {
  const r = cli(kilnDir);
  assert.match(r.stdout, /^PASS network/m);
  assert.match(r.stdout, /^PASS boundaries/m);
  assert.match(r.stdout, /^PASS legacy/m);
  assert.match(r.stdout, /^PASS flow/m);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
