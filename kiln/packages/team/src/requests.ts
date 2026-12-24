// `packages/team/src/requests.ts` (r39, TEAM-5, HITL-4, data-model.md §3, research.md R5): a request is a
// plain, signed JSON file in the team space's own reserved `requests/` directory — one shape, a `kind`
// discriminator, for all four of opinion/required-review/delegated-decider/hand-over (the SAME "r38's own
// seven placeholder events already anticipate one kind-agnostic shape" finding research.md R5 documents).
// Verified by signature, never by quorum — the identical reasoning `claims.ts`'s own header comment gives.
import { canonicalJson } from "#durable/canonical.ts";
import type { JSON as JsonValue } from "#durable/types.ts";
import { ADVISORY_EXPIRE_MS, ADVISORY_STALE_MS } from "./claims.ts";
import { writePlainFile } from "#durable/plain-path.ts";
import { publicOf, sign, verify } from "./keys.ts";
import { isName, isText, namesIn, readJson } from "./repository.ts";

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

function signableRequest(r: Omit<Request, "signature">): string {
  return canonicalJson(r as unknown as JsonValue);
}
function signableResponse(r: Omit<RequestResponse, "signature">): string {
  return canonicalJson(r as unknown as JsonValue);
}

const KINDS = ["opinion", "required-review", "delegated-decider", "hand-over"];
const optional = (v: unknown): boolean => v === undefined || isText(v);

/** The request filed under this id; `undefined` when there is none or it has not the shape of one. Who signed it is not looked at here (`acts.ts`). */
export function readRequest(repoPath: string, requestId: string): Request | undefined {
  const r = isName(requestId) ? readJson(repoPath, `requests/${requestId}.json`) : undefined;
  return r && r.requestId === requestId && KINDS.includes(r.kind as string) && [r.from, r.to, r.feature, r.createdAt, r.signedBy, r.signature].every(isText) && [r.gateId, r.expiresAt, r.revokedAt].every(optional) && [undefined, "gate", "feature"].includes(r.scope as undefined) ? (r as unknown as Request) : undefined;
}

export function readResponse(repoPath: string, requestId: string): RequestResponse | undefined {
  const r = isName(requestId) ? readJson(repoPath, `requests/${requestId}.response.json`) : undefined;
  return r && r.requestId === requestId && [r.by, r.decision, r.respondedAt, r.signedBy, r.signature].every(isText) ? (r as unknown as RequestResponse) : undefined;
}

export function listRequests(repoPath: string): Request[] {
  return namesIn(repoPath, "requests", ".json").filter((id) => !id.endsWith(".response")).flatMap((id) => readRequest(repoPath, id) ?? []);
}

function writeRequest(repoPath: string, request: Request): string {
  if (!isName(request.requestId) || request.requestId.endsWith(".response")) throw new Error(`"${request.requestId}" cannot be a request's id: use letters, digits and . _ @ + -`);
  const rel = `requests/${request.requestId}.json`;
  writePlainFile(repoPath, rel, JSON.stringify(request, null, 2) + "\n");
  return rel;
}

function writeResponse(repoPath: string, response: RequestResponse): string {
  const rel = `requests/${response.requestId}.response.json`;
  writePlainFile(repoPath, rel, JSON.stringify(response, null, 2) + "\n");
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

/** Writes `requests/<id>.response.json`, signed by `by` (FR-025). Refused when no such request exists, it has been revoked (FR-026), it was sent to somebody else, or `by` has answered already (one
 * answer per request). An answer that `by`'s own key did not sign was put there by somebody else and does not stand in the way. */
export function respond(repoPath: string, requestId: string, by: string, decision: string, privateKeyPem: string, now: () => number = Date.now): { requestId: string; file: string } | { refused: string } {
  const request = readRequest(repoPath, requestId);
  if (!request) return { refused: `no request "${requestId}"` };
  if (request.revokedAt) return { refused: `request "${requestId}" was revoked` };
  if (request.to !== by) return { refused: `request "${requestId}" was sent to "${request.to}": only they can answer it` };
  const earlier = readResponse(repoPath, requestId);
  if (earlier && earlier.by === by && verifyResponse(earlier, publicOf(privateKeyPem))) return { refused: `request "${requestId}" already has a response` };
  const base: Omit<RequestResponse, "signature"> = { requestId, by, decision, respondedAt: new Date(now()).toISOString(), signedBy: by };
  const signature = sign(privateKeyPem, signableResponse(base));
  const file = writeResponse(repoPath, { ...base, signature });
  return { requestId, file };
}

/** FR-026: only the ORIGINAL `from` workshop may revoke, and only before a response exists. Writes
 * `revokedAt` on the request file itself, re-signed by the SAME `from` workshop. `answered` says whether there is an answer to go by: a forged one does not keep a request from being taken back. */
export function revoke(repoPath: string, requestId: string, by: string, privateKeyPem: string, now: () => number = Date.now, answered: boolean = readResponse(repoPath, requestId) !== undefined): { requestId: string; file: string } | { refused: string } {
  const request = readRequest(repoPath, requestId);
  if (!request) return { refused: `no request "${requestId}"` };
  if (request.from !== by) return { refused: `only "${request.from}" (who sent request "${requestId}") may revoke it` };
  if (answered) return { refused: `request "${requestId}" already has a response — too late to revoke` };
  if (request.revokedAt) return { requestId, file: `requests/${requestId}.json` }; // idempotent repeat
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
