// `packages/team/src/acts.ts` (r60 stage 3, R23): the claims, requests and answers a workshop may go by. Each is one member's own act, so it is held to one rule: the member it speaks for signed it,
// with the key this workshop accepted for them, and was not revoked when it first arrived. All of them are looked at each time, not only what a fetch changed, so nothing refused once is used later.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { plainKind } from "#durable/plain-path.ts";
import { BENCH_DIRS, benchName, listBench, sharedText, verifyBench, type BenchKind, type HandedSpike, type Looking, type SharedResult } from "./bench.ts";
import { listClaims, verifyClaim, type Claim } from "./claims.ts";
import { listRequests, readResponse, verifyRequest, verifyResponse, type Request, type RequestResponse } from "./requests.ts";
import { isRevoked, own, type Trust } from "./trust.ts";

export interface Acts {
  claims: Claim[];
  requests: Request[];
  /** By the request's id. */
  responses: Map<string, RequestResponse>;
  /** r35: what members told from their benches. */
  bench: { looking: Looking[]; shared: (SharedResult & { text: string })[]; spikes: HandedSpike[] };
  /** Signature by act, for `Trust.acts`. */
  signatures: Record<string, string>;
  refused: string[];
}

export function acceptedActs(repoPath: string, trust: Trust): Acts {
  const out: Acts = { claims: [], requests: [], responses: new Map(), bench: { looking: [], shared: [], spikes: [] }, signatures: {}, refused: [] };
  const late = new Map<string, number>();
  const holds = (act: string, speaksFor: string, signedBy: string, signature: string, verified: (key: string) => boolean): boolean => {
    const key = own(trust.members, speaksFor);
    if (signedBy !== speaksFor || !key || !verified(key)) {
      out.refused.push(`${act} is not signed by ${JSON.stringify(speaksFor)}, for whom it speaks`);
      return false;
    }
    if (isRevoked(trust, speaksFor) && own(trust.acts, act) !== signature) {
      late.set(speaksFor, (late.get(speaksFor) ?? 0) + 1);
      return false;
    }
    out.signatures[act] = signature;
    return true;
  };
  const claims = listClaims(repoPath);
  for (const c of claims) if (holds(`claim "${c.claimId}"`, c.workshop, c.signedBy, c.signature, (key) => verifyClaim(c, key))) out.claims.push(c);
  const requests = listRequests(repoPath);
  for (const r of requests) if (holds(`request "${r.requestId}"`, r.from, r.signedBy, r.signature, (key) => verifyRequest(r, key))) out.requests.push(r);
  for (const r of out.requests) {
    const a = readResponse(repoPath, r.requestId);
    if (!a) continue;
    if (a.by !== r.to) out.refused.push(`the answer to request "${r.requestId}" is by ${JSON.stringify(a.by)}, but it was sent to ${JSON.stringify(r.to)}`);
    else if (holds(`the answer to request "${r.requestId}"`, r.to, a.signedBy, a.signature, (key) => verifyResponse(a, key))) out.responses.set(r.requestId, a);
  }
  const SAID: Record<BenchKind, string> = { claim: "research claim", shared: "shared result", spike: "handed-on spike" }, theirs = <K extends BenchKind>(kind: K) => listBench(repoPath, kind).filter((x) => holds(`${SAID[kind]} "${benchName(x)}"`, x.member, x.member, x.signature, (key) => verifyBench(kind, x, key)));
  out.bench.looking = theirs("claim");
  out.bench.spikes = theirs("spike");
  for (const x of theirs("shared")) { const text = sharedText(repoPath, x); if (text === undefined) out.refused.push(`the text of shared result "${benchName(x)}" is not the one its author signed`); else out.bench.shared.push({ ...x, text }); }
  for (const [id, n] of late) out.refused.push(`${n} claim(s), request(s) or other act(s) of "${id}", who was revoked`);
  // a file that is no claim or request at all is named too: it may have been one
  const readable = new Set([...claims.map((c) => `claims/${c.claimId}.json`), ...requests.flatMap((r) => [`requests/${r.requestId}.json`, ...(readResponse(repoPath, r.requestId) ? [`requests/${r.requestId}.response.json`] : [])]), ...(Object.keys(BENCH_DIRS) as BenchKind[]).flatMap((k) => listBench(repoPath, k).map((x) => `${BENCH_DIRS[k]}/${benchName(x)}.json`))]);
  for (const dir of ["claims", "requests", ...Object.values(BENCH_DIRS)]) {
    if (plainKind(repoPath, dir) !== "folder") continue;
    for (const n of readdirSync(join(repoPath, dir))) if (n.endsWith(".json") && !readable.has(`${dir}/${n}`)) out.refused.push(`${JSON.stringify(`${dir}/${n}`)} cannot be read as what it should be`);
  }
  return out;
}
