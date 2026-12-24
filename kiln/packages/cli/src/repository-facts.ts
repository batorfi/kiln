// What a planner is told of the repository for a first roadmap "from the TODOs". It can read a file and cannot list or search, so before (found 2026-12-24) it had to guess: it invented issues, and a small model thought about it until its time ran out.
import { gitLines } from "#scan/git.ts";
import { excluder } from "./bench-port.ts";

/** Nothing found is a failure to `git grep`; a folder that is no repository holds nothing to tell. */
const lines = (repo: string, ...args: string[]): Promise<string[]> => gitLines(repo, args).catch(() => []);
const FILES = 150, TODOS = 60, LINE = 200;
const some = (all: string[], most: number): string => all.length === 0 ? "none" : `${all.slice(0, most).map((x) => `\n- ${x.length > LINE ? `${x.slice(0, LINE)}…` : x}`).join("")}${all.length > most ? `\n(and ${all.length - most} more)` : ""}`;

/** The committed files, and the lines with a TODO or a FIXME. What `.gitignore` and `.kilnignore` name is in neither. */
export async function repositoryFacts(repo: string): Promise<string> {
  const excluded = await excluder(repo);
  const files = (await lines(repo, "ls-files")).filter((p) => !excluded(p));
  const todos = (await lines(repo, "grep", "-nIE", "(^|[^A-Za-z])(TODO|FIXME)([^A-Za-z]|$)")).filter((l) => !excluded(l.slice(0, l.indexOf(":"))));
  return `Files: ${some(files, FILES)}\nTODOs in them: ${some(todos.map((l) => l.replace(/^([^:]*:\d+):\s*/, "$1: ")), TODOS)}`;
}
