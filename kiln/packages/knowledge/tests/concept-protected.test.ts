// r59 T016 (FR-004, FR-008, research.md R6, R20): no role writes a concept page, and a keeper's work leaves the set as it was approved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { finalizeKeeperWork } from "#knowledge/keeper.ts";
import { restoreConcepts } from "#knowledge/concepts/set.ts";
import { committedVaultFile, filesInCommit } from "#knowledge/vault.ts";
import { TOOLS } from "#workers/tools.ts";
import { approve, doc, draft, withVault } from "./support/concepts.ts";

test("write-file refuses a concept page however its path is written, and writes every other page", () => withVault(async (p) => {
  await approve(p, draft("capture", doc("Capture", "Nothing is lost.")));
  symlinkSync(join(p.vault, "pages"), join(p.vault, "elsewhere"));
  const write = (workspace: string, path: string) => TOOLS["write-file"].run({ path, content: "changed" }, { workspace });
  for (const path of ["pages/concept/docs/capture.md", "./pages//concept/../concept/new.md", "Pages/Concept/vision.md", "pages/product-brief.md", join(p.vault, "pages/concept/concept-map.md"), "elsewhere/concept/docs/capture.md"]) {
    const r = await write(p.vault, path);
    assert.ok(r.isError && /refused/.test(r.content), path);
  }
  assert.equal((await write(p.root, "vault/pages/concept/docs/capture.md")).isError, true, "from a workspace around the vault");
  assert.equal((await write(p.vault, "pages/lease.md")).isError, false);
  mkdirSync(join(p.root, "site/pages/concept"), { recursive: true });
  assert.equal((await write(join(p.root, "site"), "pages/concept/index.md")).isError, false, "a website's own folder of that name");
}));

test("a keeper's commit leaves concept pages out, and puts the set's index lines and map back", () => withVault(async (p) => {
  await approve(p, draft("capture", doc("Capture", "Nothing is lost.")));
  const before = { index: readFileSync(join(p.vault, "index.md"), "utf8"), map: readFileSync(join(p.vault, "pages/concept/concept-map.md"), "utf8") };
  writeFileSync(join(p.vault, "index.md"), "# Index\n\n- [[lease]] — a page\n");
  writeFileSync(join(p.vault, "pages/lease.md"), "# Lease\n");
  writeFileSync(join(p.vault, "pages/concept/docs/capture.md"), "rewritten\n");
  writeFileSync(join(p.vault, "pages/concept/concept-map.md"), "gone\n");
  const commit = (await finalizeKeeperWork(p.vault, "7", ["pages/lease.md", "index.md", "pages/concept/docs/capture.md"], "ingest", () => restoreConcepts(p.vault, p.writer.snapshot)))!;
  assert.deepEqual((await filesInCommit(p.vault, commit)).sort(), ["index.md", "pages/lease.md"]);
  const index = (await committedVaultFile(p.vault, "index.md"))!;
  assert.match(index, /\[\[lease\]\]/);
  for (const line of before.index.split("\n").filter((l) => l.startsWith("- "))) assert.ok(index.includes(line), line);
  assert.equal(readFileSync(join(p.vault, "pages/concept/concept-map.md"), "utf8"), before.map);
  assert.match((await committedVaultFile(p.vault, "pages/concept/docs/capture.md"))!, /Nothing is lost/);
}));
