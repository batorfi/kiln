// r43 T049 (FR-050 to FR-054, SC-010, SC-011): a factory starts with what a space has learned: all of it, with labels, places and names; nothing is scanned again; nobody's decision is taken; the space stays as it was; and a kill leaves one copy.
// No model is ever used: setup runs step by step without its models step, and answers come from a played one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { acquireLock } from "#durable/owner-lock.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { BaselineDocData, TurnInput } from "#durable/types.ts";
import { readSetupState, writeSetupState } from "#record/config/read.ts";
import { commitUnitWork, ensureVault } from "#knowledge/vault.ts";
import { openFactory } from "#durable/factory.ts";
import { scanKind } from "#scan/task.ts";
import { adopt } from "../../explore/src/adopt.ts";
import { ask } from "../../explore/src/ask.ts";
import type { Corrected, Kept } from "../../explore/src/keep.ts";
import { scan, withSpace, type SpaceCommand } from "../../explore/src/serve.ts";
import type { Space } from "../../explore/src/space.ts";
import { commitAll, gitIn, played, PRICES, put, SHOP, sourceWith, withWorld, type World } from "../../explore/tests/support/world.ts";
import { kiln, MAIN, type Ran } from "./support/kiln.ts";

const CODE = { ...PRICES, ".specify/init-options.json": '{ "speckit_version": "0.13.4", "feature_numbering": "sequential" }\n', ".specify/memory/constitution.md": "# Constitution\n\nTests come first.\n" };
const good = (i: TurnInput): unknown => ({ answer: "The price module decides it.", claims: [{ text: "Orders over the limit get ten percent off.", source: sourceWith(i, "def apply_discount"), quote: "if total > LIMIT:\n        return total * (1 - RATE)" }] });
const SECRET_QUESTION = "Is anybody embarrassed by the zanzibar discount?";
interface Setup { config: string; env: Record<string, string>; init(...args: string[]): Promise<Ran>; factory(name?: string): { store: string; wiki: string; worktree: string } }
async function setup(w: World, name = "config"): Promise<Setup> {
  const config = join(w.root, name), home = join(w.root, `${name}-home`);
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n");
  cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
  const env = { HOME: home }, init = (...args: string[]): Promise<Ran> => kiln(["init", "--config-dir", config, "--host-dir", w.home.hostDir, ...args], env, 60_000);
  const first = await init("--step", "workshop_storage", "--owner", "bea");
  assert.equal(first.code, 0, first.stdout + first.stderr);
  return { config, env, init, factory: (n = "shop") => { const dir = join(config, "factories", n); return { store: join(dir, "store"), wiki: join(dir, "wiki"), worktree: join(dir, "worktree") }; } };
}
const made = async (s: Setup, ...args: string[]): Promise<Ran> => { const r = await s.init("--step", "first_factory", "--factory-name", "shop", ...args); assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
const files = (dir: string): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (d: string): void => { for (const n of readdirSync(d)) { const p = join(d, n); if (n === ".git") continue; if (statSync(p).isDirectory()) walk(p); else out[relative(dir, p)] = readFileSync(p, "utf8"); } };
  walk(dir);
  return out;
};
const learned = (all: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(all).filter(([p]) => /^(pages|raw)\//.test(p)));
const types = async (store: string): Promise<string[]> => (await showRecord(store)).map((e) => e.type);
const say = async <T>(w: World, c: SpaceCommand): Promise<T> => (await withSpace(w.home, "shop", { by: "ana" }, (x) => x.run(c))) as unknown as T;

/** A space with a scan, a kept answer, one that is private, a correction and a test run. */
async function explored(w: World): Promise<{ s: Space; answer: string }> {
  const s = await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const q = await ask(w.home, "shop", { by: "ana", question: "Where is the discount decided?", everyMs: 5, model: async () => played(() => "", { answer: good }) });
  await ask(w.home, "shop", { by: "ana", question: SECRET_QUESTION, everyMs: 5, model: async () => played(() => "", { answer: good }) });
  const kept = await say<Kept>(w, { do: "keep", question: q.id });
  await say<Corrected>(w, { do: "correct", page: "Start here", replaces: "Takes orders", text: "Takes orders for tea only" });
  await say(w, { do: "baseline", key: "baseline:1", commit: s.commit, tests: [{ name: "t", status: "flaky", runsFailed: 1, runsTotal: 3 }] } as SpaceCommand);
  return { s, answer: kept.page };
}

test("everything a space has learned is in the factory, with labels, places and names; the space is as before; private questions stay private", () => withWorld(CODE, async (w) => {
  const { s, answer } = await explored(w), c = await setup(w), before = files(s.knowledge), record = await showRecord(s.store), head = gitIn(s.knowledge, "rev-parse", "HEAD"), describes = readFileSync(join(s.dir, "space.json"), "utf8");
  const r = await made(c, "--from-space", "shop"), f = c.factory(), after = files(f.wiki);
  assert.deepEqual(learned(after), learned(before), "every page and every fact is the same, letter for letter");
  assert.match(after[answer], /kept-by: "ana"[\s\S]*ten percent off\. \[inferred\]\n  - `src\/orders\/price\.py:9-10`/);
  assert.match(after["pages/codebase/Start here.md"], /\*\*Takes orders for tea only\*\* \[from a person\]\n> Corrected by ana/);
  assert.match(after["index.md"], /- \[\[Where is the discount decided\]\]: an answer, kept by ana/);
  assert.equal(gitIn(f.wiki, "status", "--porcelain").trim(), "", "all of it is committed");
  const [e] = (await showRecord(f.store)).filter((x) => x.type === "explore.adopted"), pages = Object.keys(before).filter((p) => p.startsWith("pages/")).length;
  assert.deepEqual([e.actor, (e.data as any).space, (e.data as any).commit, (e.data as any).pages, (e.data as any).by], ["human@bea", "shop", s.commit, pages, "human@bea"]);
  const baseline = await withReader(f.store, (x) => x.snapshot<BaselineDocData>("kiln.baseline", "baseline"));
  assert.deepEqual([baseline?.commit, baseline?.tests?.[0].status], [s.commit, "flaky"]);
  assert.match(r.stdout, new RegExp(`from the space "shop".*: ${pages} pages, 1 of them kept answers and traces; 1 correction; \\d+ facts of its scans; the results of its test run`));
  assert.ok(!JSON.stringify([after, await showRecord(f.store), readSetupState(c.config), r.stdout]).includes("zanzibar"));

  assert.deepEqual(files(s.knowledge), before);
  assert.deepEqual([await showRecord(s.store), gitIn(s.knowledge, "rev-parse", "HEAD"), readFileSync(join(s.dir, "space.json"), "utf8")], [record, head, describes]);
  assert.equal((await scan(w.home, "shop", { by: "ana", noModel: true })).upToDate, true, "and it still works");

  // The scan counts as done: nothing is read a second time.
  const at = ["--store", f.store, "--repo-path", f.worktree, "--vault-path", f.wiki], again = await kiln(["scan", "start", ...at, "--config-dir", join(w.root, "no-config"), "--factory-id", "shop", "--model", "none"], c.env);
  assert.equal(again.code, 0, again.stderr);
  assert.match(again.stdout, /the explore space "shop" has read this code already.*Nothing to repeat/);
  assert.deepEqual((await types(f.store)).filter((t) => t.startsWith("scan.")), []);
  assert.match((await kiln(["scan", "status", "--store", f.store], c.env)).stdout, new RegExp(`done, by the explore space "shop", at commit ${s.commit}`));
  const report = JSON.parse((await kiln(["scan", "report", ...at, "--json"], c.env)).stdout);
  assert.deepEqual([report.commit, report.fromSpace, report.drifted], [s.commit, "shop", []]);
}));

test("the same decisions are asked as without a space, and a space for this repository is offered", () => withWorld(CODE, async (w) => {
  await explored(w);
  const [plain, from] = [await setup(w, "plain"), await setup(w, "from")];
  const offered = await made(plain, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo);
  assert.match(offered.stdout, new RegExp(`the explore space "shop" is about this repository, scanned at commit [0-9a-f]{8}.*kiln init --config-dir ${plain.config} --from-space shop --host-dir ${w.home.hostDir}`));
  assert.ok(!(await types(plain.factory().store)).includes("explore.adopted"), "offered, not taken");
  gitIn(w.repo, "worktree", "remove", "--force", plain.factory().worktree); // one repository has one branch kiln/shop
  gitIn(w.repo, "branch", "-D", "kiln/shop");
  assert.doesNotMatch((await made(from, "--from-space", "shop")).stdout, /is about this repository/);
  const asked = (s: Setup): unknown => { const { constitution, charter, designSystem, speckit } = (readSetupState(s.config)!.steps.first_factory as { choices: Record<string, any> }).choices; return { constitution, charter, designSystem, speckit }; };
  assert.deepEqual(asked(from), asked(plain));
  assert.equal((asked(from) as any).constitution.approved, false);
  const own = (await types(from.factory().store)).filter((t) => !["explore.adopted", "baseline.refreshed", "command.accepted"].includes(t));
  assert.deepEqual(own, (await types(plain.factory().store)).filter((t) => t !== "command.accepted"));
  for (const s of [plain, from]) assert.match((await s.init("--step", "first_roadmap")).stderr, /the constitution must be approved/);
}));

test("the code has moved on: what that has outdated is marked, what still holds is not, and a new scan is a new scan", () => withWorld(CODE, async (w) => {
  const { answer } = await explored(w), c = await setup(w);
  put(w.repo, { "src/orders/price.py": PRICES["src/orders/price.py"].replace("total > LIMIT", "total >= LIMIT") });
  commitAll(w.repo, "the limit counts too");
  const r = await made(c, "--from-space", "shop"), f = c.factory(), now = files(f.wiki);
  assert.match(r.stdout, new RegExp(`Marked as drifted[\\s\\S]*${answer}: src/orders/price\\.py no longer has the cited lines[^\\n]*\\n(  .*\\n)*  \\d+ pages about the whole repository, which has newer commits\\n.*kiln scan start --store ${f.store} `));
  assert.match(now[answer], /^commit: [0-9a-f]{40}\ndrifted: true$/m);
  assert.match(now["pages/codebase/Start here.md"], /^drifted: true$/m);
  assert.equal(gitIn(f.wiki, "status", "--porcelain").trim(), "");
  const start = await kiln(["scan", "start", "--store", f.store, "--repo-path", f.worktree, "--vault-path", f.wiki, "--config-dir", join(w.root, "no-config"), "--factory-id", "shop", "--model", "none"], c.env, 60_000);
  assert.match(start.stdout, /PASS scan completed/, start.stderr);
  assert.match(files(f.wiki)["pages/codebase/Start here.md"], /^drifted: false$[\s\S]*Takes orders for tea only/m, "the correction is still there after the factory's own scan");
}));

test("a factory that is there already can still start from a space; names it uses are listed and not overwritten; a second time changes nothing", () => withWorld(CODE, async (w) => {
  const { answer } = await explored(w), c = await setup(w);
  await made(c, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo);
  const f = c.factory(), mine = "# Overview\n\nOurs.\n";
  await ensureVault(f.wiki);
  mkdirSync(join(f.wiki, "pages/notes"), { recursive: true });
  for (const p of ["pages/notes/start here.md", "pages/profile.md"]) writeFileSync(join(f.wiki, p), mine);
  await commitUnitWork(f.wiki, "test", ["pages"], "ours");
  // --step runs that step again, with a repository that has its worktree already
  const r = await made(c, "--from-space", "shop"), now = files(f.wiki);
  assert.match(r.stdout, /Not copied, because this factory's knowledge has something else under the name:\n  pages\/codebase\/Start here\.md\n  pages\/codebase\/profile\.md\n/);
  assert.deepEqual([now["pages/notes/start here.md"], now["pages/profile.md"], now["pages/codebase/profile.md"]], [mine, mine, undefined]);
  assert.ok(now[answer]);
  const head = gitIn(f.wiki, "rev-parse", "HEAD"), events = (await types(f.store)).filter((t) => t === "explore.adopted").length;
  await made(c, "--from-space", "shop");
  assert.deepEqual([files(f.wiki), gitIn(f.wiki, "rev-parse", "HEAD"), (await types(f.store)).filter((t) => t === "explore.adopted").length], [now, head, events]);

  // The sentence that a refused command gives: `kiln init --from-space shop`, with setup done long ago.
  const state = readSetupState(c.config)!;
  for (const n of ["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap"]) state.steps[n] = { ...(state.steps[n] as object), status: "done" };
  writeSetupState(c.config, state);
  const all = await c.init("--from-space", "shop");
  assert.equal(all.code, 0, all.stderr);
  assert.match(all.stdout, /from the space "shop"[\s\S]*skip: first_factory \(already done\)/);
}));

test("modules that no model has described in the space are described by the factory's scan, and nothing else is read again", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), store = join(w.root, "factory/store"), vault = join(w.root, "factory/wiki"), describes = (m: string): string => `# ${m}\n\nWhat ${m} is for.\n`;
  await scan(w.home, "shop", { by: "ana", model: async () => played((m) => { if (m === "prices") throw new Error("the model went away"); return describes(m); }) });
  const a = await adopt(s, { store, vault, repository: w.repo }, { by: "bea" });
  assert.deepEqual([a.baseline, a.inUse, a.drifted], ["none", [], []]);
  const asked: string[] = [], model = played((m) => { asked.push(m); return describes(m); });
  const factory = await openFactory({ store, configDir: s.config, vaultPath: vault, factoryId: "f", tasks: (x) => [scanKind(x)], lane: model.lane.api, workers: model.workers });
  try {
    await factory.ready;
    const t = await factory.tasks.create("kiln-scan", "kiln.scan", { repoPath: w.repo, vaultPath: vault, model: "played:1", commit: a.commit, factsHere: true }, { kind: "factory" });
    assert.notEqual(t.status, "refused");
    while (!(await factory.tasks.list()).some((x) => x.kind === "kiln.scan" && x.status === "terminal")) await new Promise((r) => setTimeout(r, 20));
  } finally { await factory.close(); }
  assert.deepEqual(asked, ["prices"]);
  assert.deepEqual((await showRecord(store)).filter((e) => e.type === "scan.pass-completed").map((e) => (e.data as { pass: string }).pass), ["reconciliation", "synthesis"]);
  for (const m of ["orders", "prices"]) assert.match(readFileSync(join(vault, `pages/codebase/modules/${m}.md`), "utf8"), new RegExp(`What ${m} is for`));
}));

test("refused before anything is made: no such space, not scanned, another repository, an empty one, another step; and a factory at work", () => withWorld(CODE, async (w) => {
  const c = await setup(w), first = (...a: string[]): Promise<Ran> => c.init("--step", "first_factory", "--factory-name", "shop", "--from-space", ...a);
  assert.match((await first("shop")).stderr, /no explore space yet/);
  await w.open();
  assert.match((await first("shop")).stderr, /has not been scanned yet.*kiln explore scan shop/);
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const other = join(w.root, "other");
  mkdirSync(other);
  gitIn(other, "init", "-q", "-b", "main");
  put(other, { "a.py": "x = 1\n" });
  commitAll(other, "another beginning");
  assert.match((await first("shop", "--repo-source-kind", "local-clone", "--repo-source-path", other)).stderr, /is not the repository that "shop" is about/);
  assert.match((await first("shop", "--repo-source-kind", "new-empty")).stderr, /cannot start from it/);
  assert.equal((await c.init("--step", "knowledge", "--from-space", "shop")).code, 2);
  assert.match((await c.init("--from-space", "nothing")).stderr, /no space "nothing"/);
  assert.ok(!existsSync(c.factory().store));
  await made(c, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo);
  const lock = await acquireLock(c.factory().store, "");
  try {
    const r = await c.init("--from-space", "shop");
    assert.deepEqual([r.code, /the factory is at work/.test(r.stderr)], [1, true], r.stderr);
  } finally { lock.release(); }
}));

test("killed at many moments of starting from a space, and done again: one copy, one entry, nothing half written", () => withWorld(CODE, async (w) => {
  const { s } = await explored(w), expected = learned(files(s.knowledge)), c = await setup(w);
  await made(c, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo);
  const f = c.factory(), args = [MAIN, "init", "--config-dir", c.config, "--host-dir", w.home.hostDir, "--step", "first_factory", "--factory-name", "shop", "--from-space", "shop"];
  let midway = 0;
  for (let after = 0; after <= 240; after += 20) {
    const code = await new Promise<number | null>((resolve) => {
      const p = spawn(process.execPath, args, { stdio: "ignore", env: { ...process.env, ...c.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv }), before = existsSync(f.wiki) ? readdirSync(f.wiki).length : 0;
      let t: NodeJS.Timeout | undefined;
      const look = setInterval(() => { if (before === 0 ? existsSync(f.wiki) : existsSync(join(f.store, "owner.lock"))) { clearInterval(look); t = setTimeout(() => p.kill("SIGKILL"), after + (before === 0 ? 0 : 150)); } }, 2);
      p.once("exit", (x) => { clearInterval(look); clearTimeout(t); resolve(x); });
    });
    if (code !== 0) midway++;
    const now = existsSync(f.wiki) ? learned(files(f.wiki)) : {};
    for (const [path, text] of Object.entries(now)) if (!/\/\.[^/]*\.partial$/.test(path)) assert.equal(text, expected[path], `${path} after ${after} ms`);
  }
  assert.ok(midway >= 3, `${midway} kills came while it worked`);
  await made(c, "--from-space", "shop");
  assert.deepEqual(learned(files(f.wiki)), expected);
  assert.equal(gitIn(f.wiki, "status", "--porcelain").trim(), "");
  assert.equal(gitIn(f.wiki, "log", "--format=%s").split("what the explore space").length, 2, "one commit");
  assert.deepEqual((await types(f.store)).filter((t) => t === "explore.adopted" || t === "baseline.refreshed").sort(), ["baseline.refreshed", "explore.adopted"]);
}));

test("drafts of how the code is, begun in the space, go on in the factory with a person's words in them (r60 T035, R10)", () => withWorld(CODE, async (w) => {
  await explored(w);
  const s = await setup(w), concept = (place: string[], ...args: string[]): Promise<Ran> => kiln(["concept", ...args, ...place, "--host-dir", w.home.hostDir, "--config-dir", s.config], s.env);
  const inSpace = ["--from-space", "shop"], drafted = await concept(inSpace, "as-is", "--measured-only");
  assert.equal(drafted.code, 0, drafted.stdout + drafted.stderr);
  assert.equal((await concept(inSpace, "correct", "as-is-map", "i1", "--with", "Orders are what the shop lives on.")).code, 0);
  const said = await made(s, "--from-space", "shop"), f = s.factory();
  assert.match(said.stdout, /Your drafts go on in the factory: as-is-map/);
  const here = ["--store", f.store, "--factory", "shop", "--vault-path", f.wiki], shown = await concept(here, "show", "as-is-map");
  assert.match(shown.stdout, /Orders are what the shop lives on\.[\s\S]*i1 {2}from you \(bea\), in place of/, shown.stderr);
  const digest = /--digest ([0-9a-f]+)/.exec((await concept(here, "check", "as-is-map")).stdout)![1], done = await concept(here, "approve", "as-is-map", "--digest", digest);
  assert.match(done.stdout, /Approved: as-is-map, version 1/, done.stderr);
  assert.match((await concept(here, "list")).stdout, /as-is-map +approved, version 1 +as it is/);
  assert.doesNotMatch((await concept(here, "list")).stdout, /Still needed/, "an existing product is not asked for a PRD");
}));
