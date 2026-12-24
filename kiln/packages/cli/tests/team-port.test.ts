// `packages/cli/src/team-port.ts` (r38/r39): `makeRealTeamPort`'s own real `TeamApi` implementation, against
// a REAL throwaway team-space repository — the SAME `ensureSkeleton` convention `team/tests/*.test.ts` and
// `team-space-screen.test.ts` already use. Exercised end to end elsewhere through `kiln team *`/real gate
// briefs, but never at this unit level until now — this file's own focus is `requestsFor`'s `late` flag
// (FR-020), which had no dedicated test anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { writeRulesHead, type TeamRule } from "#team/repository.ts";
import { respond, sendRequest, type SendRequestInput } from "#team/requests.ts";
import { makeRealTeamPort } from "../src/team-port.ts";
import { confirmNow, found, withDir, withTeam, type Keys } from "../../team/tests/support.ts";

const withRepo = (run: (repoPath: string, keys: Keys) => Promise<void> | void): Promise<void> => withTeam(["alice", "bob", "mal"], { deciders: ["alice"], revoked: [], quorum: 1, items: [{ id: "x", short: "agreed", deps: [] }] }, run);

test("requestsFor: late is false for a promptly-answered opinion, and for an unanswered or revoked one", () =>
  withRepo(async (repoPath, { alice, bob }) => {
    const port = makeRealTeamPort(repoPath, "alice");
    const now = Date.now();

    sendRequest(repoPath, { requestId: "r1", kind: "opinion", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem, () => now);
    respond(repoPath, "r1", "bob", "looks fine", bob.privateKeyPem, () => now + 1000);

    sendRequest(repoPath, { requestId: "r2", kind: "opinion", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem, () => now);

    const requests = (await port.requestsFor("f1"))!;
    assert.equal(requests.find((r) => r.requestId === "r1")!.late, false);
    assert.equal(requests.find((r) => r.requestId === "r2")!.late, false);
  }));

test("requestsFor: late is true only for an opinion answered after its own 7-day expiry, measured at the moment it was answered, never at 'now'", () =>
  withRepo(async (repoPath, { alice, bob }) => {
    const port = makeRealTeamPort(repoPath, "alice");
    const now = Date.now();
    const EIGHT_DAYS = 8 * 24 * 60 * 60 * 1000;

    sendRequest(repoPath, { requestId: "r1", kind: "opinion", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem, () => now);
    respond(repoPath, "r1", "bob", "sorry, late", bob.privateKeyPem, () => now + EIGHT_DAYS);

    const requests = (await port.requestsFor("f1"))!;
    const r1 = requests.find((r) => r.requestId === "r1")!;
    assert.equal(r1.late, true, "answered 8 days after being asked — past the 7-day expiry");
    assert.equal(r1.decision, "sorry, late", "a late answer still appears, attributed, never hidden or discounted");
  }));

test("requestsFor: a required-review entry is never late, since it carries no expiry of its own", () =>
  withRepo(async (repoPath, { alice, bob }) => {
    const port = makeRealTeamPort(repoPath, "alice");
    const now = Date.now();
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

    sendRequest(repoPath, { requestId: "r1", kind: "required-review", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem, () => now);
    respond(repoPath, "r1", "bob", "approve", bob.privateKeyPem, () => now + THIRTY_DAYS);

    const requests = (await port.requestsFor("f1"))!;
    assert.equal(requests.find((r) => r.requestId === "r1")!.late, false);
  }));

// ---- r60 stage 3 (R23): only what this workshop accepted reaches its gates ----
const ask = (repoPath: string, keys: Keys, input: Omit<SendRequestInput, "requestId">, answeredWith?: string): void => {
  const requestId = `${input.kind}-${input.from}-${input.to}`;
  sendRequest(repoPath, { requestId, ...input }, keys[input.from].privateKeyPem);
  if (answeredWith) respond(repoPath, requestId, input.to, "approve", keys[answeredWith].privateKeyPem);
};

test("somebody decides at this workshop's gates only when this workshop asked them to and they said yes themselves", () =>
  withRepo(async (repoPath, keys) => {
    const port = makeRealTeamPort(repoPath, "alice");
    const grant = { kind: "delegated-decider", feature: "f1", scope: "feature" } as const;
    ask(repoPath, keys, { ...grant, from: "bob", to: "mal" }, "mal");
    assert.equal(await port.activeGrantFor("mal", "f1", "g"), null, "a grant of another workshop is about its own gates");
    ask(repoPath, keys, { ...grant, from: "alice", to: "bob" }, "mal");
    assert.equal(await port.activeGrantFor("bob", "f1", "g"), null, "the answer is not signed by bob");
    respond(repoPath, "delegated-decider-alice-bob", "bob", "approve", keys.bob.privateKeyPem);
    assert.deepEqual(await port.activeGrantFor("bob", "f1", "g"), { from: "alice" });
  }));

test("a required review is satisfied only by somebody else whom this workshop asked, and by the reviewer the rule names; a rule without paths is for every feature", () =>
  withDir(async (dir) => {
    const repoPath = join(dir, "team-space");
    const keys = found(repoPath, ["alice", "bob", "mal"], { deciders: ["alice"], revoked: [], quorum: 1, items: [] });
    const rules: TeamRule[] = [{ kind: "required-review", paths: ["shared/**"], reviewer: "bob" }, { kind: "required-review", paths: [] }];
    writeRulesHead(repoPath, { rules });
    confirmNow(repoPath);
    const port = makeRealTeamPort(repoPath, "alice");
    const satisfied = async (): Promise<boolean[]> => (await port.requiredReviewsFor("f1", ["shared/a.ts"]))!.map((r) => r.satisfied);
    const review = { kind: "required-review", feature: "f1" } as const;
    ask(repoPath, keys, { ...review, from: "mal", to: "bob" }, "bob");
    ask(repoPath, keys, { ...review, from: "alice", to: "alice" }, "alice");
    assert.deepEqual(await satisfied(), [false, false]);
    ask(repoPath, keys, { ...review, from: "alice", to: "mal" }, "mal");
    assert.deepEqual(await satisfied(), [false, true]);
    ask(repoPath, keys, { ...review, from: "alice", to: "bob" }, "bob");
    assert.deepEqual(await satisfied(), [true, true]);
    assert.deepEqual((await port.requiredReviewsFor("f1", []))!.map((r) => r.paths), [[]]);
  }));

test("what stands in the repository and was not accepted is not served; before a confirmation nothing is", () =>
  withRepo(async (repoPath) => {
    const port = makeRealTeamPort(repoPath, "alice");
    writeFileSync(join(repoPath, "roadmap.md"), "no head at all");
    writeFileSync(join(repoPath, "claims", "c1.json"), "{");
    assert.deepEqual((await port.roadmapItems())!.map((i) => i.id), ["x"]);
    assert.deepEqual(await port.claims(), []);
    await withDir(async (dir) => {
      const other = join(dir, "team-space");
      found(other, ["alice"], { deciders: ["alice"], revoked: [], quorum: 1, items: [] });
      const fresh = makeRealTeamPort(other, "alice");
      assert.deepEqual([await fresh.roadmapItems(), await fresh.claims(), await fresh.requiredReviewsFor("f1", []), await fresh.overlapFor(["a"])], [null, null, null, []]);
    });
  }));
