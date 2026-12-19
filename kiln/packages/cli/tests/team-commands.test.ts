// `kiln team init|join|members|subscribe|publish|roadmap|rules` (r38, T019/T022/T025/T027): end-to-end across
// TWO real workshops — separate `HOME` (so each gets its own private key under `defaultPrivateKeyPath`),
// separate `--host-dir`/`--config-dir`, a real bare git remote neither ever touches directly. Everything here
// is the real CLI as a subprocess (`support/kiln.ts`), never the library functions directly — `roadmap-
// quorum.test.ts`/`git.test.ts`/`subscribe-publish.test.ts` already cover those at the unit level.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiln, startKilnOwner } from "./support/kiln.ts";

interface Workshop {
  home: string;
  hostDir: string;
  configDir: string;
  env: Record<string, string>;
}

function workshop(dir: string, name: string): Workshop {
  const home = join(dir, `${name}-home`);
  const hostDir = join(dir, `${name}-host`);
  const configDir = join(dir, `${name}-config`);
  // HOME is overridden (isolating `defaultPrivateKeyPath`'s own key storage per workshop) so git's own
  // identity lookup has no `~/.gitconfig` to find — these four are the real git commit's own author/committer
  // identity, distinct from `--by`'s own durable-event actor string.
  const gitIdentity = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@test`, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: `${name}@test` };
  mkdirSync(configDir, { recursive: true });
  return { home, hostDir, configDir, env: { HOME: home, ...gitIdentity } };
}

function events(hostDir: string): any[] {
  try {
    return readFileSync(join(hostDir, "events.jsonl"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

test("init founds a team space; join registers a pending member; admit (self-quorum) then publish makes the second workshop a decider on subscribe", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k38-team-cli-"));
  try {
    const a = workshop(dir, "a");
    const b = workshop(dir, "b");

    const initResult = await kiln(["team", "init", "--member", "zsolt", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(initResult.code, 0, initResult.stdout + initResult.stderr);
    assert.match(initResult.stdout, /founded team space/);
    assert.ok(events(a.hostDir).some((e) => e.type === "team.member-joined" && e.data.memberId === "zsolt" && e.data.decider === true));

    const remote = join(a.hostDir, "team-space.git");
    const joinResult = await kiln(["team", "join", remote, "--member", "mira", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(joinResult.code, 0, joinResult.stdout + joinResult.stderr);
    assert.ok(events(b.hostDir).some((e) => e.type === "team.member-joined" && e.data.memberId === "mira" && e.data.decider === false));

    // zsolt's own subscribe sees mira's pending join request.
    const subA1 = await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(subA1.code, 0, subA1.stdout + subA1.stderr);
    assert.match(subA1.stdout, /1 new member/);

    // zsolt admits mira — current quorum is 1-of-1, so zsolt's own self-vote takes effect immediately.
    const admit = await kiln(["team", "members", "admit", "mira", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(admit.code, 0, admit.stdout + admit.stderr);
    assert.match(admit.stdout, /took effect immediately/);

    const publishA = await kiln(["team", "publish", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(publishA.code, 0, publishA.stdout + publishA.stderr);
    assert.match(publishA.stdout, /published:/);
    assert.ok(events(a.hostDir).some((e) => e.type === "team.published"));

    const subB = await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(subB.code, 0, subB.stdout + subB.stderr);
    assert.match(subB.stdout, /roadmap changed/);
    assert.ok(events(b.hostDir).some((e) => e.type === "team.roadmap-changed"), JSON.stringify(events(b.hostDir)));
    assert.ok(!events(b.hostDir).some((e) => e.type === "team.subscribed" && typeof e.data.mismatch === "string"), "mira's subscribe must find no mismatch — zsolt's admit was genuinely quorum-backed");

    // now 2 deciders, quorum 2-of-2: a roadmap propose by mira alone stays pending until zsolt also votes.
    const roadmapFile = join(dir, "roadmap-proposal.json");
    const { writeFileSync } = await import("node:fs");
    const headB = JSON.parse(readFileSync(join(b.hostDir, "team-space", "roadmap.md"), "utf8").match(/```json\n([\s\S]*?)\n```/)![1]);
    writeFileSync(roadmapFile, JSON.stringify({ ...headB, items: [{ id: "shared-1", short: "a team-roadmap item", deps: [] }] }));
    const proposeB = await kiln(["team", "roadmap", "propose", "--file", roadmapFile, "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(proposeB.code, 0, proposeB.stdout + proposeB.stderr);
    const proposalId = proposeB.stdout.match(/proposal (\S+) recorded/)![1];

    const publishB = await kiln(["team", "publish", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(publishB.code, 0, publishB.stdout + publishB.stderr);

    const subA2 = await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(subA2.code, 0, subA2.stdout + subA2.stderr);

    const voteA = await kiln(["team", "roadmap", "vote", proposalId, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(voteA.code, 0, voteA.stdout + voteA.stderr);
    assert.match(voteA.stdout, /took effect/);

    // zsolt proposes revoking mira — current quorum is still 2-of-2 (set when mira was admitted), so zsolt's
    // own self-vote alone is NOT enough: revoking needs the SAME quorum as any other roadmap change, so one
    // decider cannot unilaterally revoke another once quorum is 2 (FR-013/FR-031's own "no different rule").
    const revokePropose = await kiln(["team", "members", "revoke", "mira", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(revokePropose.code, 0, revokePropose.stdout + revokePropose.stderr);
    assert.match(revokePropose.stdout, /1 of 2 signatures so far/);
    const revokeProposalId = revokePropose.stdout.match(/proposal (\S+) recorded/)![1];

    // mira, still a non-revoked decider at the moment she votes, signs the SAME proposal — reaching 2-of-2.
    const publishA2 = await kiln(["team", "publish", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(publishA2.code, 0, publishA2.stdout + publishA2.stderr);
    const subB2 = await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(subB2.code, 0, subB2.stdout + subB2.stderr);
    const voteB = await kiln(["team", "roadmap", "vote", revokeProposalId, "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(voteB.code, 0, voteB.stdout + voteB.stderr);
    assert.match(voteB.stdout, /took effect/);
    assert.ok(events(b.hostDir).some((e) => e.type === "team.key-revoked" && e.data.memberId === "mira"));
    const roadmapAfterRevoke = JSON.parse(readFileSync(join(b.hostDir, "team-space", "roadmap.md"), "utf8").match(/```json\n([\s\S]*?)\n```/)![1]);
    assert.deepEqual(roadmapAfterRevoke.revoked, ["mira"]);

    // `kiln team adopt` — the team roadmap's own `shared-1` item (proposed by mira, applied locally on A by
    // zsolt's own earlier vote) becomes an ordinary, person-authored row on a REAL factory, over the live
    // owner channel, naming its team-roadmap source (FR-036). `kiln owner` needs a full, valid kiln.config/
    // (roles/tiers/models) to start at all — copied into `a.configDir` ALONGSIDE the `team.yaml` already
    // written there by `kiln team init`, so one config dir serves both.
    const { cpSync } = await import("node:fs");
    const validFixture = new URL("../../../fixtures/kiln.config-valid", import.meta.url).pathname;
    for (const entry of ["agents", "providers", "tiers.yaml", "models.yaml"]) cpSync(join(validFixture, entry), join(a.configDir, entry), { recursive: true });

    const factoryStore = join(dir, "factory-store");
    const owner = startKilnOwner(factoryStore, a.env, 20_000, a.configDir, ["--host-dir", a.hostDir]);
    try {
      await owner.ready;
      const adopt = await kiln(["team", "adopt", "shared-1", "--store", factoryStore, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
      assert.equal(adopt.code, 0, adopt.stdout + adopt.stderr);
      const adopted = JSON.parse(adopt.stdout);
      assert.equal(adopted.result.rowId, "shared-1");

      const shown = await kiln(["record", "show", "--store", factoryStore]);
      const events = shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const rowDoc = events.find((e: any) => String(e.type).startsWith("roadmap.row"));
      assert.ok(rowDoc, `no roadmap row event committed\n${JSON.stringify(events, null, 2)}`);
    } finally {
      owner.kill();
      await owner.exited;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
