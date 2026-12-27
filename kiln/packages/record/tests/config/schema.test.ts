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

// R16 (found during implementation, T029): data-model.md §3 and spec.md's own Provider entity both state an
// endpoint "must be loopback ... under local-only policy — refused otherwise" (constitution VIII) — nothing
// enforced this before this row's own checkpoint. A guarantee nobody tried to break proves nothing (SC-007's
// own lesson, carried forward) — this fixture is that attempt.
test("provider-endpoint-not-loopback: a provider endpoint naming a remote host is refused under local-only policy", () => {
  const faults = validateShape(readConfig(fixture("kiln.config-invalid/provider-endpoint-remote")));
  assert.ok(faults.some((f) => f.code === "provider-endpoint-not-loopback" && /example\.com/.test(f.detail)));
});

test("provider-budget-invalid: a residency_budget_bytes that is not a positive integer is refused by name", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const withBadBudget = { ...parsed, providers: new Map(parsed.providers) };
  const provider = withBadBudget.providers.get("ollama-local")!;
  withBadBudget.providers.set("ollama-local", { ...provider, residencyBudgetBytes: -1 });
  const faults = validateShape(withBadBudget);
  assert.ok(faults.some((f) => f.code === "provider-budget-invalid"));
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

// ── r45 (data-model.md §2, research.md R2/R3): remote-pinned model entries ──────────────────────────────────

test("the valid-remote-judge fixture has zero shape faults", () => {
  assert.deepEqual(validateShape(readConfig(fixture("kiln.config-valid-remote-judge"))), []);
});

test("model-provider-and-providers: a model entry naming both provider and providers is refused", () => {
  const parsed = readConfig(fixture("kiln.config-valid-remote-judge"));
  const withBoth = { ...parsed, models: new Map(parsed.models) };
  const remote = withBoth.models.get("judge-remote-strongest")!;
  withBoth.models.set("judge-remote-strongest", { ...remote, provider: "ollama-local" });
  const faults = validateShape(withBoth);
  assert.ok(faults.some((f) => f.code === "model-provider-and-providers"));
});

test("model-provider-unresolved: a providers entry naming an undeclared provider file is refused by name", () => {
  const parsed = readConfig(fixture("kiln.config-valid-remote-judge"));
  const withBad = { ...parsed, models: new Map(parsed.models) };
  const remote = withBad.models.get("judge-remote-strongest")!;
  withBad.models.set("judge-remote-strongest", { ...remote, providers: [{ name: "no-such-provider", modelId: "claude-opus-5-5" }] });
  const faults = validateShape(withBad);
  assert.ok(faults.some((f) => f.code === "model-provider-unresolved" && /no-such-provider/.test(f.detail)));
});

test("model-providers-invalid: more than 2 providers, or an empty list, is refused (FR-005)", () => {
  const parsed = readConfig(fixture("kiln.config-valid-remote-judge"));
  const withTooMany = { ...parsed, models: new Map(parsed.models) };
  const remote = withTooMany.models.get("judge-remote-strongest")!;
  withTooMany.models.set("judge-remote-strongest", {
    ...remote,
    providers: [
      { name: "anthropic-direct", modelId: "claude-opus-5-5" },
      { name: "anthropic-direct", modelId: "claude-opus-5-5" },
      { name: "anthropic-direct", modelId: "claude-opus-5-5" },
    ],
  });
  assert.ok(validateShape(withTooMany).some((f) => f.code === "model-providers-invalid"));

  const withEmpty = { ...parsed, models: new Map(parsed.models) };
  withEmpty.models.set("judge-remote-strongest", { ...remote, providers: [] });
  assert.ok(validateShape(withEmpty).some((f) => f.code === "model-providers-invalid"));
});

test("an OpenRouter model names the hosts that may serve it, Claude's as well as others", () => {
  const parsed = readConfig(fixture("kiln.config-valid-remote-judge"));
  const with_ = { ...parsed, providers: new Map(parsed.providers), models: new Map(parsed.models) };
  with_.providers.set("openrouter-main", { type: "openrouter", endpoint: undefined, residency: undefined, file: "providers/openrouter-main.yaml" } as never);
  const remote = with_.models.get("judge-remote-strongest")!;
  const codes = (modelId: string, only?: unknown): string[] => { with_.models.set("judge-remote-strongest", { ...remote, providers: [{ name: "openrouter-main", modelId, ...(only === undefined ? {} : { only }) }] }); return validateShape(with_).map((f) => f.code).filter((c) => c.startsWith("model-")); };
  for (const id of ["anthropic/claude-opus-5.6", "openai/gpt-6.3-astra"]) {
    assert.deepEqual(codes(id, ["anthropic"]), []);
    for (const bad of [undefined, [], "anthropic", [""], [1]]) assert.deepEqual(codes(id, bad), ["model-hosts-not-pinned"], JSON.stringify(bad));
  }
});

for (const [field, badValue, code] of [
  ["allowFallbacks", true, "model-allow-fallbacks-invalid"],
  ["dataCollection", "allow", "model-data-collection-invalid"],
  ["zdr", "yes", "model-zdr-missing"],
  ["requireParameters", undefined, "model-require-parameters-missing"],
] as const) {
  test(`${code}: a model entry's "${field}" of ${JSON.stringify(badValue)} is refused by name`, () => {
    const parsed = readConfig(fixture("kiln.config-valid-remote-judge"));
    const withBad = { ...parsed, models: new Map(parsed.models) };
    const remote = withBad.models.get("judge-remote-strongest")!;
    withBad.models.set("judge-remote-strongest", { ...remote, [field]: badValue });
    const faults = validateShape(withBad);
    assert.ok(faults.some((f) => f.code === code), `expected "${code}"; got ${JSON.stringify(faults)}`);
  });
}

test("role-version-missing: a role file with no version field fails by name, never defaulted", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const worker = parsed.roles.get("worker")!;
  const mutated = { ...worker, version: undefined };
  const faults = validateShape({ ...parsed, roles: new Map([["worker", mutated]]) });
  assert.ok(faults.some((f) => f.code === "role-version-missing"));
});

test("role-rounds-invalid: how many replies a step may have is a number from 1 to 200, or left out (r63)", () => {
  const parsed = readConfig(fixture("kiln.config-valid"));
  const worker = parsed.roles.get("worker")!;
  const mutated = { ...worker, rounds: 0 };
  const faults = validateShape({ ...parsed, roles: new Map([["worker", mutated]]) });
  assert.ok(faults.some((f) => f.code === "role-rounds-invalid"));
});

test("feed-sorter-has-no-tools (r54): what it reads can come from anybody, so not even a reading tool is allowed", () => {
  const parsed = readConfig(fixture("kiln.config-valid")), worker = [...parsed.roles.values()][0]!;
  const faults = (tools: string[]) => validateShape({ ...parsed, roles: new Map([...parsed.roles, ["feed-sorter", { ...worker, role: "feed-sorter", kind: "researcher", judgesGate: null, tools }]]) }).filter((f) => f.code === "feed-sorter-has-no-tools");
  assert.equal(faults(["read-file"]).length, 1);
  assert.deepEqual(faults([]), []);
});
