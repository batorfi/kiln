// r66 T018 (SC-002): pairs of features of one small shop. In six, each one passes alone and both together do not, though no line conflicts. In six they fit. And one of each other kind.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const git = (cwd: string, ...a: string[]): string => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
/** Null: the file is gone. */
export type Files = Record<string, string | null>;
export interface Pair { name: string; state: "fits" | "lines" | "fails" | "unsteady" | "not-tried"; a: Files; b: Files; /** Where a person should look: the name, changed there and used there. */ place?: [string, string, string] }
export const COMMAND = "node check.mjs";

const check = (body: string): string => `import assert from "node:assert/strict";\n${body}\n`;
export const SHOP: Files = {
  "package.json": `${JSON.stringify({ name: "shop", type: "module" }, null, 2)}\n`,
  "check.mjs": `import { readdirSync } from "node:fs";\nfor (const f of readdirSync("tests").sort()) await import("./tests/" + f);\nconsole.log("all passed");\n`,
  "src/price.mjs": `// what a cart costs\nexport function total(items) {\n  return items.reduce((n, i) => n + i.price * i.count, 0);\n}\n\nexport function rounded(n) {\n  return Math.round(n * 100) / 100;\n}\n`,
  "src/cart.mjs": `import { total } from "./price.mjs";\n\nexport function cart(items) {\n  return { items, total: total(items) };\n}\n`,
  "src/old-codes.mjs": `export function isCode(text) {\n  return /^[A-Z]{4}$/.test(text);\n}\n`,
  "src/pages/home.mjs": `export const id = 1;\nexport const title = "Home";\n`,
  "src/settings.mjs": `export const LIMIT = 3;\n`,
  "tests/cart.mjs": check(`import { cart } from "../src/cart.mjs";\nassert.equal(cart([{ price: 2, count: 3 }]).total, 6);`),
  "tests/pages.mjs": check(`import { readdirSync } from "node:fs";\nconst ids = [];\nfor (const f of readdirSync("src/pages")) ids.push((await import("../src/pages/" + f)).id);\nassert.equal(new Set(ids).size, ids.length, "two pages have one id");`),
};
const PRICE = SHOP["src/price.mjs"]!, CART = SHOP["src/cart.mjs"]!;
/** A new file with a use of something that is there, and its test. */
const voucher = (code: string, test: string): Files => ({ "src/voucher.mjs": code, "tests/voucher.mjs": check(test) });
const usesTotal = voucher(`import { total } from "./price.mjs";\n\nexport function less(items, off) {\n  return total(items) - off;\n}\n`, `import { less } from "../src/voucher.mjs";\nassert.equal(less([{ price: 5, count: 2 }], 1), 9);`);

export const PAIRS: Pair[] = [
  { name: "a function has another name", state: "fails", place: ["total", "src/price.mjs", "src/voucher.mjs"], a: { "src/price.mjs": PRICE.replace("function total", "function sum"), "src/cart.mjs": CART.replaceAll("{ total }", "{ sum }").replace("total: total(", "total: sum(") }, b: usesTotal },
  { name: "a function gives something else back", state: "fails", place: ["total", "src/price.mjs", "src/voucher.mjs"], a: { "src/price.mjs": PRICE.replace("return items.reduce((n, i) => n + i.price * i.count, 0);", "return { cents: items.reduce((n, i) => n + i.price * i.count, 0) * 100 };"), "src/cart.mjs": CART.replace("total: total(items)", "total: total(items).cents / 100") }, b: usesTotal },
  { name: "a function needs one thing more", state: "fails", place: ["rounded", "src/price.mjs", "src/voucher.mjs"], a: { "src/price.mjs": PRICE.replace("function rounded(n) {\n  return Math.round(n * 100) / 100;", "function rounded(n, places) {\n  if (places === undefined) throw new Error(\"places is missing\");\n  return Number(n.toFixed(places));") }, b: voucher(`import { rounded } from "./price.mjs";\n\nexport function half(n) {\n  return rounded(n / 2);\n}\n`, `import { half } from "../src/voucher.mjs";\nassert.equal(half(3), 1.5);`) },
  { name: "a file that nobody used is gone", state: "fails", place: ["isCode", "src/old-codes.mjs", "src/voucher.mjs"], a: { "src/old-codes.mjs": null }, b: voucher(`import { isCode } from "./old-codes.mjs";\n\nexport function take(text) {\n  return isCode(text) ? 1 : 0;\n}\n`, `import { take } from "../src/voucher.mjs";\nassert.equal(take("ABCD"), 1);`) },
  { name: "both take the same number", state: "fails", a: { "src/pages/help.mjs": `export const id = 2;\nexport const title = "Help";\n` }, b: { "src/pages/orders.mjs": `export const id = 2;\nexport const title = "Orders";\n` } },
  { name: "a new rule for all, and a new one that does not keep it", state: "fails", a: { "tests/titles.mjs": check(`import { readdirSync } from "node:fs";\nfor (const f of readdirSync("src/pages")) assert.ok((await import("../src/pages/" + f)).title, f + " has no title");`) }, b: { "src/pages/orders.mjs": `export const id = 3;\n` } },
  { name: "two new files", state: "fits", a: { "src/pages/help.mjs": `export const id = 2;\nexport const title = "Help";\n` }, b: { "src/pages/orders.mjs": `export const id = 3;\nexport const title = "Orders";\n` } },
  { name: "one file, in two places", state: "fits", a: { "src/price.mjs": PRICE.replace("// what a cart costs", "// what a cart costs, in euros") }, b: { "src/price.mjs": PRICE.replace("/ 100;\n}", "/ 100; // two places\n}") } },
  { name: "used, and changed inside only", state: "fits", a: { "src/price.mjs": PRICE.replace("return items.reduce((n, i) => n + i.price * i.count, 0);", "let n = 0;\n  for (const i of items) n += i.price * i.count;\n  return n;") }, b: usesTotal },
  { name: "another function of the same file has another name", state: "fits", a: { "src/price.mjs": PRICE.replace("function rounded", "function toCents") }, b: usesTotal },
  { name: "a file that nobody used is gone, and nobody wants it", state: "fits", a: { "src/old-codes.mjs": null }, b: usesTotal },
  { name: "both add a test", state: "fits", a: { "tests/limit.mjs": check(`import { LIMIT } from "../src/settings.mjs";\nassert.equal(LIMIT, 3);`) }, b: { "tests/codes.mjs": check(`import { isCode } from "../src/old-codes.mjs";\nassert.ok(!isCode("no"));`) } },
  { name: "the same line", state: "lines", a: { "src/settings.mjs": `export const LIMIT = 4;\n` }, b: { "src/settings.mjs": `export const LIMIT = 5;\n` } },
  { name: "fails once, and then not", state: "unsteady", a: { "src/slow.mjs": `export const slow = true;\n` }, b: { "tests/slow.mjs": check(`import { existsSync, writeFileSync } from "node:fs"; import { homedir } from "node:os";\nconst mark = homedir() + "/ran";\nif (existsSync("src/slow.mjs") && !existsSync(mark)) { writeFileSync(mark, "x"); assert.fail("too slow this time"); }`) } },
  { name: "another list of packages", state: "not-tried", a: { "src/pages/help.mjs": `export const id = 2;\nexport const title = "Help";\n` }, b: { "package.json": `${JSON.stringify({ name: "shop", type: "module", dependencies: { "left-pad": "1.3.0" } }, null, 2)}\n` } },
  { name: "the other one fails alone", state: "not-tried", a: { "src/pages/help.mjs": `export const id = 2;\nexport const title = "Help";\n` }, b: { "tests/bad.mjs": check(`assert.equal(1, 2);`) } },
];
export const pair = (name: string): Pair => { const p = PAIRS.find((x) => x.name === name); if (!p) throw new Error(`no pair “${name}”`); return p; };

export function put(repo: string, files: Files): void {
  for (const [path, text] of Object.entries(files)) { const at = join(repo, path); if (text === null) rmSync(at); else { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); } }
}
export function commitAll(repo: string, message: string): string { git(repo, "add", "-A"); git(repo, "commit", "-qm", message); return git(repo, "rev-parse", "HEAD"); }
export function newRepo(at: string, files: Files = SHOP): string {
  mkdirSync(at, { recursive: true }); git(at, "init", "-q", "-b", "main"); for (const [k, v] of [["user.name", "Anna"], ["user.email", "anna@example.com"], ["commit.gpgsign", "false"]]) git(at, "config", k!, v!);
  put(at, files); return commitAll(at, "the shop");
}
/** A branch with these files on top of main, and the commit of it. The repository stands at main again. */
export function branch(repo: string, name: string, files: Files): string { git(repo, "checkout", "-q", "-b", name, "main"); put(repo, files); const c = commitAll(repo, name); git(repo, "checkout", "-q", "main"); return c; }
