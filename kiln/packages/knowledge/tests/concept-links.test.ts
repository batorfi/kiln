// r59 T063 (FR-025–FR-028, SC-015, research.md R21): moving through the concept space by links alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findMentions, indexLines, linkedFrom, readLinks, renderMap, withIndexLines, type SetPage } from "#knowledge/concepts/links.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { listVaultFiles } from "#knowledge/vault.ts";
import { approve, doc, draft, VISION, withVault } from "./support/concepts.ts";

const page = (conceptId: string, body: string, over: Partial<SetPage> = {}): SetPage => ({ conceptId, part: "doc", path: `pages/concept/docs/${conceptId}.md`, status: "approved", version: 1, owner: "human@ana", title: conceptId, body, oneSentence: `${conceptId}.`, ...over });

test("links to pages, to single ideas, with other words or a folder; not those in code, nor the one to the map", () => {
  assert.deepEqual(readLinks("See [[a]], [[b#^i12]], [[c|the third]], [[concept/docs/d.md]] and [[a]] again. `[[no]]` [[concept-map]]\n```\n[[no]]\n```\n[[e#Heading]]"),
    [{ name: "a", idea: null }, { name: "b", idea: "i12" }, { name: "c", idea: null }, { name: "d", idea: null }, { name: "e", idea: null }]);
});

test("the map shows each link from both sides, the same for the same set in any order", () => {
  const set = [page("beta", "It depends on [[alpha]]."), page("alpha", "It serves the [[vision]]."), page("vision", "Why.", { part: "vision", path: "pages/concept/vision.md" })];
  const map = renderMap(set);
  assert.equal(renderMap([...set].reverse()), map);
  assert.ok(map.indexOf("## vision") < map.indexOf("## alpha"));
  assert.match(map, /\[\[alpha\]\] · Approved, version 1\. alpha\.\n\n- Links to: \[\[vision\]\]\n- Linked from: \[\[beta\]\]/);
  assert.deepEqual(linkedFrom(set, "alpha"), ["beta"]);
});

test("a concept named without a link is found by its name or its title; ordinary words are not", () => {
  const others = [page("site-access", "", { title: "Who may enter" }), page("map", "", { part: "map", title: "System map" }), page("reports", "")];
  assert.deepEqual(findMentions("Site access decides it, and who may enter. The map is a map. See [[reports]] and reports.", others), ["site-access"]);
});

test("the index keeps every line that is not the set's, wherever a keeper put them", () => {
  const lines = indexLines([page("alpha", "x")]);
  const index = "# Index\n\n- [[lease]] — a page\n- [[alpha]] — changed by the keeper\n";
  const once = withIndexLines(index, lines);
  assert.match(once, /^# Index\n\n- \[\[lease\]\] — a page\n\n## Concepts\n\n- \[\[concept-map\]\].*\n- \[\[alpha\]\] — alpha: alpha\. \(pages\/concept\/docs\/alpha\.md\)\n$/);
  assert.equal(withIndexLines(once, lines), once);
  assert.equal(withIndexLines(`${once}\n## Later\n\n- [[z]] — z\n`, lines), `${once}\n## Later\n\n- [[z]] — z\n`);
});

test("five approved pages: every one is reached from the index and from every other, no link is broken, and older pages are not touched", () => withVault(async (p) => {
  await approve(p, draft("vision", VISION));
  const before = readFileSync(join(p.vault, "pages/concept/vision.md"), "utf8");
  const texts = { access: "It serves the [[vision]].", capture: "It depends on [[access]] and serves the [[vision#^i3]].", reports: "It takes its defects from [[capture]].", billing: "It charges for [[reports]]." };
  for (const [id, text] of Object.entries(texts)) await approve(p, draft(id, doc(id, text)));
  assert.equal(readFileSync(join(p.vault, "pages/concept/vision.md"), "utf8"), before);
  const files = Object.fromEntries((await listVaultFiles(p.vault)).pages.map((f) => [f.split("/").at(-1)!.slice(0, -3), readFileSync(join(p.vault, "pages", f), "utf8")]));
  const names = (text: string): string[] => [...text.matchAll(/\[\[([^\]#|]+)/g)].map((m) => m[1]);
  const reach = (text: string): Set<string> => { const seen = new Set<string>(); const next = names(text); while (next.length) { const n = next.pop()!; assert.ok(files[n] !== undefined, `[[${n}]] is broken`); if (!seen.has(n)) { seen.add(n); next.push(...names(files[n])); } } return seen; };
  const all = [...Object.keys(texts), "vision", "concept-map"].sort();
  for (const from of [readFileSync(join(p.vault, "index.md"), "utf8"), ...Object.values(files)]) assert.deepEqual([...reach(from)].sort(), all);
  const map = files["concept-map"];
  assert.match(map, /\[\[vision\]\] · [\s\S]*?- Linked from: \[\[access\]\], \[\[capture\]\]/);
  // a new title changes no link
  await approve(p, draft("access", doc("Who may enter", "It serves the [[vision]]."), { baseVersion: 1 }));
  assert.deepEqual(linkedFrom(await loadSet(p.vault, p.writer.snapshot), "access"), ["capture"]);
}));
