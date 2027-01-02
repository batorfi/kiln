// KILN as it is after an installation, made from this working folder and not from a commit: the files that the package takes, a list, and no right to write. Copies share their content on the disk, so it is made in a second or two.
import { execFileSync } from "node:child_process";
import { chmodSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { copyFile, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { FORM } from "#record/form.ts";
import { partStays, sorted } from "../../look.ts";
import { agentsIn, sha256, stamped, type Published } from "../../make.ts";
import { tgz } from "../../tar.ts";

export const REPO = join(import.meta.dirname, "../../../..");
/** The files of the program under `to`, with the version that is asked for. */
export async function programAt(to: string, version = "1.0.0", o: { form?: number; writable?: true } = {}): Promise<string> {
  const jobs: [string, string][] = [], put = (from: string, rel: string): void => { jobs.push([from, join(to, rel)]); };
  const known = execFileSync("git", ["-c", "core.quotePath=false", "ls-files", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter((f) => f !== "" && existsSync(join(REPO, f)));
  for (const f of sorted(known).take) put(join(REPO, f), f);
  const parts = join(REPO, "kiln/node_modules"); for (const e of readdirSync(parts, { recursive: true, withFileTypes: true })) { const rel = join(e.parentPath, e.name).slice(parts.length + 1); if (e.isFile() && partStays(rel)) put(join(parts, rel), `kiln/node_modules/${rel}`); }
  for (const d of new Set(jobs.map(([, at]) => dirname(at)))) mkdirSync(d, { recursive: true });
  await Promise.all(Array.from({ length: 24 }, async () => { for (let j = jobs.pop(); j; j = jobs.pop()) await copyFile(j[0], j[1], constants.COPYFILE_FICLONE); }));
  writeFileSync(join(to, "release.json"), JSON.stringify({ schema: 1, version, commit: "c".repeat(40), at: "2026-12-29T00:00:00.000Z", form: o.form ?? FORM, needs: { node: ">=22.19.0", system: process.platform, chip: process.arch }, files: {}, parts: [], checks: [] }));
  if (!o.writable) shut(to); return to;
}
const folders = (at: string): string[] => [at, ...readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(e.parentPath, e.name))];
const shut = (at: string): void => { execFileSync("chmod", ["-R", "a-w", at]); };
export const removed = (at: string): void => { if (!existsSync(at)) return; for (const d of folders(at)) chmodSync(d, 0o755); rmSync(at, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); };
/** One line for each file with what is in it: two of them are the same when nothing in the program has changed. */
export async function stateOf(at: string): Promise<string[]> {
  const all = readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()), out: string[] = []; // many at a time and without holding up this process: a played GitHub may run in it
  await Promise.all(Array.from({ length: 24 }, async () => { for (let e = all.pop(); e; e = all.pop()) { const p = join(e.parentPath, e.name), link = e.isSymbolicLink(); out.push(`${p.slice(at.length)} ${link ? `-> ${readlinkSync(p)}` : sha256(await readFile(p))}`); } })); return out.sort();
}

/** A release as it lies on GitHub, from this working folder: the package, its list and its installer. `change` works on the files before they are packed. */
export async function releaseAt(shop: string, version: string, o: { form?: number; news?: string[]; withdrawn?: Record<string, string>; change?: (program: string) => void } = {}): Promise<{ folder: string; file: string; list: Published }> {
  const program = join(shop, `.${version}`), folder = join(shop, version), name = `kiln-${version}.tgz`; await programAt(program, version, { writable: true, ...(o.form === undefined ? {} : { form: o.form }) }); o.change?.(program);
  const own = JSON.parse(readFileSync(join(program, "release.json"), "utf8")), paths = readdirSync(program, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(program.length + 1)).filter((p) => p !== "release.json").sort(), files = paths.map((path) => ({ path, data: readFileSync(join(program, path)) }));
  own.files = Object.fromEntries(files.map((f) => [f.path, sha256(f.data)])); const data = tgz([...files, { path: "release.json", data: Buffer.from(JSON.stringify(own)) }].map((f) => ({ ...f, path: `kiln-${version}/${f.path}` })), 1_798_000_000);
  removed(program); mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, name), data); const { files: _, ...rest } = own, list = { ...rest, package: { name, bytes: data.length, sha256: sha256(data) }, demo: null, docs: null, news: o.news ?? [], wrong: [], withdrawn: o.withdrawn ?? {}, agents: agentsIn(Object.fromEntries(files.filter((f) => /^kiln\.config\/agents\/.*\.md$/.test(f.path)).map((f) => [f.path.slice(19, -3), f.data.toString("utf8")]))) } as Published;
  writeFileSync(join(folder, "release.json"), JSON.stringify(list)); writeFileSync(join(folder, "install.sh"), stamped(readFileSync(join(REPO, "kiln/release/install.sh"), "utf8"), list)); return { folder, file: join(folder, name), list };
}
