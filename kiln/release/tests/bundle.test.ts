// r70 T028 (FR-022 to FR-026, SC-005, SC-006): the bundle for AI assistants.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundle, FOLDER, unpackedFiles, wrongBundle } from "../bundle.ts";
import { wrongIn } from "../look.ts";
import { make, NotMade, sha256 } from "../make.ts";
import { fieldsOf, pagesIn, SITE } from "../pages.ts";
import { tgz, type Packed } from "../tar.ts";
import { small } from "./support/shop.ts";

const files = bundle(SITE, "9.8.7"), at = (p: string): string => files.find((f) => f.path === `${FOLDER}/${p}`)!.data.toString(), withoutHead = (s: string): string => s.replace(/^---\n[\s\S]*?\n---\n/, "");
test("the bundle follows the format, holds every page with its address and version, and its first file leads to each", () => {
  assert.deepEqual(wrongBundle(files), []); const pages = pagesIn(SITE).filter((p) => p.at !== "index.md"); assert.ok(pages.length > 120);
  for (const p of pages) { const f = fieldsOf(at(p.at)); assert.equal(f.resource, `https://batorfi.github.io/kiln/${p.at.replace(".md", ".html")}`); assert.equal(f.kiln_version, "9.8.7"); }
  const first = at("index.md"); assert.match(first, /for version 9\.8\.7/); assert.match(first, /Where to begin/); assert.ok(first.indexOf("# Understand") < first.indexOf("# Look it up"));
});
test("no sentence differs from the website, only the coloured marks are bold words here", () => {
  for (const p of pagesIn(SITE).filter((x) => x.at !== "index.md")) assert.equal(withoutHead(at(p.at)).replace(/\*\*/g, ""), withoutHead(p.text).replace(/<\/?span[^>]*>/g, "").replace(/\*\*/g, ""), p.at); assert.doesNotMatch(files.filter((f) => f.path.endsWith(".md")).map((f) => f.data.toString()).join("\n"), /<span|\{\{/);
});
test("a broken bundle is found: a page without its type, one in no list, a dead link, a list with fields, another format, a reserved name", () => {
  const change = (path: string, to: (s: string) => string): Packed[] => files.map((f) => (f.path === `${FOLDER}/${path}` ? { ...f, data: Buffer.from(to(f.data.toString())) } : f)), page = "understand/the-vision-of-kiln.md";
  for (const [bad, says] of [[change(page, (s) => s.replace(/^type: .*\n/m, "")), /has no type/], [change("index.md", (s) => s.replace(/^.*the-vision-of-kiln\.md.*\n/m, "")), /is in no list/], [change(page, (s) => `${s}\n[x](./gone.md)\n`), /gone\.md leads nowhere/], [change("understand/index.md", (s) => `---\ntype: List\n---\n${s}`), /a list has no fields/], [change("index.md", (s) => s.replace("0.2", "7.0")), /which format/], [[...files, { path: `${FOLDER}/log.md`, data: Buffer.from(at(page)) }], /keeps this name/]] as const) assert.match(wrongBundle(bad).join("\n"), says);
});
test("a release carries it beside the package with its checksum, the same each time, and unpacked it is still right", () => {
  const field = (t: string, more: string): string => `---\ntype: Guide\ntitle: ${t}\ndescription: About tea.\nnav_order: 1\ntags: [user]\n${more}---\n\n# ${t}\n\nTea.\n`, docs = { "docs/site/index.md": "---\ntitle: Home\n---\n", "docs/site/tea.md": field("Tea", ""), "docs/site/tea/green.md": field("Green", "parent: Tea\n"), "docs/site/_writing.md": "for us\n" };
  const s = small("1.0.0", docs), to = mkdtempSync(join(tmpdir(), "k70-b-")); try {
    assert.throws(() => make(s.how), (e) => e instanceof NotMade && /bundle/.test(e.message), "its first file leads to pages that this small one does not have");
    writeTgz(to); const un = unpackedFiles(join(to, FOLDER)); assert.deepEqual(wrongBundle(un), []); assert.equal(sha256(tgz(files, 1000)), sha256(tgz(bundle(SITE, "9.8.7"), 1000)));
  } finally { rmSync(s.root, { recursive: true, force: true }); rmSync(to, { recursive: true }); }
});
const writeTgz = (to: string): void => { execFileSync("tar", ["-xzf", "-", "-C", to], { input: tgz(files, 1000) }); };
test("a package of a project without this documentation has no bundle", () => { const s = small("1.0.0"); try { assert.equal(make(s.how).list.docs, null); } finally { rmSync(s.root, { recursive: true, force: true }); } });
test("no page holds a key, an address of somebody or a folder of a machine", () => { assert.deepEqual(files.filter((f) => f.path.endsWith(".md")).flatMap((f) => wrongIn(f.path, f.data.toString())), []); });
