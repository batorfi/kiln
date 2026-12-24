// `cli/src/team-port.ts` (r38, data-model.md §9, research.md R5): the REAL `TeamApi` (`durable/src/types.ts`'s
// own port), built from `packages/team/src/repository.ts` — `cli` is allowed to import both `durable` and
// `team` (checks/boundaries.json), unlike `durable` itself. Unlike `roadmap-port.ts`'s `realRoadmapPort`
// (a fixed singleton, every method taking `storeDir` itself), this port's own `repoPath` is workshop-wide,
// not per-factory, so it is baked in once at construction — mirroring `feed-port.ts`'s own `makeRealFeedPort
// (hostDir)` shape, not `roadmap-port.ts`'s.
import { existsSync } from "node:fs";
import type { TeamApi } from "#durable/types.ts";
import { acceptedActs, type Acts } from "#team/acts.ts";
import { overlapsWith, patternsOverlap } from "#team/claims.ts";
import { lastCommitTime } from "#team/git.ts";
import { isActiveGrant, isExpired as isRequestExpired } from "#team/requests.ts";
import { readTrust, type Trust } from "#team/trust.ts";

// r39 (TEAM-4, research.md R1b): `memberId` is this workshop's own member id (`kiln.config/team.yaml`'s own
// `memberId`, already read by every caller of `makeRealTeamPort` to decide whether to wire this port at all)
// — needed so `overlapFor`'s own `blocking` flag can tell "my own exclusive claim" from "someone else's."
export function makeRealTeamPort(repoPath: string, memberId: string): TeamApi {
  // r60 stage 3 (R23): only what this workshop has accepted is ever read here; before a person has confirmed the team's deciders there is nothing, the same as with no team space at all.
  const accepted = (): Trust | null => (existsSync(repoPath) ? (readTrust(repoPath) ?? null) : null);
  const acts = (): Acts | null => { const t = accepted(); return t && acceptedActs(repoPath, t); };
  return {
    async roadmapItems() {
      return accepted()?.roadmap.items ?? null;
    },
    async claims() {
      return acts()?.claims ?? null;
    },
    async overlapFor(paths: string[]) {
      const now = Date.now();
      const others = (acts()?.claims ?? []).filter((c) => c.workshop !== memberId);
      // `overlapsWith` already drops released/expired claims — every claim it returns is still active, so
      // `blocking` only needs to ask whether it is exclusive.
      return overlapsWith(others, paths, now).map((claim) => ({ claim, blocking: claim.kind === "exclusive" }));
    },
    async activeGrantFor(person: string, feature: string, gateId: string) {
      const a = acts();
      if (!a) return null;
      const now = Date.now();
      const match = a.requests.find((r) => {
        // only this workshop can let somebody decide at its own gates; what others grant each other is not about them
        if (r.from !== memberId) return false;
        if (r.to !== person || r.feature !== feature) return false;
        if (r.scope === "gate" && r.gateId !== gateId) return false;
        return isActiveGrant(r, a.responses.get(r.requestId), now);
      });
      return match ? { from: match.from } : null;
    },
    async requestsFor(feature: string) {
      const a = acts();
      if (!a) return null;
      return a.requests
        .filter((r): r is typeof r & { kind: "opinion" | "required-review" } => r.feature === feature && (r.kind === "opinion" || r.kind === "required-review"))
        .map((r) => {
          const response = a.responses.get(r.requestId);
          // FR-020: late only for an `opinion` whose own answer arrived after ITS OWN 7-day expiry, measured
          // at the moment it was answered — never at "now" (an opinion answered promptly, long ago, must not
          // read as late just because a brief happens to render much later).
          const late = r.kind === "opinion" && response !== undefined && isRequestExpired(r, Date.parse(response.respondedAt));
          return { requestId: r.requestId, kind: r.kind, from: r.from, to: r.to, decision: response?.decision, revoked: Boolean(r.revokedAt), late };
        });
    },
    async requiredReviewsFor(feature: string, paths: string[]) {
      const a = acts();
      const t = accepted();
      if (!a || !t) return null;
      const rules = t.rules.rules.filter((r): r is { kind: "required-review"; paths: string[]; reviewer?: string } => r.kind === "required-review");
      // a rule without paths is for every feature
      const matching = rules.filter((r) => r.paths.length === 0 || r.paths.some((rp) => paths.some((p) => patternsOverlap(p, rp))));
      // a review counts when this workshop asked for it, somebody else gave it, and it is the reviewer the rule names, if it names one
      const approvers = a.requests.filter((r) => r.from === memberId && r.to !== memberId && r.feature === feature && r.kind === "required-review" && !r.revokedAt && a.responses.get(r.requestId)?.decision === "approve").map((r) => r.to);
      return matching.map((r) => ({ paths: r.paths, reviewer: r.reviewer, satisfied: r.reviewer === undefined ? approvers.length > 0 : approvers.includes(r.reviewer) }));
    },
    async knowledgeUpdatedAfter(sinceMs: number) {
      if (!accepted()) return null;
      const last = await lastCommitTime(repoPath, "knowledge");
      return last !== null && last > sinceMs;
    },
  };
}
