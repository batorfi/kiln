// Pass 2's own interface inventory, read again for the discovered experience-charter/design-system draft
// (r30 T039, spec.md US4, FR-050/051, SC-007).
import { test } from "node:test";
import assert from "node:assert/strict";
import { discoverSignals, formatSignal } from "#scan/discovery.ts";
import type { StructureResult } from "#scan/structure.ts";

function fixtureStructure(files: string[]): StructureResult {
  return {
    modules: [{ name: "app", files, entryPoints: [], dependsOn: [] }],
    dependencyGraph: { app: [] },
    interfaces: [],
    configFiles: [],
    schemaFiles: [],
    migrationFiles: [],
    thirdPartyDependencies: [],
  };
}

test("a repository with real screens, routes, flows, tokens and components produces named, labelled signals (SC-007)", () => {
  const structure = fixtureStructure([
    "app/pages/dashboard/settings.tsx",
    "app/pages/dashboard/overview.tsx",
    "app/components/Button.tsx",
    "app/views/Home.tsx",
    "app/tailwind.config.js",
  ]);
  const signals = discoverSignals(structure);

  const route = signals.find((s) => s.kind === "route" && s.name === "/dashboard/settings");
  assert.ok(route, "a file under a pages/ directory names its own real route");
  assert.equal(route!.label, "measured");

  const flow = signals.find((s) => s.kind === "flow");
  assert.ok(flow, "two routes sharing the same first path segment are grouped into one flow");
  assert.equal(flow!.label, "inferred", "a flow is a grouping across measured signals, never itself directly observed");

  const component = signals.find((s) => s.kind === "component" && s.name === "Button");
  assert.ok(component, "a file under a components/ directory names its own real component");
  assert.equal(component!.label, "measured");

  const screen = signals.find((s) => s.kind === "screen" && s.name === "Home");
  assert.ok(screen, "a file under a views/ directory names its own real screen");

  const token = signals.find((s) => s.kind === "token" && s.name === "app/tailwind.config.js");
  assert.ok(token, "a known design-token config file names itself");

  assert.equal(formatSignal(route!), "route: /dashboard/settings (measured)");
});

test("a repository with no interface at all produces an honestly empty signal set", () => {
  const structure = fixtureStructure(["app/index.ts", "app/server.ts"]);
  assert.deepEqual(discoverSignals(structure), []);
});

test("a repository with no modules at all (an empty structure) produces an honestly empty signal set", () => {
  const structure = fixtureStructure([]);
  assert.deepEqual(discoverSignals(structure), []);
});
