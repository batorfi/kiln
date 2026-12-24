// r59 T026 (SC-013, R6, R20): a question to the knowledge base finds an approved concept from its words and cites its page — before and after a keeper updates the knowledge base, even one that
// drops its line and names the page as its own. (That it cannot write the page at all: knowledge/tests/concept-protected.test.ts.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { realWikiPort } from "../src/wiki-port.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

test("an approved concept is found and cited, before and after a keeper's update", async () => {
  const w = makeWorld();
  appendFileSync(join(w.config, "workshop.yaml"), "roster:\n  - person: zsolt\n    roles: [Curator]\n");
  const wiki = join(w.root, "wiki");
  const page = join(wiki, "pages/concept/docs/offline-capture.md");
  const o = await openResearch(w, (i) => {
    // a reader that knows only what KILN put in front of it
    if (i.sources) return reply(i, [JSON.stringify({ operation: "query", answer: /Nothing an inspector[^\n]*/.exec(i.brief ?? "")?.[0] ?? "", citedPages: i.brief?.includes("factory:concept/docs/offline-capture") ? ["factory:concept/docs/offline-capture"] : [] })]);
    writeFileSync(join(wiki, "index.md"), "# Index\n\n- [[leases]]\n");
    writeFileSync(join(wiki, "pages/leases.md"), "# Leases\n\nThirty seconds.\n");
    return reply(i, [JSON.stringify({ operation: "ingest", pagesWritten: ["pages/leases.md", "pages/concept/docs/offline-capture.md"], summary: "leases" })]);
  }, undefined, realWikiPort);
  const flags = ["--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config];
  try {
    const { path } = json(await kiln(["concept", "start", "offline-capture", ...flags, "--json"]));
    writeFileSync(path, "# Offline capture\n\nNothing an inspector records is lost.\n\n**In one sentence:** Records are safe on the phone until the office has them.\n");
    const { digest } = json(await kiln(["concept", "check", "offline-capture", ...flags, "--json"]));
    const approved = await kiln(["concept", "approve", "offline-capture", "--digest", digest, ...flags]);
    assert.equal(approved.code, 0, approved.stdout + approved.stderr);
    const ask = async (): Promise<Record<string, unknown>> => json(await kiln(["wiki", "query", "What happens to a record that an inspector has made?", ...flags, "--json"]));
    const before = await ask();
    assert.deepEqual(before.citedPages, ["factory:concept/docs/offline-capture"], JSON.stringify(before));
    const text = readFileSync(page, "utf8");
    const update = (await o.f.wikiIngest("leases", "Leases last thirty seconds.", undefined, "zsolt")) as Record<string, unknown>;
    assert.equal(update.refused, undefined, JSON.stringify(update));
    assert.match(readFileSync(join(wiki, "index.md"), "utf8"), /\[\[leases\]\][\s\S]*\[\[offline-capture\]\]/);
    assert.equal(readFileSync(page, "utf8"), text);
    const after = await ask();
    assert.deepEqual([after.citedPages, after.answer], [before.citedPages, before.answer]);
  } finally {
    await o.close();
    w.remove();
  }
});
