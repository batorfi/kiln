// r32 T001 (FR-011, research R1): which KILN this is. A package has the list of its release at the top; without one KILN runs from its source folder.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The list that goes with a package (data-model.md). What is read here is only what KILN needs while it runs. */
export interface ReleaseList { schema: 1; version: string; commit: string; at: string; form: number; needs: { node: string; system: string; chip: string } }
export interface Release { version: string; /** Empty when it cannot be told. */ commit: string; installed: boolean; list: ReleaseList | null }
export const LIST = "release.json";
/** A number of a release: `0.1.1`, or `0.2.0-rc.1` for trying. */
export const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-rc\.([1-9]\d{0,3}))?$/;
/** The folder that holds `kiln/` and `kiln.config/`. */
export const PROGRAM = fileURLToPath(new URL("../../../../", import.meta.url));

const text = (path: string): string | null => { try { return readFileSync(path, "utf8"); } catch { return null; } };
/** Null: there is no list. A list that cannot be read is a broken package and is said, or KILN would take the program for the person's own folder. */
export function listIn(program: string): ReleaseList | null {
  let raw: string; try { raw = readFileSync(join(program, LIST), "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
  let l: ReleaseList; try { l = JSON.parse(raw) as ReleaseList; } catch { l = {} as ReleaseList; }
  if (l?.schema !== 1 || typeof l.version !== "string" || !VERSION.test(l.version) || typeof l.commit !== "string" || !Number.isInteger(l.form)) throw new Error(`KILN in ${program} is damaged: its ${LIST} cannot be read. Install it again`);
  return l;
}
/** The commit of a source folder, read from git's own files: no program is started for it. */
function commitOf(program: string): string {
  const dot = join(program, ".git"), link = /^gitdir: (.+)$/m.exec(text(dot) ?? "")?.[1], dir = link === undefined ? dot : resolve(program, link), head = text(join(dir, "HEAD"))?.trim() ?? "";
  const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1]; if (ref === undefined) return /^[0-9a-f]{40,64}$/.test(head) ? head : "";
  const common = resolve(dir, text(join(dir, "commondir"))?.trim() ?? "."), at = [dir, common].map((d) => text(join(d, ref))?.trim()).find((x) => x !== undefined && /^[0-9a-f]{40,64}$/.test(x));
  return at ?? text(join(common, "packed-refs"))?.split("\n").find((l) => l.endsWith(` ${ref}`))?.split(" ")[0] ?? "";
}
export function releaseOf(program: string): Release {
  const list = listIn(program); if (list) return { version: list.version, commit: list.commit, installed: true, list };
  let version = "unknown"; try { version = (JSON.parse(text(join(program, "kiln", "package.json")) ?? "{}") as { version?: string }).version ?? version; } catch { /* it says "unknown" */ }
  return { version, commit: commitOf(program), installed: false, list: null };
}
let mine: Release | undefined;
/** This KILN. Read once: the files of a running program are not looked at again. */
export const release = (): Release => (mine ??= releaseOf(PROGRAM));
export const releaseInWords = (r: Release): string => `kiln ${r.version} (${[...(r.commit ? [r.commit.slice(0, 7)] : []), r.installed ? "installed" : "from source"].join(", ")})`;
/** The folder with the versions beside each other, of which this is one. */
export const versionsAt = (program: string = PROGRAM): string => dirname(resolve(program));
/** KILN for a text that a person copies into the settings of another program: by the link to the version in use, so that the text holds after an update too. From source there is only the one. */
export function steadyMain(program: string = PROGRAM): string { const main = "kiln/packages/cli/src/main.ts", current = join(versionsAt(program), "current"); return existsSync(join(program, LIST)) && existsSync(join(current, LIST)) ? join(current, main) : join(program, main); }
/** Below 0: `a` is older. A version for trying comes before the one that it tries. */
export function compare(a: string, b: string): number {
  const of = (v: string): number[] => { const m = VERSION.exec(v); if (!m) throw new Error(`"${v}" is no version of KILN`); return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? Infinity : Number(m[4])]; }, x = of(a), y = of(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1; return 0;
}
