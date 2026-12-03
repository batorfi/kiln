// `contracts/src/tools.ts` (r17, T008): the pure tool metadata moved here from `workers/src/tools.ts` so `record` can
// check a role's tool names without importing `workers` (an import cycle `checks/boundaries.ts` would refuse).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TOOL_DECLS, TOOL_NAMES, isKnownTool } from "#contracts/tools.ts";

test("the two declared tools have the right replay-safety classification", () => {
  assert.equal(TOOL_DECLS["read-file"].replaySafe, true);
  assert.equal(TOOL_DECLS["write-file"].replaySafe, false);
});

test("each declared tool carries a JSON-Schema argument shape", () => {
  for (const name of TOOL_NAMES) {
    const schema = TOOL_DECLS[name].schema;
    assert.equal(schema.type, "object");
    assert.equal(schema.additionalProperties, false);
  }
});

test("isKnownTool is true only for a declared name", () => {
  assert.equal(isKnownTool("read-file"), true);
  assert.equal(isKnownTool("write-file"), true);
  assert.equal(isKnownTool("run-shell"), false);
});

test("this file does no I/O (contracts' own builtins: none rule) — no node: import appears in tools.ts", () => {
  const src = readFileSync(fileURLToPath(new URL("../src/tools.ts", import.meta.url)), "utf8");
  assert.doesNotMatch(src, /from\s+["']node:/);
});
