// r32 T029 (FR-030): the package itself is tried, and not the folder that it was made from: installed on an empty account with the line of the release, set up, a feature with played models to Merge, updated, taken back, removed. What came of it stands beside the package, and without it nothing is published.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { NotMade, sha256, stamped, type Listed, type Published } from "./make.ts";
import { FOLDER, unpackedFiles, wrongBundle } from "./bundle.ts";
import { tgz } from "./tar.ts";
import { room, setUp, walk, type Said } from "./walk.ts";

export const TRIED = "tried.json";
export interface Tried { version: string; at: string; /** Of every file that is published. */ files: Record<string, string>; steps: string[] }
export const filesOf = (folder: string): string[] => readdirSync(folder).filter((f) => f !== TRIED && f !== "release.json" && !f.startsWith(".")).sort();
/** What GitHub does with the address of a release, on this machine. */
async function shop(dirs: Record<string, string>, latest: () => string): Promise<{ base: string; close(): Promise<void> }> {
  const s = createServer((q, r) => { const m = /^\/releases\/(?:latest\/download|download\/v([\w.-]+))\/([\w.-]+)$/.exec(q.url ?? ""), at = m && join(dirs[m[1] ?? latest()] ?? "/nowhere", m[2]!); if (!at || !existsSync(at)) { r.writeHead(404).end(); return; } r.writeHead(200).end(readFileSync(at)); });
  await new Promise<void>((y) => s.listen(0, "127.0.0.1", y)); return { base: `http://127.0.0.1:${(s.address() as AddressInfo).port}/releases`, close: () => new Promise((y) => { s.closeAllConnections(); s.close(() => y()); }) };
}
/** The same program under the next number, for the trial of the update alone. */
function nextOf(folder: string, list: Published, into: string): string {
  const next = list.version.replace(/^(\d+)\.(\d+)\.(\d+).*$/, (_, a, b, c) => `${a}.${b}.${Number(c) + 1}`), out = join(into, "next", next), raw = join(into, "raw"); mkdirSync(out, { recursive: true }); mkdirSync(raw);
  execFileSync("tar", ["-xzf", join(folder, list.package.name), "-C", raw]); const top = join(raw, `kiln-${list.version}`), own = JSON.parse(readFileSync(join(top, "release.json"), "utf8")) as Listed; own.version = next;
  const data = tgz([...Object.keys(own.files).map((path) => ({ path, data: readFileSync(join(top, path)) })), { path: "release.json", data: Buffer.from(JSON.stringify(own)) }].map((f) => ({ ...f, path: `kiln-${next}/${f.path}` })), 1_798_000_000), name = `kiln-${next}.tgz`;
  writeFileSync(join(out, name), data); const l: Published = { ...list, version: next, demo: null, docs: null, news: ["Only for the trial"], package: { name, bytes: data.length, sha256: sha256(data) } }; writeFileSync(join(out, "release.json"), JSON.stringify(l)); return out;
}
const stateOf = (dir: string): string => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).filter((p) => !/sqlite-(shm|wal)$|\/kiln\.json$|events\.jsonl$/.test(p)).sort().map((p) => `${p} ${sha256(readFileSync(p))}`).join("\n");
export interface TryHow { folder: string; /** The texts of the roles, for the played models. */ agents: string; said?: (line: string) => void }
export async function tryIt(h: TryHow): Promise<Tried> {
  const list = JSON.parse(readFileSync(join(h.folder, "release.json"), "utf8")) as Published, v = list.version, dir = mkdtempSync(join(realpathSync(tmpdir()), "kiln-try-")), steps: string[] = [], good = (s: string): void => { steps.push(s); h.said?.(s); };
  const files = Object.fromEntries(filesOf(h.folder).map((f) => [f, sha256(readFileSync(join(h.folder, f)))])); if (files[list.package.name] !== list.package.sha256) throw new NotMade(`${list.package.name} is not the file that release.json names`);
  if (list.docs) { const to = join(dir, "docs"); mkdirSync(to); execFileSync("tar", ["-xzf", join(h.folder, list.docs.name), "-C", to]); const wrong = wrongBundle(unpackedFiles(join(to, FOLDER))); if (files[list.docs.name] !== list.docs.sha256 || wrong.length > 0) throw new NotMade(`the documentation is not as it was made. ${wrong.slice(0, 5).join(", ")}`); good("the documentation for assistants unpacked"); }
  const next = nextOf(h.folder, list, dir), newer = next.slice(next.lastIndexOf("/") + 1); let latest = v; const web = await shop({ [v]: h.folder, [newer]: next }, () => latest), command = join(dir, "room/home/.local/bin/kiln"), r = await room(join(dir, "room"), [command], h.agents, { env: { KILN_RELEASES: web.base, KILN_CREDIT_AT: "http://127.0.0.1:9" } }), home = join(r.home, "kiln");
  const ok = (x: Said, want: RegExp, what: string): void => { if (x.code !== 0 || !want.test(x.out + x.err)) throw new NotMade(`${what}, it ended with ${x.code}:\n${(x.out + x.err).trim().slice(0, 3000)}`); };
  const line = (): Promise<Said> => new Promise((yes) => { const c = spawn("/bin/sh", ["-s"], { env: r.env, cwd: r.home, stdio: ["pipe", "pipe", "pipe"] }); let out = "", err = ""; c.stdout.on("data", (d) => { out += d; }); c.stderr.on("data", (d) => { err += d; }); c.once("close", (code) => yes({ code, out, err })); c.stdin.on("error", () => {}); c.stdin.end(readFileSync(join(h.folder, "install.sh"))); });
  try {
    ok(await line(), /is installed/, "installing"); ok(await r.kiln("--version"), new RegExp(`^kiln ${v.replaceAll(".", "\\.")} \\(${list.commit.slice(0, 7)}, installed\\)`), "asked for its version"); if (existsSync(home)) throw new NotMade("installing wrote into the folder of the person"); good("installed on an empty account");
    await setUp(r); good("set up"); const end = async (o: Awaited<ReturnType<typeof r.owner>>): Promise<void> => { const gone = new Promise((y) => o.once("exit", y)); o.kill("SIGTERM"); await gone; }, first = await r.owner(); await walk(r); good("a feature to Merge"); await end(first);
    latest = newer; ok(await r.kiln("update", "--yes"), new RegExp(newer.replaceAll(".", "\\.")), "updating"); ok(await r.kiln("--version"), new RegExp(`^kiln ${newer.replaceAll(".", "\\.")} `), "after the update"); const again = await r.owner(); ok(await r.kiln("needs"), /./, "the factory under the newer version"); await end(again); good("updated, and the factory runs");
    ok(await r.kiln("update", "--back", "--yes"), /./, "going back"); ok(await r.kiln("--version"), new RegExp(`^kiln ${v.replaceAll(".", "\\.")} `), "after going back"); good("taken back"); const mine = stateOf(home);
    ok(await r.kiln("uninstall", "--yes"), /KILN is removed/, "removing"); if (existsSync(command) || existsSync(join(r.home, ".local/share/kiln"))) throw new NotMade("something of the program is left"); if (stateOf(home) !== mine) throw new NotMade("what belongs to the person is not as it was"); good("removed, and the workshop is as it was");
  } finally { await r.close(); await web.close(); execFileSync("chmod", ["-R", "u+w", dir]); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  const t: Tried = { version: v, at: new Date().toISOString(), files, steps }; list.checks = [...list.checks.filter((c) => c.name !== "The package itself"), { name: "The package itself", said: steps.join(", ") }]; writeFileSync(join(h.folder, "release.json"), `${JSON.stringify(list, null, 1)}\n`); t.files["release.json"] = sha256(readFileSync(join(h.folder, "release.json"))); writeFileSync(join(h.folder, TRIED), `${JSON.stringify(t, null, 1)}\n`); return t;
}
export const agentsHere = (): string => join(dirname(import.meta.dirname), "../kiln.config/agents");
