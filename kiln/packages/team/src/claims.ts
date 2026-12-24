// `packages/team/src/claims.ts` (r39, TEAM-4, data-model.md §1, research.md R1/R1a): a claim is a plain,
// signed JSON file in the team space's own reserved `claims/` directory — verified by signature (like a
// vote), never by quorum (a claim is one workshop's own fact about its own work, not a team-governance
// change). Staleness/expiry is computed LIVE, here, never written to disk — the same "compute live, write
// nothing" discipline `quorum.ts`'s own `PROPOSAL_EXPIRY_MS` already uses for proposals.
import { canonicalJson } from "#durable/canonical.ts";
import type { JSON as JsonValue } from "#durable/types.ts";
import { writePlainFile } from "#durable/plain-path.ts";
import { sign, verify } from "./keys.ts";
import { isName, isText, isTexts, namesIn, readJson } from "./repository.ts";

export interface Claim {
  claimId: string;
  itemId: string;
  workshop: string;
  paths: string[];
  kind: "advisory" | "exclusive";
  createdAt: string;
  renewedAt: string;
  releasedAt?: string;
  signedBy: string;
  signature: string;
}

// Exported too — `requests.ts`'s own opinion-request expiry (FR-020) uses the SAME two timers (research.md R5).
export const ADVISORY_STALE_MS = 3 * 24 * 60 * 60 * 1000;
export const ADVISORY_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000;
const EXCLUSIVE_EXPIRE_MS = 48 * 60 * 60 * 1000;

function signableContent(claim: Omit<Claim, "signature">): string {
  return canonicalJson(claim as unknown as JsonValue);
}

/** The claim filed under this id; `undefined` when there is none or it has not the shape of one. Who signed it is not looked at here (`acts.ts`). */
export function readClaim(repoPath: string, claimId: string): Claim | undefined {
  const c = isName(claimId) ? readJson(repoPath, `claims/${claimId}.json`) : undefined;
  return c && c.claimId === claimId && isText(c.itemId) && isText(c.workshop) && isTexts(c.paths) && (c.kind === "advisory" || c.kind === "exclusive") && isText(c.createdAt) && isText(c.renewedAt) && (c.releasedAt === undefined || isText(c.releasedAt)) && isText(c.signedBy) && isText(c.signature) ? (c as unknown as Claim) : undefined;
}

/** Every claim as filed, released ones included. What a workshop may go by is `acts.ts`'s `acceptedActs`. */
export function listClaims(repoPath: string): Claim[] {
  return namesIn(repoPath, "claims", ".json").flatMap((id) => readClaim(repoPath, id) ?? []);
}

function writeClaim(repoPath: string, claim: Claim): string {
  if (!isName(claim.claimId)) throw new Error(`"${claim.claimId}" cannot be a claim's id: use letters, digits and . _ @ + -`);
  const rel = `claims/${claim.claimId}.json`;
  writePlainFile(repoPath, rel, JSON.stringify(claim, null, 2) + "\n");
  return rel;
}

/** Whether `claim`'s own signature actually matches its own content, against `publicKeyPem` (the SAME
 * signature check `subscribe.ts`'s own claim pass runs against every OTHER workshop's own known member key —
 * research.md R1). */
export function verifyClaim(claim: Claim, publicKeyPem: string): boolean {
  const { signature, ...rest } = claim;
  return verify(publicKeyPem, signableContent(rest), signature);
}

/** FR-001: creates a brand-new claim for `itemId`, paths empty until the Work plan gate refines it. Refused
 * when this exact `claimId` already exists, or when another workshop already holds a still-active claim on
 * the SAME `itemId` (the duplicate-adoption case; path overlap itself is checked at `refineClaim`, since this
 * claim carries no paths yet). `claims` are the ones to go by: the caller passes the accepted ones, so that a forged claim holds nobody up. */
export function makeClaim(repoPath: string, claimId: string, itemId: string, workshop: string, privateKeyPem: string, now: () => number = Date.now, claims: Claim[] = listClaims(repoPath)): { claimId: string; file: string } | { refused: string } {
  if (readClaim(repoPath, claimId)) return { refused: `a claim with id "${claimId}" already exists` };
  const duplicate = claims.find((c) => c.itemId === itemId && c.workshop !== workshop && !c.releasedAt && !isExpired(c, now()));
  if (duplicate) return { refused: `"${itemId}" is already claimed by workshop "${duplicate.workshop}" (claim "${duplicate.claimId}")` };
  const nowIso = new Date(now()).toISOString();
  const base: Omit<Claim, "signature"> = { claimId, itemId, workshop, paths: [], kind: "advisory", createdAt: nowIso, renewedAt: nowIso, signedBy: workshop };
  const signature = sign(privateKeyPem, signableContent(base));
  const file = writeClaim(repoPath, { ...base, signature });
  return { claimId, file };
}

/** FR-002: refines an existing claim's own `paths` and `kind` (the caller — `team-commands.ts` — has already
 * decided `kind` against the team's own current rules; this function only writes the decided result and
 * re-signs). Refuses when `claimId` does not exist or is already released. */
export function refineClaim(repoPath: string, claimId: string, paths: string[], kind: "advisory" | "exclusive", privateKeyPem: string, now: () => number = Date.now): { claimId: string; file: string } | { refused: string } {
  const existing = readClaim(repoPath, claimId);
  if (!existing) return { refused: `no claim "${claimId}"` };
  if (existing.releasedAt) return { refused: `claim "${claimId}" was already released` };
  const nowIso = new Date(now()).toISOString();
  const { signature: _old, ...rest } = existing;
  const base: Omit<Claim, "signature"> = { ...rest, paths, kind, renewedAt: nowIso };
  const signature = sign(privateKeyPem, signableContent(base));
  const file = writeClaim(repoPath, { ...base, signature });
  return { claimId, file };
}

/** FR-003: releases a claim at merge or work stopping — never left to expire on its own in either case. */
export function releaseClaim(repoPath: string, claimId: string, privateKeyPem: string, now: () => number = Date.now): { claimId: string; file: string } | { refused: string } {
  const existing = readClaim(repoPath, claimId);
  if (!existing) return { refused: `no claim "${claimId}"` };
  if (existing.releasedAt) return { claimId, file: `claims/${claimId}.json` }; // idempotent repeat
  const nowIso = new Date(now()).toISOString();
  const { signature: _old, ...rest } = existing;
  const base: Omit<Claim, "signature"> = { ...rest, releasedAt: nowIso };
  const signature = sign(privateKeyPem, signableContent(base));
  const file = writeClaim(repoPath, { ...base, signature });
  return { claimId, file };
}

/** FR-004: touches `renewedAt` on every still-active claim `workshop` itself owns — called by `publish()`'s
 * own caller BEFORE computing pending files, so a renewal rides inside the SAME commit/push as whatever else
 * is being published (research.md R1a). Returns the ids actually renewed (idempotent to call with nothing to
 * renew — returns `[]`). Does not renew a released or already-expired claim (an expired claim is superseded,
 * never revived by a renewal). */
export function renewOwnClaims(repoPath: string, workshop: string, privateKeyPem: string, now: () => number = Date.now): string[] {
  const renewed: string[] = [];
  for (const claim of listClaims(repoPath)) {
    if (claim.workshop !== workshop || claim.releasedAt || isExpired(claim, now())) continue;
    refineClaim(repoPath, claim.claimId, claim.paths, claim.kind, privateKeyPem, now);
    renewed.push(claim.claimId);
  }
  return renewed;
}

/** FR-004: three quiet days without renewal makes an advisory claim stale (still held, merely flagged);
 * computed live, never written. */
export function isStale(claim: Claim, nowMs: number): boolean {
  if (claim.kind !== "advisory" || claim.releasedAt) return false;
  return nowMs - Date.parse(claim.renewedAt) >= ADVISORY_STALE_MS;
}

/** FR-004: seven quiet days (advisory) or forty-eight hours (exclusive) without renewal releases the claim —
 * computed live, never written (research.md R1a); a released claim is never "expired," it is simply released. */
export function isExpired(claim: Claim, nowMs: number): boolean {
  if (claim.releasedAt) return false;
  const limit = claim.kind === "exclusive" ? EXCLUSIVE_EXPIRE_MS : ADVISORY_EXPIRE_MS;
  return nowMs - Date.parse(claim.renewedAt) >= limit;
}

/** A pattern-vs-pattern overlap check (refine-time, FR-006): strips a trailing `/**`/`**` wildcard suffix
 * into each pattern's own literal "stem," then checks whether one stem is a path-prefix of (or equal to) the
 * other. Covers the common `"services/billing/**"` shape this program's own claims/territory patterns already
 * use; a concrete-path-vs-pattern check (what the tool-level enforcement needs) uses
 * `contracts/src/glob.ts`'s `matches`/`parsePattern` directly instead, never this function. */
function stemOf(pattern: string): string {
  return pattern.replace(/\/?\*\*$/, "").replace(/\/$/, "");
}
export function patternsOverlap(a: string, b: string): boolean {
  const stemA = stemOf(a);
  const stemB = stemOf(b);
  if (stemA === stemB) return true;
  return stemA.startsWith(stemB + "/") || stemB.startsWith(stemA + "/") || stemA === "" || stemB === "";
}

/** Every claim in `claims` (typically every OTHER workshop's own current claims) whose own `paths` intersect
 * any of `candidatePaths`, still active (not released, not expired at `nowMs`) — FR-006. */
export function overlapsWith(claims: Claim[], candidatePaths: string[], nowMs: number): Claim[] {
  return claims.filter((c) => !c.releasedAt && !isExpired(c, nowMs) && c.paths.some((p) => candidatePaths.some((cp) => patternsOverlap(p, cp))));
}
