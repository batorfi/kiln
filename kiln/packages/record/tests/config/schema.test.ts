// `record/src/config/schema.ts` (r17, T011): shape validation, one fixture per fault code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readConfig } from "#record/config/read.ts";
import { validateShape, hasTrustedCapabilities } from "#record/config/schema.ts";

const fixture = (name: string) => fileURLToPath(new URL(`../../../../fixtures/${name}`, import.meta.url));

test("the valid fixture has zero shape faults", () => {
  assert.deepEqual(validateShape(readConfig(fixture("kiln.config-valid"))), []);
});

test("unknown-role-in-tiers: a tiers.yaml binding with no matching agents/<role>.md", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/unknown-role-in-tiers")));
  assert.ok(faults.some((f) => f.code === "unknown-role-in-tiers" && /nonexistent-role/.test(f.detail)));
});

test("role-duplicate: two files declaring the same role name", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/duplicate-role")));
  assert.ok(faults.some((f) => f.code === "role-duplicate" && /worker/.test(f.detail)));
});

test("provider-type-unsupported: anything but ollama is refused by name", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/bad-provider-type")));
  assert.ok(faults.some((f) => f.code === "provider-type-unsupported" && /vllm/.test(f.detail)));
});

test("role-tools-invalid / unknown-tool: a wrong-typed or unknown tools field is refused", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/schema-invalid-field")));
  assert.ok(faults.some((f) => f.code === "role-tools-invalid"));
});

test("hasTrustedCapabilities: false when checkedVersion doesn't match the entry's own pinned version (FR-004)", () => {
  const parsed = readConfig(fixture("kiln.config-invalid/hand-edited-capabilities"));
  const entry = parsed.models.get("gemma4:12b")!;
  assert.equal(hasTrustedCapabilities(entry), false);
  const trusted = readConfig(fixture("kiln.config-valid")).models.get("gemma4:12b")!;
  assert.equal(hasTrustedCapabilities(trusted), true);
});

test("role-version-missing: a role file with no version field fails by name, never defaulted", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const worker = parsed.roles.get("worker")!;
  const mutated = { ...worker, version: undefined };
  const faults = validateShape({ ...parsed, roles: new Map([["worker", mutated]]) });
  assert.ok(faults.some((f) => f.code === "role-version-missing"));
});
