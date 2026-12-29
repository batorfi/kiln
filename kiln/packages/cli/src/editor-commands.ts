// r44 T008 (contracts/editor.md): `kiln editor open` opens a place in Zed from the terminal, as a page does, and says the same when it is not as it was.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { git } from "#scan/git.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { named, thingsOf } from "./agent-things.ts";
import { benchArgs } from "./bench-args.ts";
import { Fault } from "./confirm.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { EditorService } from "./editor-service.ts";
import { findZed, startZed } from "./editor.ts";
import { PlaceService, type Opened } from "./place-service.ts";
import { plain } from "./team-words.ts";
import { personHere } from "./web-operator.ts";

const USAGE = `usage: kiln editor open <file[:line[-last]]> [--in <folder>] [--as-of <commit>] [--anyway]    opens it in Zed. With a commit, KILN first looks whether it still reads as it did there
       kiln editor text                                               the tasks and keys for Zed, to copy
       kiln editor copy [<factory or space> <folder>]                 where your copies are, or where one of them is
       text and copy: [--host-dir <dir>] [--config-dir <dir>]`;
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
async function textOrCopy(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: ["host-dir", "config-dir"], switches: [] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${USAGE}\n`); return 2; }; if ("error" in a) return wrong(a.error); const [what, about, folder, more] = a.words; if (more !== undefined || (what === "text" ? about !== undefined : (about === undefined) !== (folder === undefined))) return wrong(what === "text" ? "text takes nothing else" : "name the factory and the folder");
  const d = { hostDir: resolve(a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH), configDir: resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR) }, s = new EditorService({ ...d, me: () => personHere(d.hostDir, d.configDir) });
  if (what === "text") { const t = s.texts(); process.stdout.write(`Tasks. In Zed run "zed: open tasks" and paste this:\n\n${t.tasks}\n\nKeys, if you like. Run "zed: open keymap file":\n\n${t.keys}\n`); return 0; }
  if (!existsSync(d.hostDir)) { process.stderr.write(`There is no KILN at ${plain(d.hostDir)}.\n`); return 1; }
  if (about === undefined) { const all = await s.copies(); process.stdout.write(all.length === 0 ? "There is no factory and no explore space yet.\n" : `${all.map((c) => `${plain(c.name)}: ${c.folder === null ? "not known" : plain(c.folder)}`).join("\n")}\n`); return 0; }
  const t = named(await thingsOf(d.hostDir, d.configDir), about); if (!t) { process.stderr.write(`KILN knows no factory or explore space ${plain(about)}, or more than one.\n`); return 1; }
  try { const r = (await s.name(t.key, folder!.startsWith("~/") ? folder! : resolve(folder!))) as { name: string; folder: string }; process.stdout.write(`Places of ${plain(r.name)} open in ${plain(r.folder)}.\n`); return 0; } catch (e) { if (!(e instanceof Fault)) throw e; process.stderr.write(`${plain(e.message)}.\n`); return 1; }
}
export async function editorCommand(args: string[], played: { zed?: () => string | null; start?: typeof startZed } = {}): Promise<number> {
  if (args[0] === "text" || args[0] === "copy") return textOrCopy(args);
  const a = benchArgs(args, { values: ["in", "as-of"], switches: ["anyway"] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${USAGE}\n`); return 2; };
  if ("error" in a) return wrong(a.error); if (a.words[0] !== "open" || a.words.length !== 2) return wrong("name one file, and a line if you want one");
  const m = /^(.+?)(?::([1-9]\d{0,6})(?:-([1-9]\d{0,6}))?)?$/s.exec(a.words[1]!), from = Number(m?.[2] ?? 0), to = Math.max(from, Number(m?.[3] ?? from)), folder = resolve(a.one("in") ?? "."), asOf = a.one("as-of"); if (!m) return wrong("name one file");
  if (!existsSync(folder)) { process.stderr.write("There is no such folder.\n"); return 1; }
  let commit: string | undefined; if (asOf !== undefined) { if (!/^[\w./~^@{}-]+$/.test(asOf) || asOf.startsWith("-")) return wrong(`"${asOf}" is no commit`); commit = await git(folder, ["rev-parse", "--verify", "--quiet", `${asOf}^{commit}`]).then((t) => t.trim(), () => undefined); if (!commit) { process.stderr.write(`There is no commit "${asOf}" in this folder.\n`); return 1; } }
  // the folder is the one that was named, so no home of KILN is opened for it
  const places = new PlaceService({ hostDir: "", me: () => "", zed: played.zed ?? findZed, ...(played.start ? { start: played.start } : {}) }), p = places.at({ about: "", repo: folder, own: null, copy: "work" }, { file: m[1]!, from, to, ...(commit ? { commit } : {}) }), r = await places.open(p.seal, a.has("anyway"));
  process[r.state === "opened" ? "stdout" : "stderr"].write(`${told(r, a.words[1]!)}\n`); return r.state === "opened" ? 0 : 1;
}
