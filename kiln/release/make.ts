// r32 T006 (FR-026 to FR-029, research R2, R3): makes the package of a release from one commit. What lies beside the commit is never in it, and made again it is the same.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { VERSION, type ReleaseList } from "#record/release.ts";
import { digestOfRole } from "#server/setup/roles.ts";
import { FORM } from "#record/form.ts";
import { bundle, NAME as DOCS, wrongBundle } from "./bundle.ts";
import { partStays, sorted, wrongIn } from "./look.ts";
import { tgz, type Packed } from "./tar.ts";

export class NotMade extends Error { override name = "NotMade"; }
export interface Part { name: string; version: string; licence: string }
export interface Listed extends ReleaseList { files: Record<string, string>; parts: Part[]; checks: { name: string; said: string }[]; madeWith: string }
/** Beside the package, on GitHub. */
export interface Published extends Omit<Listed, "files"> { package: OneFile; demo: OneFile | null; /** The documentation for AI assistants (r70). */ docs: OneFile | null; news: string[]; wrong: string[]; withdrawn: Record<string, string>; agents: Record<string, string> }
export interface OneFile { name: string; bytes: number; sha256: string }
export interface How {
  repo: string; version: string; out: string; checks?: Listed["checks"]; news?: string[]; wrong?: string[]; withdrawn?: Record<string, string>; demo?: string | null;
  /** Fetches the parts of others into this folder, exactly as its lock file names them. */ parts?: (kiln: string) => void;
}
export interface Made { file: string; list: Published; folder: string }

export const sha256 = (d: Buffer | string): string => createHash("sha256").update(d).digest("hex");
const git = (repo: string, ...a: string[]): string => execFileSync("git", ["-c", "core.quotePath=false", ...a], { cwd: repo, encoding: "utf8", maxBuffer: 256 << 20 });
/** From npm, by the lock file: it names each part with its checksum, and npm compares it. No script of a part is run. */
const fromNpm = (kiln: string): void => { execFileSync("npm", ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: kiln, stdio: ["ignore", "ignore", "inherit"] }); };
const filesUnder = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/")).sort();

/** The parts of others: name, version, licence. One without a licence stops the package. */
export function partsOf(lock: { packages?: Record<string, { version?: string; license?: string; dev?: boolean }> }): Part[] {
  const all = Object.entries(lock.packages ?? {}).filter(([k, v]) => k !== "" && v.dev !== true).map(([k, v]) => ({ name: k.slice(k.lastIndexOf("node_modules/") + 13), version: v.version ?? "", licence: v.license ?? "" })), none = all.filter((p) => p.version === "" || p.licence === "");
  if (none.length > 0) throw new NotMade(`there is no licence or version for ${none.map((p) => p.name).join(", ")}`);
  return all.sort((a, b) => (`${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1));
}
const partsText = (parts: readonly Part[]): string => `# The parts of others in KILN\n\nEach one lies in kiln/node_modules, with its own licence.\n\n| Part | Version | Licence |\n|---|---|---|\n${parts.map((p) => `| ${p.name} | ${p.version} | ${p.licence} |`).join("\n")}\n`;

/** `^22.19.0 || >=24.1.0`: the oldest one. The installer and the update read this form only. Which lines between are left out, the installer says itself. */
export function oldestOf(engines: string): string { const all = [...engines.matchAll(/(?:\^|>=)\s*(\d+\.\d+\.\d+)/g)].map((x) => x[1]!); if (all.length === 0) throw new NotMade(`nobody can read from "${engines}" which Node is needed`); return all.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0]!; }
/** The commit that a package is made from, or why none can be made. */
export function commitFor(repo: string, version: string): { commit: string; at: number } {
  if (!VERSION.test(version)) throw new NotMade(`"${version}" is no number of a release, such as 0.1.1 or 0.2.0-rc.1`);
  const beside = git(repo, "status", "--porcelain").split("\n").filter(Boolean); if (beside.length > 0) throw new NotMade(`there are changes that are in no commit: ${beside.slice(0, 5).map((l) => l.slice(3)).join(", ")}${beside.length > 5 ? ` and ${beside.length - 5} more` : ""}`);
  const own = (JSON.parse(git(repo, "show", "HEAD:kiln/package.json")) as { version?: string }).version; if (own !== version) throw new NotMade(`kiln/package.json says ${own}, and you asked for ${version}`);
  return { commit: git(repo, "rev-parse", "HEAD").trim(), at: Number(git(repo, "show", "-s", "--format=%ct", "HEAD").trim()) };
}
/** Everything that the package holds, under its paths. */
export function gather(h: Pick<How, "repo" | "version" | "parts" | "checks">, from: { commit: string; at: number }): { files: Packed[]; list: Listed } {
  const { take, unknown } = sorted(git(h.repo, "ls-tree", "-r", "--name-only", "HEAD").split("\n").filter(Boolean)), room = mkdtempSync(join(tmpdir(), "kiln-make-"));
  try {
    if (unknown.length > 0) throw new NotMade(`nobody has said whether these belong into the package: ${unknown.join(", ")}. Say it in kiln/release/look.ts`);
    if (!take.includes("LICENSE") || !take.includes("NOTICE")) throw new NotMade("the licence of KILN is missing");
    const copy = join(room, "copy"); mkdirSync(copy); execFileSync("tar", ["-xf", "-", "-C", copy], { input: execFileSync("git", ["archive", "--format=tar", "HEAD", ...take, "kiln/package-lock.json"], { cwd: h.repo, maxBuffer: 512 << 20 }) }); // from the commit, and not from the folder
    const email = git(h.repo, "log", "-1", "--format=%ae").trim(), own = [homedir(), hostname(), ...(email.includes("@") ? [email] : [])], wrong = take.flatMap((f) => wrongIn(f, readFileSync(join(copy, f), "utf8"), own));
    if (wrong.length > 0) throw new NotMade(`this may not go out:\n${wrong.slice(0, 30).map((w) => `  ${w.file}:${w.line}: ${w.what}`).join("\n")}`);
    const kiln = join(copy, "kiln"), lock = JSON.parse(readFileSync(join(kiln, "package-lock.json"), "utf8")) as Parameters<typeof partsOf>[0], parts = partsOf(lock); (h.parts ?? fromNpm)(kiln);
    const theirs = existsSync(join(kiln, "node_modules")) ? filesUnder(join(kiln, "node_modules")).filter(partStays) : [], native = theirs.filter((f) => /\.(node|dylib|exe|dll)$/.test(f)); if (native.length > 0) throw new NotMade(`a part of others brings a program for one kind of machine: ${native.join(", ")}`);
    const files: Packed[] = [...take.map((path) => ({ path, data: readFileSync(join(copy, path)) })), ...theirs.map((f) => ({ path: `kiln/node_modules/${f}`, data: readFileSync(join(kiln, "node_modules", f)) })), { path: "PARTS.md", data: Buffer.from(partsText(parts)) }].sort((a, b) => (a.path < b.path ? -1 : 1));
    const node = (JSON.parse(readFileSync(join(kiln, "package.json"), "utf8")) as { engines: { node: string } }).engines.node, oldest = oldestOf(node);
    const list: Listed = { schema: 1, version: h.version, commit: from.commit, at: new Date(from.at * 1000).toISOString(), form: FORM, needs: { node: `>=${oldest}`, system: "darwin", chip: "arm64" }, madeWith: process.version, parts, checks: h.checks ?? [], files: Object.fromEntries(files.map((f) => [f.path, sha256(f.data)])) };
    return { files: [...files, { path: "release.json", data: Buffer.from(`${JSON.stringify(list, null, 1)}\n`) }], list };
  } finally { rmSync(room, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
}
/** The texts of the roles, told apart without their words, so that an update can say which are newer before anything is fetched. */
export const agentsIn = (texts: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(texts).map(([role, text]) => [role, digestOfRole(text)]));
const readFor = (repo: string): Record<string, string> => Object.fromEntries(git(repo, "ls-tree", "-r", "--name-only", "HEAD", "kiln.config/agents").split("\n").filter((f) => f.endsWith(".md")).map((f) => [f.slice(f.lastIndexOf("/") + 1, -3), git(repo, "show", `HEAD:${f}`)]));
/** The documentation of this commit for AI assistants, or null where there is none. */
function docsOf(h: Pick<How, "repo" | "version">, at: number): Buffer | null {
  if (git(h.repo, "ls-tree", "--name-only", "HEAD", "docs/site/").trim() === "") return null; const room = mkdtempSync(join(tmpdir(), "kiln-docs-"));
  try {
    execFileSync("tar", ["-xf", "-", "-C", room], { input: execFileSync("git", ["archive", "--format=tar", "HEAD", "docs/site"], { cwd: h.repo, maxBuffer: 512 << 20 }) }); const files = bundle(join(room, "docs/site"), h.version);
    const wrong = [...wrongBundle(files), ...files.filter((f) => f.path.endsWith(".md")).flatMap((f) => wrongIn(f.path, f.data.toString(), [homedir(), hostname()]).map((w) => `${w.file}:${w.line}: ${w.what}`))]; if (wrong.length > 0) throw new NotMade(`the bundle of the documentation is not right:\n${wrong.slice(0, 30).map((w) => `  ${w}`).join("\n")}`);
    return tgz(files, at);
  } finally { rmSync(room, { recursive: true, force: true }); }
}
/** Makes it twice, compares, and writes what belongs on GitHub into a folder of its own. */
export function make(h: How): Made {
  const from = commitFor(h.repo, h.version), pack = (): { data: Buffer; list: Listed } => { const g = gather(h, from); return { data: tgz(g.files.map((f) => ({ ...f, path: `kiln-${h.version}/${f.path}` })), from.at), list: g.list }; };
  const one = pack(), two = pack(), sum = sha256(one.data); if (sum !== sha256(two.data)) throw new NotMade("made a second time, the package is another one"); const docs = docsOf(h, from.at);
  const folder = join(h.out, h.version); if (existsSync(folder)) throw new NotMade(`${folder} is there already. Look at it, and remove it if it may go`); mkdirSync(folder, { recursive: true });
  const name = `kiln-${h.version}.tgz`, file = join(folder, name); writeFileSync(file, one.data);
  let demo: OneFile | null = null; if (h.demo) { const d = readFileSync(h.demo); demo = { name: `kiln-demo-${h.version}.tgz`, bytes: d.length, sha256: sha256(d) }; writeFileSync(join(folder, demo.name), d); }
  if (docs) writeFileSync(join(folder, DOCS), docs);
  const { files: _files, ...rest } = one.list, list: Published = { ...rest, package: { name, bytes: one.data.length, sha256: sum }, demo, docs: docs && { name: DOCS, bytes: docs.length, sha256: sha256(docs) }, agents: agentsIn(readFor(h.repo)), news: h.news ?? [], wrong: h.wrong ?? [], withdrawn: h.withdrawn ?? {} };
  writeFileSync(join(folder, "release.json"), `${JSON.stringify(list, null, 1)}\n`);
  const script = join(import.meta.dirname, "install.sh"); if (existsSync(script)) writeFileSync(join(folder, "install.sh"), stamped(readFileSync(script, "utf8"), list), { mode: 0o755 });
  return { file, list, folder };
}
/** The installer of one release knows its version and its checksum, so that it needs no other file to compare with. */
export function stamped(script: string, l: Pick<Published, "version" | "package" | "needs">): string {
  const values = { version: l.version, sum: l.package.sha256, size: `"${Math.max(1, Math.round(l.package.bytes / 1e6))} MB"`, needs: l.needs.node.replace(/^>=\s*/, "") }; if (!/^\d+(\.\d+)*$/.test(values.needs)) throw new NotMade(`the installer cannot read which Node is needed: ${l.needs.node}`);
  return Object.entries(values).reduce((s, [k, v]) => s.replace(new RegExp(`^${k}=.*$`, "m"), () => `${k}=${v}`), script);
}
