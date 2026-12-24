// r60 stage 3 (R21, R23, R24): the repaired team space through the real commands, with two real workshops and one real repository. `mal` is a member who writes to the repository with git alone, as every member can.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeTeamPinConsumer } from "#knowledge/team-pin.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { generateKeyPair } from "#team/keys.ts";
import { kiln, type Ran } from "./support/kiln.ts";

interface Workshop { space: string; hostDir: string; run: (...args: string[]) => Promise<Ran>; ok: (...args: string[]) => Promise<string>; events: () => { type: string; data: any }[] }
function workshop(dir: string, name: string): Workshop {
  const [home, hostDir, configDir] = ["home", "host", "config"].map((x) => join(dir, name, x));
  mkdirSync(configDir, { recursive: true });
  const env = { HOME: home, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@test`, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: `${name}@test` };
  const run = (...args: string[]) => kiln(["team", ...args, "--host-dir", hostDir, "--config-dir", configDir], env);
  return {
    space: join(hostDir, "team-space"), hostDir, run,
    ok: async (...args) => { const r = await run(...args, "--by", `human@${name}`); assert.equal(r.code, 0, `${args.join(" ")}\n${r.stdout}${r.stderr}`); return r.stdout + r.stderr; },
    events: () => readFileSync(join(hostDir, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)),
  };
}
const codeIn = (text: string): string => /kiln team trust confirm (\S+)/.exec(text)![1];
/** ann founds, ben joins, confirms and is admitted: two deciders, both must agree. */
async function withTeam(run: (t: { dir: string; ann: Workshop; ben: Workshop; remote: string; mal: (change: (at: string) => void) => void }) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k60-trust-"));
  try {
    const [ann, ben] = [workshop(dir, "ann"), workshop(dir, "ben")];
    await ann.ok("init", "--member", "ann");
    const remote = join(ann.hostDir, "team-space.git");
    await ben.ok("trust", "confirm", codeIn(await ben.ok("join", remote, "--member", "ben")));
    await ann.ok("subscribe");
    await ann.ok("members", "admit", "ben");
    await ann.ok("publish");
    assert.match(await ben.ok("subscribe"), /roadmap changed/);
    let n = 0;
    const mal = (change: (at: string) => void): void => {
      const at = join(dir, `mal-${n++}`);
      const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=mal", "-c", "user.email=mal@test", ...args], { cwd: at, stdio: "pipe" });
      execFileSync("git", ["clone", "-q", remote, at]);
      change(at);
      git("add", "-A");
      git("commit", "-q", "-m", "an ordinary change");
      git("push", "-q");
    };
    await run({ dir, ann, ben, remote, mal });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const headOf = (at: string): any => JSON.parse(/```json\n([\s\S]*?)\n```/.exec(readFileSync(join(at, "roadmap.md"), "utf8"))![1]);
const writeHead = (at: string, head: unknown): void => writeFileSync(join(at, "roadmap.md"), `# The team roadmap\n\n\`\`\`json\n${JSON.stringify(head, null, 2)}\n\`\`\`\n`);

test("until its person confirms the team's deciders, a workshop uses nothing of the team space; the code fits only what was shown", () => withTeam(async ({ dir, remote, ann }) => {
  const cy = workshop(dir, "cy");
  const joined = await cy.ok("join", remote, "--member", "cy");
  assert.match(joined, /compare the keys with a teammate/);
  assert.match(joined, /ann {2}key ([0-9a-f]{4}-){3}[0-9a-f]{4}/);
  for (const args of [["subscribe"], ["publish"], ["claim", "make", "i1"], ["members", "admit", "ann"]]) {
    const r = await cy.run(...args, "--by", "human@cy");
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.stderr, /confirm/);
  }
  const wrong = await cy.run("trust", "confirm", "0000-0000-0000-0000", "--by", "human@cy");
  assert.equal(wrong.code, 1);
  await cy.ok("trust", "confirm", codeIn(joined));
  const e = cy.events().find((x) => x.type === "team.trust-confirmed")!;
  assert.deepEqual([e.data.deciders, e.data.quorum], [["ann", "ben"], 2]);
  await cy.ok("subscribe");
  const taken = await workshop(dir, "dee").run("join", remote, "--member", "ann", "--by", "human@dee");
  assert.equal(taken.code, 1);
  assert.match(taken.stderr, /already has a member "ann"/);
  assert.ok((await ann.run("trust")).stdout.includes("in use here, confirmed by human@ann"));
}));

test("a member who takes over the roadmap, exchanges a key or forges a request changes nothing in another workshop, which says so each time; a decider puts it back", () => withTeam(async ({ ann, ben, mal }) => {
  const evil = generateKeyPair();
  mal((at) => {
    writeFileSync(join(at, "members", "mal.json"), JSON.stringify({ publicKeyPem: evil.publicKeyPem, joinedAt: "x" }));
    writeFileSync(join(at, "members", "ann.json"), JSON.stringify({ publicKeyPem: evil.publicKeyPem, joinedAt: "x" }));
    writeHead(at, { deciders: ["mal"], revoked: [], quorum: 1, items: [{ id: "bad", short: "bad", deps: [] }] });
    mkdirSync(join(at, "requests"), { recursive: true });
    writeFileSync(join(at, "requests", "r1.json"), JSON.stringify({ requestId: "r1", kind: "opinion", from: "ann", to: "ben", feature: "f1", createdAt: "2026-01-01T00:00:00.000Z", signedBy: "ann", signature: "AAAA" }));
  });
  for (let i = 0; i < 2; i++) {
    const said = await ben.ok("subscribe");
    for (const m of [/roadmap\.md is not what the deciders agreed/, /key of "ann" was exchanged/, /request "r1" is not signed by "ann"/]) assert.match(said, m);
  }
  const shown = (await ben.run("trust")).stdout;
  assert.match(shown, /2 of 2 must agree/);
  assert.match(shown, /says something else, which is not used/);
  assert.equal(JSON.parse((await ben.run("request", "list", "--by", "human@ben")).stdout).length, 0);
  assert.match((await ben.run("adopt", "bad", "--store", "/nowhere", "--by", "human@ben")).stderr, /no team-roadmap item "bad"/);
  await ben.ok("trust", "restore");
  await ben.ok("publish");
  assert.doesNotMatch(await ann.ok("subscribe"), /roadmap\.md|key of "ann"/);
  assert.deepEqual(headOf(ann.space).deciders, ["ann", "ben"]);
}));

test("two who publish at once both arrive; the same file changed on both sides waits for a person", () => withTeam(async ({ dir, ann, ben, mal }) => {
  await ann.ok("claim", "make", "i1", "--claim-id", "c-ann");
  await ben.ok("claim", "make", "i2", "--claim-id", "c-ben");
  await ann.ok("publish");
  await ben.ok("publish");
  assert.ok(ben.events().some((e) => e.type === "team.claim-made" && e.data.claimId === "c-ann"), "what the publication had to fetch is recorded like any fetch");
  await ann.ok("subscribe");
  assert.deepEqual(JSON.parse((await ann.run("claim", "list", "--by", "human@ann")).stdout).map((c: any) => c.claimId).sort(), ["c-ann", "c-ben"]);

  const vault = join(dir, "vault");
  mkdirSync(vault);
  writeFileSync(join(vault, "page.md"), "ben's text\n");
  mal((at) => { mkdirSync(join(at, "knowledge"), { recursive: true }); writeFileSync(join(at, "knowledge", "page.md"), "another text\n"); });
  const send = ["knowledge", "publish", "--feature", "f1", "--page", "page.md", "--vault-path", vault];
  const waits = await ben.run(...send, "--by", "human@ben");
  assert.equal(waits.code, 1);
  assert.match(waits.stderr, /knowledge\/page\.md[\s\S]*--keep mine or --keep theirs/);
  await ben.ok(...send, "--keep", "mine");
  await ann.ok("subscribe");
  assert.equal(readFileSync(join(ann.space, "knowledge", "page.md"), "utf8"), "ben's text\n");
}));

test("after a feature was admitted, team knowledge still arrives; an inner repository of an earlier KILN is named with what to do; a link is neither followed nor written through", () => withTeam(async ({ dir, ann, ben, mal }) => {
  const [vault, source, secret] = [join(dir, "vault"), join(dir, "source"), join(dir, "secret.txt")];
  await ensureVault(vault);
  mkdirSync(source);
  writeFileSync(join(source, "story.md"), "a story\n");
  writeFileSync(join(source, "trap.md"), "ben's page\n");
  writeFileSync(secret, "secret\n");
  mal((at) => { mkdirSync(join(at, "knowledge", "concept"), { recursive: true }); symlinkSync(secret, join(at, "knowledge", "trap.md")); writeFileSync(join(at, "knowledge", "concept", "v.md"), "unchecked"); writeFileSync(join(at, "knowledge", "kept.md"), "kept\n"); });
  assert.match(await ben.ok("subscribe"), /trap\.md" is a link/);
  assert.ok(lstatSync(join(ben.space, "knowledge", "trap.md")).isFile());

  // the pin at an admission, as the owner runs it; also when the copy was made by an earlier KILN and still holds a real link
  symlinkSync(secret, join(ben.space, "knowledge", "old-link.md"));
  const consumer = makeTeamPinConsumer(vault, join(ben.space, "knowledge"));
  const settled = (n: number) => ({ type: "gate.settled", subject: `gate:feat${n}:gate0:1`, data: {} }) as never;
  for (const n of [1, 2]) await consumer.deliver!([settled(n)], new AbortController().signal);
  assert.equal(readFileSync(join(vault, "team", "kept.md"), "utf8"), "kept\n");
  assert.ok(!existsSync(join(vault, "team", "old-link.md")) && !existsSync(join(vault, "team", "concept")) && !existsSync(join(ben.space, "knowledge", ".git")));
  rmSync(join(ben.space, "knowledge", "old-link.md"));

  const publish = (page: string) => ["knowledge", "publish", "--feature", "f1", "--page", page, "--vault-path", source];
  await ben.ok(...publish("story.md"));
  await ann.ok("subscribe");
  assert.equal(readFileSync(join(ann.space, "knowledge", "story.md"), "utf8"), "a story\n");
  await ben.ok(...publish("trap.md"));
  assert.equal(readFileSync(secret, "utf8"), "secret\n", "nothing outside the team space was written");
  assert.equal((await ben.run("knowledge", "check")).code, 0);

  execFileSync("git", ["init", "-q", join(ben.space, "knowledge")]);
  const check = await ben.run("knowledge", "check");
  assert.equal(check.code, 1);
  assert.match(check.stderr, /knowledge\/ is a git repository of its own[\s\S]*Move/);
  writeFileSync(join(source, "next.md"), "next\n");
  assert.match((await ben.run(...publish("next.md"), "--by", "human@ben")).stderr, /cannot reach the team/);
  renameSync(join(ben.space, "knowledge", ".git"), join(dir, "moved.git"));
  await ben.ok(...publish("next.md"));
  await ann.ok("subscribe");
  assert.equal(readFileSync(join(ann.space, "knowledge", "next.md"), "utf8"), "next\n");
}));
