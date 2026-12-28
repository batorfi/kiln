// r63 (design g13): links between pages. What would change is worked out from the page as it is, shown first, and only then done, under the person's name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { linksIn, pageParts } from "#knowledge/page-parts.ts";
import type { FindingLink } from "#durable/types.ts";
import { lookAt, missingLink, planLink, proseOf, renamedPages, whereTo, wordsAt, type LinkChoice, type LinkPlan, type NoLink } from "#knowledge/link-fix.ts";
import { lintLinks } from "#knowledge/lint.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { commit, git, put } from "./support/vaults.ts";

async function base(files: Record<string, string>, run: (v: string) => Promise<void>): Promise<void> {
  const v = mkdtempSync(join(tmpdir(), "k63-link-"));
  try { await ensureVault(v); put(v, files); commit(v, "base"); await run(v); } finally { rmSync(v, { recursive: true, force: true }); }
}
const plan = async (v: string, page: string, link: FindingLink, o?: LinkChoice): Promise<LinkPlan & NoLink> => (await planLink(await lookAt(v, "factory"), { page, link }, o)) as LinkPlan & NoLink;
const changed = (p: LinkPlan): string => p.text.split("\n").filter((l, i) => l !== p.was.split("\n")[i]).join("\n");
const VAT = "---\nmaturity: validated\n---\n# Sales tax\n\nIt is 21%.\n";

test("the words of a page become a link, and nothing else of the page changes", () => base({
  "pages/vat.md": VAT,
  "pages/orders.md": "---\nmaturity: validated\nabout: sales tax\n---\n# Orders and sales tax\n\nSee `sales tax` and [[other|sales tax]] and [sales tax](https://x.y/sales%20tax).\n\n```\nsales tax\n```\n\nFirst this. An order adds Sales tax at the end, and salestaxes never. Then that, with sales tax.\n",
  "pages/table.md": "# Table\n\n| a | b |\n|---|---|\n| sales tax | 2 |\n", "pages/same.md": "# Same\n\nThe vat is due.\n",
}, async (v) => {
  const p = await plan(v, "pages/orders.md", { kind: "add", words: "sales tax", to: "pages/vat.md" });
  assert.equal(changed(p), "First this. An order adds [[vat|Sales tax]] at the end, and salestaxes never. Then that, with sales tax."); // not in front matter, heading, code or a link; the page's own capital stays
  assert.deepEqual([p.before, p.words, p.after, p.shown, p.to], ["An order adds ", "Sales tax", " at the end, and salestaxes never.", "Sales tax", { name: "vat", title: "Sales tax", path: "pages/vat.md" }]);
  const t = await plan(v, "pages/table.md", { kind: "add", words: "sales tax", to: "pages/vat.md" }); assert.equal(changed(t), "| [[vat\\|sales tax]] | 2 |"); assert.deepEqual(linksIn(pageParts(t.text)), ["vat"]); assert.equal(pageParts(t.text).filter((x) => x.kind === "table")[0].rows[1].length, 2);
  assert.equal(changed(await plan(v, "pages/same.md", { kind: "add", words: "vat", to: "pages/vat.md" })), "The [[vat]] is due.");
}));

test("what cannot be set is refused with its reason", () => base({
  "pages/vat.md": VAT, "pages/linked.md": "# L\n\n[[vat]] and sales tax.\n", "pages/pay.md": "---\nrestricted: true\n---\n# Who earns what\n", "pages/open.md": "# Open\n\nWho earns what is known. No sales duty.\n",
  "pages/concept/capture.md": "# Capture\n\nIt adds sales tax.\n", "pages/closed.md": "---\nrestricted: true\n---\n# C\n\nWho earns what.\n",
}, async (v) => {
  const say = async (page: string, words: string, to: string) => { const p = await plan(v, page, { kind: "add", words, to }); return [p.state, p.why]; };
  assert.deepEqual(await say("pages/linked.md", "sales tax", "pages/vat.md"), ["done", "this page links to “Sales tax”"]);
  assert.equal((await say("pages/open.md", "sales tax", "pages/vat.md"))[0], "gone"); assert.equal((await say("pages/open.md", "No", "pages/none.md"))[0], "gone"); assert.equal((await say("pages/none.md", "x", "pages/vat.md"))[0], "gone");
  assert.equal((await say("pages/vat.md", "It is", "pages/vat.md"))[0], "refused"); assert.match((await say("pages/open.md", "Who earns what", "pages/pay.md"))[1]!, /its name stays off open pages/); assert.equal((await say("pages/closed.md", "Who earns what", "pages/pay.md"))[0], undefined);
  assert.deepEqual((await say("pages/concept/capture.md", "sales tax", "pages/vat.md"))[0], "elsewhere");
  const look = await lookAt(v, "factory"), found = (p: string, w: unknown, to: unknown) => missingLink(look, p, w, to);
  assert.deepEqual(await found("pages/concept/capture.md", "sales tax", "vat"), { kind: "add", words: "sales tax", to: "pages/vat.md" }); // it is said, and changed on its own screen
  for (const [p, w, to] of [["pages/open.md", "sales tax", "vat"], ["pages/linked.md", "sales tax", "vat"], ["pages/open.md", "Who earns what", "pay"], ["pages/open.md", "Open", "nowhere"], ["pages/open.md", 3, "vat"], ["pages/open.md", "sales duty", null], ["raw/x.md", "a", "vat"]] as const) assert.equal(await found(p, w, to), null, `${p} ${w} ${to}`);
  assert.deepEqual(await found("pages/open.md", "sales duty", "[[vat|x]]"), { kind: "add", words: "sales duty", to: "pages/vat.md" });
}));

test("words are found whole, in any language, and signs of a pattern are only signs", () => {
  assert.equal(wordsAt("Az áfa és az áfakulcs.", "áfa"), 3); assert.equal(wordsAt("Az áfakulcs.", "áfa"), -1); assert.equal(wordsAt("a+b (c)", "b (c"), 2); assert.equal(wordsAt("aaa", ".*"), -1); assert.equal(wordsAt("x\ny z", "x\ny"), -1); assert.equal(wordsAt("one", "a".repeat(121)), -1);
  const t = "# H\n\nq `c` [[l]]\n"; assert.equal(proseOf(t).length, t.length);
});

test("a dead link leads to the renamed page, or where a person says, or goes and leaves its words", () => base({
  "index.md": "# Index\n\n- [[a]]: A\n- [[order-archive]]: Old\n- [[Sales Tax]]: tax\n", "pages/a.md": "# A\n\nSee [[order-archive]], [[order-archive#part|the archive]] and `[[order-archive]]`. Also [[Sales Tax]], and [[lost|a map]].\n", "pages/vat.md": VAT, "pages/order-archive.md": "# Old orders\n\nThey lie in the cellar, in boxes, by year.\n",
}, async (v) => {
  git(v, ["mv", "pages/order-archive.md", "pages/mid.md"]); commit(v, "one"); git(v, ["mv", "pages/mid.md", "pages/old-orders.md"]); commit(v, "two");
  assert.equal((await renamedPages(v)).get("order-archive")!.path, "pages/old-orders.md");
  const all = await lintLinks(v), a = all.filter((x) => x.page === "pages/a.md");
  assert.deepEqual(a.map((x) => x.link), [{ kind: "dead", link: "order-archive", to: "pages/old-orders.md" }, { kind: "dead", link: "Sales Tax", to: "pages/vat.md" }, { kind: "dead", link: "lost" }]); assert.match(a[0].text, /and there is no such page: it was renamed to pages\/old-orders\.md on \d{4}-\d\d-\d\d$/);
  assert.deepEqual(all.filter((x) => x.link?.kind === "index").map((x) => x.page), ["pages/old-orders.md", "pages/vat.md"]);
  const p = await plan(v, "pages/a.md", a[0].link!); assert.match(p.text, /See \[\[old-orders\]\], \[\[old-orders\|the archive\]\] and `\[\[order-archive\]\]`\./); assert.equal(p.shown, "Old orders");
  assert.equal((await plan(v, "pages/a.md", a[2].link!)).state, "choose"); assert.match((await plan(v, "pages/a.md", a[2].link!, { to: "vat" })).text, /\[\[vat\|a map\]\]/); assert.match((await plan(v, "pages/a.md", a[2].link!, { remove: true })).text, /and a map\.\n$/); assert.equal((await plan(v, "pages/a.md", a[2].link!, { to: "nope" })).state, "refused");
  assert.match((await plan(v, "pages/a.md", a[0].link!, { remove: true })).text, /See order-archive, the archive and `/);
  assert.equal((await plan(v, "index.md", { kind: "dead", link: "order-archive" }, { remove: true })).text, "# Index\n\n- [[a]]: A\n- [[Sales Tax]]: tax\n");
  const i = await plan(v, "pages/vat.md", { kind: "index" }); assert.equal(i.path, "index.md"); assert.match(i.text, /\n- \[\[vat\]\]: Sales tax\n$/); assert.equal((await plan(v, "pages/a.md", { kind: "index" })).state, "done");
  assert.equal(readFileSync(join(v, "index.md"), "utf8").includes("[[vat]]"), false); // a plan writes nothing
  assert.equal(whereTo("x", [], new Map()), null);
}));
