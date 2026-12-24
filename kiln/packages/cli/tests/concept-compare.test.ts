// r60 T041 (FR-030, FR-032–FR-034, SC-005, R12): a merge, the comparison after it, and what a person does with a difference. A real factory, lane, knowledge base and command line; the model is played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import type { RowProposalDocData } from "#durable/types.ts";
import { EXPLORER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { conceptPage } from "#record/config/concept-paths.ts";
import { readConfig } from "#record/config/read.ts";
import { explorerModel } from "../src/concept-compare.ts";
import { PLAIN, walkTo } from "../../durable/tests/walk/support.ts";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { FOUND, merged, serving, until, withFactory } from "./support/concept.ts";
import { json } from "./support/kiln.ts";
import { MODEL } from "./support/research.ts";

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
