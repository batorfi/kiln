// r56 T032 (FR-033 to FR-035): open findings with their kind, page and date; settled once, by somebody who may, without a change to the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { LaneApi } from "#durable/types.ts";
import { commitLintFinding } from "#knowledge/store.ts";
import { put } from "../../knowledge/tests/support/vaults.ts";
import { openFindings, openKnowledge, pageView } from "../src/knowledge-service.ts";
import { makeWikiPort } from "../src/wiki-port.ts";
import { json, kiln } from "./support/kiln.ts";
import { withKnowledge, type Laid } from "./support/knowledge.ts";

const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
const opened = (v: Laid): Promise<Factory> => openFactory({ store: v.store, configDir: v.settings, vaultPath: v.factory, workshopVaultPath: v.workshop, lane: lane(), wiki: makeWikiPort(v.code), workers: { runTurn: async () => ({ kind: "done", result: { label: "done", results: [JSON.stringify({ findings: [{ page: "pages/note-1.md", text: "pages/note-1.md contradicts note-2" }, { text: "a word is odd" }] })] } }) } });
const withF = (run: (f: Factory, v: Laid) => Promise<void>): Promise<void> => withKnowledge(async (v) => { const f = await opened(v); try { await f.ready; await f.serve(); await run(f, v); } finally { await f.close(); } });
const settled = async (v: Laid) => (await withReader(v.store, (r) => collect(readRecord(fromReader(r))))).filter((e) => e.type === "wiki.finding-resolved");

test("one finding of each kind, with its page and date, the same ones as the terminal lists", () => withF(async (f, v) => {
  put(v.factory, { "pages/bad.md": "# Bad\r\n" }); execFileSync("git", ["add", "-A"], { cwd: v.factory }); execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "bad"], { cwd: v.factory });
  const { runLint } = await import("#knowledge/operations.ts"); const r = await runLint(f, v.factory, "ollama:stand-in", "human@ana", { exploratory: 30, validated: 180 }, v.code); assert.ok(!("refused" in r), JSON.stringify(r));
  await commitLintFinding(f.commands, "w-1", "pages/note-1.md", "the workshop's page", "human@ana", { kind: "other", scope: "workshop" }); await commitLintFinding(f.commands, "old-1", "pages/gone.md", "contradicts another page", "human@ana"); // the second as it was written before
  const ctx = openKnowledge({ store: v.store, hostDir: v.host }), all = (await openFindings(ctx))!, terminal = json(await kiln(["wiki", "findings", "--store", v.store])) as unknown as { id: string; status: string }[];
  assert.deepEqual(all.map((x) => x.id).sort(), terminal.filter((x) => x.status === "open").map((x) => x.id).sort()); for (const k of ["contradiction", "drift", "form", "other"]) assert.ok(all.some((x) => x.kind === k), k);
  assert.ok(all.every((x) => typeof x.since === "number" && x.words !== "")); assert.deepEqual(all.map((x) => x.since), all.map((x) => x.since).sort((a, b) => a! - b!));
  assert.deepEqual(all.find((x) => x.text.startsWith("pages/note-1.md contradicts"))!.page, { path: "pages/note-1.md", name: "note-1", title: "Note 1" }); const old = all.find((x) => x.id === "old-1")!; assert.deepEqual([old.kind, old.page, old.gone, old.scope], ["contradiction", null, "pages/gone.md", "factory"]);
  assert.ok(!(await pageView(ctx, "factory", "note-1"))!.findings.some((x) => x.id === "w-1")); // the workshop's finding says nothing of the factory's page of that name
}));

test("settling: only by who may, once, and the page stays as it is", () => withF(async (f, v) => {
  await commitLintFinding(f.commands, "f-1", "pages/note-1.md", "odd", "human@ana", { kind: "form" }); const settle = (id: string, by: string) => kiln(["wiki", "findings", "--store", v.store, "--resolve", id, "--by", by]), page = (): string => execFileSync("git", ["status", "--porcelain"], { cwd: v.factory, encoding: "utf8" }) + execFileSync("git", ["rev-parse", "HEAD"], { cwd: v.factory, encoding: "utf8" }), before = page();
  const no = await settle("f-1", "human@ben"); assert.equal(no.code, 1); assert.match(json(no).detail, /only a Curator writes in this factory.s knowledge: ana/); assert.equal((await settled(v)).length, 0);
  const none = await settle("f-9", "human@ana"); assert.equal(none.code, 1); assert.match(json(none).detail, /there is no finding f-9/); assert.ok(!((await f.wikiFindings()) as unknown as unknown[]).some((x) => (x as { status: string }).status === "resolved")); // an attempt makes none
  assert.equal((await settle("f-1", "human@ana")).code, 0); assert.equal((await settle("f-1", "human@ana")).code, 0); // the same person again changes nothing
  const events = await settled(v); assert.equal(events.length, 1); assert.equal(events[0].actor, "human@ana"); assert.equal(page(), before); assert.deepEqual(await openFindings(openKnowledge({ store: v.store, hostDir: v.host })), []);
}));

test("of two people who settle one finding, the second is told who was first", () => withKnowledge(async (v) => {
  const f = await opened(v);
  try {
    await f.ready; await commitLintFinding(f.commands, "f-1", null, "odd", "human@ana"); const [a, b] = await Promise.all([f.wikiResolveFinding("f-1", "human@ana"), f.wikiResolveFinding("f-1", "human@cy")]) as unknown as { status?: string; detail?: string }[];
    assert.equal([a, b].filter((x) => x.status === "resolved").length, 1); assert.match((a.detail ?? b.detail)!, /^(ana|cy) has settled this finding already$/); assert.equal((await settled(v)).length, 1);
  } finally { await f.close(); }
}, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ana\n    roles: [Curator]\n  - person: human@cy\n    roles: [Curator]\n" }));
