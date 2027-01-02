// T002 (tasks.md, Phase 2 Foundational): static-text-scan checks over all 21 screens
// (r57), the same discipline design-system.test.ts already uses for index.html, scoped here to the
// public/ package's own screen set and its data/ fixture layer (quickstart.md, contracts/data-source-module.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FEED_PLACES } from "#contracts/feed.ts";

// r61: the pages with samples are design studies. They stand in samples/, open as files, and no KILN serves them.
const publicDir = fileURLToPath(new URL("../public/", import.meta.url)), samplesDir = fileURLToPath(new URL("../samples/", import.meta.url));
const dataDir = fileURLToPath(new URL("../samples/data/", import.meta.url));

const screenFiles = readdirSync(samplesDir)
  .filter((f) => /^s\d+-[a-z-]+\.html$/.test(f))
  .sort();

function read(path: string): string {
  return readFileSync(path, "utf8");
}

test("T002b: no sample asks a server for anything", () => {
  for (const path of [...screenFiles.map((f) => samplesDir + f), ...readdirSync(dataDir).map((f) => dataDir + f)]) {
    if (SWAPPED_TO_REAL_DATA.has(path.split("/").at(-1)!)) continue;
    for (const pattern of [/fetch\(/, /XMLHttpRequest/, /import\(/, /type="module"/]) assert.doesNotMatch(read(path), pattern, path);
  }
});
/** Their study asked for real data before r61. The pages that KILN serves for them are policy, team and people. */
const SWAPPED_TO_REAL_DATA = new Set(["s9-models-and-policy.html", "s10-team-space.html", "s18-people.html"]);

test("T002c: every sample loads data/shared.js and, if it has one, its own data; and the styles that KILN has", () => {
  assert.equal(screenFiles.length, 17);
  for (const file of screenFiles) {
    const html = read(samplesDir + file), id = file.replace(/\.html$/, ""); assert.match(html, /<script src="data\/shared\.js"><\/script>/, file); assert.match(html, /href="\.\.\/public\/shared\.css"/, file);
    if (!SWAPPED_TO_REAL_DATA.has(file)) { assert.match(html, new RegExp(`<script src="data/${id}\\.js"></script>`), file); assert.ok(existsSync(`${dataDir}${id}.js`), file); }
  }
});

// r61 T012, T013 (FR-001, FR-002, FR-011)
const PAGES = readdirSync(publicDir).filter((f) => f.endsWith(".html")), SERVED = readdirSync(publicDir);
test("what KILN serves is its pages, their scripts and styles, and nothing in a page is a script or a style", () => {
  assert.deepEqual(SERVED.filter((f) => !/\.(?:html|js|css)$/.test(f)), []); assert.equal(PAGES.length, 29);
  for (const f of PAGES) {
    const html = read(publicDir + f); assert.doesNotMatch(html, /\sstyle=|<style|\son[a-z]+=|<script(?![^>]*\ssrc="\/[a-z0-9-]+\.js"><\/script>)/i, f); assert.doesNotMatch(html, /href="#"/, f);
    for (const [, file] of html.matchAll(/(?:src|href)="\/([a-z0-9-]+\.(?:js|css))"/g)) assert.ok(SERVED.includes(file!), `${f}: ${file}`); assert.match(html, /<script src="\/frame\.js">/, f); if (f === "demo.html") assert.match(html, /This is a demo\./); else assert.match(html, /<nav class="nav-rail" aria-label="KILN">/, f); // the demo's own page stands apart from the workshop and has no menu
  }
});
test("no name and no number of the samples is in anything that KILN serves", () => {
  const all = SERVED.map((f) => read(publicDir + f)).join("\n"), names = ["orders-api", "billing", "shop-web", "Zsolt", "Bence", "studio-m5", "annas-mini", "gpu-01", "Invoice payments", "Offline cart", "Docs search", "Export to CSV", "KILN_FIXTURES", "data/shared.js"];
  for (const n of names) { assert.ok([...screenFiles.map((f) => samplesDir + f), ...readdirSync(dataDir).map((f) => dataDir + f)].some((p) => read(p).includes(n)) || n === "shop-web", `${n} is a name of the samples`); assert.ok(!all.includes(n), n); }
  const words = new Set<string>(); for (const f of readdirSync(dataDir)) for (const [, w] of read(dataDir + f).matchAll(/(?:name|title|headline|question|short): "([^"]{12,})"/g)) words.add(w!);
  assert.ok(words.size > 30); assert.deepEqual([...words].filter((w) => !["Specification", "Architecture", "Implementation"].includes(w) && all.includes(w)), []);
});
test("only the frame asks the server, and it sends the secret in a header", () => {
  const code = read(`${publicDir}frame.js`); assert.equal(code.match(/\bfetch\(/g)!.length, 2); assert.equal(code.match(/X-Kiln-Secret/g)!.length, 2); assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\b|new Function|https?:\/\/|EventSource|sendBeacon|document\.cookie/);
  for (const f of SERVED) if (f.endsWith(".js") && f !== "frame.js") assert.doesNotMatch(read(publicDir + f), /\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\(|kiln_secret|https?:\/\//, f);
});

// Depth-counting block removal — same approach design-system.test.ts's own extractRootBlock uses, needed
// because the dark-mode block nests a second `:root { ... }` inside `@media { ... }` at a different
// indentation than the light block's own bare closing brace.
function removeBlock(css: string, openPattern: RegExp): string {
  const m = openPattern.exec(css);
  if (!m) return css;
  const start = m.index;
  let i = m.index + m[0].length;
  let depth = 1;
  for (; i < css.length && depth > 0; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") depth--;
  }
  return css.slice(0, start) + css.slice(i);
}

test("T002d: shared.css defines no raw hex color outside its own token-consuming rules", () => {
  const css = read(publicDir + "shared.css");
  let withoutTokenBlocks = removeBlock(css, /:root\s*\{/);
  withoutTokenBlocks = removeBlock(withoutTokenBlocks, /@media \(prefers-color-scheme: dark\)\s*\{/);
  assert.doesNotMatch(
    withoutTokenBlocks,
    /#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{8}\b/,
    "a raw hex color literal remains outside shared.css's own token blocks"
  );
});

// r60 T074, r56 T038 (FR-055, FR-040, contracts/concept-2.md, contracts/knowledge.md): these screens show what a model and other people wrote.
const BUILT = ["s21-concepts", "s8-knowledge", "s17-bench", "s19-feed"], codeOf = (name: string): string => readFileSync(`${publicDir}${name}.js`, "utf8");
test("the screens that are built by a script: nothing in them is run, fetched from elsewhere or put in as markup", () => {
  for (const name of BUILT) {
    const html = readFileSync(`${publicDir}${name}.html`, "utf8");
    assert.doesNotMatch(html, new RegExp(`\\sstyle=|<style|\\son[a-z]+=|<script(?![^>]*\\ssrc="/(?:frame|place|screen-kit|research-kit|s17-research|${name})\\.js")`, "i"), name); assert.equal(html.match(/<script/g)!.length, { "s21-concepts": 5, "s8-knowledge": 5, "s17-bench": 6 }[name] ?? 4, name);
    assert.doesNotMatch(codeOf(name), /\bfetch\(/, "only the part they share asks the server");
  }
  for (const js of [...BUILT, "research-kit", "s17-research", "screen-kit", "place", "feed-dialog", "team-pages", "explore-pages", "work-pages", "factory-pages"].map(codeOf)) assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\b|new Function|https?:\/\/|window\.(?:prompt|alert|confirm)/);
  for (const js of [...BUILT, "research-kit", "s17-research", "screen-kit", "place", "work-pages", "factory-pages"].map(codeOf)) {
    assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\b|new Function|https?:\/\//);
    assert.doesNotMatch(js, /(?<![.\w])(?:get|post)\((?!path|"\/[a-z])|\bkit\.(?:get|post)\((?!path|"\/[a-z])|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\(/, "and only paths of the server it came from");
  }
});
// r56 (FR-044)
test("no sample data is left of the Knowledge screen", () => { assert.ok(!existsSync(`${dataDir}s8-knowledge.js`)); assert.doesNotMatch(readFileSync(`${publicDir}s8-knowledge.html`, "utf8"), /KILN_FIXTURES|data\/|orders-api|nav-rail__factory/); });

// r35 (FR-060)
test("no sample data is left of the Bench screen", () => { assert.ok(!existsSync(`${dataDir}s17-bench.js`)); assert.doesNotMatch(readFileSync(`${publicDir}s17-bench.html`, "utf8"), /KILN_FIXTURES|data\/|orders-api|nav-rail__factory/); });
// r35 T042 (FR-062, FR-063)
test("what a gate, the Feed or Knowledge shows can be noted, and a question is never in an address", () => {
  assert.match(codeOf("factory-pages"), /bench#\/keep\/brief\//); assert.match(codeOf("s19-feed"), /\["note", "Keep as a note"/); assert.match(codeOf("s8-knowledge"), /"page\/" \+ me[\s\S]*"finding\/"/);
  for (const c of ["factory-pages", "work-pages", "roadmap-pages"]) assert.doesNotMatch(codeOf(c), /bench[^"' ]*(?:\?|ask=)/, c);
});

// r54 T025 to T028 (FR-004 to FR-006, FR-012)
test("no sample data is left of the Feed screen, it has words for every place, and nothing is chosen beforehand", () => {
  assert.ok(!existsSync(`${dataDir}s19-feed.js`)); assert.doesNotMatch(readFileSync(`${publicDir}s19-feed.html`, "utf8"), /KILN_FIXTURES|data\/|orders-api|nav-rail__factory/);
  const code = codeOf("s19-feed"), at = code.indexOf("var PLACES = ["), places = new Function(`${code.slice(at, code.indexOf("];", at) + 2)} return PLACES;`)() as string[][];
  assert.deepEqual(places.map((p) => p[0]).sort(), [...FEED_PLACES].sort()); for (const p of places) assert.match(p[2]!, /aken back|creates nothing/, p[0]); assert.doesNotMatch(code, /button--primary[^\n]*Choose/);
});
test("Feed KILN works on every page that shows it", () => {
  for (const f of ["factories.html", "needs.html", "coming-back.html", "records.html", "now.html", "gate.html", "feature.html", "record.html", "roadmap.html", "code.html", "foundations.html", "policy.html", "roles.html", "agents.html", "editor.html", "health.html", "explore.html", "team.html", "people.html"]) assert.match(read(publicDir + f), /<script src="\/feed-dialog\.js"><\/script>/, f); for (const c of ["team-pages", "policy-pages", "agent-pages", "editor-pages", "health-pages", "work-pages", "factory-kit"]) assert.match(codeOf(c), /kilnFeed/);
});
