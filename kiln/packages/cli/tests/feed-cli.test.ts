// r53 (contracts/feed.md): `kiln feed capture|list|item|route|unroute` — reads/writes the workshop's own
// `WorkshopStore` directly, offline, with no owner needed (the SAME discipline `health-commands.test.ts`
// already holds `kiln health` to) — except `route`'s `gate-evidence`/`knowledge-page` destinations, which
// need a live owner and are covered separately (not here: they need a real factory + model, out of scope
// for a fast, offline CLI test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiln as raw, json } from "./support/kiln.ts";

const kiln = (a: string[]) => raw([...a, "--json"]); // r54: without it the output is made for reading

function world() {
  const hostDir = mkdtempSync(join(tmpdir(), "k53-feed-cli-host-"));
  const configDir = mkdtempSync(join(tmpdir(), "k53-feed-cli-config-"));
  return { hostDir, configDir, cleanup: () => { rmSync(hostDir, { recursive: true, force: true }); rmSync(configDir, { recursive: true, force: true }); } };
}

test("a real kiln feed capture --text round trip is stored untouched and listed", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "a real round trip", "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(captured.kind, "text");
    assert.equal(captured.state, "sorting-soon");

    const listed = json(await kiln(["feed", "list", "--host-dir", w.hostDir]));
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, captured.id);

    const shown = json(await kiln(["feed", "item", "--id", captured.id, "--host-dir", w.hostDir]));
    assert.equal(shown.item.id, captured.id);
    assert.equal(shown.proposal, null);
    assert.deepEqual(shown.trail, []);
  } finally {
    w.cleanup();
  }
});

test("a real kiln feed capture --file round trip detects the file's own kind", async () => {
  const w = world();
  const { writeFileSync } = await import("node:fs");
  const filePath = join(w.hostDir, "note.txt");
  writeFileSync(filePath, "file content");
  try {
    const captured = json(await kiln(["feed", "capture", "--file", filePath, "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(captured.kind, "file");
  } finally {
    w.cleanup();
  }
});

test("the same text fed twice collapses to one item (FR-004)", async () => {
  const w = world();
  try {
    const first = json(await kiln(["feed", "capture", "--text", "dup", "--by", "human@cli", "--host-dir", w.hostDir]));
    const second = json(await kiln(["feed", "capture", "--text", "dup", "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(second.id, first.id);
    const listed = json(await kiln(["feed", "list", "--host-dir", w.hostDir]));
    assert.equal(listed.length, 1);
  } finally {
    w.cleanup();
  }
});

test("a secret-shaped capture is flagged, never blocked (FR-003)", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "API_KEY=sk-abcdefghijklmnopqrstuvwxyz0123456789", "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(captured.secretFlagged, true);
  } finally {
    w.cleanup();
  }
});

test("routing to not-now is a true no-op; routing to roadmap-input appends a labelled pointer, and unroute removes it", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "roadmap worthy idea", "--by", "human@cli", "--host-dir", w.hostDir]));

    const notNow = json(await kiln(["feed", "route", "--id", captured.id, "--destination", "not-now", "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(notNow.routing, null, "r54: it is no place, so nothing stands there"); assert.ok(notNow.item.aside > 0);

    const routed = json(await kiln(["feed", "route", "--id", captured.id, "--destination", "roadmap-input", "--by", "human@cli", "--host-dir", w.hostDir, "--config-dir", w.configDir]));
    assert.equal(routed.routing.destination, "roadmap-input");

    const { readFileSync } = await import("node:fs");
    const brief = readFileSync(join(w.configDir, "roadmap-brief.md"), "utf8");
    assert.ok(brief.includes(captured.id), "the pointer names the fed item");
    assert.ok(brief.includes("from your feed"), "the pointer is labelled");

    const unrouted = json(await kiln(["feed", "unroute", "--routing", routed.routing.id, "--by", "human@cli", "--host-dir", w.hostDir, "--config-dir", w.configDir]));
    assert.equal(unrouted.state, "taken-back");
    const briefAfter = readFileSync(join(w.configDir, "roadmap-brief.md"), "utf8");
    assert.ok(!briefAfter.includes(captured.id), "take-back removes the pointer");
  } finally {
    w.cleanup();
  }
});

test("a second active routing to the same destination is refused (FR-027)", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "one at a time", "--by", "human@cli", "--host-dir", w.hostDir]));
    await kiln(["feed", "route", "--id", captured.id, "--destination", "suggestion", "--by", "human@cli", "--host-dir", w.hostDir]);
    const second = await kiln(["feed", "route", "--id", captured.id, "--destination", "suggestion", "--by", "human@cli", "--host-dir", w.hostDir]);
    assert.equal(second.code, 1);
    assert.equal(json(second).error, "refused");
  } finally {
    w.cleanup();
  }
});

test("a destination outside the closed list is refused by usage, never silently accepted", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "x", "--by", "human@cli", "--host-dir", w.hostDir]));
    const r = await kiln(["feed", "route", "--id", captured.id, "--destination", "feature-candidate", "--by", "human@cli", "--host-dir", w.hostDir]);
    assert.equal(r.code, 2);
  } finally {
    w.cleanup();
  }
});

test("a capture over the size cap is refused, with the cap stated, nothing stored (FR-005)", async () => {
  const w = world();
  const { writeFileSync } = await import("node:fs");
  const bigFile = join(w.hostDir, "big.bin");
  writeFileSync(bigFile, Buffer.alloc(26 * 1024 * 1024));
  try {
    const r = json(await kiln(["feed", "capture", "--file", bigFile, "--by", "human@cli", "--host-dir", w.hostDir]));
    assert.equal(r.error, "refused");
    assert.ok(r.cap > 0, "the cap is named in the refusal");
    const listed = json(await kiln(["feed", "list", "--host-dir", w.hostDir]));
    assert.equal(listed.length, 0, "nothing partially stored");
  } finally {
    w.cleanup();
  }
});

test("without a running factory nothing stands as sent to one (r54, FR-008)", async () => {
  const w = world();
  try {
    const captured = json(await kiln(["feed", "capture", "--text", "needs a live owner", "--by", "human@cli", "--host-dir", w.hostDir]));
    const to = (...a: string[]) => kiln(["feed", "route", "--id", captured.id, "--destination", "gate-evidence", "--target", "gate:f1:gate0:1", "--by", "human@cli", "--host-dir", w.hostDir, ...a]);
    assert.equal((await to("--yes")).code, 2);
    const r = await to("--yes", "--store", join(w.hostDir, "nowhere"));
    assert.equal(r.code, 3); assert.equal(json(r).error, "unreachable");
    assert.deepEqual(json(await kiln(["feed", "item", "--id", captured.id, "--host-dir", w.hostDir])).trail, []);
  } finally {
    w.cleanup();
  }
});

test("what is shown for reading has no character that a terminal obeys, and says what each place does", async () => {
  const w = world();
  try {
    const { id } = json(await kiln(["feed", "capture", "--text", "red \u001b[31mtext\nsecond", "--by", "human@cli", "--host-dir", w.hostDir]));
    const item = await raw(["feed", "item", "--id", id, "--host-dir", w.hostDir, "--config-dir", w.configDir]), list = await raw(["feed", "list", "--unsorted", "--host-dir", w.hostDir, "--config-dir", w.configDir]);
    assert.ok(!(item.stdout + list.stdout).includes("\u001b")); assert.match(item.stdout, /No judge sees it/); assert.match(item.stdout, /no model is set up for the role/); assert.match(list.stdout, /not sorted, text/);
    assert.equal((await raw(["feed", "item", "--id", id, "--by", "human@other", "--host-dir", w.hostDir, "--config-dir", w.configDir])).code, 1, "it is one person's Feed");
    assert.equal((await raw(["feed", "clear", "--id", id, "--host-dir", w.hostDir, "--config-dir", w.configDir])).code, 1);
  } finally {
    w.cleanup();
  }
});
