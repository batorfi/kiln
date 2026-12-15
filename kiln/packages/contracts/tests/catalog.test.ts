import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, type JsonSchema } from "#contracts/events/catalog/index.ts";
import { FORBIDDEN_KEYS } from "#contracts/events/grammar.ts";

/** Every object schema reachable from `s`, with its path. */
function objects(s: JsonSchema, path: string, out: { path: string; s: JsonSchema }[] = []): { path: string; s: JsonSchema }[] {
  if (s.type === "object") out.push({ path, s });
  const props = s.properties as Record<string, JsonSchema> | undefined;
  for (const [k, v] of Object.entries(props ?? {})) objects(v, `${path}.${k}`, out);
  if (s.items) objects(s.items as JsonSchema, `${path}[]`, out);
  if (s.additionalProperties && typeof s.additionalProperties === "object") objects(s.additionalProperties as JsonSchema, `${path}.*`, out);
  for (const b of (s.oneOf as JsonSchema[] | undefined) ?? []) objects(b, path, out);
  return out;
}

test("the catalog is not empty and every entry names a current version that has a schema", () => {
  assert.ok(catalog.size >= 20, `${catalog.size} types`);
  for (const [type, e] of catalog) {
    assert.equal(e.type, type);
    assert.ok(Number.isInteger(e.current) && e.current >= 1, type);
    assert.ok(e.versions[e.current], `${type}: no schema for its current version`);
    for (let v = 1; v < e.current; v++) assert.ok(e.upcast?.[v], `${type}: version ${v} has no upcaster`);
  }
});
test("every object schema is closed: an unknown field — content included — is refused (R5)", () => {
  for (const [type, e] of catalog) {
    for (const { path, s } of objects(e.versions[e.current], type)) {
      if (path.endsWith(".applicability")) continue; // a map keyed by gate: its VALUES are closed objects, checked as `.*`
      if (path.endsWith(".roleVersions")) continue; // r26: a map keyed by role name -> version tried; its VALUES are a primitive (integer), nothing further to check as `.*`
      assert.equal(s.additionalProperties, false, `${path} is open`);
    }
  }
});
test("no schema declares a forbidden key", () => {
  for (const [type, e] of catalog) {
    for (const { path, s } of objects(e.versions[e.current], type)) {
      for (const k of Object.keys((s.properties as object) ?? {})) assert.ok(!FORBIDDEN_KEYS.includes(k), `${path} declares the forbidden key "${k}"`);
    }
  }
});
test("type names are lower-case words: <group>.<verb>, hyphens inside a word group", () => {
  for (const type of catalog.keys()) assert.match(type, /^[a-z]+(-[a-z]+)*\.[a-z]+(-[a-z]+)*$/, type);
});

// r17 T050 (research R13/R20): `unit.started`'s v1→v2 upcaster (adds `roleVersion`) is pure and lossless —
// the direct, local round-trip the task text asks for, independent of `kiln check record`'s own broader
// proof (which needs a REAL version-1 sample, `fixtures/stores/r17-versioned-samples.json` — see research R20
// for why `r14-outbox-samples.json`'s own pipeline cannot supply one for a type introduced after r14).
test("unit.started's upcaster adds roleVersion: null; its downcast strips it back out exactly — downcast(upcast(v1Event)) === v1Event", () => {
  const e = catalog.get("unit.started")!;
  assert.equal(e.current, 2);
  const ctx = { digest: () => "", siblings: () => [] };
  const v1Event = {
    id: "01a22ee7-a230-7000-8000-000000000003", seq: 3, type: "unit.started", schema: "unit.started/1",
    time: "2026-12-01T00:01:02.000Z", subject: "unit:9", actor: "task:9", correlation: null,
    causation: "cmd:task:9", trace: null, privacy: "internal" as const, data: { unit: 9, label: "bare", owner: "factory" },
  };
  const up = e.upcast![1];
  const down = e.downcast![1];
  const upped = up(v1Event, ctx);
  assert.deepEqual(upped.data, { unit: 9, label: "bare", owner: "factory", roleVersion: null });
  const downed = down(upped, ctx);
  assert.deepEqual(downed, v1Event, "downcast(upcast(v1Event)) must equal v1Event exactly — no information lost or added");
});
