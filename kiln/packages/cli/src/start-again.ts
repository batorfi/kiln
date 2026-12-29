// r32 T012 (FR-024, research R5): a KILN that runs starts again as the version that is in use now: in the same place, with the same words, in the same terminal. The commands that go on until somebody ends them are the ones that do it: `init`, `owner` and `workshop start`.
// The update asks for it with a signal. KILN then ends as at Ctrl+C, and only when everything is closed the new program takes the place of the old one.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { release, versionsAt } from "#record/release.ts";

export const SIGNAL = "SIGUSR2", STARTS_AGAIN = "KILN_STARTS_AGAIN", TRYING = "trying";
let wanted = false, behind = false;
/** An owner whose pages are shown by the workshop: both start again, and the owner waits until the workshop is back. */
export const WAITS = "KILN_WAITS_FOR_WORKSHOP"; export const isBehind = (): void => { behind = true; };
/** `stop` is what Ctrl+C does. */
export function whenAskedAgain(stop: () => void): void { if (release().installed) process.once(SIGNAL, () => { wanted = true; stop(); }); }
/** After a long command has ended. It comes back only when nobody asked. */
export function startAgain(argv: readonly string[]): void {
  if (!wanted) return; const root = versionsAt(); process.execve!("/bin/sh", ["sh", join(root, "kiln"), ...argv], { ...process.env, [STARTS_AGAIN]: "1", ...(behind ? { [WAITS]: "1" } : {}) });
}
/** The command runs now, so the version before is not needed as a way out any more. */
export function itRuns(): void { if (release().installed) rmSync(join(versionsAt(), TRYING), { force: true }); }
