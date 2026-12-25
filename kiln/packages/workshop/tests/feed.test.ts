// r53 (data-model.md §1-§4, research.md R2): the Feed's own storage + event substrate — capture, dedup, the
// secret flag, a proposal write/reject, routing, take-back, and the redundant-routing refusal — against a real
// WorkshopStore + feed-events.ts, mirroring store-health.test.ts's own setup/teardown shape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { WorkshopStore, FeedRoutingAlreadyActive, type CaptureItemInput, type FeedDestination } from "#workshop/store.ts";
import { beginRouting, captureItem as capture, clearSecret, finishRouting, putAside, recordSorted, recordSortFailed, setSorting, sortingSetting, unrouteItem, withdrawRouting } from "#workshop/feed-events.ts";
import { checkDraft } from "#workshop/feed-sort.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";

const captureItem = (hostDir: string, store: WorkshopStore, input: CaptureItemInput, now: number) => capture(hostDir, store, { ...input, way: "terminal", by: "human@test" }, now);
const routeItem = (hostDir: string, store: WorkshopStore, item: string, to: FeedDestination, target: string | null, by: string, now: number) => finishRouting(hostDir, store, beginRouting(store, item, to, target, by, now).id);

function withHost<T>(run: (hostDir: string, store: WorkshopStore) => T): T {
  const hostDir = mkdtempSync(join(tmpdir(), "k53-feed-"));
  const store = new WorkshopStore(hostDir);
  try {
    return run(hostDir, store);
  } finally {
    store.close();
    rmSync(hostDir, { recursive: true, force: true });
  }
}

test("capturing an item creates a feed_item row and a feed.captured event", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h1", source: "cli", secretFlagged: false }, 1000);
    assert.equal(item.state, "sorting-soon");
    assert.equal(item.currentVersion, 1);
    const events = readEvents(join(hostDir, EVENTS_LOG_NAME));
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "feed.captured");
    assert.equal(events[0].actor, "human@test", "the one who fed it");
  }));

test("a secret-shaped capture is still captured, but flagged (FR-003)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h2", source: "web", secretFlagged: true }, 1000);
    assert.equal(item.secretFlagged, true);
  }));

test("the same content fed twice is recognized by hash and shown as one item (FR-004)", () =>
  withHost((hostDir, store) => {
    const first = captureItem(hostDir, store, { kind: "text", contentHash: "same-hash", source: "cli", secretFlagged: false }, 1000);
    const second = captureItem(hostDir, store, { kind: "text", contentHash: "same-hash", source: "web", secretFlagged: false }, 2000);
    assert.equal(second.id, first.id);
    assert.equal(store.listItems().length, 1);
    const events = readEvents(join(hostDir, EVENTS_LOG_NAME));
    assert.equal(events.filter((e) => e.type === "feed.captured").length, 2, "both feeds still each commit their own feed.captured event");
  }));

test("a checked proposal moves the item to waiting and commits feed.sorted", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h3", source: "cli", secretFlagged: false }, 1000);
    recordSorted(hostDir, store, item.id, "a gist", { mentions: [] }, [{ destination: "not-now", target: null, wording: "not now" }], "m1", "local", 2000);
    const refreshed = store.getItem(item.id)!;
    assert.equal(refreshed.state, "waiting");
    const proposal = store.getProposal(item.id);
    assert.equal(proposal!.gist, "a gist");
    const events = readEvents(join(hostDir, EVENTS_LOG_NAME));
    assert.ok(events.some((e) => e.type === "feed.sorted"));
  }));

test("a rejected proposal (an invalid destination or target) marks the item could-not-be-sorted, writes no proposal row (FR-012)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h4", source: "cli", secretFlagged: false }, 1000);
    recordSortFailed(hostDir, store, item.id, "place-not-on-list");
    const refreshed = store.getItem(item.id)!;
    assert.equal(refreshed.state, "could-not-be-sorted");
    assert.equal(refreshed.sortFailReason, "place-not-on-list");
    assert.equal(store.getProposal(item.id), null);
  }));

test("routing creates a feed_routing row and commits feed.routed; take-back reverts it to waiting (FR-032)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h5", source: "cli", secretFlagged: false }, 1000);
    const routing = routeItem(hostDir, store, item.id, "roadmap-input", null, "human@test", 2000);
    assert.equal(routing.state, "active");
    const taken = unrouteItem(hostDir, store, routing.id, "human@test", 3000);
    assert.equal(taken!.state, "taken-back");
    const events = readEvents(join(hostDir, EVENTS_LOG_NAME));
    assert.ok(events.some((e) => e.type === "feed.routed"));
    assert.ok(events.some((e) => e.type === "feed.unrouted"));
  }));

test("a second active routing of the same (item, destination) pair is refused (FR-027)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h6", source: "cli", secretFlagged: false }, 1000);
    routeItem(hostDir, store, item.id, "gate-evidence", "gate:f1:gate0:1", "human@test", 2000);
    assert.throws(() => routeItem(hostDir, store, item.id, "gate-evidence", "gate:f1:gate0:1", "human@test", 3000), FeedRoutingAlreadyActive);
  }));

test("withdrawing a routing (its own target disappeared) is a system act, distinct from a take-back (FR-033)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h7", source: "cli", secretFlagged: false }, 1000);
    const routing = routeItem(hostDir, store, item.id, "step-question", "spec", "human@test", 2000);
    const withdrawn = withdrawRouting(hostDir, store, routing.id, 3000);
    assert.equal(withdrawn!.state, "withdrawn");
    const events = readEvents(join(hostDir, EVENTS_LOG_NAME));
    const unrouted = events.filter((e) => e.type === "feed.unrouted");
    assert.equal(unrouted[unrouted.length - 1].actor, "system");
  }));

test("the trail lists every destination a given item was ever routed to (FR-031)", () =>
  withHost((hostDir, store) => {
    const item = captureItem(hostDir, store, { kind: "text", contentHash: "h8", source: "cli", secretFlagged: false }, 1000);
    routeItem(hostDir, store, item.id, "roadmap-input", null, "human@test", 2000);
    routeItem(hostDir, store, item.id, "knowledge-page", "workshop", "human@test", 3000);
    const trail = store.listRoutings(item.id);
    assert.equal(trail.length, 2);
  }));

// ── r54 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const item = (hostDir: string, store: WorkshopStore, hash: string, now: number, more: Partial<CaptureItemInput> = {}) => captureItem(hostDir, store, { kind: "text", contentHash: hash, source: "cli-text", secretFlagged: false, ...more }, now);

test("a database of r53 keeps everything; what was routed to not-now is put aside, and the rest stands as it did", () => {
  const dir = mkdtempSync(join(tmpdir(), "k54-feed-old-"));
  try {
    const db = openGuardedSqlite(join(dir, "workshop.sqlite"));
    db.exec(`CREATE TABLE feed_item (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, content_hash TEXT NOT NULL, source TEXT NOT NULL, captured_at INTEGER NOT NULL, secret_flagged INTEGER NOT NULL, state TEXT NOT NULL, sort_fail_reason TEXT, current_version INTEGER NOT NULL);
      CREATE TABLE feed_proposal (item_id TEXT PRIMARY KEY, gist TEXT NOT NULL, findings TEXT NOT NULL, destinations TEXT NOT NULL, sorted_at INTEGER NOT NULL, model TEXT NOT NULL);
      CREATE TABLE feed_routing (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, item_id TEXT NOT NULL, destination TEXT NOT NULL, target TEXT, routed_by TEXT NOT NULL, routed_at INTEGER NOT NULL, state TEXT NOT NULL, unrouted_at INTEGER);
      INSERT INTO feed_item VALUES (1, 'a', 'text', 'ha', 'cli-text', 10, 0, 'waiting', NULL, 1), (2, 'b', 'text', 'hb', 'cli-text', 20, 1, 'sorting-soon', NULL, 1);
      INSERT INTO feed_proposal VALUES ('a', 'a gist', '{"findings":[]}', '[{"destination":"not-now","target":null,"wording":"w"}]', 11, 'm');
      INSERT INTO feed_routing VALUES (1, 'r1', 'a', 'not-now', NULL, 'human@x', 30, 'active', NULL), (2, 'r2', 'b', 'roadmap-input', NULL, 'human@x', 31, 'active', NULL), (3, 'r3', 'b', 'suggestion', NULL, 'human@x', 32, 'consumed', NULL);`);
    db.close();
    for (const again of [false, true]) { // opened twice: the second time finds nothing to do
      const store = new WorkshopStore(dir);
      assert.equal(store.getItem("a")!.aside, 30, String(again));
      assert.equal(store.getItem("b")!.aside, null);
      assert.equal(store.getItem("b")!.secretFlagged, true);
      assert.equal(store.getProposal("a")!.gist, "a gist");
      assert.deepEqual(store.listRoutings("a"), []);
      assert.deepEqual(store.listRoutings("b").map((x) => [x.id, x.state, x.made]), [["r3", "used", null], ["r2", "active", null]]);
      store.close();
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a choice is saved before it is carried out; two windows make one, and only one event says that it is there", () => withHost((hostDir, store) => {
  const it = item(hostDir, store, "s1", 1000), other = new WorkshopStore(hostDir);
  try {
    const a = beginRouting(store, it.id, "roadmap-input", null, "human@test", 2000, { sender: 1 });
    assert.equal(a.state, "sending");
    assert.throws(() => beginRouting(other, it.id, "roadmap-input", null, "human@test", 2001), FeedRoutingAlreadyActive);
    assert.equal(readEvents(join(hostDir, EVENTS_LOG_NAME)).filter((e) => e.type === "feed.routed").length, 0, "it is not there yet");
    assert.equal(unrouteItem(hostDir, store, a.id, "human@test", 2002), null, "what is on its way cannot be taken back");
    assert.equal(other.takeOver(a.id, 1, 2), true); assert.equal(store.takeOver(a.id, 1, 3), false, "one carries it on");
    finishRouting(hostDir, store, a.id, "made-1", "d1"); finishRouting(hostDir, other, a.id, "made-2");
    assert.deepEqual([store.getRouting(a.id)!.state, store.getRouting(a.id)!.made, store.getRouting(a.id)!.digest], ["active", "made-1", "d1"]);
    assert.equal(readEvents(join(hostDir, EVENTS_LOG_NAME)).filter((e) => e.type === "feed.routed").length, 1);
  } finally { other.close(); }
}));

test("a choice that failed leaves the item free, and one item can be put on two gates", () => withHost((hostDir, store) => {
  const it = item(hostDir, store, "s2", 1000), a = beginRouting(store, it.id, "knowledge-page", null, "human@test", 2000);
  assert.equal(store.failRouting(a.id, "it was refused", 2001), true);
  assert.equal(store.getRouting(a.id)!.detail.why, "it was refused");
  routeItem(hostDir, store, it.id, "knowledge-page", null, "human@test", 2002);
  routeItem(hostDir, store, it.id, "gate-evidence", "gate:f:3-spec:1", "human@test", 2003); routeItem(hostDir, store, it.id, "gate-evidence", "gate:g:3-spec:1", "human@test", 2004);
  assert.throws(() => routeItem(hostDir, store, it.id, "gate-evidence", "gate:g:3-spec:1", "human@test", 2005), FeedRoutingAlreadyActive);
}));

test("not now creates nothing, and a choice made later ends it", () => withHost((hostDir, store) => {
  const it = item(hostDir, store, "s3", 1000);
  assert.equal(putAside(hostDir, store, it.id, "human@test", 1500), true); assert.equal(putAside(hostDir, store, it.id, "human@test", 1501), false);
  assert.deepEqual(store.listRoutings(it.id), []); assert.equal(store.getItem(it.id)!.aside, 1500);
  routeItem(hostDir, store, it.id, "suggestion", null, "human@test", 1600);
  assert.equal(store.getItem(it.id)!.aside, null);
}));

test("whose turn it is: the oldest that waits, never one that is dealt with, that is being sorted, or that may hold a secret for a model elsewhere", () => withHost((hostDir, store) => {
  const secret = item(hostDir, store, "t1", 1, { secretFlagged: true }), a = item(hostDir, store, "t2", 2), b = item(hostDir, store, "t3", 3), c = item(hostDir, store, "t4", 4);
  putAside(hostDir, store, b.id, "human@test", 5);
  assert.equal(store.nextToSort(100, true)!.id, secret.id); assert.equal(store.nextToSort(100, false)!.id, a.id);
  assert.equal(store.claimSorting(a.id, "one", 100), true); assert.equal(store.claimSorting(a.id, "two", 100), false); assert.equal(store.claimSorting(a.id, "one", 101), true);
  assert.equal(store.nextToSort(100, false)!.id, c.id);
  store.releaseSorting(a.id, "two", null, 102); assert.equal(store.getItem(a.id)!.sortingBy, "one", "only by the one that has it");
  store.releaseSorting(a.id, "one", "model-unavailable", 200);
  assert.equal(store.nextToSort(300, false)!.id, c.id, "the model did not answer a moment ago"); assert.equal(store.nextToSort(200 + 16 * 60_000, false)!.id, a.id);
  assert.equal(clearSecret(hostDir, store, secret.id, "human@test", 400), true); assert.equal(store.nextToSort(500, false)!.id, secret.id, "the person looked and said that it holds none");
  recordSorted(hostDir, store, secret.id, "g", { findings: [] }, [], "m", "local", 600); store.askToSort(secret.id);
  assert.equal(store.nextToSort(700, false)!.id, secret.id); assert.equal(store.getProposal(secret.id)!.gist, "g", "the draft there is stays until another is written");
}));

test("sorting is on for a model on this machine until its owner says something else", () => withHost((hostDir, store) => {
  assert.equal(sortingSetting(store), "local");
  assert.equal(setSorting(hostDir, store, "local", "human@test", 1), false);
  assert.equal(setSorting(hostDir, store, "off", "human@test", 2), true);
  assert.deepEqual({ ...store.feedSetting("sorting") }, { value: "off", by: "human@test", at: 2 });
}));

test("no event holds a word of an item, the name of its file or its draft; lines that r53 wrote are still read", () => withHost((hostDir, store) => {
  const it = item(hostDir, store, "PHRASE-hash", 1000, { source: "cli-file:/x/PHRASE.txt", kind: "file", secretFlagged: true, origin: { file: "PHRASE.ts", lines: "1-2" } });
  recordSorted(hostDir, store, it.id, "PHRASE", { findings: ["PHRASE"] }, [{ destination: "candidate", target: null, wording: "PHRASE", name: "PHRASE", sentence: "PHRASE" }], "m", "local", 2000);
  recordSortFailed(hostDir, store, it.id, "internal"); putAside(hostDir, store, it.id, "human@test", 3); clearSecret(hostDir, store, it.id, "human@test", 4); setSorting(hostDir, store, "off", "human@test", 5);
  const r = finishRouting(hostDir, store, beginRouting(store, it.id, "candidate", null, "human@test", 6, { detail: { name: "PHRASE", why: "PHRASE" } }).id); unrouteItem(hostDir, store, r.id, "human@test", 7);
  withdrawRouting(hostDir, store, routeItem(hostDir, store, it.id, "suggestion", null, "human@test", 8).id, 9);
  const log = join(hostDir, EVENTS_LOG_NAME);
  assert.ok(!readFileSync(log, "utf8").includes("PHRASE"));
  const n = readEvents(log).length;
  appendFileSync(log, `${JSON.stringify({ id: "x", time: "2026-12-01T00:00:00Z", type: "feed.sorted", subject: "feed:x", actor: "system", data: { itemId: "x", gist: "an old one", destinations: [] } })}\n`);
  assert.equal((readEvents(log)[n].data as { gist: string }).gist, "an old one");
}));

test("a draft is checked by rules: one place that is not there drops it whole, and a candidate without words keeps it", () => {
  const places = { gates: new Map([["g1", "gate:fast:4-plan:1"]]) }, d = (...destinations: unknown[]) => JSON.stringify({ gist: "What it is", findings: ["ORD-1", "invented"], destinations });
  const check = (answer: string) => checkDraft(answer, "see ORD-1", places), why = (answer: string) => (check(answer) as { why: string }).why;
  assert.deepEqual(check(`Here:\n\`\`\`json\n${d({ destination: "gate-evidence", target: "g1", wording: "w" }, { destination: "candidate", wording: "w", name: "N" })}\n\`\`\``), {
    gist: "What it is", findings: ["ORD-1"], destinations: [{ destination: "gate-evidence", target: "gate:fast:4-plan:1", wording: "w" }, { destination: "candidate", target: null, wording: "w", name: "N", sentence: null }] });
  assert.equal(why("no"), "unreadable-answer"); assert.equal(why("null"), "unreadable-answer"); assert.equal(why(JSON.stringify({ gist: "", destinations: [] })), "unreadable-answer"); assert.equal(why(d(null)), "place-not-on-list");
  assert.equal(why(d({ destination: "deploy", wording: "w" })), "place-not-on-list"); assert.equal(why(d({ destination: "note", wording: "w" }, { destination: "note", wording: "w" })), "place-twice");
  assert.equal(why(d({ destination: "gate-evidence", target: "gate:fast:4-plan:1", wording: "w" })), "no-such-gate"); assert.equal(why(d({ destination: "step-question", target: "toString", wording: "w" })), "no-such-step"); assert.equal(why(d()), "no-place");
  assert.equal(why(JSON.stringify({ gist: "x".repeat(301), destinations: [] })), "too-long"); assert.equal(why(JSON.stringify({ gist: "a\u001b[2Jb", destinations: [] })), "unreadable-answer");
});
