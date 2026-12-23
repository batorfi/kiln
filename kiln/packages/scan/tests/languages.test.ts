// r43 T011–T017: each prepared repository in `fixtures/languages/` has a list, written by hand before the readers were, of what is in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { readStructure, type Dependency } from "#scan/structure.ts";
import { withSource } from "#scan/source.ts";
import { withRepo, type Files } from "./support/repo.ts";

const ROOT = join(import.meta.dirname, "fixtures/languages");
interface Expected {
  modules: Record<string, { root: string; declaredBy: string; entryPoints: string[] }>;
  dependencies: string[];
  unresolved: string[];
  definitions: string[];
  thirdParty: string[];
  notParsed: Record<string, number>;
}
const filesOf = (dir: string): Files => Object.fromEntries((readdirSync(dir, { recursive: true }) as string[]).filter((p) => statSync(join(dir, p)).isFile()).map((p) => [relative(dir, join(dir, p)), readFileSync(join(dir, p))]));

for (const name of readdirSync(ROOT)) {
  test(`${name}: modules, dependencies with file and line, definitions, entry points and what cannot be resolved`, () => withRepo(filesOf(join(ROOT, name, "repo")), async (dir) => {
    const want = JSON.parse(readFileSync(join(ROOT, name, "expected.json"), "utf8")) as Expected;
    const { structure: s, definitions } = await withSource(dir, {}, (src) => readStructure(src, src.entries));
    assert.deepEqual(Object.fromEntries(s.modules.map((m) => [m.id, { root: m.root, declaredBy: m.declaredBy, entryPoints: m.entryPoints }]).sort()), Object.fromEntries(Object.entries(want.modules).sort()));
    assert.deepEqual(s.modules.flatMap((m) => (m.dependsOn as Dependency[]).map((d) => `${m.id} > ${d.module} @ ${d.evidence.file}:${d.evidence.line}`)).sort(), [...want.dependencies].sort());
    assert.deepEqual(s.unresolved!.map((u) => `${u.file}:${u.line} ${u.name}`), want.unresolved);
    const all = definitions.map((d) => `${d.kind} ${d.name} ${d.file}:${d.line}-${d.endLine}`);
    for (const d of want.definitions) assert.ok(all.includes(d), `${d} is missing. Found: ${all.join("; ")}`);
    assert.deepEqual(s.thirdPartyDependencies.map((t) => `${t.name} ${t.version}`).sort(), [...want.thirdParty].sort());
    assert.deepEqual(s.notParsed, want.notParsed);
    assert.deepEqual(s.unreadable, []);
  }));
}
