// r32 T007 to T009 (FR-002, FR-004 to FR-007, research R4): the versions of KILN beside each other, and which one the command `kiln` starts. The installer and the update put a version in its place with the same steps.
// Each step happens or does not. A version gets its name when all of its files are there, and the link is changed last: broken off at any moment, the command starts what it started before.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { HOME_FILE } from "#record/places.ts";
import { LIST, listIn, VERSION } from "#record/release.ts";

export class NotSettled extends Error { override name = "NotSettled"; }
export const LAUNCHER_SAYS = "# The command of KILN.";
const quoted = (s: string): string => `'${s.replaceAll("'", `'\\''`)}'`;
/** The command. It has the way to the versions in it, so it works from every folder and also when HOME is another one. */
export const launcher = (root: string): string => `#!/bin/sh
${LAUNCHER_SAYS} It starts the version that is in use. "kiln uninstall" removes it.
root=${quoted(root)}
if [ ! -f "$root/current/${LIST}" ]; then echo "KILN is not whole in $root. Install it again: github.com/batorfi/kiln" >&2; exit 1; fi
command -v node >/dev/null 2>&1 || { echo "KILN runs on Node, and there is none. Get it from nodejs.org" >&2; exit 1; }
at="$(cd "$root/current" && pwd -P)" # the version itself, so that a KILN that runs is known by it also after an update
exec node --disable-warning=ExperimentalWarning "$at/kiln/packages/cli/src/main.ts" "$@"
`;
const entries = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true });
const filesIn = (dir: string): string[] => entries(dir).filter((e) => !e.isDirectory()).map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/"));
/** What is wrong with a program, compared with its own list. Null: every file is as it was published, and there is none besides. */
export async function damageOf(program: string): Promise<string | null> {
  let files: Record<string, string>; try { files = (JSON.parse(readFileSync(join(program, LIST), "utf8")) as { files: Record<string, string> }).files; if (!files || Object.keys(files).length === 0) return "it has no list of its files"; } catch { return "it has no list of its files"; }
  const there = new Set(filesIn(program)); there.delete(LIST);
  const all = Object.entries(files); for (const [f] of all) if (!there.delete(f)) return `${f} is missing`;
  let next = 0, wrong: string | null = null; // many at a time: macOS looks at each new file when it is opened first, and one after the other that takes ten seconds
  await Promise.all(Array.from({ length: 48 }, async () => { while (next < all.length && wrong === null) { const [f, sum] = all[next++]!, at = join(program, f); if (!lstatSync(at).isFile() || createHash("sha256").update(await readFile(at)).digest("hex") !== sum) wrong = `${f} is not what was published`; } })); if (wrong !== null) return wrong;
  return there.size > 0 ? `${[...there][0]} does not belong to it` : null;
}
/** Only for the folders below: so that they can be removed, or never written to. */
const mode = (program: string, how: "a-w" | "u+w"): void => { execFileSync("chmod", ["-R", how, program], { stdio: "ignore" }); };
const away = (dir: string): void => { if (!existsSync(dir)) return; mode(dir, "u+w"); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); };
/** Writes beside and renames, so nobody ever sees half of it. */
function put(path: string, make: (at: string) => void): void { const at = `${path}.new-${process.pid}`; rmSync(at, { force: true }); try { make(at); renameSync(at, path); } finally { rmSync(at, { force: true }); } }

export const currentOf = (root: string): string | null => { try { const v = basename(readlinkSync(join(root, "current"))); return VERSION.test(v) && existsSync(join(root, v, LIST)) ? v : null; } catch { return null; } };
export const beforeOf = (root: string): string | null => { try { const v = readFileSync(join(root, "before"), "utf8").trim(); return VERSION.test(v) && v !== currentOf(root) && existsSync(join(root, v, LIST)) ? v : null; } catch { return null; } };
export const versionsIn = (root: string): string[] => (existsSync(root) ? readdirSync(root).filter((d) => VERSION.test(d)) : []);
/** The command starts this version from now on. It has to be there. */
export function use(root: string, version: string): void {
  if (!existsSync(join(root, version, LIST))) throw new NotSettled(`KILN ${version} is not there`);
  const was = currentOf(root); if (was !== null && was !== version) put(join(root, "before"), (at) => writeFileSync(at, `${was}\n`));
  put(join(root, "current"), (at) => symlinkSync(version, at));
}
export function writeLauncher(root: string, bin: string): void {
  const at = join(bin, "kiln"), there = lstatSync(at, { throwIfNoEntry: false }); if (there && !isOurs(at)) throw new NotSettled(`${at} is there already, and it is not from KILN. Look at it, and move it away if it may go`);
  mkdirSync(bin, { recursive: true }); put(at, (to) => writeFileSync(to, launcher(root), { mode: 0o755 }));
}
export const isOurs = (at: string): boolean => { try { return statSync(at).isFile() && readFileSync(at, "utf8").split("\n")[1]?.startsWith(LAUNCHER_SAYS) === true; } catch { return false; } };
/** Puts the unpacked program beside the others. It is looked at file by file first. */
export async function place(from: string, root: string): Promise<string> {
  const list = listIn(from); if (!list) throw new NotSettled("this is no package of KILN"); const bad = await damageOf(from); if (bad !== null) throw new NotSettled(`the package is damaged: ${bad}`);
  const to = join(root, list.version);
  if (existsSync(to)) { if ((await damageOf(to)) === null) { mode(to, "a-w"); return list.version; } const old = join(root, `.new-old-${process.pid}`); mode(to, "u+w"); renameSync(to, old); renameSync(from, to); away(old); } else renameSync(from, to); // a damaged one of the same number makes room
  mode(to, "a-w"); return list.version;
}
/** The folders of versions from which a program runs just now, without this one. */
export function running(root: string): string[] {
  let all: string; try { all = execFileSync("ps", ["-axww", "-o", "pid=,command="], { encoding: "utf8", maxBuffer: 32 << 20 }); } catch { return versionsIn(root); } // not known: none is removed then
  return versionsIn(root).filter((v) => all.split("\n").some((l) => { const pid = Number(/^\s*(\d+)/.exec(l)?.[1]); return pid !== process.pid && pid !== process.ppid && l.includes(`${join(root, v)}/`); }));
}
/** Only the version in use and the one before stay. One that still runs stays until the next time. */
export function tidy(root: string): string[] { const stay = new Set([currentOf(root), beforeOf(root), ...running(root)]), go = versionsIn(root).filter((v) => !stay.has(v)); for (const v of go) away(join(root, v)); return go; }
/** What is removed when KILN goes: its versions, and its command if it is ours. The person's folder is not among it, and where they chose another one than ~/kiln, the line that names it stays too. */
export function removeAll(root: string, bin: string): void { const at = join(bin, "kiln"); if (isOurs(at) && readFileSync(at, "utf8").includes(`\nroot=${quoted(root)}\n`)) rmSync(at);
  if (!existsSync(root)) return; rmSync(join(root, "current"), { force: true }); for (const f of readdirSync(root)) if (f !== HOME_FILE) { if (lstatSync(join(root, f)).isDirectory()) away(join(root, f)); else rmSync(join(root, f), { force: true }); }
  if (readdirSync(root).length === 0) rmSync(root, { recursive: true });
}
export const sizeOf = (dir: string): number => (existsSync(dir) ? entries(dir).filter((e) => e.isFile()).reduce((n, e) => n + statSync(join(e.parentPath, e.name)).size, 0) : 0);
/** The line for the terminal's settings, when it does not know the folder of the command. KILN does not write it there. */
export function pathHint(bin: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if ((env.PATH ?? "").split(":").includes(bin)) return null; const short = env.HOME && bin.startsWith(`${env.HOME}/`) ? `$HOME${bin.slice(env.HOME.length)}` : bin, shell = basename(env.SHELL ?? "zsh");
  if (shell === "fish") return `Your terminal does not know the folder of the command yet. Type this once, then open a new window:\n  fish_add_path "${short}"`;
  return `Your terminal does not know the folder of the command yet. Put this line at the end of ~/${shell === "bash" ? ".bash_profile" : ".zshrc"}, then open a new window:\n  export PATH="${short}:$PATH"`;
}
