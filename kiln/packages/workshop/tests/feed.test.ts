// r53 (data-model.md §1-§4, research.md R2): the Feed's own storage + event substrate — capture, dedup, the
// secret flag, a proposal write/reject, routing, take-back, and the redundant-routing refusal — against a real
// WorkshopStore + feed-events.ts, mirroring store-health.test.ts's own setup/teardown shape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore, FeedRoutingAlreadyActive } from "#workshop/store.ts";
import { captureItem, recordSorted, recordSortFailed, routeItem, unrouteItem, withdrawRouting } from "#workshop/feed-events.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";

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
    assert.equal(events[0].actor, "system");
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
    recordSorted(hostDir, store, item.id, "a gist", { mentions: [] }, [{ destination: "not-now", target: null, wording: "not now" }], "m1", 2000);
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
    recordSortFailed(hostDir, store, item.id, "proposed destination outside the closed list");
    const refreshed = store.getItem(item.id)!;
    assert.equal(refreshed.state, "could-not-be-sorted");
    assert.equal(refreshed.sortFailReason, "proposed destination outside the closed list");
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
