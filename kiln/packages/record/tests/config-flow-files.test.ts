// r26 T006 (research.md R1, data-model.md §1-§2): the gate/flow file loader. A throwaway kiln.config/ tree with
// a gate and a flow file, read into the exact GateDefinition/FlowDefinition shapes validateFlow already expects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readGateFiles, readFlowFiles } from "#record/config/flow-files.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { ConfigParseError } from "#record/config/read.ts";

function withTree<T>(files: Record<string, string>, fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "kiln-flow-files-"));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = join(dir, rel);
      mkdirSync(join(full, ".."), { recursive: true });
      writeFileSync(full, content);
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const GATE_MD = `---
id: license-check
name: Licence check
question: Does every new dependency carry a licence this project accepts?
phase: release
after: 7-verification
moves:
  approve: {}
  reject: {}
version: 1
---
Scan new dependencies against the approved licence list.
`;

const FLOW_YAML = `extends: standard
add: [license-check]
version: 1
`;

test("a gate file parses into a GateDefinition with origin added and after set", () => {
  withTree({ "gates/license-check.md": GATE_MD }, (dir) => {
    const gates = readGateFiles(dir);
    const g = gates.get("license-check");
    assert.ok(g, "license-check not loaded");
    assert.equal(g!.origin, "added");
    assert.equal(g!.after, "7-verification");
    assert.equal(g!.phase, "release");
    assert.deepEqual([...g!.moves].sort(), ["approve", "reject"]);
    assert.equal(g!.rules?.reject?.note, "required");
  });
});

test("a flow file splices its added gate into the builtin order at its own placement", () => {
  withTree({ "gates/license-check.md": GATE_MD, "flows/standard-plus-license.yaml": FLOW_YAML }, (dir) => {
    const flows = readFlowFiles(dir, v2);
    const entry = flows.get("standard-plus-license");
    assert.ok(entry, "flow not loaded");
    const keys = entry!.flow.gates.map((g) => g.key);
    const i = keys.indexOf("license-check");
    assert.ok(i > 0, "license-check missing from the spliced flow");
    assert.equal(keys[i - 1], "7-verification");
    assert.equal(keys.length, v2.gates.length + 1);
  });
});

test("a malformed gate file (missing id) is reported, not silently dropped", () => {
  withTree({ "gates/bad.md": "---\nname: no id\nphase: release\n---\nbody\n" }, (dir) => {
    assert.throws(() => readGateFiles(dir), ConfigParseError);
  });
});

test("a flow naming an unknown gate id is reported, not silently dropped", () => {
  withTree({ "flows/broken.yaml": "extends: standard\nadd: [nonexistent]\nversion: 1\n" }, (dir) => {
    assert.throws(() => readFlowFiles(dir, v2), ConfigParseError);
  });
});

test("an absent gates/ or flows/ directory yields empty maps, not an error", () => {
  withTree({}, (dir) => {
    assert.equal(readGateFiles(dir).size, 0);
    assert.equal(readFlowFiles(dir, v2).size, 0);
  });
});
