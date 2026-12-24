// r60 T041 (FR-030, FR-032–FR-034, SC-005, R12): a merge, the comparison after it, and what a person does with a difference. A real factory, lane, knowledge base and command line; the model is played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { differenceId, readDifferences, type Difference } from "#durable/concept/differences.ts";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { RowProposalDocData, TurnInput, TurnResult, WorktreeHead } from "#durable/types.ts";
import { BenchStore } from "#bench/store.ts";
import { createLane, type LaneModule } from "#lane/lane-task.ts";
import { EXPLORER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { approveConcept, reviewDraft, type Draft } from "#knowledge/concepts/approve.ts";
import { conceptPage } from "#record/config/concept-paths.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { readConfig } from "#record/config/read.ts";
import { makeRealBench, type RealBench } from "../src/bench-port.ts";
import { explorerModel } from "../src/concept-compare.ts";
import { ANA, doc, draft, VISION } from "../../knowledge/tests/support/concepts.ts";
import { approveAll, drive, PLAIN, walkTo } from "../../durable/tests/walk/support.ts";
import { commitAll, gitIn, put } from "../../scan/tests/support/repo.ts";
import { json, kiln, type Ran } from "./support/kiln.ts";
import { makeWorld, MODEL, reply, type World } from "./support/research.ts";

const PRD = `# PRD\n\n## Goals\n\n- Notes are kept. [[vision]]\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **CAP-1** (Must) A note is kept. → [[capture]]\n\n**In one sentence:** Capture.\n`;
const PURGE = "export const KEEP_DAYS = 10;\nexport const old = (n, today) => today - n.day >= KEEP_DAYS;\n";
const FOUND = JSON.stringify({ differences: [{ idea: "capture#i1", source: 1, quote: "export const KEEP_DAYS = 10;", why: "The concept says 30 days, but the code keeps 10." }] });
interface Live { f: Factory; lane: LaneModule; bench: RealBench; store: BenchStore; close(): Promise<void> }
interface C { w: World; asked: TurnInput[]; reply: { now: string | Error }; live: Live; concept(...args: string[]): Promise<Ran>; put(d: Draft): Promise<void>; merge(feature?: string): Promise<void>; settled(): Promise<Difference[]>; pin(feature?: string): Promise<ConceptPinDocData>; restart(): Promise<void> }
async function until<T>(what: () => Promise<T | undefined | false>, ms = 20_000): Promise<T> { for (const end = Date.now() + ms; Date.now() < end;) { const x = await what(); if (x) return x; await new Promise((r) => setTimeout(r, 40)); } throw new Error("it did not happen"); }
async function withFactory(run: (c: C) => Promise<void>, o: { explorer?: false } = {}): Promise<void> {
  const w = makeWorld(), vault = join(w.root, "wiki"), asked: TurnInput[] = [], now: C["reply"] = { now: FOUND };
  if (o.explorer !== false) writeFileSync(join(w.config, "agents", "explorer.md"), EXPLORER_ROLE_TEMPLATE);
  writeFileSync(join(w.config, "workshop.yaml"), "name: w\nowner: zsolt\nroles: [operator, decider, curator]\nroster:\n  - person: zsolt\n    roles: [Decider]\n  - person: script:r14\n    roles: [Decider]\n");
  const head = async (): Promise<WorktreeHead> => ({ head: gitIn(w.repo, "rev-parse", "HEAD").trim(), base: null });
  const open = async (): Promise<Live> => {
    const lane = createLane(), bench = await makeRealBench({ hostDir: w.host, configDir: w.config, repoPath: w.repo, factoryId: "alpha", vaults: { factory: vault, workshop: join(w.root, "shop") }, config: () => readConfig(w.config) });
    const script = async (i: TurnInput): Promise<TurnResult> => { asked.push(i); if (now.now instanceof Error) throw now.now; return reply(i, [now.now]); };
    const f = await openFactory({ store: w.storeDir, configDir: w.config, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...bench.kinds(s)], concepts: makeConceptsPort(vault), bench: bench.port, factoryId: "alpha", workers: { runTurn: script } as never, rebase: { rebase: async () => ({ status: "clean" }), head } as never });
    await f.serve(); await f.ready;
    f.backbone.register(bench.merged);
    const store = new BenchStore(w.host);
    return { f, lane, bench, store, close: async () => { await f.close(); bench.close(); store.close(); } };
  };
  const snapshot = (n: never, k: string) => withReader(w.storeDir, (r) => r.snapshot(n, k)) as never;
  const c = {
    w, asked, reply: now, live: await open(),
    concept: (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config, "--by", "zsolt"]),
    put: async (d: Draft) => { const set = { vault, writer: { snapshot, record: (key: string, x: never, by: string) => runConceptCommand(c.live.f.commands, key, x, by) } }; await approveConcept(set as never, d, ANA, (await reviewDraft(set as never, d, ANA.by)).digest); },
    merge: async (feature = "one") => {
      await c.live.f.walks.admit(`a-${feature}`, feature, PLAIN);
      await walkTo(c.live.f, feature, "9-pr" as never);
      put(w.repo, { [`src/${feature}.js`]: PURGE }); commitAll(w.repo, feature);
      await drive(c.live.f, feature, approveAll);
    },
    pin: async (feature = "one") => (await snapshot("kiln.concept-pin" as never, feature)) as ConceptPinDocData,
    settled: async () => { await until(async () => (await c.pin()).compared !== undefined); return readDifferences(snapshot); },
    restart: async () => { await c.live.close(); c.live = await open(); },
  } as C;
  try {
    for (const d of [draft("vision", VISION), draft("capture", doc("Capture", "A deleted note can be brought back for 30 days.")), draft("prd", PRD)]) await c.put(d);
    commitAll(w.repo, "configuration"); // so that a feature here is its one file
    await run(c);
  } finally { await c.live.close().catch(() => {}); rmSync(w.root, { recursive: true, force: true }); }
}
// PLAIN walks have no roadmap row, so the concepts behind them are named in the pin by hand
const serving = (c: C, feature = "one") => c.live.f.commands.run(`serve-${feature}`, "test", {}, async (tx) => { const pin = await tx.doc<ConceptPinDocData>("kiln.concept-pin", feature, {}); if (!pin.behind!.includes("capture")) Object.assign(pin, { serves: ["CAP-1"], behind: ["capture"], versions: [...pin.versions!, { id: "capture", version: 1 }] }); return {}; });
async function merged(c: C, feature = "one"): Promise<void> {
  await c.live.f.walks.admit(`a-${feature}`, feature, PLAIN);
  await walkTo(c.live.f, feature, "9-pr" as never);
  await serving(c, feature);
  await c.merge(feature);
}

test("the merge settles first, whatever the model is busy with; the comparison follows, once, by the explorer, and is found again after a restart", () => withFactory(async (c) => {
  await merged(c);
  const [d] = await c.settled();
  assert.deepEqual([d.concepts[0].id, d.places[0].file, d.state], ["capture", "src/one.js", "open"]);
  assert.deepEqual(c.asked.map((i) => [i.role, i.model]), [["explorer", MODEL]]);
  assert.deepEqual([(await c.pin()).merged!.head, (await c.pin()).compared!.commit].map((x) => x === gitIn(c.w.repo, "rev-parse", "HEAD").trim()), [true, true]);
  await c.restart();
  await c.live.bench.compareMerged();
  assert.equal(c.asked.length, 1, "not a second time");
  const r = await c.concept("differences");
  assert.equal(r.code, 0, r.stderr);
  for (const x of [d.id, "A deleted note can be brought back for 30 days.", "capture, version 1", "src/one.js:1", "Inferred", "changed neither"]) assert.ok(r.stdout.includes(x), `${x}\n${r.stdout}`);
  assert.match((await c.concept("differences", d.id)).stdout, /KEEP_DAYS = 10/);
  assert.deepEqual((await c.live.f.needs()).filter((n) => n.section === "worth-knowing").map((n) => n.headline), ["1 place where merged code and the concept differ (inferred): kiln concept differences"]);
  // a later feature that rests on the same concept is told at its Documentation gate, and nowhere else
  await c.live.f.walks.admit("a-next", "next", PLAIN);
  await walkTo(c.live.f, "next", "1-concept" as never);
  await serving(c, "next");
  const told = async (key: string) => { const v = await walkTo(c.live.f, "next", key as never); return ((await c.live.f.brief(v.openGate!.gateId))!.evidence as { conceptContext?: { differences?: { id: string }[] } }).conceptContext?.differences?.map((x) => x.id); };
  assert.equal(await told("3-spec"), undefined);
  assert.deepEqual(await told("8-docs"), [d.id]);
}));

test("feature work goes first: while a step has the model, the comparison waits, and the merge is over", () => withFactory(async (c) => {
  await c.live.lane.api.acquire(999_999, { model: MODEL } as never);
  await merged(c);
  const s = await until(async () => c.live.store.sessions({ kind: "compare" }).find((x) => x.state === "waiting"));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(c.asked.length, 0);
  assert.match((await c.concept("differences")).stdout, /Merged, and not compared:\n  one: it waits until feature work is done/);
  await c.live.lane.api.release(999_999);
  assert.equal((await c.settled()).length, 1);
  assert.equal(c.live.store.session(s.id)!.state, "complete");
}));

test("without the role it is listed as not done, with the reason, and is done when there is one", () => withFactory(async (c) => {
  await merged(c);
  await until(async () => /there is no role "explorer"/.test((await c.concept("differences")).stdout));
  const by = await c.concept("compare", "one");
  assert.equal(by.code, 1);
  assert.match(by.stderr, /it was not compared: there is no role "explorer"/);
  writeFileSync(join(c.w.config, "agents", "explorer.md"), EXPLORER_ROLE_TEMPLATE);
  await c.live.bench.compareMerged();
  assert.equal((await c.settled()).length, 1);
}, { explorer: false }));

test("the explorer's own model is used, never the concept-maker's, and none that runs elsewhere unless a person named it", () => withFactory(async (c) => {
  const [tiers, models] = [join(c.w.config, "tiers.yaml"), join(c.w.config, "models.yaml")], before = readFileSync(tiers, "utf8");
  writeFileSync(models, `${readFileSync(models, "utf8").replace("tier: strongest", "tier: small")}- id: far:cloud\n  provider: local\n  family: far\n  version: "1"\n  tier: strongest\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192 }\n`);
  writeFileSync(tiers, `${before}concept-maker: strongest\n`);
  assert.throws(() => explorerModel(readConfig(c.w.config), "alpha"), /nobody chose a model for the explorer/);
  await merged(c);
  await until(async () => /nobody chose a model for the explorer/.test((await c.concept("differences")).stdout));
  assert.equal(c.asked.length, 0);
  writeFileSync(tiers, `${before}concept-maker: strongest\nexplorer: small\n`);
  assert.equal(explorerModel(readConfig(c.w.config), "alpha"), MODEL);
  await c.live.bench.compareMerged();
  await c.settled();
  assert.deepEqual(c.asked.map((i) => i.model), [MODEL]);
}));

test("a person decides: accept needs a reason, propose puts one row down, revise begins a draft; the concept, the roadmap and the code stay as they are", () => withFactory(async (c) => {
  await merged(c);
  const [d] = await c.settled(), head = gitIn(c.w.repo, "rev-parse", "HEAD"), page = () => readFileSync(join(c.w.root, "wiki", conceptPage("capture", "doc")), "utf8"), was = page();
  for (const [args, why] of [[["resolve"], /say what is to happen/], [["resolve", d.id, "expire"], /revise.*propose.*accept/], [["resolve", d.id, "accept"], /with --reason/], [["resolve", "d-00", "accept", "--reason", "x"], /there is no difference/]] as const) { const r = await c.concept(...args); assert.notEqual(r.code, 0); assert.match(r.stderr, why); }
  const revise = await c.concept("resolve", d.id, "revise");
  assert.equal(revise.code, 0, revise.stderr);
  assert.match(revise.stdout, /30 days[\s\S]*src\/one\.js:1[\s\S]*stays at version 1/);
  const open = c.live.store.openConcept("alpha", "capture")!;
  assert.equal(open.baseVersion, 1);
  assert.match(c.live.store.conceptMessages(open.id)[0].text, new RegExp(`began with difference ${d.id}`));
  assert.match((await c.concept("resolve", d.id, "revise")).stdout, /on record already/);
  assert.match((await c.concept("resolve", d.id, "accept", "--reason", "x")).stderr, /resolved already: revise, by human@zsolt|resolved already: revise/);
  assert.equal(page(), was);
  // the next feature says the same thing in another file: another difference
  await merged(c, "two");
  await until(async () => (await c.pin("two")).compared !== undefined);
  const two = (await c.settled()).find((x) => x.feature === "two")!;
  const propose = await c.concept("resolve", two.id, "propose", "--reason", "Thirty days were promised", "--json");
  assert.equal(propose.code, 0, propose.stderr);
  const row = await withReader(c.w.storeDir, (r) => r.snapshot<RowProposalDocData>("kiln.row-proposal", json(propose).ref));
  assert.deepEqual([row!.op, row!.reason, row!.serves, row!.state], ["add", "Thirty days were promised", ["CAP-1"], "open"]);
  assert.match(readFileSync(join(c.w.root, "wiki", "pages", "concept", "differences", `${two.id}.md`), "utf8"), /status: resolved[\s\S]*## Decision[\s\S]*zsolt[\s\S]*Thirty days were promised/);
  assert.deepEqual([page(), gitIn(c.w.repo, "rev-parse", "HEAD") === head], [was, false]);
  assert.match((await c.concept("differences")).stdout, /No open differences/);
  assert.match((await c.concept("differences", "--all")).stdout, /propose, by/);
}));

test("compared again by hand, it reports nothing twice; a feature that was not merged is said to be so", () => withFactory(async (c) => {
  c.reply.now = JSON.stringify({ differences: [] });
  await merged(c);
  assert.equal((await c.settled()).length, 0);
  c.reply.now = FOUND;
  const first = await c.concept("compare", "one");
  assert.equal(first.code, 0, first.stderr);
  assert.match(first.stdout, /1 new difference: d-/);
  assert.match((await c.concept("compare", "one")).stdout, /nothing new/);
  assert.equal((await c.settled()).length, 1);
  assert.match((await c.concept("compare", "nowhere")).stderr, /was not merged/);
  assert.match((await c.concept("start", "capture")).stdout + (await c.concept("check", "capture")).stdout, /Merged code may say something else/);
}));

test("a resolution that was stopped after its page and before the record is finished by the same command, or replaced by another decision", () => withFactory(async (c) => {
  await merged(c);
  const [d] = await c.settled(), vault = join(c.w.root, "wiki"), { readDifferencePage, withDecision, writeDifferences } = await import("#knowledge/concepts/differences.ts");
  const text = withDecision((await readDifferencePage(vault, d.id))!, { how: "accept", by: "zsolt", day: "2026-01-01", reason: "a stopped one" });
  await writeDifferences(vault, `concept-resolved-${d.id}-stopped`, [{ id: d.id, text }], "stopped");
  assert.match((await c.concept("differences")).stdout, new RegExp(`${d.id}  open`), "the record decides");
  const r = await c.concept("resolve", d.id, "propose", "--reason", "it was promised");
  assert.equal(r.code, 0, r.stderr);
  const page = (await readDifferencePage(vault, d.id))!;
  assert.equal(page.split("## Decision").length, 2);
  assert.ok(page.includes("it was promised") && !page.includes("a stopped one"));
  assert.equal(gitIn(vault, "status", "--porcelain", "--", "pages/concept").trim(), "");
}));
