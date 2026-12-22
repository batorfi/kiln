// `packages/team/src/requests.ts` (r39, TEAM-5, HITL-4, data-model.md §3, research.md R5).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair } from "#team/keys.ts";
import { ensureSkeleton } from "#team/repository.ts";
import { isActiveGrant, isExpired, isStale, readRequest, readResponse, respond, revoke, sendRequest, verifyRequest, verifyResponse, type Request, type RequestResponse } from "#team/requests.ts";

function withRepo(run: (repoPath: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k39-requests-"));
  try {
    ensureSkeleton(dir);
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("sendRequest/respond round-trip for each kind; a second response is refused", () => withRepo((repoPath) => {
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  const sent = sendRequest(repoPath, { requestId: "r1", kind: "opinion", from: "alice", to: "bob", feature: "f1", gateId: "g3" }, alice.privateKeyPem);
  assert.ok("requestId" in sent);
  const req = readRequest(repoPath, "r1")!;
  assert.ok(verifyRequest(req, alice.publicKeyPem));

  const answered = respond(repoPath, "r1", "bob", "looks fine", bob.privateKeyPem);
  assert.ok("requestId" in answered);
  const resp = readResponse(repoPath, "r1")!;
  assert.ok(verifyResponse(resp, bob.publicKeyPem));
  assert.equal(resp.decision, "looks fine");

  const second = respond(repoPath, "r1", "bob", "actually no", bob.privateKeyPem);
  assert.ok("refused" in second);
}));

test("revoke: only the original sender, and only before a response exists", () => withRepo((repoPath) => {
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  const mallory = generateKeyPair();
  sendRequest(repoPath, { requestId: "r1", kind: "delegated-decider", from: "alice", to: "bob", feature: "f1", scope: "gate", gateId: "g3", expiresAt: "2026-12-31T00:00:00.000Z" }, alice.privateKeyPem);

  const byOther = revoke(repoPath, "r1", "mallory", mallory.privateKeyPem);
  assert.ok("refused" in byOther);

  const ok = revoke(repoPath, "r1", "alice", alice.privateKeyPem);
  assert.ok("requestId" in ok);
  assert.ok(readRequest(repoPath, "r1")!.revokedAt);

  const tooLate = (() => {
    sendRequest(repoPath, { requestId: "r2", kind: "delegated-decider", from: "alice", to: "bob", feature: "f1" }, alice.privateKeyPem);
    respond(repoPath, "r2", "bob", "approve", bob.privateKeyPem);
    return revoke(repoPath, "r2", "alice", alice.privateKeyPem);
  })();
  assert.ok("refused" in tooLate);
}));

test("isStale/isExpired apply only to opinion requests, measured from createdAt", () => {
  const day = 24 * 60 * 60 * 1000;
  const opinion: Request = { requestId: "r1", kind: "opinion", from: "a", to: "b", feature: "f", createdAt: "2026-01-01T00:00:00.000Z", signedBy: "a", signature: "x" };
  const t0 = Date.parse(opinion.createdAt);
  assert.equal(isStale(opinion, t0 + 2 * day), false);
  assert.equal(isStale(opinion, t0 + 3 * day), true);
  assert.equal(isExpired(opinion, t0 + 6 * day), false);
  assert.equal(isExpired(opinion, t0 + 7 * day), true);

  const requiredReview: Request = { ...opinion, kind: "required-review" };
  assert.equal(isExpired(requiredReview, t0 + 30 * day), false);
});

test("isActiveGrant: true only for an approved, unrevoked, unexpired delegated-decider/hand-over", () => {
  const now = Date.parse("2026-06-01T00:00:00.000Z");
  const request: Request = { requestId: "r1", kind: "delegated-decider", from: "a", to: "b", feature: "f", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-12-31T00:00:00.000Z", signedBy: "a", signature: "x" };
  const approved: RequestResponse = { requestId: "r1", by: "b", decision: "approve", respondedAt: "2026-01-02T00:00:00.000Z", signedBy: "b", signature: "y" };
  assert.ok(isActiveGrant(request, approved, now));
  assert.equal(isActiveGrant(request, undefined, now), false);
  assert.equal(isActiveGrant({ ...request, revokedAt: "2026-01-03T00:00:00.000Z" }, approved, now), false);
  assert.equal(isActiveGrant({ ...request, expiresAt: "2026-01-01T00:00:00.000Z" }, approved, now), false);
  assert.equal(isActiveGrant({ ...request, kind: "opinion" }, approved, now), false);
  assert.equal(isActiveGrant(request, { ...approved, decision: "decline" }, now), false);
});
