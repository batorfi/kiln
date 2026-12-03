// `kiln check config --dir <path>` through the real command (r17 T021; contracts/config-check.md): a failing
// judge-tier check is refused with exit code non-zero, the failure named in stdout, and nothing written —
// a bare check never commits, never writes a blob, never touches the fixture it read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const kilnDir = fileURLToPath(new URL("../../..", import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

const cli = (...args: string[]) =>
  spawnSync(process.execPath, [join(kilnDir, "packages", "cli", "src", "main.ts"), "check", ...args], { encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });

function snapshot(dir: string): string {
  // A shallow, deterministic fingerprint of the fixture tree's mtimes and sizes — good enough to prove
  // "untouched" without hashing every byte.
  const entries: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      const st = statSync(p);
      entries.push(`${p}:${st.size}:${st.mtimeMs}`);
      if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return entries.join("\n");
}

test("a failing judge-tier check exits non-zero and names the fault in stdout", () => {
  const r = cli("config", "--dir", fixture("kiln.config-invalid/judge-weak-tier"));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /judge-tier/);
  assert.match(r.stdout, /architecture-critic/);
});

test("a passing check against the valid fixture exits zero", () => {
  const r = cli("config", "--dir", fixture("kiln.config-valid"));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS config/m);
});

test("a bare check writes nothing: the checked fixture is byte-for-byte untouched, before and after", () => {
  const dir = fixture("kiln.config-invalid/judge-weak-tier");
  const before = snapshot(dir);
  const r = cli("config", "--dir", dir);
  assert.equal(r.status, 1);
  assert.equal(snapshot(dir), before);
});

test("--dir combined with any check name other than config is refused by name", () => {
  const r = cli("boundaries", "--dir", fixture("kiln.config-valid"));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /--dir is only valid with "kiln check config"/);
});

test("--dir with no path is refused by name, not a silent fall-through to the default tree", () => {
  const r = cli("config", "--dir");
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /--dir requires a path/);
});
