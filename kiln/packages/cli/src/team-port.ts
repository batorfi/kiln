// `cli/src/team-port.ts` (r38, data-model.md §9, research.md R5): the REAL `TeamApi` (`durable/src/types.ts`'s
// own port), built from `packages/team/src/repository.ts` — `cli` is allowed to import both `durable` and
// `team` (checks/boundaries.json), unlike `durable` itself. Unlike `roadmap-port.ts`'s `realRoadmapPort`
// (a fixed singleton, every method taking `storeDir` itself), this port's own `repoPath` is workshop-wide,
// not per-factory, so it is baked in once at construction — mirroring `feed-port.ts`'s own `makeRealFeedPort
// (hostDir)` shape, not `roadmap-port.ts`'s.
import { existsSync } from "node:fs";
import type { TeamApi } from "#durable/types.ts";
import { listClaims, overlapsWith, patternsOverlap } from "#team/claims.ts";
import { lastCommitTime } from "#team/git.ts";
import { isActiveGrant, isExpired as isRequestExpired, listRequests, readResponse } from "#team/requests.ts";
import { readRoadmapHead, readRulesHead } from "#team/repository.ts";

// r39 (TEAM-4, research.md R1b): `memberId` is this workshop's own member id (`kiln.config/team.yaml`'s own
// `memberId`, already read by every caller of `makeRealTeamPort` to decide whether to wire this port at all)
// — needed so `overlapFor`'s own `blocking` flag can tell "my own exclusive claim" from "someone else's."
export function makeRealTeamPort(repoPath: string, memberId: string): TeamApi {
  return {
    async roadmapItems() {
      if (!existsSync(repoPath)) return null;
      return readRoadmapHead(repoPath).items;
    },
    async claims() {
      if (!existsSync(repoPath)) return null;
      return listClaims(repoPath);
    },
    async overlapFor(paths: string[]) {
      if (!existsSync(repoPath)) return [];
      const now = Date.now();
      const others = listClaims(repoPath).filter((c) => c.workshop !== memberId);
      // `overlapsWith` already drops released/expired claims — every claim it returns is still active, so
      // `blocking` only needs to ask whether it is exclusive.
      return overlapsWith(others, paths, now).map((claim) => ({ claim, blocking: claim.kind === "exclusive" }));
    },
    async activeGrantFor(person: string, feature: string, gateId: string) {
      if (!existsSync(repoPath)) return null;
      const now = Date.now();
      const match = listRequests(repoPath).find((r) => {
        if (r.to !== person || r.feature !== feature) return false;
        if (r.scope === "gate" && r.gateId !== gateId) return false;
        return isActiveGrant(r, readResponse(repoPath, r.requestId), now);
      });
      return match ? { from: match.from } : null;
    },
    async requestsFor(feature: string) {
      if (!existsSync(repoPath)) return null;
      return listRequests(repoPath)
        .filter((r): r is typeof r & { kind: "opinion" | "required-review" } => r.feature === feature && (r.kind === "opinion" || r.kind === "required-review"))
        .map((r) => {
          const response = readResponse(repoPath, r.requestId);
          // FR-020: late only for an `opinion` whose own answer arrived after ITS OWN 7-day expiry, measured
          // at the moment it was answered — never at "now" (an opinion answered promptly, long ago, must not
          // read as late just because a brief happens to render much later).
          const late = r.kind === "opinion" && response !== undefined && isRequestExpired(r, Date.parse(response.respondedAt));
          return { requestId: r.requestId, kind: r.kind, from: r.from, to: r.to, decision: response?.decision, revoked: Boolean(r.revokedAt), late };
        });
    },
    async requiredReviewsFor(feature: string, paths: string[]) {
      if (!existsSync(repoPath)) return null;
      const rules = readRulesHead(repoPath).rules.filter((r): r is { kind: "required-review"; paths: string[]; reviewer?: string } => r.kind === "required-review");
      const matching = rules.filter((r) => r.paths.some((rp) => paths.some((p) => patternsOverlap(p, rp))));
      const satisfied = listRequests(repoPath).some((r) => r.feature === feature && r.kind === "required-review" && !r.revokedAt && readResponse(repoPath, r.requestId)?.decision === "approve");
      return matching.map((r) => ({ paths: r.paths, reviewer: r.reviewer, satisfied }));
    },
    async knowledgeUpdatedAfter(sinceMs: number) {
      if (!existsSync(repoPath)) return null;
      const last = await lastCommitTime(repoPath, "knowledge");
      return last !== null && last > sinceMs;
    },
  };
}
