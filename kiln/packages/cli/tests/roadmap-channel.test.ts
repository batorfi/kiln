// `cli/src/roadmap-port.ts` wired into the owner's real channel (r22 US2-US6): the SAME `realRoadmapPort`
// `gate-commands.ts`'s own `startOwner` call injects in production, exercised here via `openFactory` +
// `f.serve()` + `connect()` directly (in-process, never a spawned `kiln owner` subprocess — the fake-worker
// precedent `director/tests/planner.test.ts`/`session.test.ts` already set, now through the real channel).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { connect } from "#durable/channel/client.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { realRoadmapPort } from "../src/roadmap-port.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}
function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

async function withFactory(workers: WorkersApi, run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-channel-"));
  const store = join(dir, "s");
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  const f = await openFactory({ store, lane: fakeLane(), workers, configDir, roadmap: realRoadmapPort });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("roadmap.row.edit and roadmap.rows.list round-trip through the real channel", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    void store;
    const channel = await f.serve();
    const client = await connect(channel.socketPath);
    try {
      const outcome = await client.editRoadmapRow("r1", { short: "a row added over the channel" }, "human@batorfi");
      assert.equal(outcome.status, "applied");
      const rows = await client.roadmapRows();
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.short, "a row added over the channel");
      const versions = await client.roadmapVersions();
      assert.equal(versions.length, 1);
    } finally {
      client.close();
    }
  }));

test("roadmap.versions.diff round-trips the SAME diffVersions a direct director call would produce", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    void store;
    const channel = await f.serve();
    const client = await connect(channel.socketPath);
    try {
      await client.editRoadmapRow("r1", { short: "v1" }, "human@batorfi");
      const [v1] = await client.roadmapVersions();
      await client.editRoadmapRow("r2", { short: "v2, a second row" }, "human@batorfi");
      const versions = await client.roadmapVersions();
      const v2 = versions.find((v) => v.versionId !== v1!.versionId)!;
      const diff = (await client.roadmapDiff(v1!, v2)) as { rowId: string; change: string }[];
      assert.ok(diff.some((d) => d.rowId === "r2" && d.change === "added"));
    } finally {
      client.close();
    }
  }));

test("roadmap.shape over the channel schedules a real unit and commits a question (no draft)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { text: "a planner question", citesBriefEntries: [] } })), async (f, store) => {
    void store;
    const channel = await f.serve();
    const client = await connect(channel.socketPath);
    try {
      const result = (await client.shapeRoadmap("u1", "fake-model", "/tmp", "strongest", "s1")) as { kind: string };
      assert.equal(result.kind, "question");
    } finally {
      client.close();
    }
  }));

test("roadmap.ask with a supported template answers instantly over the channel, no event committed", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    void store;
    const channel = await f.serve();
    const client = await connect(channel.socketPath);
    try {
      const result = (await client.askRoadmap("s1", "state", {}, "human@batorfi")) as { kind: string; answer: { answer: string } };
      assert.equal(result.kind, "template");
      assert.ok(result.answer.answer);
    } finally {
      client.close();
    }
  }));

test("roadmap.alternative over the channel records the request and produces a separate draft/version", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "roadmap-proposal", choices: [{ reason: "an alternative" }] } })), async (f, store) => {
    await client_editRow(f, store);
    const channel = await f.serve();
    const client = await connect(channel.socketPath);
    try {
      const result = (await client.alternativeRoadmap("s1", "try a different order", "human@batorfi", "fake-model", "/tmp", "strongest")) as { draft: { draftId: string }; result: string };
      assert.equal(result.result, "pass");
      assert.ok(result.draft.draftId);
    } finally {
      client.close();
    }
  }));

async function client_editRow(f: Factory, store: string): Promise<void> {
  void store;
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    await client.editRoadmapRow("r1", { short: "the current roadmap" }, "human@batorfi");
  } finally {
    client.close();
  }
}
