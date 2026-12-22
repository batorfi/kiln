// r34 T025/T026 (SC-003, SC-008): `kiln note` through the real command line. Capturing runs with no factory. Promotion runs against a real factory opened here, with a scripted model,
// its own temporary knowledge vaults, and the real wiki and bench ports — then everything others could read is searched for what was private.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import type { LaneApi, TurnInput } from "#durable/types.ts";
import { withReader } from "#durable/record/tools.ts";
import { showRecord } from "#durable/record/tools.ts";
import { readPageLabels } from "#record/config/page-labels.ts";
import { openDesk } from "#bench/desk.ts";
import { createBench } from "#bench/session-task.ts";
import { takeawaysHandler } from "#bench/promote.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { gitIn } from "../../bench/tests/support/notes.ts";
import { realWikiPort } from "../src/wiki-port.ts";
import { MAIN, json, kiln } from "./support/kiln.ts";

interface World { root: string; host: string; config: string; vaults: { factory: string; workshop: string }; storeDir: string; note(...args: string[]): ReturnType<typeof kiln> }
async function world(run: (w: World) => Promise<void>, owner = "Zsolt Á."): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k34note-")));
  const [host, config] = [join(root, "host"), join(root, "config")];
  mkdirSync(config, { recursive: true });
  writeFileSync(join(config, "workshop.yaml"), `name: w\nowner: ${JSON.stringify(owner)}\nroles: [operator, decider, curator]\nroster:\n  - person: ${JSON.stringify(owner)}\n    roles: [Curator]\n`);
  try {
    await run({ root, host, config, vaults: { factory: join(root, "factory-wiki"), workshop: join(root, "workshop-wiki") }, storeDir: join(root, "store"), note: (...args) => kiln(["note", ...args, "--host-dir", host, "--config-dir", config]) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const lane = (): LaneApi => { let holder: number | null = null; return { acquire: async (s) => { holder = s; return { holder: s, since: 0 }; }, release: async () => { holder = null; }, holds: (s) => holder === s }; };

async function withFactory(w: World, script: (i: TurnInput) => string | Promise<string>, run: () => Promise<void>): Promise<void> {
  const desk = openDesk({ hostDir: w.host, configDir: w.config, vaults: w.vaults });
  const bench = createBench({
    store: desk.store, handlers: { takeaways: takeawaysHandler({ ...desk, model: () => ({ model: "m", locality: "local" }) }) },
    about: { hostDir: w.host, configDir: w.config, repoPath: w.root, vaults: w.vaults },
  });
  const f = await openFactory({
    store: w.storeDir, configDir: w.config, lane: lane(), tasks: bench.kinds, bench: bench.port, wiki: realWikiPort, vaultPath: w.vaults.factory, workshopVaultPath: w.vaults.workshop, factoryId: "alpha",
    policy: { resolveModelFor: () => "m" }, workers: { runTurn: async (i) => ({ kind: "done", result: { label: "", results: [await script(i)] } }) },
  });
  try {
    await f.serve();
    await f.ready;
    await run();
  } finally {
    await f.close();
    desk.store.close();
  }
}

test("one command keeps a text, with no questions and no factory; another person is refused", () => world(async (w) => {
  const kept = await w.note("leases last 30 s");
  assert.equal(kept.code, 0, kept.stderr);
  const id = /^kept (n-[0-9a-f]{10})$/m.exec(kept.stdout)![1];
  assert.match((await w.note("show", id)).stdout, /leases last 30 s/);
  assert.equal(json(await w.note("list", "--json"))[0].firstLine, "leases last 30 s");
  const log = readFileSync(join(w.host, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(log.map((e) => [e.type, e.actor, e.data]), [["bench.note-captured", "human@Zsolt-A.", { noteId: id, source: "cli-text" }]]);
  const other = await w.note("list", "--by", "mira");
  assert.equal(other.code, 1);
  assert.match(other.stderr, /private/);
  assert.doesNotMatch(other.stdout + other.stderr, /leases/);
}));

test("piped input is kept; a command that cannot be right keeps nothing and says so", () => world(async (w) => {
  const proc = spawn(process.execPath, [MAIN, "note", "add", "--host-dir", w.host, "--config-dir", w.config], { stdio: ["pipe", "pipe", "inherit"] });
  proc.stdin.end("line 1\nERROR lease lost\n");
  assert.equal(await new Promise((r) => proc.once("exit", r)), 0);
  assert.equal(json(await w.note("list", "--json"))[0].source, "cli-stdin");
  const wrong = await Promise.all([w.note("add", "--text", "a", "--file", "b"), w.note("--unknown", "x"), w.note("show"), w.note("promote", "n-0000000000"), w.note("settings", "--suggestions", "maybe"), w.note("some text", "--file", "x")]);
  assert.deepEqual(wrong.map((r) => r.code), [2, 2, 2, 2, 2, 2]);
  assert.equal(json(await w.note("list", "--json")).length, 1);
}));

test("settings are shown and changed; a flagged note is cleared by its owner", () => world(async (w) => {
  mkdirSync(join(w.root, "vault"));
  assert.equal(json(await w.note("settings", "--folder", join(w.root, "vault"), "--remote-keeper", "on", "--json")).ownVault, true);
  const flagged = json(await w.note("use sk-abcdefghijklmnop", "--json"));
  assert.match(flagged.warning, /may contain a secret/);
  assert.match((await w.note("promote", flagged.id, "--to", "factory", "--store", w.storeDir)).stderr, /is not running/);
  assert.equal(json(await w.note("clear", flagged.id, "--json")).cleared, true);
  assert.equal(json(await w.note("list", "--json"))[0].state, "");
}));

test("promotion: the draft is shown, edited and confirmed; nothing private is found anywhere others can read", () => world(async (w) => {
  const PRIVATE = "my private worry about the renewal deadline";
  const REMOVED = "a takeaway that its owner deleted from it";
  const SHARED = "leases are renewed every ten seconds here";
  await withFactory(w, (i) => {
    if (i.role === "notebook-keeper") {
      assert.ok(i.brief!.includes(PRIVATE));
      const [n] = /n-[0-9a-f]{10}/.exec(i.brief!)!;
      return JSON.stringify({ title: "Leases", takeaways: [{ text: SHARED, notes: [n] }, { text: REMOVED, notes: [n] }] });
    }
    const vault = i.workspace!;
    writeFileSync(join(vault, "pages", "leases.md"), `# Leases\n\n${SHARED}\n`);
    return JSON.stringify({ operation: "ingest", pagesWritten: ["pages/leases.md"], summary: "leases" });
  }, async () => {
    const { id } = json(await w.note(`${SHARED}. ${PRIVATE}.`, "--json"));
    const draft = json(await w.note("promote", id, "--to", "workshop", "--store", w.storeDir, "--json"));
    assert.equal(draft.state, "awaiting-confirmation", JSON.stringify(draft));
    assert.ok(draft.text.includes(REMOVED));
    writeFileSync(draft.file, readFileSync(draft.file, "utf8").split("\n").filter((l) => !l.includes(REMOVED)).join("\n"));
    assert.deepEqual(filesContaining(SHARED, [w.storeDir]), [], "before it is confirmed even the takeaway is private");

    const done = await w.note("promote", "--confirm", draft.id, "--store", w.storeDir, "--json");
    assert.equal(done.code, 0, done.stdout + done.stderr);
    assert.deepEqual(json(done).pages, ["pages/leases.md"]);
    assert.deepEqual(readPageLabels(readFileSync(join(w.vaults.workshop, "pages/leases.md"), "utf8")), { origins: ["human research"], maturity: "exploratory", promotedFrom: [`private note (Zsolt Á., ${id})`] });
    assert.ok(!existsSync(w.vaults.factory), "only the chosen tier was written");
    assert.match((await w.note("show", id)).stdout, /promoted to workshop: pages\/leases\.md/);
    const promoted = (await showRecord(w.storeDir)).filter((e) => e.type === "bench.note-promoted");
    assert.deepEqual(promoted.map((e) => e.data), [{ promotionId: draft.id, tier: "workshop", pages: ["pages/leases.md"], origins: ["human research"] }]);
  });
  // everything outside the private store and the notebook
  mkdirSync(join(w.root, "events"));
  writeFileSync(join(w.root, "events", "events.jsonl"), readFileSync(join(w.host, "events.jsonl")));
  for (const phrase of [PRIVATE, REMOVED]) {
    assert.deepEqual(filesContaining(phrase, [w.storeDir, w.vaults.workshop, w.config, join(w.root, "events")]), []);
    assert.notDeepEqual(filesContaining(phrase, [w.host]), [], "the search finds it where it does belong");
  }
  assert.notDeepEqual(filesContaining(SHARED, [w.vaults.workshop]), []);
  assert.equal(await withReader(w.storeDir, async (r) => (await r.tasks({ kind: "kiln.bench" })).length), 1);
}));

test("team knowledge: the confirmed page is pushed with its labels, once", () => world(async (w) => {
  const [remote, space] = [join(w.root, "remote.git"), join(w.host, "team-space")];
  mkdirSync(remote);
  gitIn(remote, "init", "-q", "--bare");
  mkdirSync(space, { recursive: true });
  gitIn(space, "init", "-q");
  writeFileSync(join(space, "roadmap.md"), "x");
  gitIn(space, "add", "-A");
  gitIn(space, "commit", "-qm", "first");
  gitIn(space, "remote", "add", "origin", remote);
  gitIn(space, "push", "-qu", "origin", "HEAD");
  await withFactory(w, (i) => JSON.stringify({ title: "Leases & co", takeaways: [{ text: "short", notes: [/n-[0-9a-f]{10}/.exec(i.brief!)![0]] }] }), async () => {
    const { id } = json(await w.note("x", "--json"));
    const draft = json(await w.note("promote", id, "--to", "team", "--store", w.storeDir, "--json"));
    const done = await w.note("promote", "--confirm", draft.id, "--json");
    assert.equal(done.code, 0, done.stdout + done.stderr);
    const [page] = json(done).pages;
    assert.equal(page, `knowledge/leases-co-${draft.id}.md`);
    assert.deepEqual(readPageLabels(gitIn(remote, "show", `HEAD:${page}`))?.origins, ["human research"]);
    const n = gitIn(remote, "rev-list", "--count", "HEAD");
    assert.equal((await w.note("promote", "--confirm", draft.id)).code, 0);
    assert.equal(gitIn(remote, "rev-list", "--count", "HEAD"), n);
    assert.equal(readFileSync(join(w.host, "events.jsonl"), "utf8").match(/bench\.note-promoted/g)!.length, 1);
  });
}));
