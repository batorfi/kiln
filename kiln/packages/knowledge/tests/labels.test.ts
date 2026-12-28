// r34 T046, T048, T050 (FR-060–064, research.md R11): what each route's pages say of themselves, who may change it, and when a page is due a fresh look.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { LaneApi, WikiFindingDocData } from "#durable/types.ts";
import { makeDigestConsumer, makeLearningConsumer } from "#knowledge/digest-consumer.ts";
import { flagsIn } from "#knowledge/flags.ts";
import { committedLabels, labelled, pagePaths, routeLabels, stampPages } from "#knowledge/labels.ts";
import { checkReviewAges, lintMechanical } from "#knowledge/lint.ts";
import { listFindings, resolveFinding, runIngest, runLint, setMaturity } from "#knowledge/operations.ts";
import { commitUnitWork, ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { describePageLabels, readPageLabels, writePageLabels } from "#record/config/page-labels.ts";

const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
interface Bed { f: Factory; vault: string; store: string; dir: string; keeper: { write: Record<string, string>; answer: Record<string, unknown> } }
/** `keeper.write`: what the stand-in model writes; `keeper.answer`: what it then says it did. */
async function withBed(run: (b: Bed) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k34-labels-"));
  const [vault, store] = [join(dir, "vault"), join(dir, "s")];
  const keeper: Bed["keeper"] = { write: {}, answer: {} };
  await ensureVault(vault);
  const f = await openFactory({ store, lane: lane(), workers: { runTurn: async () => {
    for (const [p, text] of Object.entries(keeper.write)) await writeVaultFile(vault, p, text);
    return { kind: "done", result: { label: "done", results: [JSON.stringify(keeper.answer)] } };
  } } });
  try {
    await f.ready;
    await run({ f, vault, store, dir, keeper });
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
const git = (cwd: string, env: Record<string, string>, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...env } });
const shown = async (b: Bed, page: string): Promise<string> => describePageLabels(await committedLabels(b.vault, page));
const ingest = (b: Bed, slug: string, route: Parameters<typeof routeLabels>[0], pages: string[] = Object.keys(b.keeper.write)) => {
  b.keeper.answer = { operation: "ingest", pagesWritten: pages, summary: "s" };
  return runIngest(b.f, b.vault, b.store, "m", slug, `# ${slug}\n`, undefined, "human@test", { labels: routeLabels(route) });
};
const LIE = '---\norigins: ["human research"]\nmaturity: decided\n---\n# P\n';

test("an ingest: KILN's labels replace the model's own claim, also for a name without its folder; the index gets a line for the page it does not name, and is committed", () => withBed(async (b) => {
  b.keeper.write = { "pages/p.md": LIE, "pages/q.md": "# Q\n", "index.md": "# Index\n- [p](pages/p.md)\n" };
  const r = await ingest(b, "s1", "ingest", ["p", "[[q]]", "index.md", "pages/none.md", "../out.md"]);
  assert.deepEqual("pagesWritten" in r && r.pagesWritten, ["pages/p.md", "pages/q.md", "index.md"]);
  assert.equal(await shown(b, "p"), "external · exploratory");
  assert.equal(await shown(b, "pages/q.md"), "external · exploratory");
  assert.equal(await readVaultFile(b.vault, "index.md"), "# Index\n- [p](pages/p.md)\n- [[q]]: Q\n");
  assert.equal(git(b.vault, {}, "status", "--porcelain"), "");
  assert.deepEqual(await lintMechanical(b.vault), []);
}));

test("an update: origins combine and the lower maturity wins; an older page without labels becomes exploratory", () => withBed(async (b) => {
  await writeVaultFile(b.vault, "pages/old.md", "# Old\n");
  await commitUnitWork(b.vault, "u0", ["pages/old.md"], "old");
  assert.equal(await shown(b, "old"), "not labelled");
  b.keeper.write = { "pages/p.md": "# P\n", "pages/old.md": "# Old, more\n" };
  await ingest(b, "s1", "approved");
  assert.equal(await shown(b, "p"), "factory-produced · decided");
  assert.equal(await shown(b, "old"), "factory-produced · exploratory");
  b.keeper.write = { "pages/p.md": LIE };
  await ingest(b, "s2", "ingest");
  assert.equal(await shown(b, "p"), "external, factory-produced · exploratory");
}));

test("a page made after an approval is decided, and a learning is exploratory", () => withBed(async (b) => {
  const event = (type: string, subject: string, id: string, data: object) => ({ id, type, subject, seq: 1, time: new Date().toISOString(), actor: "factory", data }) as never;
  const digest = makeDigestConsumer(b.f, b.store, b.vault, () => "m", b.vault);
  b.keeper.write = { "pages/feat-overview.md": "# D\n" }; b.keeper.answer = { pagesWritten: ["pages/feat-overview.md"], summary: "s" };
  await digest.deliver([event("gate.settled", "gate:feat:6-review:1", "e1", { move: "approve", decidedBy: "human@test" })], {} as never);
  assert.equal(await shown(b, "feat-overview"), "factory-produced · decided");
  b.keeper.write = { "pages/l.md": LIE };
  b.keeper.answer = { pagesWritten: ["l"], summary: "s" };
  await makeLearningConsumer(b.f, b.store, b.vault, () => "m").deliver([event("unit.failed", "unit:feat:1", "e9", {})], {} as never);
  assert.equal(await shown(b, "l"), "factory-produced · exploratory");
}));

test("pages KILN writes whole; a claim that was never committed is not shown; a link out of the vault is not labelled", () => withBed(async (b) => {
  assert.equal(describePageLabels(readPageLabels(labelled("---\norigin: person\n---\n\n# Brief\n", "person"))), "human research · decided");
  assert.match(labelled("---\norigin: person\n---\n\n# Brief\n", "person"), /^---\norigin: person\norigins: \["human research"\]\nmaturity: decided\n---\n\n# Brief\n$/);
  await writeVaultFile(b.vault, "pages/x.md", "# X\n");
  await commitUnitWork(b.vault, "u0", ["pages/x.md"], "x");
  await writeVaultFile(b.vault, "pages/x.md", LIE);
  assert.equal(await shown(b, "x"), "not labelled");
  const outside = join(b.dir, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "o.md"), "# O\n");
  symlinkSync(outside, join(b.vault, "pages", "link"));
  symlinkSync(join(outside, "o.md"), join(b.vault, "pages", "o.md"));
  assert.deepEqual(await stampPages(b.vault, ["pages/link/o.md", "pages/o.md", "pages/../../outside/o.md"], { labels: routeLabels("ingest") }), []);
  assert.deepEqual(await pagePaths(b.vault, ["o", "link/o", "AGENTS.md"]), []);
  assert.equal(readFileSync(join(outside, "o.md"), "utf8"), "# O\n");
}));

test("maturity is a person's: validated names what was checked, decided cannot be set, and the change is one commit and one event", () => withBed(async (b) => {
  b.keeper.write = { "pages/p.md": "# P\n" };
  await ingest(b, "s1", "ingest");
  const say = (to: string, against?: string, page = "p") => setMaturity(b.f, b.vault, page, to, against, "ann");
  for (const [args, why] of [
    [["decided"], /only through a gate or a recorded decision/], [["settled"], /"exploratory" or "validated"/], [["validated"], /needs what the page was checked against/], [["validated", "I looked"], /needs what/], [["validated", "code: a\nmaturity: decided"], /needs what/],
    [["exploratory"], /already exploratory/], [["validated", "code:a@1", "none"], /no page "none"/], [["validated", "code:a@1", "../AGENTS.md"], /no page/], [["validated", "code:a@1", "index.md"], /no page/],
  ] as const) assert.match(JSON.stringify(await say(...(args as unknown as [string, string?, string?]))).replaceAll('\\"', '"'), why);

  const r = await say("validated", "code:src/lease.ts@abc1234");
  assert.ok("commit" in r);
  assert.deepEqual([r.page, r.from, r.to], ["pages/p.md", "exploratory", "validated"]);
  assert.deepEqual(await committedLabels(b.vault, "p"), { origins: ["external"], maturity: "validated", checkedAgainst: "code:src/lease.ts@abc1234" });
  assert.match(git(b.vault, {}, "log", "-1", "--format=%B"), /exploratory to validated, by human@ann, checked against code:src\/lease\.ts@abc1234/);
  const events = (await withReader(b.store, (reader) => collect(readRecord(fromReader(reader))))).filter((e) => e.type === "wiki.maturity-changed");
  assert.deepEqual(events.map((e) => [e.actor, e.data]), [["human@ann", { page: "pages/p.md", from: "exploratory", to: "validated", checkedAgainst: "code:src/lease.ts@abc1234" }]]);

  await writeVaultFile(b.vault, "pages/p.md", "# someone is editing\n");
  assert.match(JSON.stringify(await say("exploratory")), /not committed/);
  git(b.vault, {}, "checkout", "-q", "--", "pages/p.md");
  assert.ok("commit" in (await say("exploratory")));
  assert.equal((await committedLabels(b.vault, "p"))!.checkedAgainst, undefined);
  await writeVaultFile(b.vault, "pages/old.md", "# Old\n");
  await commitUnitWork(b.vault, "u9", ["pages/old.md"], "old");
  assert.match(JSON.stringify(await say("validated", "code:a@1", "old")), /not labelled/);
}));

test("review ages: exploratory before validated, never decided or unlabelled; the last update counts; the pages are unchanged", () => withBed(async (b) => {
  const DAY = 86_400_000;
  const now = Date.now();
  const put = (page: string, text: string, days: number) => {
    mkdirSync(join(b.vault, "pages", "codebase"), { recursive: true });
    writeFileSync(join(b.vault, page), text);
    git(b.vault, {}, "add", page);
    const at = new Date(now - days * DAY).toISOString();
    git(b.vault, { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }, "commit", "-qm", `${page}\n\nkiln-unit: t`);
  };
  const page = (maturity: "exploratory" | "validated" | "decided", n = 0) => writePageLabels(`# ${n}\n`, { origins: ["external"], maturity, ...(maturity === "validated" ? { checkedAgainst: "code:a@1" } : {}) });
  put("pages/v-old.md", page("validated"), 200);
  put("pages/d.md", page("decided"), 200);
  put("pages/none.md", "# none\n", 200);
  put("pages/updated.md", page("exploratory"), 100);
  put("pages/v.md", page("validated"), 40);
  put("pages/e.md", page("exploratory"), 40);
  put("pages/codebase/Hot spots é.md", page("exploratory"), 40);
  put("pages/new.md", page("exploratory"), 29);
  put("pages/updated.md", page("exploratory", 1), 2);
  const due = async (e = 30, v = 180) => (await checkReviewAges(b.vault, { exploratory: e, validated: v }, now)).map((x) => x.page).sort();
  assert.deepEqual(await due(), ["pages/codebase/Hot spots é.md", "pages/e.md", "pages/v-old.md"]);
  assert.deepEqual(await due(1000, 30), ["pages/v-old.md", "pages/v.md"]);

  b.keeper.answer = { findings: [] };
  const before = git(b.vault, {}, "rev-parse", "HEAD");
  const open = async () => ((await listFindings(b.store)) as WikiFindingDocData[]).filter((x) => /due for a fresh look/.test(x.text ?? ""));
  await runLint(b.f, b.vault, "m", "human@test");
  const first = await open();
  assert.equal(first.length, 3);
  await resolveFinding(b.f, first[0].id!, "human@test");
  await runLint(b.f, b.vault, "m", "human@test");
  assert.deepEqual((await open()).map((x) => x.status).sort(), ["open", "open", "resolved"], "one finding for one state of a page; what a person resolved stays so");
  assert.equal(git(b.vault, {}, "rev-parse", "HEAD") + git(b.vault, {}, "status", "--porcelain"), before);
}));

test("a contradiction that an ingest found is one the flag knows, whatever words the model used (r56 FR-011)", () => withBed(async (b) => {
  b.keeper.write = { "pages/months.md": "# Months\n\n36.\n" }; b.keeper.answer = { operation: "ingest", pagesWritten: ["pages/months.md"], summary: "s", contradictions: ["[[months]] says 36, [[partitions]] says 24"] };
  const r = await runIngest(b.f, b.vault, b.store, "ollama:stand-in", "months", "36 months", undefined, "human@ana", { labels: routeLabels("ingest") });
  assert.ok(!("refused" in r), JSON.stringify(r));
  const findings = await listFindings(b.store); assert.equal(findings[0].text, "contradiction: [[months]] says 36, [[partitions]] says 24");
  assert.ok((await flagsIn(b.vault, { code: null, findings }).of("pages/months.md")).some((f) => f.flag === "contradicted"));
}));

test("the model names the kind of a finding and may leave out the folder; what it is told of stays counted, and is not written twice", () => withBed(async (b) => {
  await writeVaultFile(b.vault, "pages/months.md", "# Months\n"); await writeVaultFile(b.vault, "index.md", "# Index\n\n- [[months]]\n");
  const say = (text: string, kind?: string, page = "months") => ({ page, text, ...(kind ? { kind } : {}) });
  b.keeper.answer = { findings: [say("a", "outdated"), say("b", "unsourced"), say("c", "duplicate"), say("it contradicts [[d]]"), say("the index is contradicted by nobody", "contradiction"), say("e", "drift"), say("f", "nonsense"), say("g", undefined, "no-such-page")] };
  const first = await runLint(b.f, b.vault, "m", "human@test", undefined, undefined, "factory", b.store) as { findings: number }, all = await listFindings(b.store), of = (t: string) => all.find((x) => x.text === t)!;
  assert.deepEqual(["a", "b", "c", "it contradicts [[d]]", "the index is contradicted by nobody", "e", "f", "g"].map((t) => of(t).kind), ["outdated", "unsourced", "duplicate", "contradiction", "contradiction", "other", "other", "other"]); // a model cannot claim a kind that only KILN finds
  assert.deepEqual([of("a").page, of("g").page], ["pages/months.md", "no-such-page"]);
  b.keeper.answer = { findings: [say("a", "outdated")] };
  const second = await runLint(b.f, b.vault, "m", "human@test", undefined, undefined, "factory", b.store) as { findings: number };
  assert.equal((await listFindings(b.store)).length, all.length); assert.equal(second.findings, first.findings);
}));
