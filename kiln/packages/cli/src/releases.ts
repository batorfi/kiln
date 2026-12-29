// r32 T010 (FR-020, FR-022, research R10): the releases of KILN on GitHub: which is the newest, what it needs, and its package. The only file that asks for them, and only when a person has asked, or has switched on the weekly look.
// The question holds the file that is wanted and nothing else: no name, no version of this KILN, no word of the workshop. What comes back is somebody else's text until it is checked.
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { once } from "node:events";
import { plain } from "./team-words.ts";
import { VERSION } from "#record/release.ts";

export class NoRelease extends Error { override name = "NoRelease"; readonly why: "silent" | "none" | "wrong"; constructor(why: "silent" | "none" | "wrong", says: string) { super(says); this.why = why; } }
export interface OneFile { name: string; bytes: number; sha256: string }
/** What a release says of itself, checked and with nothing in it that a terminal would obey. */
export interface Offered { version: string; commit: string; at: string; form: number; node: string; system: string; chip: string; package: OneFile; demo: OneFile | null; news: string[]; wrong: string[]; withdrawn: Record<string, string>; /** The texts of the roles as this version has them: only what tells them apart. */ agents: Record<string, string> }
const HOST = "github.com", PROJECT = "batorfi/kiln", PASSED_ON = /(^|\.)githubusercontent\.com$/, MOST = 200 * 1024 * 1024, MOST_LIST = 2 * 1024 * 1024;
export const RELEASES = `${HOST}/${PROJECT}/releases`;
/** A test plays the releases on this machine. No other address can be set, so nobody is led elsewhere by a variable. */
function base(env: NodeJS.ProcessEnv): string { const said = env.KILN_RELEASES; return said !== undefined && /^http:\/\/127\.0\.0\.1:\d+\/[\w/.-]*$/.test(said) ? said.replace(/\/$/, "") : `https://${HOST}/${PROJECT}/releases`; }
const silent = (): NoRelease => new NoRelease("silent", "GitHub could not be reached");

/** Asks for one file and follows by hand: from GitHub only to where GitHub keeps its files. */
async function ask(address: string, signal: AbortSignal): Promise<Response> {
  const start = new URL(address), played = start.hostname === "127.0.0.1"; let at = start;
  for (let i = 0; i < 6; i++) {
    if (played ? at.origin !== start.origin : at.protocol !== "https:" || at.port !== "" || (at.hostname !== HOST && !PASSED_ON.test(at.hostname))) throw new NoRelease("wrong", "GitHub sent the question on to another place, which was not followed");
    let r: Response; try { r = await fetch(at, { redirect: "manual", signal, credentials: "omit", referrerPolicy: "no-referrer", headers: { "user-agent": "KILN", accept: "application/octet-stream" } }); } catch { throw silent(); }
    if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); const to = r.headers.get("location"); if (to === null) throw silent(); try { at = new URL(to, at); } catch { throw silent(); } continue; }
    if (r.status === 404) { await r.body?.cancel(); throw new NoRelease("none", "there is no such release"); } if (r.status !== 200 || r.body === null) { await r.body?.cancel(); throw silent(); } return r;
  }
  throw silent();
}
const line = (x: unknown): string => plain(String(x)).replace(/\s+/g, " ").trim().slice(0, 300), lines = (x: unknown): string[] => (Array.isArray(x) ? x.filter((l) => typeof l === "string").slice(0, 30).map(line).filter((l) => l !== "") : []);
export function offeredIn(text: string): Offered {
  const wrong = (): never => { throw new NoRelease("wrong", "what GitHub gave is no list of a release"); }; let x: any; try { x = JSON.parse(text); } catch { return wrong(); }
  const file = (f: any, name: RegExp): OneFile => (typeof f?.name === "string" && name.test(f.name) && Number.isInteger(f.bytes) && f.bytes > 0 && f.bytes <= MOST && /^[0-9a-f]{64}$/.test(f.sha256) ? { name: f.name, bytes: f.bytes, sha256: f.sha256 } : wrong());
  if (x?.schema !== 1 || typeof x.version !== "string" || !VERSION.test(x.version) || !/^[0-9a-f]{40,64}$/.test(x.commit) || !Number.isInteger(x.form) || x.form < 1 || typeof x.at !== "string" || Number.isNaN(Date.parse(x.at)) || !/^>=\s*\d+(\.\d+){0,2}$/.test(x.needs?.node)) return wrong();
  const own = x.version.replaceAll(".", "\\."), withdrawn = Object.fromEntries(Object.entries(typeof x.withdrawn === "object" && x.withdrawn !== null ? x.withdrawn : {}).filter(([v, why]) => VERSION.test(v) && typeof why === "string").slice(0, 100).map(([v, why]) => [v, line(why)]));
  return { version: x.version, commit: x.commit, at: x.at, form: x.form, node: x.needs.node.replace(/^>=\s*/, ""), system: line(x.needs.system), chip: line(x.needs.chip), package: file(x.package, new RegExp(`^kiln-${own}\\.tgz$`)), demo: x.demo ? file(x.demo, new RegExp(`^kiln-demo-${own}\\.tgz$`)) : null, news: lines(x.news), wrong: lines(x.wrong), withdrawn, agents: Object.fromEntries(Object.entries(typeof x.agents === "object" && x.agents !== null ? x.agents : {}).filter((e): e is [string, string] => /^[a-z][a-z-]{0,60}$/.test(e[0]) && typeof e[1] === "string" && /^[0-9a-f]{64}$/.test(e[1])).slice(0, 200)) };
}
/** The newest release, or the one with this number. */
export async function offered(version: string | null, o: { env?: NodeJS.ProcessEnv; waitMs?: number } = {}): Promise<Offered> {
  if (version !== null && !VERSION.test(version)) throw new NoRelease("none", `"${line(version)}" is no version of KILN`);
  const r = await ask(`${base(o.env ?? process.env)}/${version === null ? "latest/download" : `download/v${version}`}/release.json`, AbortSignal.timeout(o.waitMs ?? 10_000)), parts: Uint8Array[] = []; let n = 0;
  try { for await (const d of r.body!) { n += d.length; if (n > MOST_LIST) throw new NoRelease("wrong", "what GitHub gave is no list of a release"); parts.push(d); } } catch (e) { throw e instanceof NoRelease ? e : silent(); }
  const x = offeredIn(Buffer.concat(parts).toString("utf8")); if (version !== null && x.version !== version) throw new NoRelease("wrong", "what GitHub gave is no list of this release"); return x;
}
/** Fetches one file of a release. What is not what the list says is removed at once. `quietMs`: so long nothing may come. */
export async function fetchTo(of: Offered, file: OneFile, to: string, o: { env?: NodeJS.ProcessEnv; quietMs?: number; far?: (bytes: number) => void } = {}): Promise<void> {
  const stop = new AbortController(), quiet = o.quietMs ?? 30_000; let clock = setTimeout(() => stop.abort(), quiet), n = 0; const sum = createHash("sha256");
  try {
    const r = await ask(`${base(o.env ?? process.env)}/download/v${of.version}/${file.name}`, stop.signal), out = createWriteStream(to, { flags: "wx", mode: 0o600 }), broken = new Promise<never>((_, no) => out.once("error", no)); broken.catch(() => {});
    try {
      for await (const d of r.body!) { clearTimeout(clock); clock = setTimeout(() => stop.abort(), quiet); n += d.length; if (n > file.bytes) throw new NoRelease("wrong", NOT_IT); sum.update(d); if (!out.write(d)) await Promise.race([once(out, "drain"), broken]); o.far?.(n); }
      out.end(); await Promise.race([once(out, "finish"), broken]);
    } catch (e) { out.destroy(); throw e instanceof NoRelease || (e as NodeJS.ErrnoException).code === "ENOSPC" ? e : silent(); }
    if (n !== file.bytes || sum.digest("hex") !== file.sha256) throw new NoRelease("wrong", NOT_IT);
  } catch (e) { await rm(to, { force: true }); throw e; } finally { clearTimeout(clock); }
}
export const NOT_IT = "The file is not the one that was published";
