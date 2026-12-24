// r60 stage 3 (T092, T095–T097; SC-011, SC-012, SC-015): one concept set for a team through the real commands: two workshops with a factory each, one repository between them, and nothing else shared.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openConceptWriter } from "#durable/concept/commands.ts";
import { readConcept } from "#durable/concept/documents.ts";
import { showRecord } from "#durable/record/tools.ts";
import { needTrust } from "#team/trust.ts";
import { BenchStore } from "#bench/store.ts";
import { contentDigest, parsePage, renderPage, type ConceptPage } from "#knowledge/concepts/page.ts";
import { checkPage, takeIn } from "../src/concept-team.ts";
import { VISION } from "../../knowledge/tests/support/concepts.ts";
import { json, kiln, type Ran } from "./support/kiln.ts";
import { makeWorld, type World } from "./support/research.ts";

interface Shop { w: World; name: string; vault: string; space: string; team(...a: string[]): Promise<string>; run(...a: string[]): Promise<Ran>; ok(...a: string[]): Promise<string>; data(...a: string[]): Promise<any>; approve(name: string, text: string, ...more: string[]): Promise<Ran>; revise(name: string, change: (t: string) => string): Promise<Ran>; close(): void }
function shop(name: string): Shop {
  const w = makeWorld(), vault = join(w.root, "wiki");
  writeFileSync(join(w.config, "workshop.yaml"), `name: ${name}\nowner: ${name}\nroles: [operator, decider, curator]\n`);
  const env = { HOME: join(w.root, "home"), GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@test`, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: `${name}@test` };
  const said = (r: Ran, a: string[]): string => { assert.equal(r.code, 0, `${name}: ${a.join(" ")}\n${r.stdout}${r.stderr}`); return r.stdout + r.stderr; };
  const run = (...a: string[]) => kiln(["concept", ...a, "--store", w.storeDir, "--vault-path", vault, "--host-dir", w.host, "--config-dir", w.config, "--by", name], env);
  const data = async (...a: string[]) => { const r = await run(...a, "--json"); assert.ok(r.stdout.trim() !== "", `${a.join(" ")}\n${r.stderr}`); return json(r); };
  const approve = async (c: string, ...more: string[]) => run("approve", c, "--digest", (await data("check", c)).digest, ...more);
  return {
    w, name, vault, space: join(w.host, "team-space"), run, data, close: () => w.remove(),
    ok: async (...a) => said(await run(...a), a),
    team: async (...a) => said(await kiln(["team", ...a, "--host-dir", w.host, "--config-dir", w.config, "--by", `human@${name}`], env), a),
    approve: async (c, text, ...more) => { const file = join(w.root, `${c}.md`); writeFileSync(file, text); await data("start", c, "--from", file); return approve(c, ...more); },
    revise: async (c, change) => { const { path } = await data("start", c); writeFileSync(path, change(readFileSync(path, "utf8"))); return approve(c); },
  };
}
const page = (title: string, text: string): string => `# ${title}\n\n## What it is\n\n${text}\n\n**In one sentence:** ${title}.\n`;
const codeIn = (text: string): string => /kiln team trust confirm (\S+)/.exec(text)![1];
async function withShops(run: (t: { ann: Shop; ben: Shop; remote: string }) => Promise<void>): Promise<void> {
  const [ann, ben] = [shop("ann"), shop("ben")];
  try {
    await ann.team("init", "--member", "ann");
    const remote = join(ann.w.host, "team-space.git");
    await ben.team("trust", "confirm", codeIn(await ben.team("join", remote, "--member", "ben")));
    await ann.team("subscribe"); await ann.team("members", "admit", "ben"); await ann.team("publish"); await ben.team("subscribe");
    const done = await ann.approve("capture", page("Capture", "A note is kept for thirty days."));
    assert.equal(done.code, 0, done.stdout + done.stderr);
    await run({ ann, ben, remote });
  } finally { ann.close(); ben.close(); }
}
const eventsOf = (s: Shop): Promise<string[]> => showRecord(s.w.storeDir).then((all) => all.map((e) => e.type));
/** Everything the team's repository ever held. */
const allOf = (remote: string): string => execFileSync("git", ["log", "-p", "--all", "--format=%an %s %b"], { cwd: remote, encoding: "utf8", maxBuffer: 1 << 26 });
const shared = async (t: { ann: Shop; ben: Shop }): Promise<void> => { await t.ann.ok("team", "share", "capture", "--yes"); await t.ann.ok("team", "use"); await t.ben.ok("team", "use"); };

test("what goes is shown first; the other workshop reads it once its person says so, and its own set comes back when they leave", () => withShops(async ({ ann, ben, remote }) => {
  await ben.approve("offline", page("Offline", "Ben's own page."));
  const first = await ann.run("team", "share", "capture");
  assert.equal(first.code, 1);
  assert.match(first.stdout, /named in it: ann/);
  assert.doesNotMatch(allOf(remote), /thirty days/, "nothing went before --yes");
  assert.match(await ann.ok("team", "share", "capture", "--yes"), /version 1 in the team[\s\S]*still reads its own set/);
  await ben.team("subscribe");
  assert.equal((await ben.data("list")).source, "own", "a fetch changes nothing of what a factory reads");
  assert.match(await ben.ok("team", "use"), /reads the team's set from now on: capture 1/);
  const now = await ben.data("list");
  assert.deepEqual([now.source, now.concepts.map((c: any) => [c.name, c.version, c.owner])], ["team", [["capture", 1, "human@ann"]]]);
  assert.match((await ben.data("show", "capture", "--approved")).text, /thirty days/);
  await ben.ok("team", "leave");
  assert.deepEqual((await ben.data("list")).concepts.map((c: any) => c.name), ["offline"]);
}));

test("a shared page changes with its owner's signature: the others see who revises it, and nothing of the draft", () => withShops(async (t) => {
  const { ann, ben, remote } = t;
  await shared(t);
  const before = await eventsOf(ann);
  const { path } = await ben.data("start", "capture");
  const text = readFileSync(path, "utf8");
  writeFileSync(path, text.replace("thirty days", "PLANTED-DRAFT days"));
  await ben.data("check", "capture");
  const bench = new BenchStore(ben.w.host);
  try { bench.addConceptTurn(bench.openConcept("alpha", "capture")!.id, { task: "talk" }, "PLANTED-TALK"); } finally { bench.close(); }
  assert.match(await ann.ok("team", "list"), /ben is revising it since/);
  assert.doesNotMatch(allOf(remote), /PLANTED/);
  writeFileSync(path, text.replace("thirty days", "sixty days"));
  const signed = await ben.run("approve", "capture", "--digest", (await ben.data("check", "capture")).digest);
  assert.match(signed.stdout, /proposal \S+: it waits for ann/, signed.stdout + signed.stderr);
  assert.equal((await ben.data("list")).concepts[0].version, 1, "nothing is in force yet");
  const [p] = (await ann.data("team", "list")).proposals;
  assert.deepEqual([p.concept, p.by, p.asked], ["capture", "ben", ["ann"]]);
  const seen = await ann.data("team", "agree", p.id);
  assert.equal(seen.signed, false);
  const shown = await ann.run("team", "agree", p.id);
  assert.match(shown.stdout, /It says: as it should be\. Named in it: ann, ben\n {2}i1 {2}from you \(ann\); worded by ann, changed by ben/);
  assert.match(shown.stdout, /- A note is kept for thirty days\.\n {2}\+ A note is kept for sixty days\./);
  assert.match(await ann.ok("team", "agree", p.id, "--digest", seen.digest), /in force/);
  assert.match(await ben.ok("team", "list"), /capture +version 2[\s\S]*/);
  for (const s of [ann, ben]) assert.deepEqual((await s.data("list")).concepts.map((c: any) => [c.name, c.version, c.yourDraft]), [["capture", 2, false]], s.name);
  // SC-011: neither the draft on the way nor what was said about it is anywhere but with ben
  const events = [ann, ben].map((s) => readFileSync(join(s.w.host, "events.jsonl"), "utf8")).join(), vaults = [ann, ben].map((s) => allOf(s.vault)).join();
  for (const text of [allOf(remote), events, vaults, JSON.stringify(await showRecord(ann.w.storeDir)), JSON.stringify(await showRecord(ben.w.storeDir))]) assert.doesNotMatch(text, /PLANTED/);
  // SC-012: what ben did reached ann's factory as a version of a page, and as nothing else
  const after = (await eventsOf(ann)).slice(before.length);
  assert.ok(after.length > 0 && after.every((x) => ["team.concept-agreed", "command.accepted"].includes(x) || x.startsWith("concept.")), after.join());
}));

test("a text made from an older version is refused; one that cannot be sent waits, and counts once it has arrived", () => withShops(async (t) => {
  const { ann, ben, remote } = t;
  await shared(t);
  const mine = await ann.data("start", "capture");
  assert.match((await ben.run("start", "capture")).stdout, /ann is revising "capture" too/);
  writeFileSync(mine.path, readFileSync(mine.path, "utf8").replace("thirty", "forty"));
  assert.match((await ann.run("approve", "capture", "--digest", (await ann.data("check", "capture")).digest)).stdout, /Approved: capture, version 2\. The team has it/);
  const late = await ben.run("approve", "capture", "--digest", (await ben.data("check", "capture")).digest);
  assert.equal(late.code, 1);
  assert.match(late.stdout + late.stderr, /at version 2 in the team now/);
  renameSync(remote, `${remote}.away`);
  const waits = await ann.revise("capture", (x) => x.replace("forty", "fifty"));
  assert.equal(waits.code, 1);
  assert.match(waits.stdout, /Signed, not published yet/);
  assert.equal((await ann.data("list")).concepts[0].version, 2, "not in force before the team has it");
  renameSync(`${remote}.away`, remote);
  await ann.team("publish");
  assert.deepEqual((await ann.data("list")).concepts.map((c: any) => [c.version, c.yourDraft]), [[3, false]]);
  await ben.ok("team", "list");
  assert.match((await ben.data("show", "capture", "--approved")).text, /fifty days/);
}));

test("a vision needs the deciders; an owner hands a page on; what is restricted or looks like a secret does not go", () => withShops(async (t) => {
  const { ann, ben } = t;
  assert.equal((await ann.approve("vision", `${VISION.replace("Building inspectors.", "Building inspectors. [[capture]]")}`)).code, 0);
  assert.match(await ann.ok("team", "share", "vision", "capture", "--yes"), /vision: sent, proposal \S+: it waits for ben/);
  const [p] = (await ben.data("team", "list")).proposals;
  await ben.ok("team", "agree", p.id, "--digest", (await ben.data("team", "agree", p.id)).digest);
  assert.match(await ben.ok("team", "use"), /capture 1, vision 1/);
  await ann.ok("team", "use");
  assert.match(await ann.ok("team", "owner", "capture", "--to", "ben"), /ben's in the team now/);
  await ben.ok("team", "list");
  assert.equal((await ben.data("list")).concepts.find((c: any) => c.name === "capture").owner, "human@ben");
  assert.match((await ann.run("owner", "capture", "--to", "ben")).stderr, /kiln concept team owner capture/);
  await ann.ok("team", "leave");
  const own = await ann.approve("prices", page("Prices", "Ten a month. [[capture]]"));
  assert.equal(own.code, 0, own.stdout + own.stderr);
  const at = join(ann.vault, "pages", "concept", "docs", "prices.md");
  writeFileSync(at, readFileSync(at, "utf8").replace("---\n", "---\nrestricted: true\n"));
  execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@test", "commit", "-qam", "restricted"], { cwd: ann.vault });
  const no = await ann.run("team", "share", "prices", "--yes");
  assert.equal(no.code, 1);
  assert.match(no.stderr, /prices: it holds something marked restricted/);
  // the same check for what a member sends and for what anybody sent
  const page1 = parsePage((await ben.data("show", "capture", "--approved")).text)!, as = (p: ConceptPage, more = "") => checkPage({ concept: p.concept, version: p.version, digest: contentDigest(p), text: renderPage(p) + more });
  assert.equal(as(page1), undefined);
  assert.match(as({ ...page1, body: `${page1.body}\n\napi_key = "${"sk-" + "a1B2c3D4".repeat(5)}"` })!, /looks like a secret/);
  assert.match(as(page1, "\nOne line more.\n")!, /more than a concept page has/);
}));

test("a stop between the page and the record leaves one commit and one version", () => withShops(async (t) => {
  const { ann, ben } = t;
  await ann.ok("team", "share", "capture", "--yes");
  await ben.team("subscribe");
  const writer = await openConceptWriter(ben.w.storeDir), trust = needTrust(ben.space);
  try {
    const stops = { snapshot: writer.snapshot, record: async () => { throw new Error("stopped here"); } };
    await assert.rejects(takeIn({ vault: ben.vault, writer: stops }, ben.space, trust, "human@ben"), /stopped here/);
    assert.ok(existsSync(join(ben.vault, "team", "concepts", "capture.md")));
    for (const n of [1, 0]) assert.equal((await takeIn({ vault: ben.vault, writer }, ben.space, trust, "human@ben")).taken.length, n);
    assert.equal((await readConcept(writer.snapshot, "capture", "team"))!.versions.length, 1);
    assert.equal(execFileSync("git", ["log", "--oneline", "--", "team/concepts/capture.md"], { cwd: ben.vault, encoding: "utf8" }).trim().split("\n").length, 1);
  } finally { await writer.close(); }
}));
