// r59 T024 (contracts/concept.md, FR-008–FR-034, SC-008): from a blank page to an approved concept through the real command line, with a real factory and a scripted model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import type { TurnInput } from "#durable/types.ts";
import { BenchStore } from "#bench/store.ts";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { CONCEPT_MAKER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { json, kiln, MAIN, type Ran } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

type C = (...args: string[]) => Promise<Ran>;
export async function withConcepts(script: (i: TurnInput) => object | string, run: (w: World, c: C, wiki: string) => Promise<void>): Promise<void> {
  const w = makeWorld();
  const o = await openResearch(w, (i) => { const r = script(i); return reply(i, [typeof r === "string" ? r : JSON.stringify(r)]); });
  try { await run(w, (...args) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]), join(w.root, "wiki")); } finally { await o.close(); w.remove(); }
}
const ok = (r: Ran): Ran => { assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
const digestIn = (r: Ran): string => /--digest ([0-9a-f]+)/.exec(r.stdout)![1];

test("blank page, two messages, suggestions, a write-up, checks, approval: one page, found from the index, with every origin", () => withConcepts((i) => {
  assert.equal(i.role, "concept-maker");
  const b = i.brief!;
  if (/Write the opening/.test(b)) return { say: "The opening.", proposals: [{ op: "compose", section: "", paragraphs: [{ text: "An inspector can record a defect without a connection, and the phone keeps it until the office has it.", ideas: ["i1", "i2"] }] }, { op: "add", section: "In one sentence", text: "Nothing an inspector records is lost." }] };
  if (/Write the section "Principles"/.test(b)) return { say: "One paragraph.", proposals: [{ op: "compose", section: "Principles", paragraphs: [{ text: "Recording never waits, because the phone answers for a record until the office has it.", ideas: ["i2", "i3"] }] }] };
  return { say: "That is clear.", question: { text: "Who answers for a record?", why: "It decides what a phone must keep." }, proposals: [{ op: "add", section: "Principles", text: "The phone answers for a record until the office has it.", reason: "one side is always answerable" }, { op: "add", section: "Principles", text: "Inspectors like blue buttons.", reason: "a guess", assumption: true }] };
}, async (w, c, wiki) => {
  const started = json(await c("start", "offline-capture", "--json"));
  assert.equal(readFileSync(started.path, "utf8"), "# Offline capture\n");
  writeFileSync(started.path, "# Offline capture\n\nAn inspector can record a defect without a connection.\n\n## Principles\n\n- Recording never waits.\n");
  const said = ok(await c("say", "offline-capture", "Inspectors work in basements."));
  assert.match(said.stdout, /runs on gemma-test, on this machine/);
  assert.match(said.stdout, /1\. add under "Principles":\n  \+ The phone answers[\s\S]*2\. add[\s\S]*this is an assumption[\s\S]*Who answers for a record\?\n\(It decides/);
  assert.doesNotMatch(readFileSync(started.path, "utf8"), /phone answers/);
  ok(await c("accept", "offline-capture", "1"));
  ok(await c("drop", "offline-capture", "2"));
  assert.match(ok(await c("show", "offline-capture")).stdout, /i3 {2}suggested, accepted by zsolt/);

  const written = ok(await c("write-up", "offline-capture"));
  assert.match(written.stdout, /Writing "Principles"[\s\S]*in place of:\n {2}\| i2 \(from you \(zsolt\)\)[\s\S]*Writing the opening[\s\S]*Your draft is as it was/);
  assert.match(ok(await c("accept", "offline-capture", "--all")).stdout, /In your draft now: 3, 4, 5/);

  const checked = ok(await c("check", "offline-capture"));
  assert.match(checked.stdout, /Nothing stops an approval/);
  const no = await c("approve", "offline-capture");
  assert.equal(no.code, 1);
  assert.match(no.stdout, /This is what you would approve\. Nothing was approved/);
  assert.match(ok(await c("approve", "offline-capture", "--digest", digestIn(checked))).stdout, /Approved: offline-capture, version 1/);
  const page = readFileSync(join(wiki, "pages/concept/docs/offline-capture.md"), "utf8");
  assert.match(page, /\| i4 \| from you \(zsolt\); suggested, accepted by zsolt \| written up by concept-maker, accepted by zsolt \| \|/);
  assert.doesNotMatch(page, /blue buttons|basements/);
  assert.match(readFileSync(join(wiki, "index.md"), "utf8"), /\[\[offline-capture\]\] — Offline capture: Nothing an inspector records is lost\./);
  const events = (await showRecord(w.storeDir)).filter((e) => e.type.startsWith("concept."));
  assert.deepEqual(events.map((e) => [e.type, e.actor]), [["concept.session-opened", "human@zsolt"], ["concept.suggestion-accepted", "human@zsolt"], ["concept.suggestion-accepted", "human@zsolt"], ["concept.approved", "human@zsolt"]]);
  assert.deepEqual((events[3].data as { ideas: object }).ideas, { you: 2, research: 0, suggested: 1, imported: 0 });

  // the next version starts from this one
  const next = json(await c("start", "offline-capture", "--json"));
  assert.equal(next.baseVersion, 1);
  writeFileSync(next.path, readFileSync(next.path, "utf8").replace("without a connection", "with no signal"));
  assert.match(ok(await c("diff", "offline-capture")).stdout, /changed:\n {2}- An inspector can record a defect without[\s\S]*\+ .*with no signal/);
  ok(await c("approve", "offline-capture", "--digest", digestIn(ok(await c("check", "offline-capture")))));
  assert.match(ok(await c("show", "offline-capture", "--version", "1")).stdout, /without a connection/);
  assert.match(ok(await c("list")).stdout, /offline-capture +approved, version 2 +as it should be +human@zsolt/);
  assert.match(ok(await c("map")).stdout, /offline-capture {2}Offline capture[\s\S]*links to: {4}nothing yet/);
}));

test("a conversation in the terminal is stopped and taken up again, and ends with where it stands", () => withConcepts(() => ({ say: "Go on.", question: { text: "For whom?", why: "" }, proposals: [{ op: "add", section: "Why it exists", text: "Paper gets lost." }] }), async (w, c) => {
  ok(await c("start", "vision"));
  const talk = (input: string): Promise<string> => new Promise((done) => {
    const p = spawn(process.execPath, [MAIN, "concept", "talk", "vision", "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config], { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    p.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    p.once("close", () => done(out));
    p.stdin.end(input);
  });
  const first = await talk("We make inspections easier.\n\n/accept 1\n/accept 9\n/end\nnot read\n");
  assert.match(first, /Go on\.[\s\S]*For whom\?[\s\S]*In your draft now: 1[\s\S]*there is no suggestion 9[\s\S]*Settled: 1 ideas in your draft, 1 of the suggestions[\s\S]*Next: have it written up/);
  assert.match(await talk(""), /You were here:\nGo on\.\n\nFor whom\?/);
}));

test("what cannot be done says why: no factory running, a wrong name, no draft, an unseen --all, a part that is missing", async () => {
  await withConcepts(() => ({ say: "x", proposals: [{ op: "add", section: "Who it is for", text: "Inspectors." }] }), async (w, c) => {
    assert.equal((await c("start", "../x")).code, 2);
    assert.equal((await c("nonsense", "x")).code, 2);
    assert.match((await c("show", "vision")).stderr, /no open draft of "vision"/);
    ok(await c("start", "vision"));
    assert.match(ok(await c("start", "vision")).stdout, /already; here it is again/);
    const id = json(await c("start", "vision", "--json")).id;
    await c("say", "vision", "hello", "--json");
    const store = new BenchStore(w.host);
    store.setSetting(`concept-shown:${id}`, "[]"); // as when the command was ended before it could print them
    store.close();
    const all = await c("accept", "vision", "--all");
    assert.deepEqual([all.code, /had not seen these/.test(all.stdout)], [1, true]);
    ok(await c("accept", "vision", "--all"));
    const checked = await c("check", "vision");
    assert.equal(checked.code, 1);
    assert.match(checked.stdout, /needs a section "What it is not"/);
    assert.match((await c("approve", "vision", "--digest", json(await c("check", "vision", "--json")).digest)).stderr, /cannot be approved yet\n {2}✗/);
    assert.match(ok(await c("share", "vision")).stdout, /drafts\/vision\.md/);
    assert.match(ok(await c("list")).stdout, /vision +draft, shared/);
    assert.match(ok(await c("owner", "vision", "--to", "ben")).stdout, /human@ben's now/);
  });
  const w = makeWorld();
  try {
    assert.match((await kiln(["concept", "say", "vision", "x", "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config])).stderr, /is not running/);
    assert.ok(!existsSync(join(w.root, "wiki")));
  } finally { w.remove(); }
});

test("the default role is this repository's own; the brief's parts are the ones r29 checks", () => {
  assert.equal(CONCEPT_MAKER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/concept-maker.md", import.meta.url), "utf8"));
  assert.deepEqual(OUTLINE.brief.required, [...BRIEF_HEADINGS]);
});
