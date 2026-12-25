// r54 T037 (security review): what a person fed is closed to the other accounts of this machine, also where r53 left it open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBeginning, writeRawContent } from "#workshop/feed-raw-store.ts";
import { WorkshopStore } from "#workshop/store.ts";

const mode = (p: string): string => (statSync(p).mode & 0o777).toString(8);
test("the store, the folder of the Feed and each original are for their owner only, and an older Feed is closed when it is opened", () => {
  const dir = mkdtempSync(join(tmpdir(), "k54-private-")), file = join(dir, "workshop.sqlite"), fed = join(dir, "feed");
  try {
    new WorkshopStore(dir).close(); writeRawContent(dir, "i1", "a thought that is longer than ten");
    assert.deepEqual([mode(file), mode(fed), mode(join(fed, "i1")), mode(join(fed, "i1", "original"))], ["600", "700", "700", "600"]);
    chmodSync(file, 0o644); chmodSync(fed, 0o755); new WorkshopStore(dir).close(); assert.deepEqual([mode(file), mode(fed)], ["600", "700"]);
    assert.equal(String(readBeginning(dir, "i1", 9)), "a thought"); assert.equal(readBeginning(dir, "nothing", 9), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
