// `packages/team/src/publish.ts` (r38, data-model.md §7, FR-023-025): signs nothing itself (every file it
// pushes is already signed — a vote's own signature, a proposal's own `proposedBy`, a member's own join
// record) — its own job is purely "may this leave at all, and push it if so." Every local write
// (`quorum.ts`'s `propose`/`vote`, a join/admit/revoke write) lands on disk WITHOUT committing or pushing;
// this module is the one place that turns pending local files into a real, pushed commit — the SAME
// discipline that lets a workshop's own policy be checked once, in one place, before anything leaves
// (never per-write, which would need the SAME check duplicated at every call site that writes a file).
import { commitAndPush, pendingFiles } from "./git.ts";

export type PublishPolicy = (relativePath: string) => boolean;

/** Never refuses anything — the default when a workshop has configured no narrower policy of its own
 * (FR-023's own "following its own publishing policy" names a workshop's OWN choice; this row supplies the
 * permissive default, never a built-in restriction a workshop did not ask for). */
export const ALLOW_ALL: PublishPolicy = () => true;

export type PublishResult = { status: "nothing-pending" } | { status: "pushed"; files: string[] } | { status: "refused"; disallowed: string[] } | { status: "conflict"; detail: string };

/** Commits and pushes every locally pending file — refusing, by name, BEFORE anything is written to the team
 * space, when `policy` disallows any one of them (FR-023); a push that conflicts with a concurrent one from
 * another workshop is surfaced, never silently resolved by discarding either side (FR-025). */
export async function publish(repoPath: string, message: string, policy: PublishPolicy = ALLOW_ALL): Promise<PublishResult> {
  const files = await pendingFiles(repoPath);
  if (files.length === 0) return { status: "nothing-pending" };
  const disallowed = files.filter((f) => !policy(f));
  if (disallowed.length > 0) return { status: "refused", disallowed };
  const result = await commitAndPush(repoPath, files, message);
  if (result.status === "conflict") return { status: "conflict", detail: result.detail };
  return { status: "pushed", files };
}
