// T002 (tasks.md, Phase 2 Foundational): static-text-scan checks over all 21 screens
// (r57), the same discipline design-system.test.ts already uses for index.html, scoped here to the
// public/ package's own screen set and its data/ fixture layer (quickstart.md, contracts/data-source-module.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const dataDir = fileURLToPath(new URL("../public/data/", import.meta.url));

const screenFiles = readdirSync(publicDir)
  .filter((f) => /^s\d+-[a-z-]+\.html$/.test(f))
  .sort();

function read(path: string): string {
  return readFileSync(path, "utf8");
}

test("T002a: every href to a screen page resolves to a file that exists under public/", () => {
  const existing = new Set(readdirSync(publicDir).filter((f) => f.endsWith(".html")));
  for (const file of screenFiles) {
    const html = read(publicDir + file);
    const hrefs = html.match(/href="(s\d+-[a-z-]+\.html)"/g) ?? [];
    for (const href of hrefs) {
      const target = href.slice(6, -1);
      assert.ok(existing.has(target), `${file}: dead link to ${target}`);
    }
  }
  assert.ok(screenFiles.length === 21, `expected 21 screen files, found ${screenFiles.length}`);
});

// r53 (FR-014, contracts/data-source-module.md "the swap a later row makes"): S19 Feed is the first screen
// a later row swaps to real data — named, narrow exclusions here, never a blanket loosening of T002b/c for
// every screen. r33 swapped S9 Models & policy; r39 swaps S10 Team space and S18 People the same way.
const SWAPPED_TO_REAL_DATA = new Set(["s19-feed.html", "s9-models-and-policy.html", "s10-team-space.html", "s18-people.html", "s21-concepts.html", "s8-knowledge.html", "s17-bench.html"]);

test("T002b: no screen or data/*.js file calls a live backend", () => {
  const forbidden = [/fetch\(/, /XMLHttpRequest/, /import\(/, /type="module"/];
  const files = screenFiles.filter((f) => !SWAPPED_TO_REAL_DATA.has(f)).map((f) => publicDir + f);
  if (existsSync(dataDir)) {
    for (const f of readdirSync(dataDir)) {
      if (f.endsWith(".js") && f !== "s19-feed.js") files.push(dataDir + f);
    }
  }
  for (const path of files) {
    const text = read(path);
    for (const pattern of forbidden) {
      assert.doesNotMatch(text, pattern, `${path} matches forbidden pattern ${pattern}`);
    }
  }
});

test("T002c: every screen loads data/shared.js and its own data/<id>.js", () => {
  for (const file of screenFiles) {
    if (SWAPPED_TO_REAL_DATA.has(file)) continue;
    const html = read(publicDir + file);
    const screenId = file.replace(/\.html$/, "");
    assert.match(html, /<script src="data\/shared\.js"><\/script>/, `${file}: missing data/shared.js`);
    const ownScriptRe = new RegExp('<script src="data/' + screenId + '\\.js"></script>');
    assert.match(html, ownScriptRe, `${file}: missing its own data/${screenId}.js`);
    assert.ok(existsSync(dataDir + screenId + ".js"), `${file}: data/${screenId}.js does not exist on disk`);
  }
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
const BUILT = ["s21-concepts", "s8-knowledge", "s17-bench"], codeOf = (name: string): string => readFileSync(`${publicDir}${name}.js`, "utf8");
test("the screens that are built by a script: nothing in them is run, fetched from elsewhere or put in as markup", () => {
  for (const name of BUILT) {
    const html = readFileSync(`${publicDir}${name}.html`, "utf8");
    assert.doesNotMatch(html, new RegExp(`\\sstyle=|<style|\\son[a-z]+=|<script(?![^>]*\\ssrc="(?:screen-kit|${name})\\.js")`, "i"), name); assert.equal(html.match(/<script/g)!.length, 2, name);
    assert.doesNotMatch(codeOf(name), /\bfetch\(/, "only the part they share asks the server");
  }
  for (const js of [...BUILT, "screen-kit"].map(codeOf)) {
    assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\b|new Function|https?:\/\//);
    assert.doesNotMatch(js, /(?<![.\w])(?:get|post)\((?!path|"\/[a-z])|\bkit\.(?:get|post)\((?!path|"\/[a-z])|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\(/, "and only paths of the server it came from");
  }
  assert.equal(codeOf("screen-kit").match(/\bfetch\(/g)!.length, 2, "one place that reads and one that changes");
});
test("every screen leads to Concepts, to Knowledge and to the Bench", () => {
  for (const f of [...screenFiles, "index.html"]) if (f !== "s11-first-run.html") for (const name of BUILT) assert.match(readFileSync(publicDir + f, "utf8"), new RegExp(`class="nav-rail__item" href="${name}\\.html"`), `${f} to ${name}`);
});
// r56 (FR-044)
test("no sample data is left of the Knowledge screen", () => { assert.ok(!existsSync(`${dataDir}s8-knowledge.js`)); assert.doesNotMatch(readFileSync(`${publicDir}s8-knowledge.html`, "utf8"), /KILN_FIXTURES|data\/|orders-api|nav-rail__factory/); });

// r35 (FR-060)
test("no sample data is left of the Bench screen", () => { assert.ok(!existsSync(`${dataDir}s17-bench.js`)); assert.doesNotMatch(readFileSync(`${publicDir}s17-bench.html`, "utf8"), /KILN_FIXTURES|data\/|orders-api|nav-rail__factory/); });
// r35 T041, T042 (FR-061 to FR-063)
test("a waiting command stands in Needs you as text and is decided on its own page, and what a gate or the Feed shows can be noted", () => {
  const html = readFileSync(`${publicDir}index.html`, "utf8"), of = (name: string): string => { const at = html.indexOf(`  function ${name}(`); return html.slice(at, html.indexOf("\n  }\n", at) + 4); };
  const benchLine = new Function(`${of("escapeHtml")}\n${of("benchLine")}\nreturn benchLine;`)() as (b: object) => string, out = benchLine({ spike: 'sp-1"><b>', about: "<i>Why?</i>", command: "echo '<img src=x onerror=alert(1)>'" });
  assert.doesNotMatch(out, /<img|<i>|<b>|<button|<form/); assert.match(out, /echo &#39;&lt;img|echo '&lt;img/); assert.match(out, /s17-bench\.html#\/spike\/sp-1%22/); assert.doesNotMatch(benchLine({ spike: "sp-1", about: "Why?" }), /<pre/);
  assert.match(html, /s17-bench\.html#\/keep\/brief\//); assert.match(readFileSync(`${publicDir}s19-feed.html`, "utf8"), /s17-bench\.html#\/keep\/feed\//); assert.match(codeOf("s8-knowledge"), /"page\/" \+ me[\s\S]*"finding\/"/);
  assert.doesNotMatch(html, /s17-bench\.html[^"']*(?:\?|ask=)/, "a question is never in an address");
});

// r56 T042 (FR-005)
test("a gate brief leads to every knowledge page it names, and a name is text there", () => {
  const html = readFileSync(`${publicDir}index.html`, "utf8"), at = html.indexOf("  function knowledgeLinks(labels) {"), code = html.slice(at, html.indexOf("\n  }\n", at) + 4), escape = /  function escapeHtml\(s\) \{[\s\S]*?\n  \}/.exec(html)![0];
  const links = new Function(`${escape}\n${code}\nreturn knowledgeLinks;`)() as (l: Record<string, string>) => string;
  const out = links({ "pages/billing-story.md": "factory-produced", "workshop:retry-policy": "human", "pages/a\"><b>.md": "<i>" });
  assert.deepEqual([...out.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), ["s8-knowledge.html#factory/billing-story", "s8-knowledge.html#workshop/retry-policy", "s8-knowledge.html#factory/a%22%3E%3Cb%3E"]); assert.doesNotMatch(out, /<b>|<i>/); assert.equal(links({}), "");
});
