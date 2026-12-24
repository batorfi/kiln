// r60 T092–T094 (R20; FR-071, FR-072, FR-074): a shared concept set between real git workshops, each with its own accepted state. What a page is, the test decides: this package does not read pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, join as join_ } from "node:path";
import { sha256Hex } from "#durable/canonical.ts";
import { announceRevision, endRevision, lastStep, pageText, revisionsNow, writeSteps } from "#team/concepts.ts";
import { clone, init } from "#team/git.ts";
import { fingerprint, generateKeyPair, type KeyPair } from "#team/keys.ts";
import { publish } from "#team/publish.ts";
import { apply, checkQuorum, propose, proposeConcept, vote } from "#team/quorum.ts";
import { ensureSkeleton, readProposal, writeMember, writeRoadmapHead, writeRulesHead, type ConceptContent, type TeamRule } from "#team/repository.ts";
import { subscribe, type Found } from "#team/subscribe.ts";
import { needTrust, putBack } from "#team/trust.ts";
import { confirmNow, withDir } from "./support.ts";

process.env.GIT_AUTHOR_NAME = process.env.GIT_COMMITTER_NAME = "t"; process.env.GIT_AUTHOR_EMAIL = process.env.GIT_COMMITTER_EMAIL = "t@t";
const check = (c: ConceptContent): string | undefined => (c.digest !== sha256Hex(c.text).slice(0, 16) ? "its text is another one" : c.text.includes("SECRET") ? "it holds a secret" : undefined);
const content = (concept: string, version: number, text: string): ConceptContent => ({ concept, version, text, digest: sha256Hex(text).slice(0, 16) });

interface W { id: string; at: string; keys: KeyPair; fetch(): Promise<Found>; send(): Promise<void>; sign(id: string): void; change(concept: string, version: number, text: string, o?: { quiet?: true }): string; hand(concept: string, to: string): string; version(concept: string): number }
type Team = Record<"ann" | "ben" | "cy", W> & { join(id: string): Promise<W>; dir: string };
/** ann and ben decide together; cy is a member. */
async function withTeam(run: (t: Team) => Promise<void>, rules: TeamRule[] = []): Promise<void> {
  await withDir(async (dir) => {
    const remote = join(dir, "remote.git"), pairs: Record<string, KeyPair> = Object.fromEntries(["ann", "ben", "cy"].map((id) => [id, generateKeyPair()]));
    await init(remote);
    const workshop = async (id: string): Promise<W> => {
      const at = join(dir, id, "team-space");
      execFileSync("mkdir", ["-p", join(dir, id)]);
      await clone(remote, at);
      const w: W = {
        id, at, keys: pairs[id] ?? generateKeyPair(),
        async fetch() { const r = await subscribe(remote, at, id, undefined, check); assert.equal(r.status, "accepted", JSON.stringify(r)); return r as Found & { status: "accepted" }; },
        async send() { const r = await publish(at, `${id} publishes`); assert.ok(r.status === "pushed" || r.status === "nothing-pending", JSON.stringify(r)); },
        sign(p) { const r = vote(at, p, id, w.keys.privateKeyPem); assert.ok("voted" in r, JSON.stringify(r)); },
        change(concept, version, text, o = {}) { const r = proposeConcept(at, "concept", content(concept, version, text), id); if ("refused" in r) throw new Error(r.refused); if (!o.quiet) w.sign(r.proposalId); return r.proposalId; },
        hand(concept, to) { const r = proposeConcept(at, "concept-owner", { concept, to }, id); if ("refused" in r) throw new Error(r.refused); w.sign(r.proposalId); return r.proposalId; },
        version: (concept) => lastStep(needTrust(at), concept)?.version ?? 0,
      };
      return w;
    };
    const ann = await workshop("ann");
    ensureSkeleton(ann.at);
    for (const id of Object.keys(pairs)) writeMember(ann.at, id, { publicKeyPem: pairs[id].publicKeyPem, joinedAt: "2026-01-01T00:00:00.000Z" });
    writeRoadmapHead(ann.at, { deciders: ["ann", "ben"], revoked: [], quorum: 2, items: [], keys: Object.fromEntries(["ann", "ben"].map((d) => [d, fingerprint(pairs[d].publicKeyPem)!])) });
    writeRulesHead(ann.at, { rules });
    confirmNow(ann.at);
    await ann.send();
    const enter = async (id: string): Promise<W> => { const w = await workshop(id); confirmNow(w.at); return w; };
    await run({ ann, ben: await enter("ben"), cy: await enter("cy"), join: enter, dir });
  });
}
const revoke = (by: W, second: W, id: string) => async (): Promise<void> => {
  const head = needTrust(by.at).roadmap, r = propose(by.at, "roadmap", { ...head, revoked: [...head.revoked, id] }, by.id);
  assert.ok("proposalId" in r, JSON.stringify(r));
  by.sign(r.proposalId);
  await by.send();
  await second.fetch();
  second.sign(r.proposalId);
  const o = checkQuorum(second.at, r.proposalId);
  assert.equal(o.status, "effective");
  if (o.status === "effective") apply(second.at, o);
  await second.send();
  await by.fetch();
};

test("an ordinary concept is its owner's: their signature brings a version to every workshop, once it is published; nobody else's does, a decider's neither", () => withTeam(async ({ ann, ben, cy }) => {
  cy.change("capture", 1, "one");
  assert.deepEqual((await cy.fetch()).concepts, [], "signed here, and not in force before the team has it");
  await cy.send();
  for (const w of [cy, ann, ben]) assert.deepEqual((await w.fetch()).concepts.map((c) => [c.step.concept, c.step.version, c.step.owner, c.signedBy]), [["capture", 1, "cy", ["cy"]]]);
  assert.deepEqual((await ann.fetch()).concepts, [], "taken in once");
  const p = ann.change("capture", 2, "ann's");
  const o = checkQuorum(ann.at, p);
  assert.ok(o.status === "pending" && o.asked.includes("cy"));
  await ann.send();
  await cy.fetch();
  assert.equal(cy.version("capture"), 1);
  cy.sign(p); // the owner takes what ann wrote
  await cy.send();
  assert.equal((await ann.fetch()).concepts[0].step.version, 2);
  assert.equal(pageText(ann.at, lastStep(needTrust(ann.at), "capture")!), "ann's");
}));

test("the vision and the PRD, the first ones too, are in force when the deciders' quorum has signed; until then the earlier version stays, and who is asked is known", () => withTeam(async ({ ann, ben, cy }) => {
  const p = cy.change("prd", 1, "the PRD");
  await cy.send();
  await ann.fetch();
  const o = checkQuorum(ann.at, p);
  assert.ok(o.status === "pending");
  assert.deepEqual([o.asked, o.needed, ann.version("prd")], [["ann", "ben"], 2, 0]);
  ann.sign(p);
  await ann.send();
  assert.deepEqual((await ann.fetch()).concepts, []);
  await ben.fetch();
  ben.sign(p);
  await ben.send();
  for (const w of [ann, ben, cy]) { await w.fetch(); assert.equal(w.version("prd"), 1, w.id); }
}));

test("a review that the rules ask for is given by another member, or by the one the rule names", () => withTeam(async ({ ann, ben, cy }) => {
  const p = cy.change("capture", 1, "one"), q = cy.change("sync", 1, "one");
  await cy.send();
  await ann.fetch();
  const [a, b] = [p, q].map((id) => checkQuorum(ann.at, id));
  assert.deepEqual([a.status === "pending" && a.asked, b.status === "pending" && b.asked], [["any other member"], ["ben"]]);
  ann.sign(p);
  ann.sign(q);
  await ann.send();
  await cy.fetch();
  assert.deepEqual([cy.version("capture"), cy.version("sync")], [1, 0]);
  await ben.fetch();
  ben.sign(q);
  await ben.send();
  await cy.fetch();
  assert.equal(cy.version("sync"), 1);
}, [{ kind: "concept-review", concepts: ["capture"] }, { kind: "concept-review", concepts: ["sync"], reviewer: "ben" }]));

test("an owner hands a concept on alone; the deciders do it for one who has left, and a late workshop comes to the same state", () => withTeam(async ({ ann, ben, cy, dir }) => {
  cy.change("capture", 1, "one");
  cy.change("sync", 1, "one");
  await cy.send();
  await cy.fetch();
  cy.hand("sync", "ann");
  await cy.send();
  await ann.fetch();
  assert.equal(lastStep(needTrust(ann.at), "sync")!.owner, "ann");
  execFileSync("cp", ["-R", join_(dir, "ben"), join_(dir, "late")]); // ben's machine as it is now, before all that follows
  cy.change("capture", 2, "two");
  await cy.send();
  await cy.fetch();
  await ann.fetch();
  await ben.fetch();
  await revoke(ann, ben, "cy")();
  assert.throws(() => ann.hand("sync", "cy"), /no current member/);
  cy.change("capture", 3, "after they were revoked");
  await cy.send();
  const late: W = { ...ben, at: join_(dir, "late", "team-space"), fetch: async () => (await subscribe(join_(dir, "remote.git"), join_(dir, "late", "team-space"), "ben", undefined, check)) as unknown as Found };
  // all of it arrives at once here: what cy signed before counts, because the deciders named it when they revoked cy, and what came after does not
  const at = await late.fetch();
  assert.deepEqual(at.concepts.map((c) => [c.step.concept, c.step.kind, c.step.version, c.step.owner]).sort(), [["capture", "version", 1, "cy"], ["capture", "version", 2, "cy"], ["sync", "owner", 1, "ann"], ["sync", "version", 1, "cy"]]);
  for (const f of [at, await ann.fetch()]) assert.ok(f.mismatches.some((m) => /"capture" was changed by somebody who was revoked/.test(m)), f.mismatches.join("\n"));
  const p = ann.hand("capture", "ben");
  await ann.send();
  await ben.fetch();
  assert.equal(checkQuorum(ben.at, p).status, "pending");
  ben.sign(p);
  await ben.send();
  assert.deepEqual((await late.fetch()).concepts.map((c) => [c.step.kind, c.step.version, c.step.owner]), [["owner", 2, "ben"]]);
  await ann.fetch();
  assert.deepEqual(needTrust(late.at).concepts, needTrust(ann.at).concepts);
  await ben.fetch();
  ben.change("capture", 3, "three");
  await ben.send();
  await ann.fetch();
  assert.equal(ann.version("capture"), 3);

}));

test("two who change the same version at once: the one the team has first is in force, the other is refused and kept", () => withTeam(async ({ ann, ben, cy }) => {
  const first = ann.change("vision", 1, "ann's vision"), second = ben.change("vision", 1, "ben's vision");
  await ann.send();
  await ben.fetch();
  ben.sign(first);
  await ben.send();
  await ben.fetch();
  await ann.fetch();
  assert.equal(pageText(ann.at, lastStep(needTrust(ann.at), "vision")!), "ann's vision");
  const o = checkQuorum(ann.at, second);
  assert.ok(o.status === "void" && /has changed in the team/.test(o.why));
  assert.equal((readProposal(ann.at, second)!.content as ConceptContent).text, "ben's vision");
  await cy.fetch();
  assert.equal(pageText(cy.at, lastStep(needTrust(cy.at), "vision")!), "ann's vision");
}));

test("an exchanged page, a changed proposal, a bad page and a page for another name are not used, and are named at every fetch", () => withTeam(async ({ ann, ben, cy }) => {
  cy.change("capture", 1, "one");
  await cy.send();
  await cy.fetch();
  assert.deepEqual(writeSteps(cy.at, needTrust(cy.at)), ["knowledge/concept/capture/1.json", "knowledge/concept/capture/1.md"]);
  await cy.send();
  await ann.fetch();
  writeFileSync(join(ben.at, "x"), "");
  await ben.fetch();
  writeFileSync(join(ben.at, "knowledge/concept/capture/1.md"), "ben's words");
  const bad = ben.change("evil", 1, "SECRET"), changed = ben.change("other", 1, "good");
  const file = join(ben.at, "proposals", changed, "proposal.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"good"', '"bad"'));
  await ben.send();
  for (let i = 0; i < 2; i++) {
    const f = await ann.fetch();
    assert.ok(f.mismatches.some((m) => /capture\/1\.md is not the page that was agreed/.test(m)), f.mismatches.join("\n"));
    assert.ok(f.mismatches.some((m) => m.includes(bad) && /holds a secret/.test(m)));
    assert.deepEqual(f.concepts, []);
  }
  assert.equal(pageText(ann.at, lastStep(needTrust(ann.at), "capture")!), "one");
  assert.ok(putBack(ann.at).includes("knowledge/concept/capture/1.md"));
  await ann.send();
  assert.equal(existsSync(join(ann.at, "knowledge/concept/capture/1.md")), true);
  assert.ok(!(await cy.fetch()).mismatches.some((m) => /capture/.test(m)));
}));

test("a workshop that joins later begins with the agreed set, once a person confirmed it", () => withTeam(async ({ cy, ann, join }) => {
  cy.change("capture", 1, "one");
  await cy.send();
  await cy.fetch();
  cy.change("capture", 2, "two");
  writeSteps(cy.at, needTrust(cy.at));
  await cy.send();
  await cy.fetch();
  writeSteps(cy.at, needTrust(cy.at));
  await cy.send();
  const dee = await join("dee");
  assert.equal(dee.version("capture"), 2);
  await ann.fetch();
  assert.deepEqual(needTrust(dee.at).concepts, needTrust(ann.at).concepts);
}));

test("who revises what is told by name, signed, for fourteen days, and ends", () => withTeam(async ({ ann, ben }) => {
  const day = 24 * 60 * 60 * 1000;
  announceRevision(ben.at, { concept: "vision", member: "ben", base: 0 }, ben.keys.privateKeyPem);
  announceRevision(ben.at, { concept: "prd", member: "ann", base: 0 }, ben.keys.privateKeyPem); // in another's name
  await ben.send();
  await ann.fetch();
  const now = revisionsNow(ann.at);
  assert.deepEqual(now.map((r) => [r.concept, r.member, r.base]), [["vision", "ben", 0]]);
  assert.deepEqual(revisionsNow(ann.at, needTrust(ann.at), () => Date.now() + 15 * day), []);
  assert.equal(endRevision(ben.at, "vision", "ben"), "concept-revisions/vision--ben.json");
  await ben.send();
  await ann.fetch();
  assert.deepEqual(revisionsNow(ann.at), []);
}));
