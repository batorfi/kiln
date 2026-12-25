// r35 T031, T033, T035, T036 (FR-050 to FR-055, SC-009, SC-012): what the Roadmap gate shows about the features that wait, from real pages, as they are now.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { notePromoted } from "#bench/events.ts";
import { decideRowProposal } from "#director/roadmap/reshape.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { mkMove, PLAIN, walkTo } from "../../durable/tests/walk/support.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { describeBeginning, describeEvidence, renderBrief } from "../src/brief-text.ts";
import { change, mustCandidate, viewsOf } from "../src/candidate-service.ts";
import { knowledgeAt } from "../src/knowledge-service.ts";
import { beganWith, candidatesForPlanner, flagRow, roadmapEvidence, settleCorrection, type RoadmapEvidence } from "../src/roadmap-evidence.ts";
import { makeWorld, MODEL, openResearch, reply, type World } from "./support/research.ts";

const ANA = "human@zsolt", ACT = "zsolt";
type F = Awaited<ReturnType<typeof openFactory>>;
interface Room { w: World; f: F; k: ReturnType<typeof knowledgeAt>; page(name: string, labels: string, body: string, base?: string): void; candidate(id: string, name: string, assumes?: string[]): Promise<void>; proven(id: string, ref: string, says: string, more?: object): Promise<void>; toRow(id: string): Promise<string>; now(feature?: string): Promise<RoadmapEvidence> }
async function room(go: (r: Room) => Promise<void>): Promise<void> {
  const w = makeWorld();
  try {
    const x = await openResearch(w, (i) => reply(i, ["no form"])), f = x.f as F;
    const kn = () => knowledgeAt({ vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") }, hostDir: w.host, configDir: w.config, repoPath: w.repo }, w.storeDir);
    const act = (c: Parameters<F["candidate"]>[0], by: string) => f.candidate(c, by), seen = async (id: string) => (await viewsOf(kn(), [await mustCandidate(w.storeDir, id)]))[0]!.digest;
    try {
      await go({ w, f, get k() { return kn(); }, now: (feature) => roadmapEvidence(kn(), w.storeDir, feature),
        page: (name, labels, body, base = "wiki") => { mkdirSync(join(w.root, base, "pages"), { recursive: true }); writeFileSync(join(w.root, base, "pages", `${name}.md`), `---\n${labels}\n---\n# About ${name}\n\n${body}\n`); },
        candidate: async (id, name, assumes = []) => void (await change(act, { kind: "propose", id, name, sentence: `${name}, for customers.`, assumptions: assumes, from: "person" }, ACT)),
        proven: async (id, ref, says, more = {}) => void (await change(act, { kind: "evidence", id, seen: await seen(id), ref, says, proves: [], ...more } as never, ACT)),
        toRow: async (id) => {
          await change(act, { kind: "to-roadmap", id, seen: await seen(id), serves: [] }, ACT);
          const r = await decideRowProposal(f.commands, w.storeDir, (await mustCandidate(w.storeDir, id)).row!, "accept", ANA); assert.equal(r.status, "applied", JSON.stringify(r));
          return (await mustCandidate(w.storeDir, id)).row!;
        } });
    } finally { await x.close(); }
  } finally { w.remove(); }
}
const [A, B, C] = ["cd-00000000aa", "cd-00000000bb", "cd-00000000cc"];
const MEASURED = 'origins: ["spike-measured"]\nmaturity: exploratory', READ = 'origins: ["research step"]\nmaturity: exploratory';
const words = (e: RoadmapEvidence) => e.features.map((x) => [x.name, x.readiness.word]);

test("each feature with its evidence: ready, thin and unknown, a no, a page that changed, what is unproven, and what a person can begin", () => room(async (r) => {
  r.page("fast", MEASURED, "It takes 1.4 seconds."); r.page("others", READ, "Others stream."); r.page("limits", MEASURED, "It cannot be done.");
  await r.candidate(A, "Fast exports"); await r.proven(A, "factory/fast", "1.4 seconds", { answer: "yes" });
  await r.candidate(B, "Photos in bulk", ["It fits in memory"]); await r.proven(B, "factory/others", "Others stream.");
  await r.candidate(C, "Live sync"); await r.proven(C, "factory/limits", "Not possible.", { answer: "no" });
  const [a, b, c] = [await r.toRow(A), await r.toRow(B), await r.toRow(C)];
  await editRoadmapRow(r.f.commands, r.w.storeDir, "typed", { short: "Typed by hand", deps: [] }, ANA);
  const e = await r.now(b);
  assert.deepEqual(words(e)[0], ["Photos in bulk", "thin"], "the one whose gate it is stands first");
  assert.deepEqual(words(e).sort(), [["Fast exports", "ready"], ["Live sync", "thin"], ["Photos in bulk", "thin"], ["Typed by hand", "unknown"]]);
  const of = (id: string) => e.features.find((x) => x.rowId === id)!;
  assert.deepEqual([of(a).offers, of(a).evidence[0]!.ref, of(a).evidence[0]!.spike, of(b).assumptions], [undefined, "factory/fast", true, [{ text: "It fits in memory", proven: false }]]);
  assert.match(of(b).offers!.research, /^kiln research 'It fits in memory' --store/); assert.match(of(b).offers!.spike, new RegExp(`--for ${B}`)); assert.match(of(c).readiness.because, /a spike answered no/);
  assert.deepEqual([of("typed").from, of("typed").evidence, of("typed").offers!.say], ["A person added the row.", [], "There is no evidence, so its size cannot be told."]);
  const text = describeEvidence(e);
  for (const x of [/About fast {2}\(factory\/fast\) {2}\[spike-measured · exploratory\]/, /The spike's code is not taken over/, /Unproven: It fits in memory/, /Nothing starts by itself/, /You can approve, revise or reject whatever it says/]) assert.match(text, x);
  assert.doesNotMatch(text, /recommend|should approve/i);
  r.page("fast", `${MEASURED}\ncode: ["src/lease.ts@${runGit(r.w.repo, "rev-parse", "HEAD")}"]`, "It takes 1.4 seconds.");
  writeFileSync(join(r.w.repo, "src", "lease.ts"), "export const LEASE_SECONDS = 60;\n"); runGit(r.w.repo, "commit", "-qam", "change");
  assert.deepEqual((await r.now()).features.find((x) => x.rowId === a)!.readiness.word, "thin", "as it is now");
}));

test("a name with a quote in it stays one word of the command that is offered", () => room(async (r) => {
  await editRoadmapRow(r.f.commands, r.w.storeDir, "typed", { short: "It's; rm -rf ~", deps: [] }, ANA);
  assert.match((await r.now()).features[0]!.offers!.research, /^kiln research 'What would "It'\\''s; rm -rf ~" take\?' --store '/);
}));

test("every move is possible at every readiness, what was known is saved with it, and learned counts from the last approval", () => room(async (r) => {
  r.page("fast", MEASURED, "It takes 1.4 seconds."); r.page("others", READ, "Others stream.");
  const promoted = (id: string, page: string) => notePromoted(r.f.commands, { id, origins: ["research step"] } as never, "factory", [`pages/${page}.md`], ANA);
  await promoted("p1", "others");
  await r.candidate(A, "Fast exports"); await r.proven(A, "factory/fast", "1.4 seconds", { answer: "yes" }); await r.candidate(B, "Photos in bulk"); await r.proven(B, "factory/others", "Others stream."); await r.candidate(C, "Live sync");
  const kinds: string[] = [];
  for (const [id, word] of [[A, "ready"], [B, "thin"], [C, "unknown"]] as const) {
    const row = await r.toRow(id), a = await r.f.walks.admit(`k:${row}`, row, PLAIN); assert.notEqual(a.status, "refused", JSON.stringify(a));
    const g = (await walkTo(r.f, row, "gate0" as never)).openGate!, brief = (await r.f.brief(g.gateId))!, e = (brief.evidence as { features: RoadmapEvidence }).features;
    assert.deepEqual([e.features[0]!.rowId, e.features[0]!.readiness.word], [row, word]); kinds.push(brief.options.available.map((x) => x.kind).join());
    assert.match(renderBrief(brief as never), /The planned features, with their evidence\n1\. /);
    if (id === A) assert.deepEqual([e.learned.since, e.learned.pages.map((p) => p.ref)], [null, ["factory/others"]]);
    else { assert.ok(e.learned.since! > 0); assert.deepEqual(e.learned.pages.map((p) => p.ref), id === B ? [] : ["factory/fast"]); }
    assert.deepEqual(await r.f.gates.state(g.gateId), { state: "waiting" }, "nothing settles by being read");
    const m = await r.f.gates.submit(g.gateId, `m:${row}`, await mkMove(r.f, g, { decidedBy: ANA, admit: {} } as never)); assert.equal(m.status, "committed", JSON.stringify(m));
    const kept = (await r.f.inspect(g.gateId)).records; assert.equal(kept.length, 1);
    if (id === B) { await r.f.walks.next(row, g.gateId); await promoted("p2", "fast"); }
  }
  assert.equal(new Set(kinds).size, 1, "the same moves at each");
}));

test("a correction: with a page that is there, shown at the gate until it is settled; it names the page and who marked it", () => room(async (r) => {
  r.page("limits", READ, "Ten calls a minute.", "shop");
  await editRoadmapRow(r.f.commands, r.w.storeDir, "r1", { short: "Fast exports", deps: [] }, ANA);
  const act = (c: Parameters<F["correction"]>[0], by: string) => r.f.correction(c, by), flag = (page: string) => flagRow(r.k, act, { row: "r1", page, because: "The provider allows ten calls." }, ANA);
  await assert.rejects(flag("factory/limits"), /there is no page "factory\/limits".*made a page first/);
  const { id, title } = await flag("workshop/limits"); assert.equal(title, "About limits");
  const [c] = (await r.now()).corrections; assert.deepEqual([c!.id, c!.name, c!.title, c!.by], [id, "Fast exports", "About limits", "zsolt"]);
  assert.match(describeEvidence(await r.now()), /Speaks against a planned feature\n {2}Fast exports: The provider allows ten calls\.[\s\S]*The roadmap has not changed/);
  await settleCorrection(act, id, "The limit was raised.", ANA); assert.deepEqual((await r.now()).corrections, []);
}));

test("the planner is given the open candidates; what rests on a restricted page does not go to a model elsewhere", () => room(async (r) => {
  assert.equal(await candidatesForPlanner(r.k, r.w.storeDir, MODEL), undefined);
  r.page("secret", `${READ}\nrestricted: true`, "Our margin is the-planted-giraffe."); r.page("others", READ, "Others stream.");
  await r.candidate(A, "Fast exports", ["It fits"]); await r.proven(A, "factory/secret", "the-planted-giraffe"); await r.proven(A, "factory/others", "Others stream.");
  await r.candidate(B, "Photos in bulk"); await r.toRow(B);
  const here = (await candidatesForPlanner(r.k, r.w.storeDir, MODEL))!, elsewhere = (await candidatesForPlanner(r.k, r.w.storeDir, "a-model-nobody-knows"))!;
  assert.deepEqual([here.ids, elsewhere.ids, here.leftOut], [[A], [A], 0], "only the open ones");
  assert.match(here.text, /the-planted-giraffe/); assert.doesNotMatch(elsewhere.text, /giraffe/); assert.match(elsewhere.text, /stays on this machine: you are not shown it[\s\S]*Others stream[\s\S]*Assumes \(unproven\): It fits/);
}));

test("a feature that came from a spike begins with its report, and one that did not says nothing", () => room(async (r) => {
  r.page("fast", MEASURED, "It takes 1.4 seconds."); r.page("others", READ, "Others stream.");
  await r.candidate(A, "Fast exports"); await r.proven(A, "factory/fast", "1.4 seconds", { answer: "yes" }); await r.proven(A, "factory/others", "Others stream.");
  await r.candidate(B, "Photos in bulk"); await r.proven(B, "factory/others", "Others stream.");
  const [a, b] = [await r.toRow(A), await r.toRow(B)], began = await beganWith(r.k, r.w.storeDir, a);
  assert.deepEqual(began!.reports.map((x) => x.ref), ["factory/fast"]); assert.match(describeBeginning(began!), /1\.4 seconds[\s\S]*code was not taken over\. This feature is built through its gates/);
  assert.equal(await beganWith(r.k, r.w.storeDir, b), null); assert.equal(await beganWith(r.k, r.w.storeDir, "no-row"), null);
}));
