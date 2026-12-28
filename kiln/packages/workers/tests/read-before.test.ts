// r66 T007: a page that somebody else changed since a keeper read it is not written over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changedSince, isKnown } from "#workers/read-before.ts";

test("read, changed by another, read again: only what a step knows may be written over", async () => {
  const dir = mkdtempSync(join(tmpdir(), "read-")), page = join(dir, "a.md");
  try {
    writeFileSync(page, "1");
    assert.equal(await changedSince("a", page, "a.md"), null, "a file it never read is not known here");
    await isKnown("a", page); assert.equal(await changedSince("a", page, "a.md"), null);
    writeFileSync(page, "2");
    assert.match((await changedSince("a", page, "a.md"))!, /Read it again/); assert.equal(await changedSince("b", page, "a.md"), null);
    await isKnown("a", page); assert.equal(await changedSince("a", page, "a.md"), null);
    for (let i = 0; i < 201; i++) await isKnown(`x${i}`, page);
    writeFileSync(page, "3"); assert.equal(await changedSince("a", page, "a.md"), null, "a step from long ago is forgotten"); assert.ok(await changedSince("x200", page, "a.md"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
