// `kiln roadmap *` (r22 US1-US6): the thin command line over `realRoadmapPort`'s channel ops and the brief's
// direct file ops — against a REAL in-process owner (`openFactory` + `f.serve()`, same socket path
// `channelSocketPath(store)` a real `kiln owner` subprocess would also listen on).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { realRoadmapPort } from "../src/roadmap-port.ts";
import { roadmapCommand } from "../src/roadmap-commands.ts";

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

function captureLog(): { lines: string[]; restore: () => void } {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => lines.push(args.map(String).join(" "));
  return { lines, restore: () => { console.log = original; } };
}

async function withFactory(workers: WorkersApi, run: (f: Factory, store: string, configDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-cli-"));
  const store = join(dir, "s");
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  const f = await openFactory({ store, lane: fakeLane(), workers, configDir, roadmap: realRoadmapPort });
  try {
    await f.ready;
    await f.serve();
    await run(f, store, configDir);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("kiln roadmap row add, then rows, round-trip through the real CLI command line", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    void f;
    const log = captureLog();
    try {
      const addExit = await roadmapCommand("row", ["add", "r1", "--store", store, "--by", "human@batorfi", "--short", "a new row"]);
      assert.equal(addExit, 0);
      const added = JSON.parse(log.lines.at(-1)!);
      assert.equal(added.status, "applied");

      const rowsExit = await roadmapCommand("rows", ["--store", store]);
      assert.equal(rowsExit, 0);
      const rows = JSON.parse(log.lines.at(-1)!);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].short, "a new row");
    } finally {
      log.restore();
    }
  }));

test("r59 T056 (FR-070): row edit --serves names requirements, and says why one cannot be named", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    const log = captureLog();
    try {
      await runConceptCommand(f.commands, "prd", { kind: "approve", conceptId: "prd", digest: "d".repeat(16), commit: "c0ffee", openQuestions: 0, owner: "human@ana", baseVersion: 0, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, prd: { requirements: ["PAY-1", "PAY-3"].map((id) => ({ id, priority: "Must", conceptId: null })), changed: [] } }, "human@ana");
      const edit = (serves: string) => roadmapCommand("row", ["edit", "r1", "--store", store, "--by", "human@ana", "--serves", serves]);
      assert.equal(await edit("PAY-1, PAY-3"), 0);
      assert.equal(await edit("PAY-2"), 1);
      assert.match(JSON.parse(log.lines.at(-1)!).detail, /PAY-2 is not a requirement/);
      await roadmapCommand("rows", ["--store", store]);
      assert.deepEqual(JSON.parse(log.lines.at(-1)!)[0].serves, ["PAY-1", "PAY-3"]);
    } finally { log.restore(); }
  }));

test("kiln roadmap row pin/unpin and version list/diff", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    void f;
    const log = captureLog();
    try {
      await roadmapCommand("row", ["add", "r1", "--store", store, "--by", "human@batorfi", "--short", "v1"]);
      await roadmapCommand("row", ["pin", "r1", "--store", store, "--by", "human@batorfi"]);
      const rowsExit = await roadmapCommand("rows", ["--store", store]);
      assert.equal(rowsExit, 0);
      assert.equal(JSON.parse(log.lines.at(-1)!)[0].pinned, true);

      const listExit = await roadmapCommand("version", ["list", "--store", store]);
      assert.equal(listExit, 0);
      const versions = JSON.parse(log.lines.at(-1)!);
      assert.equal(versions.length, 2);

      const diffExit = await roadmapCommand("version", ["diff", versions[0].versionId, versions[1].versionId, "--store", store]);
      assert.equal(diffExit, 0);
      assert.ok(Array.isArray(JSON.parse(log.lines.at(-1)!)));
    } finally {
      log.restore();
    }
  }));

test("kiln roadmap brief show/edit are pure config-dir file ops — no store/channel needed at all", async () => {
  const dir = mkdtempSync(join(tmpdir(), "r22-cli-brief-"));
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  const log = captureLog();
  const originalIn: NodeJS.ReadableStream = process.stdin;
  try {
    const showBefore = await roadmapCommand("brief", ["show", "--config-dir", configDir]);
    assert.equal(showBefore, 0);
    assert.deepEqual(JSON.parse(log.lines.at(-1)!).goals, []);

    writeFileSync(join(dir, "brief-input.yaml"), "goals:\n  - ship r22\n");
    const { Readable } = await import("node:stream");
    Object.defineProperty(process, "stdin", { value: Readable.from(["goals:\n  - ship r22\n"]), configurable: true });
    const editExit = await roadmapCommand("brief", ["edit", "--config-dir", configDir]);
    assert.equal(editExit, 0);
    assert.deepEqual(JSON.parse(log.lines.at(-1)!), { ok: true });

    const showAfter = await roadmapCommand("brief", ["show", "--config-dir", configDir]);
    assert.equal(showAfter, 0);
    assert.deepEqual(JSON.parse(log.lines.at(-1)!).goals, ["ship r22"]);
  } finally {
    Object.defineProperty(process, "stdin", { value: originalIn, configurable: true });
    log.restore();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("kiln roadmap proposal accept produces a version as a follow-up (research.md R3)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (f, store) => {
    await roadmapCommand("row", ["add", "r1", "--store", store, "--by", "human@batorfi", "--short", "the engineer's row"]);
    const { connect } = await import("#durable/channel/client.ts");
    const { channelSocketPath } = await import("#durable/channel/path.ts");
    const { canonicalJson, sha256Hex } = await import("#durable/canonical.ts");
    const { writeProposedContent } = await import("#director/store.ts");
    const { commitDraftCreated } = await import("#director/store.ts");
    const { newDraft } = await import("#contracts/director/draft.ts");

    // Never reads `kiln.draft-target` back through a fresh reader (that would need `#durable/library/open.ts`,
    // off limits outside `durable/` itself) — `row add` above wrote exactly `canonicalJson({ short, deps: [],
    // pinned: false, origin: "person" })` (director/src/roadmap/rows.ts's own editRoadmapRow), reconstructed here.
    const beforeContent = canonicalJson({ short: "the engineer's row", deps: [], pinned: false, origin: "person" });
    const { ref: proposedRef, digest: proposedDigest } = await writeProposedContent(f.commands, "proposed tweak");
    const draft = newDraft({ kind: "roadmap-proposal", unit: "9", tier: "strongest", choices: [{ reason: "x" }], proposals: [{ proposalId: "pending", targetRef: "roadmap-row:r1", originalDigest: sha256Hex(beforeContent), proposedRef, proposedDigest, reason: "tidy", decision: "pending" }] });
    draft.proposals[0]!.proposalId = `${draft.draftId}:0`;
    await commitDraftCreated(f.commands, draft);

    const log = captureLog();
    try {
      const versionsBefore = JSON.parse((await (async () => { const c = await connect(channelSocketPath(store)); try { return JSON.stringify(await c.roadmapVersions()); } finally { c.close(); } })()));
      const exit = await roadmapCommand("proposal", ["accept", draft.proposals[0]!.proposalId, "--store", store, "--draft", draft.draftId, "--key", "k1", "--by", "human@batorfi"]);
      assert.equal(exit, 0);
      const outcome = JSON.parse(log.lines.at(-1)!);
      assert.equal(outcome.status, "applied");
      const c2 = await connect(channelSocketPath(store));
      const versionsAfter = await c2.roadmapVersions();
      c2.close();
      assert.equal(versionsAfter.length, versionsBefore.length + 1);
    } finally {
      log.restore();
    }
  }));

// r60 T020 (FR-006)
test("kiln roadmap shape gives proposals where a planner answers in words; a person accepts or declines each", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ rows: [{ op: "add", title: "Photos", reason: "asked for", serves: [] }, { op: "add", title: "Billing", reason: "asked for", serves: [] }] })] } })), async (_f, store) => {
    const log = captureLog();
    const last = () => JSON.parse(log.lines.at(-1)!);
    try {
      assert.equal(await roadmapCommand("shape", ["--store", store, "--key", "k", "--model", "m", "--workspace", "/tmp", "--tier", "strongest", "--session", "s"]), 0);
      assert.equal(last().kind, "proposals");
      assert.equal(await roadmapCommand("proposals", ["--store", store]), 0);
      const [a, b] = last() as { id: string }[];
      assert.equal(await roadmapCommand("proposal", ["accept", a.id, "--store", store, "--by", "human@ana"]), 0);
      assert.equal(await roadmapCommand("proposal", ["decline", b.id, "--store", store, "--by", "human@ana"]), 0);
      assert.equal(await roadmapCommand("proposal", ["accept", b.id, "--store", store, "--by", "human@ana"]), 1);
      await roadmapCommand("proposals", ["--store", store]);
      assert.deepEqual(last(), []);
      await roadmapCommand("proposals", ["--store", store, "--all"]);
      assert.deepEqual(last().map((p: { short: string; state: string }) => [p.short, p.state]).sort(), [["Billing", "declined"], ["Photos", "accepted"]]);
      await roadmapCommand("rows", ["--store", store]);
      assert.deepEqual(last().map((r: { short: string }) => r.short), ["Photos"]);
    } finally { log.restore(); }
  }));

test("the terminal moves a feature by one place, drops it with a reason and puts it back, and says when that cannot be", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [] } })), async (_f, store) => {
    const log = captureLog(), run = async (...a: string[]): Promise<[number, any]> => { const code = await roadmapCommand("row", [...a, "--store", store, "--by", "human@anna"]); return [code, JSON.parse(log.lines.at(-1)!)]; }, order = async (): Promise<string[]> => { await roadmapCommand("version", ["list", "--store", store]); const all = JSON.parse(log.lines.at(-1)!); return all.sort((a: any, b: any) => b.at - a.at)[0].ordering; };
    try {
      await run("add", "r1", "--short", "Refunds"); await run("add", "r2", "--short", "Part refunds", "--deps", "r1"); await run("add", "r3", "--short", "Statement"); assert.equal((await run("move", "r3", "up"))[0], 0); assert.deepEqual(await order(), ["r1", "r3", "r2"]);
      const [no, said] = await run("move", "r1", "up"); assert.equal(no, 1); assert.match(said.detail, /first one already/); assert.equal(await roadmapCommand("row", ["move", "r1", "--store", store, "--by", "human@anna"]), 2);
      const [ok, dropped] = await run("drop", "r1", "--because", "By hand for now"); assert.equal(ok, 0); assert.deepEqual(dropped.result.others, ["r2"]); assert.deepEqual(await order(), ["r3", "r2"]); await roadmapCommand("rows", ["--store", store]); assert.equal(JSON.parse(log.lines.at(-1)!).length, 2);
      assert.equal((await run("put-back", "r1"))[0], 0); assert.deepEqual(await order(), ["r1", "r3", "r2"]); assert.equal((await run("put-back", "r1"))[0], 1);
    } finally { log.restore(); }
  }));
