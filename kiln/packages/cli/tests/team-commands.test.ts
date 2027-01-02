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
import { fileURLToPath } from "node:url";
import { kiln, startKilnOwner } from "./support/kiln.ts";

const DEMO_BRIEF = fileURLToPath(new URL("../../../fixtures/demo-brief.json", import.meta.url));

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

/** A joiner confirms the team's deciders once, with the code that `kiln team trust` shows (r60 stage 3). */
async function confirmTeam(w: Workshop): Promise<void> {
  const at = ["--host-dir", w.hostDir, "--config-dir", w.configDir];
  const shown = await kiln(["team", "trust", ...at], w.env);
  const code = /kiln team trust confirm (\S+)/.exec(shown.stdout)?.[1];
  assert.ok(code, shown.stdout + shown.stderr);
  const done = await kiln(["team", "trust", "confirm", code, "--by", "human@test", ...at], w.env);
  assert.equal(done.code, 0, done.stdout + done.stderr);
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
    await confirmTeam(b);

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

    const shown = await kiln(["team", "roadmap", "show", proposalId, "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env); // r70: as its help says, reading asks for nobody's name
    assert.equal(shown.code, 0, shown.stdout + shown.stderr);
    assert.match(shown.stdout, /a team-roadmap item/);

    const voteA = await kiln(["team", "roadmap", "vote", proposalId, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(voteA.code, 0, voteA.stdout + voteA.stderr);
    assert.match(voteA.stdout, /took effect/);
    assert.match(voteA.stdout, /"items": \[\] → \[\{"id":"shared-1"/, "a vote shows what it is a vote for");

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

      // `kiln team hand-over` (PPL-1/HITL-4, research.md R5) — the in-workshop case, over the SAME live
      // owner channel: granting mira Decider first (the roster-refusal path itself is already covered, with
      // a real roster, by `durable/tests/gate/hand-over.test.ts`), applied once the gate is open, and a
      // repeat of the SAME hand-over is a repeat, never a second event. `kiln roster grant` needs a real
      // `workshop.yaml` to already exist (normally `kiln init`'s own job) — written here directly, the SAME
      // `writeWorkshopConfig` real commit site `server/setup/registry.ts` itself uses.
      const { writeWorkshopConfig } = await import("#record/config/read.ts");
      writeWorkshopConfig(a.configDir, { name: "a", owner: "human@zsolt", roles: ["Decider", "Operator", "Curator", "Observer", "Auditor"], keyId: "k1", publicKey: "pk", privateKeyPath: "/pk" });
      const grant = await kiln(["roster", "grant", "human@mira", "--role", "Decider", "--by", "human@zsolt", "--config-dir", a.configDir, "--host-dir", a.hostDir]);
      assert.equal(grant.code, 0, grant.stdout + grant.stderr);

      const opened = await kiln(["gate", "open", "--store", factoryStore, "--key", "o1", "--gate", "gate:feat1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", DEMO_BRIEF, "--by", "factory"], a.env);
      assert.equal(opened.code, 0, opened.stdout + opened.stderr);

      const handOver = await kiln(["team", "hand-over", "gate:feat1:gate0:1", "--to", "human@mira", "--by", "human@zsolt", "--store", factoryStore, "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
      assert.equal(handOver.code, 0, handOver.stdout + handOver.stderr);
      const handedOver = JSON.parse(handOver.stdout);
      assert.equal(handedOver.status, "applied");
      assert.equal(handedOver.to, "human@mira");

      const repeat = await kiln(["team", "hand-over", "gate:feat1:gate0:1", "--to", "human@mira", "--by", "human@zsolt", "--store", factoryStore, "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
      assert.equal(JSON.parse(repeat.stdout).status, "repeat");
    } finally {
      owner.kill();
      await owner.exited;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("r39 (TEAM-4/TEAM-5): claim make/refine/release/list and request send/respond/revoke/list round-trip across two real workshops; a protected-path rule makes a second workshop's overlapping claim exclusive and refuses a conflicting one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-team-cli-"));
  try {
    const a = workshop(dir, "a");
    const b = workshop(dir, "b");

    const initResult = await kiln(["team", "init", "--member", "zsolt", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(initResult.code, 0, initResult.stdout + initResult.stderr);

    const remote = join(a.hostDir, "team-space.git");
    const joinResult = await kiln(["team", "join", remote, "--member", "mira", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(joinResult.code, 0, joinResult.stdout + joinResult.stderr);
    await confirmTeam(b);

    // a protected-path rule, proposed and self-voted WHILE zsolt is still the sole decider (1-of-1, effective
    // immediately) — the SAME "admit mira while quorum is still 1" ordering the test above already relies on.
    const rulesFile = join(dir, "rules-proposal.json");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(rulesFile, JSON.stringify({ rules: [{ kind: "protected-path", path: "shared/**", owner: "zsolt" }] }));
    const proposeRules = await kiln(["team", "rules", "propose", "--file", rulesFile, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(proposeRules.code, 0, proposeRules.stdout + proposeRules.stderr);
    const rulesProposalId = proposeRules.stdout.match(/proposal (\S+) recorded/)![1];
    // `propose` only proposes+self-votes — reaching quorum and applying needs its own explicit `vote` call,
    // even for a solo decider (the SAME two-step `roadmap propose`/`vote` contract the test above exercises).
    const voteRules = await kiln(["team", "rules", "vote", rulesProposalId, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(voteRules.code, 0, voteRules.stdout + voteRules.stderr);
    assert.match(voteRules.stdout, /took effect/);

    await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    const admit = await kiln(["team", "members", "admit", "mira", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(admit.code, 0, admit.stdout + admit.stderr);
    assert.match(admit.stdout, /took effect immediately/);

    const publishA = await kiln(["team", "publish", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(publishA.code, 0, publishA.stdout + publishA.stderr);

    const subB = await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(subB.code, 0, subB.stdout + subB.stderr);
    assert.match(subB.stdout, /rules changed/);

    // mira claims and refines "shared/stuff.ts" — hitting the protected "shared/**" rule makes it exclusive.
    const makeB = await kiln(["team", "claim", "make", "item-2", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(makeB.code, 0, makeB.stdout + makeB.stderr);
    const claimIdB = makeB.stdout.match(/claim "([^"]+)" made/)![1];
    const refineB = await kiln(["team", "claim", "refine", claimIdB, "--paths", "shared/stuff.ts", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(refineB.code, 0, refineB.stdout + refineB.stderr);
    assert.match(refineB.stdout, /exclusive/);
    assert.ok(events(b.hostDir).some((e) => e.type === "team.claim-refined" && e.data.kind === "exclusive"));

    const publishB = await kiln(["team", "publish", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(publishB.code, 0, publishB.stdout + publishB.stderr);
    const subA = await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(subA.code, 0, subA.stdout + subA.stderr);

    // zsolt now sees mira's exclusive claim on "shared/**" — his own overlapping claim refuses at refine time.
    const makeA = await kiln(["team", "claim", "make", "item-3", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(makeA.code, 0, makeA.stdout + makeA.stderr);
    const claimIdA = makeA.stdout.match(/claim "([^"]+)" made/)![1];
    const refineA = await kiln(["team", "claim", "refine", claimIdA, "--paths", "shared/other.ts", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(refineA.code, 1, refineA.stdout + refineA.stderr);
    assert.match(refineA.stderr, /already held exclusively by workshop "mira"/);

    // an UNrelated path refines cleanly, stays advisory, and lists.
    const refineA2 = await kiln(["team", "claim", "refine", claimIdA, "--paths", "src/unrelated.ts", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(refineA2.code, 0, refineA2.stdout + refineA2.stderr);
    assert.match(refineA2.stdout, /advisory/);
    const listA = await kiln(["team", "claim", "list", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(listA.code, 0, listA.stdout + listA.stderr);
    assert.ok(JSON.parse(listA.stdout).some((c: any) => c.claimId === claimIdA));

    const releaseA = await kiln(["team", "claim", "release", claimIdA, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(releaseA.code, 0, releaseA.stdout + releaseA.stderr);
    assert.ok(events(a.hostDir).some((e) => e.type === "team.claim-released" && e.data.claimId === claimIdA));

    // requests: zsolt asks mira's opinion, over the SAME real publish/subscribe path every other team-space
    // file uses — mira cannot respond until her own clone has actually pulled the request zsolt sent.
    const send1 = await kiln(["team", "request", "send", "--kind", "opinion", "--to", "mira", "--feature", "feat-1", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(send1.code, 0, send1.stdout + send1.stderr);
    const requestId1 = send1.stdout.match(/request "([^"]+)" sent/)![1];
    assert.ok(events(a.hostDir).some((e) => e.type === "team.request-sent" && e.data.requestId === requestId1));
    await kiln(["team", "publish", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    const subB2 = await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(subB2.code, 0, subB2.stdout + subB2.stderr);
    // `team.request-received` is recorded by the RECEIVING workshop's own subscribe pull, never fabricated
    // on the sender's own log.
    assert.ok(events(b.hostDir).some((e) => e.type === "team.request-received" && e.data.requestId === requestId1));

    const respond1 = await kiln(["team", "request", "respond", requestId1, "--decision", "looks good", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(respond1.code, 0, respond1.stdout + respond1.stderr);
    assert.ok(events(b.hostDir).some((e) => e.type === "team.response-signed" && e.data.requestId === requestId1));
    await kiln(["team", "publish", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);

    const listReq = await kiln(["team", "request", "list", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(listReq.code, 0, listReq.stdout + listReq.stderr);
    assert.ok(JSON.parse(listReq.stdout).some((r: any) => r.requestId === requestId1));

    // a second request zsolt revokes before mira ever sees it — her own clone never pulled it, so a later
    // response attempt (simulated here on zsolt's own clone, standing in for "no response exists yet") refuses.
    const send2 = await kiln(["team", "request", "send", "--kind", "opinion", "--to", "mira", "--feature", "feat-2", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(send2.code, 0, send2.stdout + send2.stderr);
    const requestId2 = send2.stdout.match(/request "([^"]+)" sent/)![1];
    const revoke2 = await kiln(["team", "request", "revoke", requestId2, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(revoke2.code, 0, revoke2.stdout + revoke2.stderr);
    assert.ok(events(a.hostDir).some((e) => e.type === "team.request-revoked" && e.data.requestId === requestId2));
    const respondAfterRevoke = await kiln(["team", "request", "respond", requestId2, "--decision", "too late", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(respondAfterRevoke.code, 1, respondAfterRevoke.stdout + respondAfterRevoke.stderr);
    assert.match(respondAfterRevoke.stderr, /revoked/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("r39 (TEAM-7, T043): kiln team knowledge publish copies a named vault page into the team space's own knowledge/ directory, commits+pushes it in one act, and is read by a REAL second workshop after subscribe", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-knowledge-"));
  try {
    const a = workshop(dir, "zsolt");
    const b = workshop(dir, "mira");
    const initResult = await kiln(["team", "init", "--member", "zsolt", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(initResult.code, 0, initResult.stdout + initResult.stderr);
    const remote = join(a.hostDir, "team-space.git");
    const join1 = await kiln(["team", "join", remote, "--member", "mira", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(join1.code, 0, join1.stdout + join1.stderr);
    await confirmTeam(b);
    const subA1 = await kiln(["team", "subscribe", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(subA1.code, 0, subA1.stdout + subA1.stderr);
    const admit = await kiln(["team", "members", "admit", "mira", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(admit.code, 0, admit.stdout + admit.stderr);
    await kiln(["team", "publish", "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);

    const { writeFileSync } = await import("node:fs");
    const vaultPath = join(dir, "fake-vault");
    mkdirSync(vaultPath, { recursive: true });
    writeFileSync(join(vaultPath, "feature-story.md"), "# feat-1's own story\n\nit shipped.\n");

    const missing = await kiln(["team", "knowledge", "publish", "--feature", "feat-1", "--page", "no-such-page.md", "--vault-path", vaultPath, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(missing.code, 1, missing.stdout + missing.stderr);
    assert.match(missing.stderr, /no such page/);

    const publishKnowledge = await kiln(["team", "knowledge", "publish", "--feature", "feat-1", "--page", "feature-story.md", "--vault-path", vaultPath, "--by", "human@zsolt", "--host-dir", a.hostDir, "--config-dir", a.configDir], a.env);
    assert.equal(publishKnowledge.code, 0, publishKnowledge.stdout + publishKnowledge.stderr);
    assert.ok(events(a.hostDir).some((e) => e.type === "team.knowledge-published" && e.data.feature === "feat-1" && e.data.page === "feature-story.md"));
    assert.equal(readFileSync(join(a.hostDir, "team-space", "knowledge", "feature-story.md"), "utf8"), "# feat-1's own story\n\nit shipped.\n");

    const subB = await kiln(["team", "subscribe", "--by", "human@mira", "--host-dir", b.hostDir, "--config-dir", b.configDir], b.env);
    assert.equal(subB.code, 0, subB.stdout + subB.stderr);
    assert.equal(readFileSync(join(b.hostDir, "team-space", "knowledge", "feature-story.md"), "utf8"), "# feat-1's own story\n\nit shipped.\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
