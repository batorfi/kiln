// r32 T007 to T009 (FR-002, FR-004 to FR-007, research R4): the versions of KILN beside each other, and which one the command `kiln` starts. The installer and the update put a version in its place with the same steps.
// Each step happens or does not. A version gets its name when all of its files are there, and the link is changed last: broken off at any moment, the command starts what it started before.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { HOME_FILE } from "#record/places.ts";
import { SIGNAL, STARTS_AGAIN, TRYING } from "./start-again.ts";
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
if [ -z "\${${STARTS_AGAIN}:-}" ] || [ ! -f "$root/${TRYING}" ]; then unset ${STARTS_AGAIN}; exec node --disable-warning=ExperimentalWarning "$at/kiln/packages/cli/src/main.ts" "$@"; fi
# KILN starts again after an update. If the new version ends before it has said that it runs, the one before takes its place
unset ${STARTS_AGAIN}; was="$(sed -n 1p "$root/${TRYING}")"; older="$(sed -n 2p "$root/${TRYING}")"
node --disable-warning=ExperimentalWarning "$at/kiln/packages/cli/src/main.ts" "$@" <&0 & child=$!
trap 'kill -TERM "$child" 2>/dev/null' TERM HUP; trap 'kill -${SIGNAL.slice(3)} "$child" 2>/dev/null' ${SIGNAL.slice(3)}; trap : INT
wait "$child"; code=$?
while kill -0 "$child" 2>/dev/null; do wait "$child"; code=$?; done # a signal ends the wait, and not the child
if [ "$code" -ne 0 ] && [ -f "$root/${TRYING}" ] && [ -f "$root/$was/${LIST}" ]; then
  ln -s "$was" "$root/current.new-$$" && mv -h "$root/current.new-$$" "$root/current"; rm -f "$root/${TRYING}"
  if [ -n "$older" ]; then echo "$older" > "$root/before"; else rm -f "$root/before"; fi
  echo "KILN \${at##*/} did not start, so KILN $was runs again." >&2; exec sh "$0" "$@"
fi
exit "$code"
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
/** The version did not start, so the one of before is in use as if nothing had been. `older`: the one before that. */
export function useAgain(root: string, was: string, older: string | null): void { use(root, was); if (older === null) rmSync(join(root, "before"), { force: true }); else put(join(root, "before"), (at) => writeFileSync(at, `${older}\n`)); }
/** The command starts this version from now on. It has to be there. */
export function use(root: string, version: string): void {
  if (!existsSync(join(root, version, LIST))) throw new NotSettled(`KILN ${version} is not there`);
  const was = currentOf(root); if (was !== null && was !== version) put(join(root, "before"), (at) => writeFileSync(at, `${was}\n`));
  put(join(root, "current"), (at) => symlinkSync(version, at));
}
export function writeLauncher(root: string, bin: string): void {
  const at = join(bin, "kiln"), there = lstatSync(at, { throwIfNoEntry: false }); if (there && !isOurs(at)) throw new NotSettled(`${at} is there already, and it is not from KILN. Look at it, and move it away if it may go`);
  mkdirSync(bin, { recursive: true }); put(join(root, "kiln"), (to) => writeFileSync(to, launcher(root), { mode: 0o755 })); /* beside the versions too: a KILN that starts again uses this one */ put(at, (to) => writeFileSync(to, launcher(root), { mode: 0o755 }));
}
export const isOurs = (at: string): boolean => { try { return statSync(at).isFile() && readFileSync(at, "utf8").split("\n")[1]?.startsWith(LAUNCHER_SAYS) === true; } catch { return false; } };
/** Puts the unpacked program beside the others. It is looked at file by file first. */
export async function place(from: string, root: string): Promise<string> {
  const list = listIn(from); if (!list) throw new NotSettled("this is no package of KILN"); const bad = await damageOf(from); if (bad !== null) throw new NotSettled(`the package is damaged: ${bad}`);
  const to = join(root, list.version);
  if (existsSync(to)) { if ((await damageOf(to)) === null) { mode(to, "a-w"); return list.version; } const old = join(root, `.new-old-${process.pid}`); mode(to, "u+w"); renameSync(to, old); renameSync(from, to); away(old); } else renameSync(from, to); // a damaged one of the same number makes room
  mode(to, "a-w"); return list.version;
}
export interface Program { pid: number; parent: number; version: string; /** Goes on until somebody ends it, and uses the workshop. */ stays: boolean }
/** What runs just now from one of the versions, without this program. Null: it cannot be seen. */
export function programs(root: string): Program[] | null {
  let all: string; try { all = execFileSync("ps", ["-axww", "-o", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 32 << 20 }); } catch { return null; }
  const at = versionsIn(root).map((v) => ({ v, way: `${join(root, v)}/` })); return all.split("\n").flatMap((l): Program[] => { const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l), x = m && at.find(({ way }) => m[3]!.includes(way)); return !m || !x || Number(m[1]) === process.pid ? [] : [{ pid: Number(m[1]), parent: Number(m[2]), version: x.v, stays: /\/cli\/src\/main\.ts (?:owner|init|workshop start|_knowledge-ingest-worker)\b/.test(m[3]!) }]; });
}
/** The versions from which a program runs just now. Not known counts as all, so none is removed then. */
export const running = (root: string): string[] => { const all = programs(root); return all === null ? versionsIn(root) : [...new Set(all.map((p) => p.version))]; };
/** What an installation or an update left that was broken off: the number in its name is that of a program that has ended. */
function brokenOff(root: string): void { for (const d of existsSync(root) ? readdirSync(root) : []) { const pid = Number(/^\.new-(?:old-)?(\d+)$/.exec(d)?.[1]); if (!pid || pid === process.pid) continue; try { process.kill(pid, 0); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ESRCH") away(join(root, d)); } } }
/** Only the version in use and the one before stay. One that still runs stays until the next time. */
export function tidy(root: string): string[] { brokenOff(root); const stay = new Set([currentOf(root), beforeOf(root), ...running(root)]), go = versionsIn(root).filter((v) => !stay.has(v)); for (const v of go) away(join(root, v)); return go; }
/** What is removed when KILN goes: its versions, and its command if it is ours. The person's folder is not among it, and where they chose another one than ~/kiln, the line that names it stays too. */
export function removeAll(root: string, bin: string): void { const at = join(bin, "kiln"); if (isOurs(at) && readFileSync(at, "utf8").includes(`\nroot=${quoted(root)}\n`)) { rmSync(at); offPath(bin, process.env); }
  if (!existsSync(root)) return; rmSync(join(root, "current"), { force: true }); for (const f of readdirSync(root)) if (f !== HOME_FILE) { if (lstatSync(join(root, f)).isDirectory()) away(join(root, f)); else rmSync(join(root, f), { force: true }); }
  if (readdirSync(root).length === 0) rmSync(root, { recursive: true });
}
export const sizeOf = (dir: string): number => (existsSync(dir) ? entries(dir).filter((e) => e.isFile()).reduce((n, e) => n + statSync(join(e.parentPath, e.name)).size, 0) : 0);
/** How the line ends that is written into the settings of a terminal. By this it is known again. */
const OURS = "# KILN: so that the terminal finds kiln. `kiln uninstall` removes this line";
const short = (bin: string, env: NodeJS.ProcessEnv): string => (env.HOME && bin.startsWith(`${env.HOME}/`) ? `$HOME${bin.slice(env.HOME.length)}` : bin), lineFor = (rc: string, bin: string): string => (rc.endsWith(".fish") ? `fish_add_path --path "${bin}"` : `export PATH="${bin}:$PATH"`);
/** So that `kiln` works from every folder: one line at the end of the settings of the terminal, which the installer has named before. Nothing else in the file is touched, and it is never there twice. Null: the terminal knows the folder. */
export function onPath(bin: string, rc: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if ((env.PATH ?? "").split(":").includes(bin)) return null; const line = lineFor(rc, short(bin, env)), name = env.HOME && rc.startsWith(`${env.HOME}/`) ? `~${rc.slice(env.HOME.length)}` : rc;
  if (rc !== "") try {
    const was = existsSync(rc) ? readFileSync(rc, "utf8") : ""; if (!was.split("\n").includes(`${line} ${OURS}`)) { mkdirSync(dirname(rc), { recursive: true }); appendFileSync(rc, `${was === "" || was.endsWith("\n") ? "" : "\n"}${line} ${OURS}\n`); } // added and not written anew: it may be a link into a folder of the person
    return `Open a new terminal window. From then on kiln works in every folder.\nTo use it in this window too, type:\n  ${line}`;
  } catch { /* the person keeps it closed: then they decide */ }
  return `Your terminal does not know the folder of the command yet. Put this line at the end of ${rc === "" ? "the settings of your terminal" : name}, then open a new window:\n  ${line}`;
}
/** Takes the line away again, where it stands as KILN wrote it. Other programs in the same folder still need it, and then it stays. */
function offPath(bin: string, env: NodeJS.ProcessEnv): void {
  if (!env.HOME || (existsSync(bin) && readdirSync(bin).some((f) => f !== ".DS_Store"))) return; const fish = join(env.XDG_CONFIG_HOME || join(env.HOME, ".config"), "fish/conf.d/kiln.fish");
  for (const rc of new Set([join(env.ZDOTDIR || env.HOME, ".zshrc"), ...[".zshrc", ".bash_profile", ".bash_login", ".profile"].map((f) => join(env.HOME!, f)), fish])) try {
    const was = readFileSync(rc, "utf8"), now = was.split("\n").filter((l) => l !== `${lineFor(rc, short(bin, env))} ${OURS}`).join("\n"); if (now === was) continue; if (rc === fish && now === "") rmSync(rc); else writeFileSync(rc, now);
  } catch { /* not there, or closed: one line that leads to a folder is harmless */ }
}
