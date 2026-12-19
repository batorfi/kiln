// `packages/team/src/subscribe.ts` (r38, data-model.md §6, FR-020-022): pulls the team space and decides what
// of it a workshop may trust — never a direct "git changed, so believe it" read. A `roadmap.md`/`rules.md`
// change is trusted only when a matching, quorum-`effective` proposal backs its EXACT content (the proposal
// and its votes, not the file's own bytes, are what a signature actually covers — data-model.md §5); a file
// that changed with no such backing is a mismatch, named, never turned into a fact. Appends no event itself —
// `durable` is not reachable from this package (`checks/boundaries.json`); the caller (`cli/src/team-
// commands.ts`) turns this module's own plain findings into real committed events.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { clone, pull } from "./git.ts";
import { checkQuorum } from "./quorum.ts";
import { contentDigest, listMembers, listProposals, readProposal, readRoadmapHead, readRulesHead } from "./repository.ts";

export interface SubscribeResult {
  firstSubscribe: boolean;
  roadmapChanged: boolean;
  rulesChanged: boolean;
  /** Every member id present after this subscribe that was not present before — reported regardless of
   * decider status (FR-012: a join request is recorded even though it grants nothing on its own). */
  newMembers: string[];
  /** Member ids newly present in `roadmap.md`'s own `revoked` list (only meaningful when `roadmapChanged`,
   * and only once that change itself verified — see `mismatches`). */
  newlyRevoked: string[];
  /** A human-named fact that failed to verify — content changed with no quorum-`effective` proposal backing
   * its exact digest. Never silently accepted as fact alongside a legitimate change (FR-021). */
  mismatches: string[];
}

function fileDigest(path: string): string | undefined {
  return existsSync(path) ? contentDigest(readFileSync(path, "utf8")) : undefined;
}

/** Whether `newContent`'s own exact digest is backed by a proposal this repository's own quorum math already
 * confirms as `effective` — the one thing that makes a changed `roadmap.md`/`rules.md` trustworthy rather than
 * merely present (data-model.md §6). */
function backedByQuorum(repoPath: string, newContent: unknown): boolean {
  const digest = contentDigest(newContent);
  for (const proposalId of listProposals(repoPath)) {
    const proposal = readProposal(repoPath, proposalId);
    if (proposal?.contentDigest !== digest) continue;
    if (checkQuorum(repoPath, proposalId).status === "effective") return true;
  }
  return false;
}

/** Pulls `repoPath` (cloning fresh from `remote` on a genuine first subscribe — FR-022's own "recovers the
 * full current state as a coherent set of events, not a partial diff") and reports what changed, verified. */
export async function subscribe(remote: string, repoPath: string): Promise<SubscribeResult> {
  const firstSubscribe = !existsSync(repoPath);
  const membersBefore = firstSubscribe ? new Set<string>() : new Set(listMembers(repoPath).keys());
  const roadmapDigestBefore = firstSubscribe ? undefined : fileDigest(join(repoPath, "roadmap.md"));
  const rulesDigestBefore = firstSubscribe ? undefined : fileDigest(join(repoPath, "rules.md"));
  const revokedBefore = firstSubscribe ? new Set<string>() : new Set(readRoadmapHead(repoPath).revoked);

  if (firstSubscribe) await clone(remote, repoPath);
  else await pull(repoPath);

  const membersAfter = listMembers(repoPath);
  const newMembers = [...membersAfter.keys()].filter((id) => !membersBefore.has(id));

  const mismatches: string[] = [];
  let roadmapChanged = false;
  let newlyRevoked: string[] = [];
  const roadmapDigestAfter = fileDigest(join(repoPath, "roadmap.md"));
  if (roadmapDigestAfter !== roadmapDigestBefore) {
    const head = readRoadmapHead(repoPath);
    if (firstSubscribe || backedByQuorum(repoPath, head)) {
      roadmapChanged = true;
      newlyRevoked = head.revoked.filter((id) => !revokedBefore.has(id));
    } else {
      mismatches.push("roadmap.md changed with no quorum-effective proposal backing its exact content");
    }
  }

  let rulesChanged = false;
  const rulesDigestAfter = fileDigest(join(repoPath, "rules.md"));
  if (rulesDigestAfter !== rulesDigestBefore) {
    const head = readRulesHead(repoPath);
    if (firstSubscribe || backedByQuorum(repoPath, head)) rulesChanged = true;
    else mismatches.push("rules.md changed with no quorum-effective proposal backing its exact content");
  }

  return { firstSubscribe, roadmapChanged, rulesChanged, newMembers, newlyRevoked, mismatches };
}
