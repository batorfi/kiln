// `packages/team/src/publish.ts` (r38, data-model.md §7, FR-023-025; r60 stage 3, R21/R24): the one place that turns this workshop's own files into a published commit. It signs nothing (every file is
// already signed); it asks "may this leave at all", and then sees to it that it arrives. When the team has published in the meantime it fetches, puts this workshop's work on top, has it checked again, and pushes, up to three times.
import { bring, commit, innerRepositories, ordinaryFilesOnly, pendingFiles, push, unpushedFiles, type Keep } from "./git.ts";

export type PublishPolicy = (relativePath: string) => boolean;

/** Refuses nothing: the default of a workshop that has set no narrower policy of its own (FR-023). */
export const ALLOW_ALL: PublishPolicy = () => true;

export type PublishResult =
  | { status: "nothing-pending" }
  | { status: "pushed"; files: string[]; saved?: string }
  | { status: "refused"; disallowed: string[] }
  /** Folders that are git repositories of their own: git would send a pointer instead of the pages (R21). */
  | { status: "inner-repository"; folders: string[] }
  /** Both sides changed these files: a person decides. Nothing was lost on either side. */
  | { status: "conflict"; files: string[]; detail: string }
  | { status: "stopped"; detail: string };

export interface PublishOptions {
  policy?: PublishPolicy;
  /** Only these files, beside commits that never arrived; absent means everything pending. */
  only?: string[];
  keep?: Keep;
  /** Looks at what a fetch brought before anything is pushed on top of it; a text stops the publication. */
  check?: () => Promise<string | undefined>;
}

const ATTEMPTS = 3;
const within = (file: string, folder: string): boolean => file === folder || file === `${folder}/` || file.startsWith(`${folder}/`);

export async function publish(repoPath: string, message: string, o: PublishOptions = {}): Promise<PublishResult> {
  await ordinaryFilesOnly(repoPath);
  const chosen = async (): Promise<string[]> => (await pendingFiles(repoPath)).filter((f) => !o.only || o.only.includes(f));
  const inner = innerRepositories(repoPath).filter((folder) => !o.only || o.only.some((f) => within(f, folder)));
  if (inner.length > 0) return { status: "inner-repository", folders: inner };
  const files = [...new Set([...(await chosen()), ...(await unpushedFiles(repoPath))])].sort();
  if (files.length === 0) return { status: "nothing-pending" };
  const disallowed = files.filter((f) => !(o.policy ?? ALLOW_ALL)(f));
  if (disallowed.length > 0) return { status: "refused", disallowed };
  let saved: string | undefined;
  for (let attempt = 1; ; attempt++) {
    // what a fetch turned back into pending files goes along; what else is pending stays where it is
    const now = (await pendingFiles(repoPath)).filter((f) => files.includes(f));
    if (now.length > 0) await commit(repoPath, now, message);
    const sent = await push(repoPath);
    if (sent.status === "pushed") return { status: "pushed", files, ...(saved ? { saved } : {}) };
    if (attempt === ATTEMPTS) return { status: "conflict", files: [], detail: `the team space kept changing, or refuses this change; it stays here and goes out with the next publish (${sent.detail})` };
    const brought = await bring(repoPath, o.keep);
    if (brought.status === "conflict") return { status: "conflict", files: brought.files, detail: `changed here and by the team: ${brought.files.join(", ")}` };
    saved = brought.saved ?? saved;
    const stop = await o.check?.();
    if (stop) return { status: "stopped", detail: stop };
  }
}
