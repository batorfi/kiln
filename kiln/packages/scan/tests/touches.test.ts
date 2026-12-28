// r66 T021 (FR-013): changed or gone here, newly used there, in each language that KILN reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { touches, type Touched } from "#scan/touches.ts";

type Files = Record<string, string | null>;
const side = (was: Files, change: Files): Touched => ({ files: Object.keys(change), before: async (p) => was[p] ?? null, after: async (p) => (p in change ? change[p]! : was[p] ?? null) });
/** Of the first feature, the second one, and both together. */
const look = (was: Files, a: Files, b: Files, said = "") => { const both = { ...was, ...a, ...b }; return touches([side(was, a), side(was, b)], { files: Object.keys(both).filter((p) => both[p] !== null), text: async (p) => both[p] ?? null }, said); };

const CASES: [string, Files, Files, Files, string, string, string][] = [
  ["TypeScript", { "src/price.ts": "export function total(n: number): number {\n  return n;\n}\n" }, { "src/price.ts": "export function total(n: number): number {\n  return n * 100;\n}\n" }, { "src/voucher.ts": "import { total } from \"./price.ts\";\n\nexport const less = (n: number): number => total(n) - 1;\n" }, "total", "src/price.ts", "src/voucher.ts"],
  ["JavaScript", { "src/price.js": "export function total(n) {\n  return n;\n}\n" }, { "src/price.js": "export function sum(n) {\n  return n;\n}\n" }, { "src/voucher.js": "import { total } from \"./price.js\";\nexport function less(n) {\n  return total(n) - 1;\n}\n" }, "total", "src/price.js", "src/voucher.js"],
  ["Python", { "shop/__init__.py": "", "shop/price.py": "def total(n):\n    return n\n" }, { "shop/price.py": "def total(n):\n    return n * 100\n" }, { "shop/voucher.py": "from shop.price import total\n\ndef less(n):\n    return total(n) - 1\n" }, "total", "shop/price.py", "shop/voucher.py"],
  ["Rust", { "Cargo.toml": "[package]\nname = \"shop\"\nversion = \"0.1.0\"\n", "src/lib.rs": "pub mod price;\npub mod voucher;\n", "src/price.rs": "pub fn total(n: i64) -> i64 {\n    n\n}\n" }, { "src/price.rs": "pub fn total(n: i64) -> i64 {\n    n * 100\n}\n" }, { "src/voucher.rs": "use crate::price::total;\n\npub fn less(n: i64) -> i64 {\n    total(n) - 1\n}\n" }, "total", "src/price.rs", "src/voucher.rs"],
  ["C#", { "Shop.csproj": "<Project Sdk=\"Microsoft.NET.Sdk\"></Project>\n", "Price.cs": "namespace Shop.Prices;\npublic static class Price\n{\n    public static int Total(int n)\n    {\n        return n;\n    }\n}\n" }, { "Price.cs": "namespace Shop.Prices;\npublic static class Price\n{\n    public static int Total(int n)\n    {\n        return n * 100;\n    }\n}\n" }, { "Voucher.cs": "using Shop.Prices;\nnamespace Shop.Vouchers;\npublic static class Voucher\n{\n    public static int Less(int n)\n    {\n        return Price.Total(n) - 1;\n    }\n}\n" }, "Total", "Price.cs", "Voucher.cs"],
  ["Go", { "go.mod": "module example.com/shop\n\ngo 1.22\n", "price/price.go": "package price\n\nfunc Total(n int) int {\n\treturn n\n}\n" }, { "price/price.go": "package price\n\nfunc Total(n int) int {\n\treturn n * 100\n}\n" }, { "voucher/voucher.go": "package voucher\n\nimport \"example.com/shop/price\"\n\nfunc Less(n int) int {\n\treturn price.Total(n) - 1\n}\n" }, "Total", "price/price.go", "voucher/voucher.go"],
];
for (const [language, was, a, b, name, at, used] of CASES) test(`${language}: what one changed and the other newly uses is named, with both places, whoever of the two it was`, async () => {
  const t = await look(was, a, b); assert.deepEqual(t.map((x) => [x.name, x.by, x.at.file, x.used.file]), [[name, 0, at, used]]); assert.ok(t[0]!.at.line >= 1 && t[0]!.used.line >= 1);
  assert.deepEqual((await look(was, b, a)).map((x) => [x.name, x.by]), [[name, 1]]);
});
const WAS: Files = { "src/price.ts": "export function total(n: number): number {\n  return n;\n}\nexport function other(): void {\n}\n", "src/cart.ts": "import { total } from \"./price.ts\";\nexport const cart = (n: number): number => total(n);\n" };
const CHANGED: Files = { "src/price.ts": WAS["src/price.ts"]!.replace("return n;", "return n * 100;") };
test("a use that was there before is not named, nor one of something that did not change", async () => {
  assert.deepEqual(await look(WAS, CHANGED, { "src/cart.ts": `${WAS["src/cart.ts"]}export const two = (n: number): number => total(n) * 2;\n` }), []);
  assert.deepEqual(await look(WAS, CHANGED, { "src/new.ts": "import { other } from \"./price.ts\";\nother();\n" }), []);
});
test("moved down or indented is not changed", async () => assert.deepEqual(await look(WAS, { "src/price.ts": `// a word\n\n${WAS["src/price.ts"]!.replace("  return n;", "    return n;")}` }, { "src/new.ts": "import { total } from \"./price.ts\";\ntotal(1);\n" }), []));
test("a function of the same name from elsewhere is not named", async () => assert.deepEqual(await look({ ...WAS, "src/tax.ts": "export function total(): void {\n}\n" }, CHANGED, { "src/new.ts": "import { total } from \"./tax.ts\";\ntotal();\n" }), []));
test("a file that is gone is named where it was, and through an index file too", async () => {
  const was: Files = { ...WAS, "src/index.ts": "export { total } from \"./price.ts\";\n" }; assert.deepEqual((await look(was, { "src/price.ts": null }, { "app.ts": "import { total } from \"./src/index.ts\";\ntotal(1);\n" })).map((x) => [x.name, x.gone, x.at.file, x.used.file]), [["total", true, "src/price.ts", "app.ts"]]);
});
test("at most ten, and what the failing command named comes first", async () => {
  const names = Array.from({ length: 14 }, (_, i) => `f${i}`), was: Files = { "src/all.ts": names.map((n) => `export function ${n}(): number {\n  return 1;\n}\n`).join("") }, a: Files = { "src/all.ts": was["src/all.ts"]!.replaceAll("return 1", "return 2") };
  const b = Object.fromEntries(names.map((n) => [`src/use-${n}.ts`, `import { ${n} } from "./all.ts";\n${n}();\n`])); const t = await look(was, a, b, "AssertionError\n    at src/use-f12.ts:2:1"); assert.equal(t.length, 10); assert.equal(t[0]!.name, "f12");
});
test("text that is no code, strange code and no common name give nothing and no error", async () => { assert.deepEqual(await look({ "a.md": "x" }, { "a.md": "y" }, { "b.ts": "((((((" }), []); assert.deepEqual(await look({ "a.ts": "function (" }, { "a.ts": "\0" }, { "b.ts": "a(" }), []); });
