// r60 T020 (FR-002, FR-003, FR-005): from the command line — what a new version would touch, which versions a feature has, and taking a newer one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { mkMove, PLAIN } from "../../durable/tests/walk/support.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

test("check names what a new version touches; a feature keeps its versions until a person adopts, with a reason", async () => {
  const w = makeWorld();
  const o = await openResearch(w, (i) => reply(i, [""]));
  const c = (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
  const begin = async (name: string, text: string) => { writeFileSync(join(w.root, `${name}.md`), text); const r = await c("start", name, "--from", join(w.root, `${name}.md`)); assert.equal(r.code, 0, r.stderr); return c("check", name); };
  const make = async (name: string, text: string) => { const r = await begin(name, text); const d = /--digest ([0-9a-f]+)/.exec(r.stdout); assert.ok(d, r.stdout + r.stderr); const a = await c("approve", name, "--digest", d[1]); assert.equal(a.code, 0, a.stderr); };
  try {
    await make("sync", "# Sync\n\nRecords are sent later.\n\n**In one sentence:** Records are sent later.\n");
    await make("vision", `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one sentence:** Inspections go on.\n`);
    await make("prd", "# Product requirements\n\n## Goals\n\n- Inspections go on, as the [[vision]] says.\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **SYNC** (Must) Sends later. → [[sync]]\n\n**In one sentence:** Sends.\n");
    for (const [id, short] of [["one", "Send later"], ["two", "Say what waits"]]) assert.equal((await editRoadmapRow(o.f.commands, w.storeDir, id, { short, deps: [], serves: ["SYNC-1"] }, "human@zsolt")).status, "applied");
    await o.f.walks.admit("a", "one", PLAIN);
    const gate = (await o.f.walks.next("one")).openGate!;
    assert.equal((await o.f.gates.submit(gate.gateId, "m", await mkMove(o.f, gate, { admit: {}, decidedBy: "human@zsolt" }))).status, "committed");
    await o.f.walks.next("one", gate.gateId);
    const checked = await begin("sync", "# Sync\n\nRecords are sent when a signal returns.\n\n**In one sentence:** Records are sent later.\n");
    assert.match(checked.stdout, /Requirements this touches: SYNC-1\nWaiting rows that will be marked at the next Roadmap gate: Say what waits \(two\)\nFeatures in progress, which keep the version they have: Send later \(one\)/);
    assert.equal((await c("diff", "sync", "--confirm")).code, 0, "a text from a file is compared with the approved one first");
    const digest = /--digest ([0-9a-f]+)/.exec((await c("check", "sync")).stdout)![1];
    assert.equal((await c("approve", "sync", "--digest", digest)).code, 0);

    const shown = await c("pinned", "one");
    assert.match(shown.stdout, /^Background\.[\s\S]*Versions: vision 1, PRD 1, sync 1\n[\s\S]*Newer: sync is at version 2; this feature has 1\.[\s\S]*It is about SYNC-1\.\n[\s\S]*kiln concept adopt one --reason/, shown.stderr);
    assert.deepEqual(json(await c("pinned", "one", "--json")).newer.map((n: { id: string }) => n.id), ["sync"]);
    assert.equal((await c("pinned")).code, 2);
    assert.match((await c("pinned", "nowhere")).stderr, /there is no feature "nowhere"/);
    assert.equal((await c("adopt", "one", "sync")).code, 2, "a reason is needed");
    assert.match((await c("adopt", "one", "sync", "--reason", "it says when")).stdout, /one now has sync at version 2, before 1\.[\s\S]*No settled gate opens again/);
    assert.match((await c("pinned", "one")).stdout, /Versions: vision 1, PRD 1, sync 2\n[\s\S]*Adopted by human@\S+: sync 1 → 2\. it says when/);
    assert.equal((await c("adopt", "one", "--reason", "again")).code, 1);
  } finally { await o.close(); w.remove(); }
});
