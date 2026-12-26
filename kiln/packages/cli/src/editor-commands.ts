// r44 T008 (contracts/editor.md): `kiln editor open` opens a place in Zed from the terminal, as a page does, and says the same when it is not as it was.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { git } from "#scan/git.ts";
import { benchArgs } from "./bench-args.ts";
import { findZed, startZed } from "./editor.ts";
import { PlaceService, type Opened } from "./place-service.ts";

const USAGE = `usage: kiln editor open <file[:line[-last]]> [--in <folder>] [--as-of <commit>] [--anyway]    opens it in Zed. With a commit, KILN first looks whether it still reads as it did there`;
/** What to say, and whether it opened. */
export function told(r: Opened, spot: string): string {
  switch (r.state) {
    case "opened": return `${spot} is open in Zed.`;
    case "moved": return `The same now begins at line ${r.line}. Nothing was opened. To open it there: add --anyway`;
    case "changed": return `This has changed since that commit. Nothing was opened.${r.then.length + r.now.length > 0 ? `\n\nThen:\n${r.then.map((l) => `  ${l}`).join("\n")}\nNow:\n${r.now.map((l) => `  ${l}`).join("\n")}\n` : ""}\nTo open it all the same: add --anyway`;
    case "cannot compare": return "KILN cannot tell whether it still says the same: that commit, or the file in it, is not here. Nothing was opened. To open it all the same: add --anyway";
    case "gone": return "There is no such file in this folder.";
    case "outside": return "This leads to a file outside of the folder. KILN does not open it.";
    case "no editor": return "There is no Zed on this machine. If it is in an unusual place, set KILN_ZED to the whole path of its command.";
    case "no copy": return "There is no such folder.";
    default: return `Zed did not open: ${r.why}`;
  }
}
export async function editorCommand(args: string[], played: { zed?: () => string | null; start?: typeof startZed } = {}): Promise<number> {
  const a = benchArgs(args, { values: ["in", "as-of"], switches: ["anyway"] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${USAGE}\n`); return 2; };
  if ("error" in a) return wrong(a.error); if (a.words[0] !== "open" || a.words.length !== 2) return wrong("name one file, and a line if you want one");
  const m = /^(.+?)(?::([1-9]\d{0,6})(?:-([1-9]\d{0,6}))?)?$/s.exec(a.words[1]!), from = Number(m?.[2] ?? 0), to = Math.max(from, Number(m?.[3] ?? from)), folder = resolve(a.one("in") ?? "."), asOf = a.one("as-of"); if (!m) return wrong("name one file");
  if (!existsSync(folder)) { process.stderr.write("There is no such folder.\n"); return 1; }
  let commit: string | undefined; if (asOf !== undefined) { if (!/^[\w./~^@{}-]+$/.test(asOf) || asOf.startsWith("-")) return wrong(`"${asOf}" is no commit`); commit = await git(folder, ["rev-parse", "--verify", "--quiet", `${asOf}^{commit}`]).then((t) => t.trim(), () => undefined); if (!commit) { process.stderr.write(`There is no commit "${asOf}" in this folder.\n`); return 1; } }
  // the folder is the one that was named, so no home of KILN is opened for it
  const places = new PlaceService({ hostDir: "", me: () => "", zed: played.zed ?? findZed, ...(played.start ? { start: played.start } : {}) }), p = places.at({ about: "", repo: folder, own: null, copy: "work" }, { file: m[1]!, from, to, ...(commit ? { commit } : {}) }), r = await places.open(p.seal, a.has("anyway"));
  process[r.state === "opened" ? "stdout" : "stderr"].write(`${told(r, a.words[1]!)}\n`); return r.state === "opened" ? 0 : 1;
}
