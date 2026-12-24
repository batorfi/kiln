// r56 (specs/042, research R1): what of a knowledge base stays on this machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gatekeeper, isMarkedRestricted, restrictedIn, vaultOf } from "#record/config/restricted.ts";

async function withVault(files: Record<string, string>, run: (vault: string) => Promise<void>): Promise<void> {
  const vault = mkdtempSync(join(tmpdir(), "k56-vault-"));
  try {
    for (const [p, text] of Object.entries({ "index.md": "# Index\n", "raw/x.md": "x\n", ...files })) { mkdirSync(dirname(join(vault, p)), { recursive: true }); writeFileSync(join(vault, p), text); }
    await run(vault);
  } finally { rmSync(vault, { recursive: true, force: true }); }
}
const page = (front: string, body = "# T\n"): string => `---\n${front}\n---\n${body}`;

test("a page says that it is restricted in any form a person or an editor writes it, and a page whose properties do not end counts as restricted", () => {
  for (const yes of ["restricted: true", 'restricted: "true"', "restricted: yes", "Restricted: True", "restricted: internal", "a: 1\r\nrestricted: true\r", "restricted: true\nbroken: [", "'restricted': true # why"]) assert.equal(isMarkedRestricted(page(yes)), true, yes);
  assert.equal(isMarkedRestricted("\uFEFF" + page("restricted: true")), true);
  assert.equal(isMarkedRestricted("---\nrestricted: true\n# it never ends\n"), true);
  for (const no of ["a: 1", "restricted: false", "restricted:", "restricted: no", "broken: [", "restricted: false\nbroken: ["]) assert.equal(isMarkedRestricted(page(no)), false, no);
  assert.equal(isMarkedRestricted("# A page\n\nrestricted: true\n"), false, "text is not a property");
});

test("what rests on a restricted page is restricted, through any number of pages and in a circle, and so is the source it was made from", () => withVault({
  "raw/memo.md": "memo\n", "raw/both.md": "both\n", "pages/secret.md": page("restricted: true", "# The takeover\n\nFrom [[memo]] and [[both]].\n"),
  "pages/one.md": page('sources: ["secret"]'), "pages/two.md": page("sources:\n  - '[[one|One]]'"), "pages/deep/three.md": page("sources: [[two]]"), "pages/circle-a.md": page('sources: ["circle-b"]'), "pages/circle-b.md": page('sources: ["circle-a", "pages/secret.md"]'),
  "pages/open.md": page('sources: ["both"]', "# Open\n\nSee [[secret]].\n"),
}, async (vault) => {
  assert.deepEqual([...(await restrictedIn(vault)).paths].sort(), ["pages/circle-a.md", "pages/circle-b.md", "pages/deep/three.md", "pages/one.md", "pages/secret.md", "pages/two.md", "raw/both.md", "raw/memo.md"]);
}));

test("a model elsewhere sees neither the page, nor its source, nor its lines in the index, by whatever path it asks", () => withVault({
  "raw/memo.md": "memo\n", "pages/merger-plan.md": page("restricted: true", "# The takeover\n\n[[memo]]\n"), "pages/open.md": "# Open\n",
  "index.md": "# Index\n\n- [[open]] — fine\n- [[merger-plan]] — we buy ACME\n  - in March\n- The Takeover, once more\n- [[other]] — merger-plans of others\n", "log.md": "ingested memo\ningested open\n",
}, async (vault) => {
  symlinkSync(join(vault, "pages/merger-plan.md"), join(vault, "pages/alias.md"));
  const g = gatekeeper(), see = (p: string, text = "text"): Promise<string | null> => g.seen(join(vault, p), text);
  for (const p of ["pages/merger-plan.md", "pages/../pages/merger-plan.md", "pages/alias.md", "raw/memo.md"]) assert.equal(await see(p), null, p);
  assert.equal(await see("pages/open.md"), "text");
  assert.equal(await see("pages/gone.md", page("restricted: true")), null, "it was restricted when it was read");
  const { readFileSync } = await import("node:fs");
  assert.equal(await see("index.md", readFileSync(join(vault, "index.md"), "utf8")), "# Index\n\n- [[open]] — fine\n- [[other]] — merger-plans of others\n");
  assert.equal(await see("log.md", readFileSync(join(vault, "log.md"), "utf8")), "ingested open\n");
}));

test("what a model elsewhere was not shown, it does not take away: a restricted page is not written, and the index keeps its lines in their place", () => withVault({
  "pages/merger-plan.md": page("restricted: true", "# The takeover\n"), "index.md": "# Index\n\n- [[a]] — a\n- [[merger-plan]] — we buy ACME\n  - in March\n- [[b]] — b\n",
}, async (vault) => {
  const g = gatekeeper();
  assert.equal(await g.written(join(vault, "pages/merger-plan.md"), "# overwritten\n"), null);
  assert.equal(await g.written(join(vault, "pages/new.md"), "# new\n"), "# new\n");
  assert.equal(await g.written(join(vault, "index.md"), "# Index\n\n- [[a]] — a\n- [[b]] — b\n- [[new]] — new\n"), "# Index\n\n- [[a]] — a\n- [[merger-plan]] — we buy ACME\n  - in March\n- [[b]] — b\n- [[new]] — new\n");
  assert.match((await g.written(join(vault, "index.md"), "# All new\n"))!, /^# All new\n- \[\[merger-plan\]\] — we buy ACME\n  - in March\n$/);
}));

test("a file outside a knowledge base is not judged", () => withVault({}, async (vault) => {
  const other = mkdtempSync(join(tmpdir(), "k56-other-"));
  try { assert.equal(vaultOf(join(other, "a.md")), null); assert.equal(await gatekeeper().seen(join(other, "a.md"), page("restricted: true")), page("restricted: true")); } finally { rmSync(other, { recursive: true, force: true }); }
  assert.equal(vaultOf(join(vault, "pages/none.md"))?.path, "pages/none.md");
}));
