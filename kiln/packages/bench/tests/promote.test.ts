// r34 T017 (FR-020…FR-025): from notes to a page — through a draft the person confirms, in a real factory with a real vault and a scripted keeper.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import type { Factory } from "#durable/factory.ts";
import { readPageLabels } from "#record/config/page-labels.ts";
import { runIngest } from "#knowledge/operations.ts";
import { captureText } from "#bench/capture.ts";
import { Notebook } from "#bench/notebook.ts";
import { beginPromotion, cancelPromotion, confirmPromotion, promotionFile, promotionText, takeawaysHandler, type PromoteDeps, type Tier, type Tiers } from "#bench/promote.ts";
import { until, withBed, type Bed } from "./support/factory.ts";
import { gitIn } from "./support/notes.ts";

const reply = (text: string): TurnResult => ({ kind: "done", result: { label: "", results: [text] } });
const LOCAL = () => ({ model: "m", locality: "local" as const });

interface Rig { f: Factory; d: PromoteDeps; vault: string; tiers: Tiers; keeper: { calls: number; pages: Record<string, string>; says?: string[] }; draft(ids: string[], tier?: Tier): Promise<string> }
async function rig(bed: Bed, opts: { takeaways?: (i: TurnInput) => string; model?: () => { model: string; locality: "local" | "remote" } } = {}): Promise<Rig> {
  const d: PromoteDeps = { store: bed.bench, notebook: new Notebook(bed.bench, { defaultFolders: [join(bed.home, "notebook")], shared: [] }), owner: "zsolt" };
  const vault = join(bed.home, "..", "vault");
  const keeper: Rig["keeper"] = { calls: 0, pages: { "pages/leases.md": "---\norigins: [\"external\"]\nmaturity: decided\n---\n# Leases\n" } };
  const { f } = await bed.open({
    deps: { handlers: { takeaways: takeawaysHandler({ ...d, model: opts.model ?? LOCAL }) } },
    script: async (i) => {
      if (i.role === "notebook-keeper") return reply(opts.takeaways?.(i) ?? JSON.stringify({ title: "Leases", takeaways: /n-[0-9a-f]+/g[Symbol.match](i.brief!)!.map((n, k) => ({ text: `point ${k + 1}`, notes: [n] })) }));
      keeper.calls++;
      for (const [p, text] of Object.entries(keeper.pages)) { mkdirSync(dirname(join(vault, p)), { recursive: true }); writeFileSync(join(vault, p), text); }
      return reply(JSON.stringify({ operation: "ingest", pagesWritten: keeper.says ?? Object.keys(keeper.pages), summary: "leases" }));
    },
  });
  const tiers: Tiers = {
    ingest: (source, text, _tier, p) => runIngest(f, vault, bed.storeDir, "m", source, text, undefined, "human@zsolt", { labels: { origins: p.origins as never, maturity: "exploratory", promotedFrom: p.promotedFrom }, restricted: p.restricted, fallbackPage: `pages/takeaways-${p.id}.md` })
      .then((r) => ("refused" in r ? r : { pages: r.pagesWritten, commit: r.commit })),
    publishToTeam: async () => ({ refused: "not-a-member" }),
  };
  return {
    f, d, vault, tiers, keeper,
    async draft(ids, tier = "factory") {
      const { promotion, session } = beginPromotion(d, ids, tier, "alpha");
      await f.bench.start(session.id);
      await until("the draft is there", () => ["complete", "stopped"].includes(bed.bench.session(session.id)!.state));
      return promotion.id;
    },
  };
}
const commits = (vault: string): number => (existsSync(vault) ? Number(gitIn(vault, "rev-list", "--count", "HEAD")) : 0);

test("nothing is written before it is confirmed; then only the confirmed text is, once, labelled by KILN and linked both ways", () => withBed(async (bed) => {
  const { d, vault, tiers, draft, keeper } = await rig(bed);
  const [a, b] = [captureText(d.notebook, "leases last 30 s. My private worry."), captureText(d.notebook, "renewal takes 10 s")];
  const id = await draft([a.id, b.id]);
  assert.equal(bed.bench.promotion(id)!.state, "awaiting-confirmation");
  assert.equal(existsSync(vault), false);
  const file = promotionFile(bed.bench, bed.bench.promotion(id)!);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^- point 2.*\n/m, "").replace("point 1", "leases last 30 seconds"));
  const text = promotionText(bed.bench, bed.bench.promotion(id)!);
  assert.equal(text, `# Leases\n\n- leases last 30 seconds [${a.id}]\n\n## Sources\n\n- [${a.id}] private note (zsolt, ${a.id})\n`, "what is shown is what is shared: the removed takeaway's source went with it");

  const out = await confirmPromotion(d, id, tiers);
  assert.equal(out.promotion.state, "done");
  assert.equal(readFileSync(join(vault, "raw", "bench", `${id}.md`), "utf8"), text);
  const page = readFileSync(join(vault, "pages/leases.md"), "utf8");
  assert.deepEqual(readPageLabels(page), { origins: ["human research"], maturity: "exploratory", promotedFrom: [`private note (zsolt, ${a.id})`] }, "the model's own claim is replaced");
  assert.equal(gitIn(vault, "status", "--porcelain"), "");
  assert.match(d.notebook.read(a.id).text, /promoted-to: \["factory\/leases"\]/);
  assert.ok(!existsSync(file));
  const n = commits(vault);
  assert.equal((await confirmPromotion(d, id, tiers)).promotion.state, "done");
  assert.deepEqual([commits(vault), keeper.calls], [n, 1], "confirming again writes nothing");
}));

test("a page that exists keeps its older origins and the lower maturity", () => withBed(async (bed) => {
  const { d, vault, tiers, draft, keeper } = await rig(bed);
  keeper.pages = { "pages/leases.md": "# Leases, first" };
  await confirmPromotion(d, await draft([captureText(d.notebook, "one").id]), tiers);
  const path = join(vault, "pages/leases.md");
  writeFileSync(path, readFileSync(path, "utf8").replace('["human research"]', '["external"]').replace("exploratory", "decided"));
  gitIn(vault, "commit", "-aqm", "a person's edit\n\nkiln-unit: x");
  keeper.pages = { "pages/leases.md": "# Leases, rewritten without its labels" };
  await confirmPromotion(d, await draft([captureText(d.notebook, "two").id]), tiers);
  const l = readPageLabels(readFileSync(path, "utf8"))!;
  assert.deepEqual([l.origins, l.maturity, l.promotedFrom!.length], [["external", "human research"], "exploratory", 2]);
}));

test("what a person confirmed reaches the vault even when the keeper names no page, or names it loosely", () => withBed(async (bed) => {
  const { d, vault, tiers, draft, keeper } = await rig(bed);
  keeper.says = ["leases"];
  assert.deepEqual((await confirmPromotion(d, await draft([captureText(d.notebook, "one").id]), tiers)).promotion.pages, ["pages/leases.md"]);
  keeper.pages = {};
  keeper.says = ["somewhere/else.md"];
  const id = await draft([captureText(d.notebook, "two").id]);
  assert.deepEqual((await confirmPromotion(d, id, tiers)).promotion.pages, [`pages/takeaways-${id}.md`]);
  assert.match(readFileSync(join(vault, `pages/takeaways-${id}.md`), "utf8"), /point 1/);
}));

test("a flagged note and restricted knowledge are refused — before a model sees them, and again when confirming", () => withBed(async (bed) => {
  const { d, vault, tiers, draft } = await rig(bed);
  const secret = captureText(d.notebook, "use sk-abcdefghijklmnop");
  assert.throws(() => beginPromotion(d, [secret.id], "factory", "alpha"), /may contain a secret/);
  const restricted = d.notebook.add({ source: "kiln-item", text: "the plan", sourceVault: "factory", restricted: true });
  for (const tier of ["workshop", "team"] as const) assert.throws(() => beginPromotion(d, [restricted.id], tier, "alpha"), /restricted factory knowledge/);
  await confirmPromotion(d, await draft([restricted.id], "factory"), tiers);
  assert.match(readFileSync(join(vault, "pages/leases.md"), "utf8"), /^---\nrestricted: true\n/, "within its own vault it stays restricted");

  const late = captureText(d.notebook, "fine");
  const id = await draft([late.id]);
  appendFileSync(join(d.notebook.folder(), late.path), "\npassword: hunter2hunter2\n");
  await assert.rejects(confirmPromotion(d, id, tiers), /may contain a secret/);
  const typed = await draft([captureText(d.notebook, "ok").id]);
  appendFileSync(promotionFile(bed.bench, bed.bench.promotion(typed)!), "\npassword: hunter2hunter2\n");
  await assert.rejects(confirmPromotion(d, typed, tiers), /line \d+ of the takeaways may contain a secret/);
}));

test("when the tier says no, the draft is kept and can be changed; a cancelled one is gone", () => withBed(async (bed) => {
  const { d, draft, tiers, vault } = await rig(bed);
  const id = await draft([captureText(d.notebook, "x").id]);
  const no: Tiers = { ...tiers, ingest: async () => ({ refused: "not-authorized", detail: "no Curator role" }) };
  const out = await confirmPromotion(d, id, no);
  assert.ok("refused" in out && out.promotion.state === "awaiting-confirmation");
  assert.ok(existsSync(promotionFile(bed.bench, out.promotion)));
  cancelPromotion(bed.bench, id);
  await assert.rejects(confirmPromotion(d, id, tiers), /is cancelled/);
  assert.equal(existsSync(vault), false);
}));

test("notes go to a model on another machine only if their owner allowed it", () => withBed(async (bed) => {
  let asked = 0;
  const { d, draft } = await rig(bed, { model: () => ({ model: "far", locality: "remote" }), takeaways: () => { asked++; return '{"title":"L","takeaways":[{"text":"a","notes":[]}]}'; } });
  const note = captureText(d.notebook, "x");
  const first = bed.bench.promotion(await draft([note.id]))!;
  assert.equal(bed.bench.session(first.sessionId!)!.stopCode, "egress-blocked");
  assert.equal(asked, 0);
  bed.bench.setSetting("remoteKeeper", "on");
  await draft([note.id]);
  assert.equal(asked, 1);
}));

test("an answer in another shape is asked for once more; twice it is still a draft, and a note that was not given is never a source", () => withBed(async (bed) => {
  const briefs: string[] = [], answers = ["Leases are short.", "Leases are short.", "No JSON here.", '```json\n{"title":"L","takeaways":[{"text":"a","notes":["n-ffffffffff"]}]}\n```'];
  const { d, draft } = await rig(bed, { takeaways: (i) => { briefs.push(i.brief!); return answers.shift()!; } });
  const note = captureText(d.notebook, "x");
  assert.match(promotionText(bed.bench, bed.bench.promotion(await draft([note.id]))!), /- Leases are short\./);
  assert.match(promotionText(bed.bench, bed.bench.promotion(await draft([note.id]))!), /^# L\n\n- a \(no source\)\n$/);
  assert.deepEqual(briefs.map((b) => /not in the agreed form/.test(b)), [false, true, false, true], "each draft was asked for once more, and not a third time");
}));

test("ended at any step while writing, confirming again leaves one page and one commit", () => withBed(async (bed) => {
  const { d, draft, tiers, vault, keeper, f } = await rig(bed);
  // ended before anything; after the source file; after the keeper's work was committed but before KILN heard
  const stops: Tiers["ingest"][] = [
    async () => { throw new Error("killed"); },
    async (source, text) => { mkdirSync(join(vault, "raw/bench"), { recursive: true }); writeFileSync(join(vault, "raw", `${source}.md`), text); throw new Error("killed"); },
    async (...a) => { await tiers.ingest(...a); throw new Error("killed"); },
  ];
  await runIngest(f, vault, bed.storeDir, "m", "seed", "seed", undefined, "human@zsolt");
  for (const stop of stops) {
    keeper.calls = 0;
    keeper.pages = { [`pages/p${stops.indexOf(stop)}.md`]: "# page" };
    const before = commits(vault);
    const id = await draft([captureText(d.notebook, "x").id]);
    await assert.rejects(confirmPromotion(d, id, { ...tiers, ingest: stop }), /killed/);
    assert.equal(bed.bench.promotion(id)!.state, "writing");
    assert.throws(() => cancelPromotion(bed.bench, id), /already being written/);
    const out = await confirmPromotion(d, id, tiers);
    assert.deepEqual([out.promotion.pages, commits(vault) - before, keeper.calls], [Object.keys(keeper.pages), 1, 1]);
    assert.equal(gitIn(vault, "status", "--porcelain"), "");
  }
  assert.equal(readdirSync(join(vault, "raw/bench")).length, 3);
}));

test("notes with restricted knowledge do not go to a keeper elsewhere, also where its owner lets other notes go (r56)", () => withBed(async (bed) => {
  let asked = 0;
  const { d, f } = await rig(bed, { model: () => ({ model: "far", locality: "remote" }), takeaways: () => { asked++; return "{}"; } });
  bed.bench.setSetting("remoteKeeper", "on");
  const note = d.notebook.add({ source: "kiln-item", text: "the plan", sourceVault: "factory", restricted: true });
  const { session } = beginPromotion(d, [note.id], "factory", "alpha");
  await f.bench.start(session.id);
  await until("it has ended", () => bed.bench.session(session.id)!.state === "stopped");
  assert.deepEqual([asked, bed.bench.session(session.id)!.stopCode], [0, "egress-blocked"]);
}));
