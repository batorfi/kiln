// r59 T054–T056 (FR-070–FR-073, SC-009): the roadmap beside the concept, from the command line; and what a planner is given of a set that is too long for it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { showRecord } from "#durable/record/tools.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { cutSet } from "../src/framing-common.ts";
import { describeConcepts, renderBrief } from "../src/brief-text.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

test("coverage counts by hand: with a row, put off, without one; rows show the open question of the concept behind them", async () => {
  const w = makeWorld();
  const o = await openResearch(w, (i) => reply(i, [""]));
  const c = (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
  const make = async (name: string, text: string): Promise<void> => {
    writeFileSync(join(w.root, `${name}.md`), text);
    assert.equal((await c("start", name, "--from", join(w.root, `${name}.md`))).code, 0);
    const checked = await c("check", name);
    const digest = /--digest ([0-9a-f]+)/.exec(checked.stdout);
    assert.ok(digest, checked.stdout + checked.stderr);
    assert.equal((await c("approve", name, "--digest", digest[1])).code, 0);
  };
  try {
    assert.match((await c("coverage")).stdout, /has no concept set[\s\S]*kiln concept decline[\s\S]*Nothing here waits/);
    await make("sync", "# Sync\n\nRecords are sent when a signal returns.\n\n## Open questions\n\n- Who settles two changes to one record?\n\n**In one sentence:** Records are sent later.\n");
    await make("vision", `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one sentence:** Inspections go on.\n`);
    await make("prd", "# Product requirements\n\n## Goals\n\n- Inspections go on, as the [[vision]] says.\n\n## Requirements\n\n- **CAP** (Must) Records without a signal.\n- **CAP** (Must) Keeps photos.\n- **SYNC** (Must) Sends later, as in [[sync]].\n- **SYNC** (Must) Says what was not sent.\n- **PAY** (Must) Bills by site.\n\n**In one sentence:** What it must do.\n");
    for (const [id, short, serves] of [["r1", "Record offline", ["CAP-1", "CAP-2"]], ["r2", "Send later", ["SYNC-1"]], ["r3", "Dark mode", []]] as [string, string, string[]][]) assert.equal((await editRoadmapRow(o.f.commands, w.storeDir, id, { short, deps: [], serves }, "human@zsolt")).status, "applied");
    assert.equal((await c("defer", "PAY-1")).code, 2, "a reason is needed");
    assert.match((await c("defer", "PAY-1", "--reason", "not before spring")).stdout, /PAY-1 is deferred: not before spring/);
    const got = json(await c("coverage", "--json"));
    assert.deepEqual(got.coverage, { covered: [{ id: "CAP-1", rows: ["r1"] }, { id: "CAP-2", rows: ["r1"] }, { id: "SYNC-1", rows: ["r2"] }], deferred: [{ id: "PAY-1", reason: "not before spring" }], uncovered: ["SYNC-2"], rowsServingNone: ["r3"], gone: [] });
    const { stdout } = await c("coverage");
    assert.match(stdout, /Requirements with no row: SYNC-2\n[\s\S]*Rows that serve no requirement: Dark mode \(r3\)[\s\S]*Send later \(r2\)\n {4}sync: approved, 1 open question\n {6}- Who settles two changes to one record\?/);
    assert.match((await c("defer", "PAY-1", "--undo")).stdout, /no longer deferred/);
    assert.equal((await c("defer", "PAY-9", "--reason", "x")).code, 1);
    const events = (await showRecord(w.storeDir)).filter((e) => e.type === "prd.requirement-deferred");
    assert.deepEqual(events.map((e) => e.data), [{ requirementId: "PAY-1", deferred: true, by: "human@zsolt" }, { requirementId: "PAY-1", deferred: false, by: "human@zsolt" }]);
    assert.doesNotMatch(JSON.stringify(events), /spring/, "the record has no text");
  } finally { await o.close(); w.remove(); }
});

test("the planner gets brief, vision and PRD before the rest, each other concept in a paragraph, and is told what did not fit", () => {
  const page = (part: string, title: string, body: string, oneSentence = "") => ({ part, title, body, oneSentence });
  const set = [page("doc", "Sync", "Long text of sync. ^i1", "Sync in a sentence."), page("doc", "Billing", "## How\n\nBilling's idea. ^i2\n\nMore."), page("prd", "PRD", "First. ^i1\n\nSecond."), page("vision", "Vision", "Why."), page("brief", "Brief", "What.")];
  assert.deepEqual(cutSet(set, ["A-1"], 1000), { text: "# Brief\n\nWhat.\n\n# Vision\n\nWhy.\n\n# PRD\n\nFirst.\n\nSecond.\n\n# Sync\n\nSync in a sentence.\n\n# Billing\n\nBilling's idea.", leftOut: [], requirements: ["A-1"] });
  const cut = cutSet(set, [], 16);
  assert.deepEqual([cut.text, cut.leftOut], ["# Brief\n\nWhat.\n\n# Vision\n\nWhy.\n\n# PRD\n\nFirst.", ["the end of PRD", "Sync", "Billing"]]);
});

test("a gate's text says it in words only where there is something to say", () => {
  const brief = (concepts: unknown) => renderBrief({ headline: { gateId: "g", gateKey: "gate0", feature: "f", waitingSince: 0 }, briefRef: "b", stateVersion: "s", evidence: { concepts } } as never);
  assert.doesNotMatch(brief("not yet available"), /The roadmap beside the concept/);
  const e = { required: false, missing: [], offered: true, coverage: null, readiness: [], rows: {} };
  assert.match(brief(e), /The roadmap beside the concept\nThis codebase has no concept set/);
  assert.match(describeConcepts({ ...e, offered: false }), /There is no approved PRD/);
  const id = "7298b1a8-5d53-4535-b30d-a11dcf77e297";
  assert.match(describeConcepts({ ...e, offered: false, coverage: { covered: [{ id: "CAP-1", rows: [id] }], deferred: [], uncovered: [], rowsServingNone: [], gone: [] }, rows: { [id]: "Record offline" } }), /CAP-1 {2}Record offline \(7298b1a8\)/);
});
