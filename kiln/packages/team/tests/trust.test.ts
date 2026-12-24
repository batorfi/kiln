// `packages/team/src/{trust,acts,subscribe}.ts` (r60 stage 3, R23): what a workshop goes by when somebody who may write to the team's repository writes something that nobody agreed to. Two real copies of one real
// repository: `a` is written to freely, as any member can; `b` is the workshop of ben, who fetches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { plainKind, readPlainFile, writePlainFile } from "#durable/plain-path.ts";
import { acceptedActs } from "#team/acts.ts";
import { makeClaim, readClaim } from "#team/claims.ts";
import { clone, init } from "#team/git.ts";
import { fingerprint, generateKeyPair, sign } from "#team/keys.ts";
import { publish } from "#team/publish.ts";
import { apply, checkQuorum, propose, vote, voteText } from "#team/quorum.ts";
import { contentDigest, readRoadmapHead, writeMember, writeProposal, writeRoadmapHead, writeRulesHead, writeVote, type Proposal, type RoadmapHead } from "#team/repository.ts";
import { respond, sendRequest } from "#team/requests.ts";
import { confirm, subscribe, type Found } from "#team/subscribe.ts";
import { needTrust, publishedState, putBack, readTrust, stateCode, trustPath } from "#team/trust.ts";
import { confirmNow, found, withDir, type Keys } from "./support.ts";

const HEAD = { deciders: ["ann", "ben", "cy"], revoked: [] as string[], quorum: 2, items: [] };
interface Team { dir: string; remote: string; a: string; b: string; keys: Keys; send: () => Promise<void>; fetch: () => Promise<Found>; agree: (target: "roadmap" | "rules", content: Proposal["content"], by?: string[]) => string }
const withTwo = (run: (t: Team) => Promise<void>): Promise<void> => withDir(async (dir) => {
  const [remote, a, b] = [join(dir, "team.git"), join(dir, "a", "team-space"), join(dir, "b", "team-space")];
  await init(remote);
  await clone(remote, a);
  const keys = found(a, ["ann", "ben", "cy", "mal"], HEAD);
  const send = async () => { assert.equal((await publish(a, "x")).status, "pushed"); };
  await send();
  confirmNow(a);
  assert.equal((await subscribe(remote, b, "ben")).status, "unconfirmed");
  confirmNow(b);
  const fetch = async () => { const r = await subscribe(remote, b, "ben"); assert.equal(r.status, "accepted"); return r as never as Found; };
  const agree: Team["agree"] = (target, content, by = ["ann", "cy"]) => {
    const p = propose(a, target, content, by[0]) as { proposalId: string };
    assert.ok(p.proposalId, JSON.stringify(p));
    for (const id of by) assert.deepEqual(vote(a, p.proposalId, id, keys[id].privateKeyPem), { voted: true });
    apply(a, checkQuorum(a, p.proposalId) as never);
    return p.proposalId;
  };
  await run({ dir, remote, a, b, keys, send, fetch, agree });
});
const roadmapOf = (repoPath: string): RoadmapHead => needTrust(repoPath).roadmap;

test("before a person has confirmed the team's deciders, nothing is accepted; they confirm what they were shown and nothing else", () => withTwo(async ({ a, b, remote, dir }) => {
  const c = join(dir, "c", "team-space");
  assert.equal((await subscribe(remote, c, "cy")).status, "unconfirmed");
  assert.equal(readTrust(c), undefined);
  assert.throws(() => needTrust(c), /kiln team trust/);
  const shown = stateCode((publishedState(c) as { state: never }).state);
  writeRoadmapHead(c, { ...readRoadmapHead(a), quorum: 3 });
  assert.match((confirm(c, shown, "human@cy") as { refused: string }).refused, /look at it again/);
  writeFileSync(trustPath(b), "{");
  assert.throws(() => readTrust(b), /damaged/);
}));

test("a proposal that names its own deciders and quorum takes nobody in", () => withTwo(async ({ a, b, keys, send, fetch }) => {
  const evil = { ...readRoadmapHead(a), deciders: ["mal"], quorum: 1, keys: { mal: fingerprint(keys.mal.publicKeyPem)! } };
  const p = { form: 2, id: "p-evil", target: "roadmap", base: contentDigest(roadmapOf(a)), content: evil, contentDigest: contentDigest(evil), proposedBy: "ann", proposedAt: new Date().toISOString(), eligibleDeciders: ["mal"], requiredQuorum: 1 } as unknown as Proposal;
  writeProposal(a, p);
  const votedAt = new Date().toISOString();
  for (const id of ["mal", "ann", "cy"]) writeVote(a, "p-evil", id, { signature: sign(keys.mal.privateKeyPem, voteText(p, votedAt)), votedAt });
  writeRoadmapHead(a, { ...evil, from: "p-evil" });
  await send();
  const got = await fetch();
  assert.deepEqual(roadmapOf(b).deciders, ["ann", "ben", "cy"]);
  assert.ok(got.mismatches.some((m) => /^roadmap\.md is not what the deciders agreed/.test(m)), got.mismatches.join("\n"));
  assert.deepEqual(got.followed, []);
}));

test("a plain change of the roadmap or the rules is never used, and is named at every fetch until it is gone", () => withTwo(async ({ a, b, send, fetch }) => {
  writeRoadmapHead(a, { ...readRoadmapHead(a), items: [{ id: "x", short: "sneaked in", deps: [] }] });
  writeRulesHead(a, { rules: [{ kind: "protected-path", path: "**", owner: "mal" }] });
  await send();
  for (let i = 0; i < 2; i++) assert.equal((await fetch()).mismatches.filter((m) => /not what the deciders agreed/.test(m)).length, 2);
  assert.deepEqual(roadmapOf(b).items, []);
  assert.deepEqual(needTrust(b).rules.rules, []);
  assert.deepEqual(putBack(b), ["roadmap.md", "rules.md"]);
  assert.equal((await publish(b, "as agreed")).status, "pushed");
  assert.deepEqual((await fetch()).mismatches, []);
}));

test("a known member's key stays the one accepted first; an agreed key is told from one put in its place before this workshop saw it", () => withTwo(async ({ a, b, keys, send, fetch, agree }) => {
  const other = generateKeyPair();
  writeMember(a, "ann", { publicKeyPem: other.publicKeyPem, joinedAt: "x" });
  await send();
  assert.ok((await fetch()).mismatches.some((m) => /key of "ann" was exchanged/.test(m)));
  assert.equal(needTrust(b).members.ann, keys.ann.publicKeyPem);
  writeMember(a, "ann", { publicKeyPem: keys.ann.publicKeyPem, joinedAt: "x" });

  // dee joins and is admitted in a's workshop; before ben fetches, the key file is exchanged
  const dee = generateKeyPair();
  writeMember(a, "dee", { publicKeyPem: dee.publicKeyPem, joinedAt: "x" });
  const t = needTrust(a);
  writeFileSync(trustPath(a), JSON.stringify({ ...t, members: { ...t.members, dee: dee.publicKeyPem } }));
  agree("roadmap", { ...HEAD, deciders: [...HEAD.deciders, "dee"], quorum: 3 });
  writeMember(a, "dee", { publicKeyPem: other.publicKeyPem, joinedAt: "x" });
  await send();
  assert.ok((await fetch()).mismatches.some((m) => /key of "dee" is not the one the deciders agreed/.test(m)));
  writeMember(a, "dee", { publicKeyPem: dee.publicKeyPem, joinedAt: "x" });
  await send();
  assert.deepEqual((await fetch()).mismatches, []);
  assert.equal(needTrust(b).members.dee, dee.publicKeyPem);
}));

test("several agreed changes in one fetch are followed one after another, each by the deciders of its own time", () => withTwo(async ({ a, b, send, fetch, agree }) => {
  const one = agree("roadmap", { ...HEAD, items: [{ id: "x", short: "one", deps: [] }] });
  const rules = agree("rules", { rules: [{ kind: "protected-path", path: "shared/**", owner: "ann" }] });
  const two = agree("roadmap", { ...HEAD, deciders: ["ann", "ben", "cy"], revoked: ["ben"], quorum: 2, items: [] });
  await send();
  const got = await fetch();
  assert.deepEqual(got.mismatches, []);
  assert.deepEqual(got.followed.map((f) => f.proposalId).sort(), [one, rules, two].sort());
  assert.deepEqual(got.newlyRevoked, ["ben"]);
  assert.deepEqual(roadmapOf(b), roadmapOf(a));
}));

test("two changes agreed on the same state: the published one goes on; with none published, neither", () => withTwo(async ({ a, b, keys, send, fetch }) => {
  const ids = ["one", "two"].map((x) => {
    const p = propose(a, "roadmap", { ...HEAD, items: [{ id: x, short: x, deps: [] }] }, "ann") as { proposalId: string };
    for (const id of ["ann", "cy"]) vote(a, p.proposalId, id, keys[id].privateKeyPem);
    return p.proposalId;
  });
  await send();
  assert.ok((await fetch()).mismatches.some((m) => /more than one change/.test(m)));
  assert.deepEqual(roadmapOf(b).items, []);
  apply(a, checkQuorum(a, ids[1]) as never);
  await send();
  assert.deepEqual((await fetch()).mismatches, []);
  assert.deepEqual(roadmapOf(b).items.map((i) => i.id), ["two"]);
}));

test("claims, requests and answers count only when the member they speak for signed them", () => withTwo(async ({ a, b, keys, send, fetch }) => {
  makeClaim(a, "c-good", "i1", "ann", keys.ann.privateKeyPem);
  makeClaim(a, "c-forged", "i2", "ann", keys.mal.privateKeyPem);
  sendRequest(a, { requestId: "r1", kind: "delegated-decider", from: "ben", to: "ann", feature: "f1", scope: "feature" }, keys.ben.privateKeyPem);
  respond(a, "r1", "ann", "approve", keys.mal.privateKeyPem);
  sendRequest(a, { requestId: "r2", kind: "opinion", from: "cy", to: "ben", feature: "f1" }, keys.mal.privateKeyPem);
  writeFileSync(join(a, "claims", "broken.json"), "{");
  writeFileSync(join(a, "claims", "shape.json"), JSON.stringify({ ...readClaim(a, "c-good"), claimId: "shape", paths: [1] }));
  await send();
  for (let i = 0; i < 2; i++) {
    const got = await fetch();
    assert.equal(got.mismatches.length, 5, got.mismatches.join("\n"));
    assert.deepEqual(got.claimsChanged.added.map((c) => c.claimId), i === 0 ? ["c-good"] : []);
  }
  const acts = acceptedActs(b, needTrust(b));
  assert.deepEqual([acts.claims.map((c) => c.claimId), acts.requests.map((r) => r.requestId), acts.responses.size], [["c-good"], ["r1"], 0]);
  // the forged answer does not keep the real one out
  assert.ok("requestId" in respond(a, "r1", "ann", "approve", keys.ann.privateKeyPem));
  await send();
  await fetch();
  assert.equal(acceptedActs(b, needTrust(b)).responses.get("r1")!.decision, "approve");
}));

test("what a member signed before they were revoked stays good; what appears later does not", () => withTwo(async ({ a, b, keys, send, fetch, agree }) => {
  makeClaim(a, "c-before", "i1", "cy", keys.cy.privateKeyPem);
  await send();
  await fetch();
  agree("roadmap", { ...HEAD, revoked: ["cy"] });
  makeClaim(a, "c-after", "i2", "cy", keys.cy.privateKeyPem);
  await send();
  const got = await fetch();
  assert.deepEqual(got.newlyRevoked, ["cy"]);
  assert.ok(got.mismatches.some((m) => /1 claim\(s\).*"cy", who was revoked/.test(m)), got.mismatches.join("\n"));
  assert.deepEqual(acceptedActs(b, needTrust(b)).claims.map((c) => c.claimId), ["c-before"]);
}));

test("a link, a way out, or .git is neither read nor written", () => withDir((dir) => {
  writeFileSync(join(dir, "outside.txt"), "outside\n");
  const root = join(dir, "root");
  writePlainFile(root, "knowledge/a.md", "a");
  execFileSync("ln", ["-s", join(dir, "outside.txt"), join(root, "knowledge", "link.md")]);
  execFileSync("ln", ["-s", dir, join(root, "folder")]);
  for (const rel of ["knowledge/link.md", "folder/outside.txt", "../outside.txt", "/etc/hosts", ".git/config", "knowledge/.GIT/config", ""]) {
    assert.equal(plainKind(root, rel), "refused", rel);
    assert.equal(readPlainFile(root, rel), undefined);
    assert.throws(() => writePlainFile(root, rel, "x"), /not written/);
  }
  assert.equal(readPlainFile(root, "knowledge/a.md"), "a");
  assert.equal(readFileSync(join(dir, "outside.txt"), "utf8"), "outside\n");
  rmSync(join(root, "knowledge", "a.md"));
  assert.ok(!existsSync(join(root, "knowledge", "a.md")));
}));
