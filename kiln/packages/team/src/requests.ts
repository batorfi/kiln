// `packages/team/src/requests.ts` (r39, TEAM-5, HITL-4, data-model.md §3, research.md R5): a request is a
// plain, signed JSON file in the team space's own reserved `requests/` directory — one shape, a `kind`
// discriminator, for all four of opinion/required-review/delegated-decider/hand-over (the SAME "r38's own
// seven placeholder events already anticipate one kind-agnostic shape" finding research.md R5 documents).
// Verified by signature, never by quorum — the identical reasoning `claims.ts`'s own header comment gives.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "#durable/canonical.ts";
import type { JSON as JsonValue } from "#durable/types.ts";
import { ADVISORY_EXPIRE_MS, ADVISORY_STALE_MS } from "./claims.ts";
import { sign, verify } from "./keys.ts";

export type RequestKind = "opinion" | "required-review" | "delegated-decider" | "hand-over";

export interface Request {
  requestId: string;
  kind: RequestKind;
  from: string;
  to: string;
  feature: string;
  gateId?: string;
  scope?: "gate" | "feature";
  expiresAt?: string;
  createdAt: string;
  revokedAt?: string;
  signedBy: string;
  signature: string;
}

/** `decision` is free text for an `opinion` request's own answer; `"approve"` / `"decline"` for every other
 * kind (a required-review approval, or acceptance of a delegated-decider/hand-over grant). */
export interface RequestResponse {
  requestId: string;
  by: string;
  decision: string;
  respondedAt: string;
  signedBy: string;
  signature: string;
}

function requestsDir(repoPath: string): string {
  return join(repoPath, "requests");
}
function requestPath(repoPath: string, id: string): string {
  return join(requestsDir(repoPath), `${id}.json`);
}
function responsePath(repoPath: string, id: string): string {
  return join(requestsDir(repoPath), `${id}.response.json`);
}

function signableRequest(r: Omit<Request, "signature">): string {
  return canonicalJson(r as unknown as JsonValue);
}
function signableResponse(r: Omit<RequestResponse, "signature">): string {
  return canonicalJson(r as unknown as JsonValue);
}

export function readRequest(repoPath: string, requestId: string): Request | undefined {
  const p = requestPath(repoPath, requestId);
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, "utf8")) as Request;
}

export function readResponse(repoPath: string, requestId: string): RequestResponse | undefined {
  const p = responsePath(repoPath, requestId);
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, "utf8")) as RequestResponse;
}

export function listRequests(repoPath: string): Request[] {
  const dir = requestsDir(repoPath);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json") && !name.endsWith(".response.json"))
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as Request);
}

function writeRequest(repoPath: string, request: Request): string {
  mkdirSync(requestsDir(repoPath), { recursive: true });
  const rel = join("requests", `${request.requestId}.json`);
  writeFileSync(join(repoPath, rel), JSON.stringify(request, null, 2) + "\n", "utf8");
  return rel;
}

function writeResponse(repoPath: string, response: RequestResponse): string {
  mkdirSync(requestsDir(repoPath), { recursive: true });
  const rel = join("requests", `${response.requestId}.response.json`);
  writeFileSync(join(repoPath, rel), JSON.stringify(response, null, 2) + "\n", "utf8");
  return rel;
}

/** Whether `request`'s own signature actually matches its own content, against `publicKeyPem` — the SAME
 * check `claims.ts`'s own `verifyClaim` runs (research.md R5). */
export function verifyRequest(request: Request, publicKeyPem: string): boolean {
  const { signature, ...rest } = request;
  return verify(publicKeyPem, signableRequest(rest), signature);
}
export function verifyResponse(response: RequestResponse, publicKeyPem: string): boolean {
  const { signature, ...rest } = response;
  return verify(publicKeyPem, signableResponse(rest), signature);
}

export interface SendRequestInput {
  requestId: string;
  kind: RequestKind;
  from: string;
  to: string;
  feature: string;
  gateId?: string;
  scope?: "gate" | "feature";
  expiresAt?: string;
}

/** Writes `requests/<id>.json`, signed by the asking workshop (`from`). Refused when a request with this
 * exact id already exists. */
export function sendRequest(repoPath: string, input: SendRequestInput, privateKeyPem: string, now: () => number = Date.now): { requestId: string; file: string } | { refused: string } {
  if (readRequest(repoPath, input.requestId)) return { refused: `a request with id "${input.requestId}" already exists` };
  const base: Omit<Request, "signature"> = { ...input, createdAt: new Date(now()).toISOString(), signedBy: input.from };
  const signature = sign(privateKeyPem, signableRequest(base));
  const file = writeRequest(repoPath, { ...base, signature });
  return { requestId: input.requestId, file };
}

/** Writes `requests/<id>.response.json`, signed by `by` (FR-025). Refused when no such request exists, the
 * request has been revoked (FR-026), or a response already exists (one answer per request). */
export function respond(repoPath: string, requestId: string, by: string, decision: string, privateKeyPem: string, now: () => number = Date.now): { requestId: string; file: string } | { refused: string } {
  const request = readRequest(repoPath, requestId);
  if (!request) return { refused: `no request "${requestId}"` };
  if (request.revokedAt) return { refused: `request "${requestId}" was revoked` };
  if (readResponse(repoPath, requestId)) return { refused: `request "${requestId}" already has a response` };
  const base: Omit<RequestResponse, "signature"> = { requestId, by, decision, respondedAt: new Date(now()).toISOString(), signedBy: by };
  const signature = sign(privateKeyPem, signableResponse(base));
  const file = writeResponse(repoPath, { ...base, signature });
  return { requestId, file };
}

/** FR-026: only the ORIGINAL `from` workshop may revoke, and only before a response exists. Writes
 * `revokedAt` on the request file itself, re-signed by the SAME `from` workshop. */
export function revoke(repoPath: string, requestId: string, by: string, privateKeyPem: string, now: () => number = Date.now): { requestId: string; file: string } | { refused: string } {
  const request = readRequest(repoPath, requestId);
  if (!request) return { refused: `no request "${requestId}"` };
  if (request.from !== by) return { refused: `only "${request.from}" (who sent request "${requestId}") may revoke it` };
  if (readResponse(repoPath, requestId)) return { refused: `request "${requestId}" already has a response — too late to revoke` };
  if (request.revokedAt) return { requestId, file: join("requests", `${requestId}.json`) }; // idempotent repeat
  const { signature: _old, ...rest } = request;
  const base: Omit<Request, "signature"> = { ...rest, revokedAt: new Date(now()).toISOString() };
  const signature = sign(privateKeyPem, signableRequest(base));
  const file = writeRequest(repoPath, { ...base, signature });
  return { requestId, file };
}

/** FR-020: an `opinion` request only — stale after three quiet days, expired after seven, measured from its
 * own `createdAt` (an opinion request is never renewed the way a claim is; there is exactly one chance to
 * answer it). Computed live, never written (research.md R1a's own discipline, reused here). Every other
 * `kind` never expires this way — a `delegated-decider` grant uses its own `expiresAt` bound instead (FR-023),
 * and a `required-review`/`hand-over` request is answered or revoked, never timed out. */
export function isStale(request: Request, nowMs: number): boolean {
  if (request.kind !== "opinion" || request.revokedAt) return false;
  return nowMs - Date.parse(request.createdAt) >= ADVISORY_STALE_MS;
}
export function isExpired(request: Request, nowMs: number): boolean {
  if (request.kind !== "opinion" || request.revokedAt) return false;
  return nowMs - Date.parse(request.createdAt) >= ADVISORY_EXPIRE_MS;
}

/** Whether `request` is a cross-workshop grant (`delegated-decider`/`hand-over`) that is currently ACTIVE —
 * answered `"approve"`, not revoked, and (for `delegated-decider`) not past its own `expiresAt` bound.
 * `move.ts`'s own roster check (research.md R4) treats an active grant as equivalent to a roster entry for
 * the span it covers (FR-023/FR-024/FR-026). */
export function isActiveGrant(request: Request, response: RequestResponse | undefined, nowMs: number): boolean {
  if (request.kind !== "delegated-decider" && request.kind !== "hand-over") return false;
  if (request.revokedAt || !response || response.decision !== "approve") return false;
  if (request.expiresAt && nowMs >= Date.parse(request.expiresAt)) return false;
  return true;
}
