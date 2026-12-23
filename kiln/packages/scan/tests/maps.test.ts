// r43 T020 (FR-011 to FR-016, FR-019): what a person sees of the scan: drawings that can be drawn, links that lead somewhere, nothing left out in silence, and nobody counted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runBuildCi } from "#scan/build-ci.ts";
import { runComplexity } from "#scan/complexity.ts";
import { runInventory } from "#scan/inventory.ts";
import { buildMap, groupModules } from "#scan/map.ts";
import { runRepository } from "#scan/repository.ts";
import { withSource } from "#scan/source.ts";
import { moduleId, moduleRoot, runStructure, type ModuleStructure, type StructureResult } from "#scan/structure.ts";
import { firstParagraph, hotSpots, runSynthesis } from "#scan/synthesis.ts";
import { commitAll, put, withRepo, type Files } from "./support/repo.ts";

/** The part of Mermaid's grammar that KILN writes. Every line must be one of these, and every id must be declared. */
function draws(block: string): { nodes: Map<string, string>; edges: [string, string][] } {
  const nodes = new Map<string, string>(), edges: [string, string][] = [];
  const [head, ...lines] = block.trim().split("\n");
  assert.equal(head, "flowchart LR");
  for (const l of lines) {
    const node = /^ {2}(n\d+)(?:\["([^"]*)"\]|\[\["([^"]*)"\]\]|\[\("([^"]*)"\)\]|\(\["([^"]*)"\]\))$/.exec(l), edge = /^ {2}(n\d+) (?:-->|-\.->)(?:\|"[^"]*"\|)? (n\d+)$/.exec(l);
    if (node) nodes.set(node[1], node[2] ?? node[3] ?? node[4] ?? node[5]);
    else if (edge) { assert.ok(nodes.has(edge[1]) && nodes.has(edge[2]), l); edges.push([nodes.get(edge[1])!, nodes.get(edge[2])!]); }
    else assert.match(l, /^ {2}(classDef outside stroke-dasharray: 5 4|class n\d+(,n\d+)* (outside|internal-link))$/);
  }
  return { nodes, edges };
}
const drawings = (page: string) => [...page.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => draws(m[1]));

async function scan(dir: string) {
  return withSource(dir, {}, async (s) => {
    const [inventory, structure, complexity] = [await runInventory(s), await runStructure(s, s.entries), await runComplexity(s)];
    const buildCi = await runBuildCi(s, structure.modules, { paths: s.files.map((f) => f.relPath), testUses: structure.testUses });
    const repository = await runRepository(dir, structure.modules.map((m) => ({ name: moduleId(m), root: moduleRoot(m) })), 2, s.commit);
    const readme = await s.text("README.md");
    return { commit: s.commit, inventory, structure, repository, buildCi, complexity, reconciliation: { contradictions: [] }, understanding: [], model: null, startedAt: Date.now(), readme: readme === null ? null : { path: "README.md", text: readme } };
  });
}
/** Every `[[link]]` of these pages leads to one of them. `profile` is written when a space is opened. */
function deadLinks(pages: { relativePath: string; body: string }[]): string[] {
  const there = new Set(pages.flatMap((p) => { const full = p.relativePath.replace(/^pages\/codebase\//, "").replace(/\.md$/, ""); return [full, full.split("/").at(-1)!]; }));
  return pages.flatMap((p) => [...p.body.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].filter((m) => m[1] !== "profile" && !there.has(m[1])).map((m) => `${p.relativePath}: ${m[1]}`));
}

const SHOP: Files = {
  "README.md": "# Shop\n\n[![badge](x)](y)\n\nThe shop takes orders, works out prices and keeps stock for a small\nchain of stores.\n\n## More\n",
  "Makefile": "test:\n\tpytest\nrun:\n\tpython -m shop\n",
  "compose.yml": "services:\n  cache:\n    image: redis:7\n",
  "pyproject.toml": '[project]\nname = "shop"\n',
  "src/shop/orders/main.py": "import psycopg\nfrom shop.pricing import price\n\n\ndef place(x):\n    if x:\n        for y in x:\n            print(y)\n",
  "src/shop/pricing/price.py": "def quote(x):\n    return x\n",
  "src/shop/reports/r.py": "X = 1\n",
  "tests/test_place.py": "from shop.orders import main\n",
  "legacy/a.php": "<?php echo 1;\n",
};

test("the map draws modules, dependencies, data stores and outside systems, says the same in words, and names what it leaves out", () => withRepo(SHOP, async (dir) => {
  const input = await scan(dir), { pages } = runSynthesis(input);
  const map = pages.find((p) => p.relativePath.endsWith("Architecture map.md"))!;
  assert.equal(map.label, "measured");
  const [d] = drawings(map.body);
  assert.deepEqual([...d.nodes.values()].sort(), ["PostgreSQL", "Redis", "legacy", "orders", "pricing", "reports", "tests"]);
  assert.deepEqual(d.edges.map((e) => e.join(">")).sort(), ["orders>PostgreSQL", "orders>pricing", "tests>orders"]);
  for (const part of ["`src/shop/orders/main.py:2`", "imports `psycopg` (`src/shop/orders/main.py:1`)", "started as `redis:7` (`compose.yml:3`)", "*not parsed*: PHP 1", "*not resolved*: 0", "Folders under a source root: 5"]) assert.ok(map.body.includes(part), part);
  assert.deepEqual(deadLinks(pages), []);
}));

test("a dependency that only tests have is dotted, said in words, and does not make a module look important", () => withRepo({ "a/x.ts": "1", "a/x.test.ts": 'import "../b/y"; import "../c/z";', "a/z.ts": 'import "../c/z";', "b/y.ts": "1", "c/z.ts": "1" }, async (dir) => {
  const { pages } = runSynthesis(await scan(dir)), body = (n: string) => pages.find((p) => p.relativePath.endsWith(`${n}.md`))!.body;
  assert.match(body("Architecture map"), /n0 -\.-> n1\n {2}n0 --> n2/);
  assert.ok(body("Architecture map").includes("[[modules/b|b]] (`a/x.test.ts:1`, only in tests), [[modules/c|c]] (`a/z.ts:1`)"));
  assert.ok(body("Start here").includes("| [[modules/b]] | not described | 1 | 0 |") && body("Start here").includes("| [[modules/c]] | not described | 1 | 1 |"));
}));

test("every module has a page without a model, which leads to its files; the start page says what the repository says, and that no model read it", () => withRepo(SHOP, async (dir) => {
  const { pages } = runSynthesis(await scan(dir));
  const page = (name: string) => pages.find((p) => p.relativePath === `pages/codebase/${name}.md`)!;
  assert.equal(page("modules/orders").label, "measured");
  assert.ok(page("modules/orders").body.includes("`src/shop/orders/main.py`"));
  const start = page("Start here");
  assert.equal(start.label, "inferred");
  for (const part of ["`README.md:5-6`", "> The shop takes orders, works out prices and keeps stock for a small chain of stores.", "No model has read this code", "`make test` (`Makefile:1`)", "1 file(s) in PHP", "[[Architecture map]]"]) assert.ok(start.body.includes(part), part);
}));
test("a purpose from a model's page stands on the start page as inferred", () => withRepo(SHOP, async (dir) => {
  const input = { ...(await scan(dir)), prose: { orders: "---\nlabel: inferred\n---\n\n# orders\n\nTakes a basket and turns it into an order | paid.\n" } };
  const start = runSynthesis(input).pages.find((p) => p.relativePath.endsWith("Start here.md"))!.body;
  assert.ok(start.includes("Takes a basket and turns it into an order \\| paid."));
  assert.ok(start.includes("come from a model and are *inferred*") && !start.includes("No model has read"));
}));

test("more than 40 modules are grouped by folder and none is lost; 100 side by side are split by name", () => {
  const m = (root: string, dependsOn: string[] = []): ModuleStructure => ({ id: root.replaceAll("/", "-"), name: root, root, declaredBy: "folder", language: null, files: [`${root}/a.ts`], entryPoints: [], dependsOn });
  const many = [...Array.from({ length: 30 }, (_, i) => m(`apps/a${i}`, i > 0 ? ["libs-l0"] : [])), ...Array.from({ length: 100 }, (_, i) => m(`libs/l${i}`)), m("tools"), m("docs")];
  const groups = groupModules(many);
  assert.ok(groups.every((g) => g.members.length <= 40));
  assert.equal(new Set(groups.flatMap((g) => g.members.map(moduleId))).size, 132);
  assert.equal(groups.reduce((n, g) => n + g.members.length, 0), 132);
  const s = { modules: many, dependencyGraph: {}, interfaces: [], configFiles: [], schemaFiles: [], migrationFiles: [], thirdPartyDependencies: [], unresolved: [] } as StructureResult;
  const map = buildMap(s);
  assert.ok(map.main.includes("Modules in all groups together: 132 of 132."));
  assert.ok(map.main.includes('|"29"|'), "an arrow between groups says how many dependencies it stands for");
  const all = map.groups.flatMap((g) => drawings(g.body).flatMap((d) => [...d.nodes.values()]));
  for (const x of many) assert.ok(all.includes(moduleId(x)), moduleId(x));
  drawings(map.main);
  assert.equal(new Set(map.groups.map((g) => g.path.toLowerCase())).size, map.groups.length);
});
test("no name in the code can break a drawing", () => {
  const odd = ['a"] --> x', "end", "<b>", "a`b\nc", "#quot;"].map((id): ModuleStructure => ({ id, name: id, root: id, files: [], entryPoints: [], dependsOn: [] }));
  drawings(buildMap({ modules: odd, dependencyGraph: {}, interfaces: [], configFiles: [], schemaFiles: [], migrationFiles: [], thirdPartyDependencies: [] }).main);
});

test("hot spots need both: many changes and deep nesting; both values and the period are shown, generated and copied files are not", () => {
  const deep = "def a(x):\n    if x:\n        if x:\n            return 1\n", flat = "A = 1\n";
  return withRepo({ "a/hot.py": deep, "a/often.py": flat, "a/deep.py": deep, "a/gen.py": `# @generated\n${deep}`, "vendor/v.py": deep }, async (dir) => {
    for (let i = 0; i < 4; i++) { put(dir, { "a/hot.py": deep + `B = ${i}\n`, "a/often.py": `A = ${i}\n`, "a/gen.py": `# @generated ${i}\n${deep}`, "vendor/v.py": deep + `B = ${i}\n` }); commitAll(dir, `change ${i}`); }
    const input = await scan(dir);
    assert.deepEqual(hotSpots(input.repository, input.complexity), [{ file: "a/hot.py", changes: 5, complexity: 6 }]);
    const page = runSynthesis(input).pages.find((p) => p.relativePath.endsWith("Hot spots and risks.md"))!.body;
    for (const part of ["| `a/hot.py` | 5 | 6 |", "A signal, not a verdict", "5 commits", "ranks multiplied"]) assert.ok(page.includes(part), part);
  });
});

test("modules without tests are named, and no page counts, ranks or scores a person", () => withRepo(SHOP, async (dir) => {
  const { pages } = runSynthesis(await scan(dir));
  const tests = pages.find((p) => p.relativePath.endsWith("Test landscape.md"))!.body;
  assert.ok(tests.includes("| [[modules/orders]] | 1 | by import 1 |"));
  assert.match(tests, /## Modules without tests\n\n- \[\[modules\/legacy\]\]\n- \[\[modules\/pricing\]\]\n- \[\[modules\/reports\]\]/);
  assert.ok(tests.includes("does not mean being well tested") && tests.includes("holds only tests"));
  for (const p of pages) for (const l of p.body.split("\n")) if (/\bT\b/.test(l) && /\d/.test(l.replace(/\[\[.*?\]\]/g, ""))) assert.fail(`${p.relativePath}: ${l}`); // the author of every commit here is "T"
}));

test("the first paragraph of a text is found with its lines", () => {
  assert.deepEqual(firstParagraph("# A\n\n```\ncode that is long enough to be taken for text\n```\n- a list item that is long enough to be text\n\nThis one is real prose, and long enough.\n"), { text: "This one is real prose, and long enough.", from: 8, to: 8 });
  assert.equal(firstParagraph("# A\n\nShort.\n"), null);
});
