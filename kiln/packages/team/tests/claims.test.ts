// `packages/team/src/claims.ts` (r39, TEAM-4, data-model.md §1, research.md R1/R1a).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair } from "#team/keys.ts";
import { ensureSkeleton } from "#team/repository.ts";
import { isExpired, isStale, makeClaim, overlapsWith, patternsOverlap, readClaim, refineClaim, releaseClaim, renewOwnClaims, verifyClaim, type Claim } from "#team/claims.ts";

function withRepo(run: (repoPath: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k39-claims-"));
  try {
    ensureSkeleton(dir);
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("makeClaim writes a signed, empty-paths, advisory claim; refuses a duplicate id and a duplicate item by another workshop", () => withRepo((repoPath) => {
  const { privateKeyPem, publicKeyPem } = generateKeyPair();
  const made = makeClaim(repoPath, "c1", "shared-1", "alice", privateKeyPem);
  assert.ok("claimId" in made);
  const claim = readClaim(repoPath, "c1")!;
  assert.equal(claim.paths.length, 0);
  assert.equal(claim.kind, "advisory");
  assert.ok(verifyClaim(claim, publicKeyPem));

  const dupId = makeClaim(repoPath, "c1", "shared-2", "bob", generateKeyPair().privateKeyPem);
  assert.ok("refused" in dupId);

  const dupItem = makeClaim(repoPath, "c2", "shared-1", "bob", generateKeyPair().privateKeyPem);
  assert.ok("refused" in dupItem);
}));

test("refineClaim updates paths/kind and re-signs; releaseClaim is idempotent", () => withRepo((repoPath) => {
  const { privateKeyPem, publicKeyPem } = generateKeyPair();
  makeClaim(repoPath, "c1", "shared-1", "alice", privateKeyPem);
  refineClaim(repoPath, "c1", ["services/billing/**"], "exclusive", privateKeyPem);
  const refined = readClaim(repoPath, "c1")!;
  assert.deepEqual(refined.paths, ["services/billing/**"]);
  assert.equal(refined.kind, "exclusive");
  assert.ok(verifyClaim(refined, publicKeyPem));

  const released = releaseClaim(repoPath, "c1", privateKeyPem);
  assert.ok("claimId" in released);
  assert.ok(readClaim(repoPath, "c1")!.releasedAt);
  const releasedAgain = releaseClaim(repoPath, "c1", privateKeyPem); // idempotent repeat
  assert.ok("claimId" in releasedAgain);
}));

test("isStale/isExpired at the three thresholds (advisory 3/7 days, exclusive 48 hours)", () => {
  const base: Claim = { claimId: "c1", itemId: "i1", workshop: "alice", paths: [], kind: "advisory", createdAt: "2026-01-01T00:00:00.000Z", renewedAt: "2026-01-01T00:00:00.000Z", signedBy: "alice", signature: "x" };
  const day = 24 * 60 * 60 * 1000;
  const t0 = Date.parse(base.renewedAt);
  assert.equal(isStale(base, t0 + 2 * day), false);
  assert.equal(isStale(base, t0 + 3 * day), true);
  assert.equal(isExpired(base, t0 + 6 * day), false);
  assert.equal(isExpired(base, t0 + 7 * day), true);

  const exclusive: Claim = { ...base, kind: "exclusive" };
  assert.equal(isExpired(exclusive, t0 + 47 * 60 * 60 * 1000), false);
  assert.equal(isExpired(exclusive, t0 + 48 * 60 * 60 * 1000), true);

  const released: Claim = { ...base, releasedAt: base.renewedAt };
  assert.equal(isExpired(released, t0 + 30 * day), false); // released, never "expired"
});

test("renewOwnClaims touches only the calling workshop's own still-active claims", () => withRepo((repoPath) => {
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  makeClaim(repoPath, "c1", "i1", "alice", alice.privateKeyPem);
  makeClaim(repoPath, "c2", "i2", "bob", bob.privateKeyPem);
  const before = readClaim(repoPath, "c1")!.renewedAt;
  const renewed = renewOwnClaims(repoPath, "alice", alice.privateKeyPem, () => Date.parse(before) + 1000);
  assert.deepEqual(renewed, ["c1"]);
  assert.notEqual(readClaim(repoPath, "c1")!.renewedAt, before);
  assert.equal(readClaim(repoPath, "c2")!.workshop, "bob"); // untouched, still bob's own
}));

test("patternsOverlap/overlapsWith: an intersecting path is found, a disjoint one is not", () => {
  assert.ok(patternsOverlap("services/billing/**", "services/billing/invoice.ts"));
  assert.ok(patternsOverlap("services/billing/**", "services/billing/sub/**"));
  assert.equal(patternsOverlap("services/billing/**", "services/payroll/**"), false);

  const claims: Claim[] = [{ claimId: "c1", itemId: "i1", workshop: "alice", paths: ["services/billing/**"], kind: "exclusive", createdAt: "2026-01-01T00:00:00.000Z", renewedAt: "2026-01-01T00:00:00.000Z", signedBy: "alice", signature: "x" }];
  const now = Date.parse("2026-01-01T00:00:00.000Z");
  assert.equal(overlapsWith(claims, ["services/billing/invoice.ts"], now).length, 1);
  assert.equal(overlapsWith(claims, ["services/payroll/**"], now).length, 0);
});
