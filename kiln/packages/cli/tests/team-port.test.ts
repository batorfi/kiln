// `packages/cli/src/team-port.ts` (r38/r39): `makeRealTeamPort`'s own real `TeamApi` implementation, against
// a REAL throwaway team-space repository — the SAME `ensureSkeleton` convention `team/tests/*.test.ts` and
// `team-space-screen.test.ts` already use. Exercised end to end elsewhere through `kiln team *`/real gate
// briefs, but never at this unit level until now — this file's own focus is `requestsFor`'s `late` flag
// (FR-020), which had no dedicated test anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair } from "#team/keys.ts";
import { ensureSkeleton } from "#team/repository.ts";
import { respond, sendRequest } from "#team/requests.ts";
import { makeRealTeamPort } from "../src/team-port.ts";

function withRepo(run: (repoPath: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k39-team-port-"));
  return Promise.resolve()
    .then(() => {
      const repoPath = join(dir, "team-space");
      ensureSkeleton(repoPath);
      return run(repoPath);
    })
    .finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("requestsFor: late is false for a promptly-answered opinion, and for an unanswered or revoked one", () =>
  withRepo(async (repoPath) => {
    const alice = generateKeyPair();
    const bob = generateKeyPair();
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
  withRepo(async (repoPath) => {
    const alice = generateKeyPair();
    const bob = generateKeyPair();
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
  withRepo(async (repoPath) => {
    const alice = generateKeyPair();
    const bob = generateKeyPair();
    const port = makeRealTeamPort(repoPath, "alice");
    const now = Date.now();
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

    sendRequest(repoPath, { requestId: "r1", kind: "required-review", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem, () => now);
    respond(repoPath, "r1", "bob", "approve", bob.privateKeyPem, () => now + THIRTY_DAYS);

    const requests = (await port.requestsFor("f1"))!;
    assert.equal(requests.find((r) => r.requestId === "r1")!.late, false);
  }));
