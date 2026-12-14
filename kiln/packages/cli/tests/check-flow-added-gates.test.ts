// r26 T015 (US1): `kiln check flow` for ADDED gates and flows, through the real command — the SAME
// "planted fault in a temp copy of kiln/" idiom `check-flow-cli.test.ts` already uses, extended to plant files
// under `kiln.config/gates/` and `kiln.config/flows/` instead of editing `v2.ts` itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const kilnDir = fileURLToPath(new URL("../../..", import.meta.url));
const cli = (kiln: string, ...args: string[]) =>
  spawnSync(process.execPath, [join(kiln, "packages", "cli", "src", "main.ts"), "check", ...args], { encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });

const GATE_MD = (id: string, over = "") => `---
id: ${id}
name: Licence check
question: Does every new dependency carry a licence this project accepts?
phase: release
after: 7-verification
moves:
  approve: {}
  reject: {}
version: 1
${over}---
Scan new dependencies against the approved licence list.
`;

function withConfig<T>(files: Record<string, string>, fn: (kiln: string) => T): T {
  const tmp = mkdtempSync(join(tmpdir(), "kiln-cli-flow-added-"));
  try {
    const kiln = join(tmp, "kiln");
    cpSync(kilnDir, kiln, { recursive: true, filter: (p) => !p.split(/[\\/]/).includes("node_modules") });
    cpSync(join(kilnDir, "node_modules", "yaml"), join(kiln, "node_modules", "yaml"), { recursive: true });
    for (const [rel, content] of Object.entries(files)) {
      const full = join(kiln, "kiln.config", rel);
      mkdirSync(join(full, ".."), { recursive: true });
      writeFileSync(full, content);
    }
    return fn(kiln);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

test("a valid added gate + flow passes kiln check flow, reporting the right gate count", () => {
  withConfig(
    {
      "gates/license-check.md": GATE_MD("license-check"),
      "flows/standard-plus-license.yaml": "extends: standard\nadd: [license-check]\nversion: 1\n",
    },
    (kiln) => {
      const r = cli(kiln, "flow");
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /^note: 12 gates examined$/m);
      assert.match(r.stdout, /^note: standard-plus-license: 13 gates examined$/m);
    },
  );
});

test("an added gate marked as an arming point is refused naming flow-arming-added-gate", () => {
  withConfig(
    {
      "gates/license-check.md": GATE_MD("license-check", "arms_tail: true\n"),
      "flows/standard-plus-license.yaml": "extends: standard\nadd: [license-check]\nversion: 1\n",
    },
    (kiln) => {
      const r = cli(kiln, "flow");
      assert.equal(r.status, 1);
      assert.match(r.stdout, /flow-arming-added-gate/);
    },
  );
});

test("a required gate dropped from a matching flow is refused naming flow-required-gate-missing", () => {
  withConfig(
    {
      "gates/license-check.md": GATE_MD("license-check", "team_required: {}\n"),
      "flows/no-license.yaml": "extends: standard\nadd: []\nversion: 1\n",
    },
    (kiln) => {
      const r = cli(kiln, "flow");
      assert.equal(r.status, 1);
      assert.match(r.stdout, /flow-required-gate-missing/);
    },
  );
});

test("two unrelated faults in one flow are both reported together", () => {
  withConfig(
    {
      "gates/license-check.md": GATE_MD("license-check", "arms_tail: true\n"),
      "gates/second-opinion.md": GATE_MD("second-opinion", "team_required: {}\n"),
      "flows/standard-plus-license.yaml": "extends: standard\nadd: [license-check]\nversion: 1\n",
    },
    (kiln) => {
      const r = cli(kiln, "flow");
      assert.equal(r.status, 1);
      assert.match(r.stdout, /flow-arming-added-gate/);
      assert.match(r.stdout, /flow-required-gate-missing/);
    },
  );
});
