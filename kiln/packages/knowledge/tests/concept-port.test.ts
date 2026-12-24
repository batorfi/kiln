// r60 T006 (FR-001, FR-010, research.md R2): approved versions as words — each from its own commit, checked against what was approved, cut to the room there is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readConcepts } from "#durable/concept/documents.ts";
import { pagesOf } from "#durable/concept/pin.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { writeVaultFile } from "#knowledge/vault.ts";
import { approve, doc, draft, VISION, withVault, type Place } from "./support/concepts.ts";

const PRD = "# PRD\n\n## Goals\n\n- Inspections go on. [[vision]]\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **CAP-1** (Must) A note is kept without a signal. → [[offline-capture]]\n- **CAP-2** (Should) A photo is kept too. → [[offline-capture]]\n\n**In one sentence:** What it does.\n";
async function filled(p: Place) {
  await approve(p, draft("vision", VISION));
  await approve(p, draft("offline-capture", doc("Offline capture", "Nothing an inspector records is lost.\n\nA note can be written anywhere.")));
  await approve(p, draft("offline-capture", doc("Offline capture", "Nothing an inspector records is ever lost.\n\nA photo counts as a note."), { baseVersion: 1 }));
  await approve(p, draft("prd", PRD));
  const concepts = await readConcepts(p.writer.snapshot);
  return (id: string, version: number) => pagesOf([{ id, version }], concepts)[0];
}

test("an older version is read from its commit, whatever stands on the disk now", () => withVault(async (p) => {
  const page = await filled(p);
  await writeVaultFile(p.vault, "pages/concept/docs/offline-capture.md", "somebody wrote over it");
  const port = makeConceptsPort(p.vault);
  const one = await port.background({ pages: [page("offline-capture", 1)], requirements: [] }, 10_000);
  assert.match(one.text, /^## offline-capture, version 1 \(as it should be\)\n\nNothing an inspector records is lost\./);
  assert.doesNotMatch(one.text, /\^i\d|Sources and origins|ever lost/);
  assert.deepEqual(one.leftOut, []);
  assert.equal(await port.compare(page("offline-capture", 1), page("offline-capture", 2)), "2 ideas changed");
  const [d] = await port.describe([page("offline-capture", 2)]);
  assert.deepEqual([d.title, d.sentence, d.labels, d.view], ["Offline capture", "Offline capture in one line.", "human research · decided", "to-be"]);
}));

test("of a PRD only the requirements that are asked for, word for word", () => withVault(async (p) => {
  const page = await filled(p);
  const port = makeConceptsPort(p.vault);
  const { text } = await port.background({ pages: [page("prd", 1)], requirements: ["CAP-2"] }, 10_000);
  assert.match(text, /- \*\*CAP-2\*\* \(Should\) A photo is kept too/);
  assert.doesNotMatch(text, /CAP-1/);
  assert.equal((await port.background({ pages: [page("prd", 1)], requirements: [] }, 10_000)).text, "");
  assert.deepEqual(await port.requirements(page("prd", 1), ["CAP-1", "NO-1"]), [{ id: "CAP-1", priority: "Must", text: "A note is kept without a signal." }]);
}));

test("with little room a page is given in one sentence or left out, and both are said", () => withVault(async (p) => {
  const page = await filled(p);
  const port = makeConceptsPort(p.vault);
  const pages = [page("offline-capture", 2), page("vision", 1), page("prd", 1)];
  for (const room of [0, 40, 90, 160, 300, 2_000]) {
    const b = await port.background({ pages, requirements: ["CAP-1"] }, room);
    assert.ok(b.text.length <= room, `${b.text.length} characters in ${room}`);
    for (const { id } of pages) assert.ok(b.text.includes(`## ${id}, version`) || b.leftOut.some((l) => l.startsWith(id)), `${id} vanished without a word at ${room}`);
  }
  assert.ok((await port.background({ pages, requirements: ["CAP-1"] }, 300)).leftOut.some((l) => l.endsWith("(shortened)")));
}));

test("a text that is not the approved one is named and never handed on; nothing here throws", () => withVault(async (p) => {
  const page = await filled(p);
  const port = makeConceptsPort(p.vault);
  const bad = [{ ...page("vision", 1), digest: "another" }, { ...page("offline-capture", 1), commit: "0000000" }];
  assert.deepEqual(await port.background({ pages: bad, requirements: [] }, 10_000), { text: "", leftOut: ["vision (its text is not the one that was approved)", "offline-capture (its approved text could not be read)"] });
  assert.match((await port.describe(bad))[0].problem!, /not the one that was approved/);
  assert.match(await makeConceptsPort("/nowhere/at/all").compare(page("vision", 1), page("vision", 1)), /could not be read/);
}));
