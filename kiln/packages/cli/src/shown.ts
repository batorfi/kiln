// r68 T015, T017 (FR-017, FR-018, research R5, R6): what Claude Code may see. Its model does not run on this machine, so a factory's rules for models elsewhere count, and a person allows it for each factory, as for other agents since r44.
// Two nets. The first stands where KILN lists pages, factories and spaces (`viewer.ts`, `hidePages`). This is the second: the whole output waits until the command ends, and what stands in something restricted is taken out, however it got there. Neither is enough alone: a title is no sentence, and a sentence can come from a place that nobody thought of.
import { existsSync, readFileSync, realpathSync, writeSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import type { GateDocumentDocData } from "#durable/walk/document-check.ts";
import { hidePages, listPages, type Entry, type Scope } from "#knowledge/find.ts";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import type { AllowedClient } from "#server/factory-registry.ts";
import { hasRecord } from "#server/records.ts";
import type { FeedItem } from "#server/feed-store.ts";
import { textOf } from "./feed-document.ts";
import { termsFor, type Terms } from "./agent-rules.ts";
import { atClients, recordClient, stillThere } from "./agent-service.ts";
import { thingsOf, thingWords, whereIs, type Thing } from "./agent-things.ts";
import { excluder } from "./bench-port.ts";
import type { Meant } from "./command-list.ts";
import { NotShown, showTo, type Viewer } from "./viewer.ts";

/** It is not allowed, with the sentence for Claude. */
export class NotAllowed extends Error {}
/** These tell of KILN, of this machine or of the permissions themselves. They need none. */
const FREE = new Set(["confirm", "doctor", "check", "check config", "check model", "flow list", "mcp", "agent list", "agent show", "agent fits", "agent may-open", "agent allow", "agent change", "agent end", "agent leave", "editor text", "init", "workshop list", "workshop start", "owner", "uninstall", "update", "demo"]);
export const isFree = (m: Meant): boolean => FREE.has(m.name ?? "");
const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-"), WHERE = "The person can allow it in KILN under Models & policy, Other agents";

/** Which rules hold for a thing, for an agent whose model runs elsewhere. */
async function termsOf(x: Thing, d: { hostDir: string; configDir: string }): Promise<{ terms: Terms; bases: { path: string }[] }> {
  const at = await whereIs(x, d.hostDir, d.configDir), left = [x.space?.exclude ?? [], at.repo ? await excluder(at.repo).catch(() => null) : null] as const;
  return { bases: at.bases, terms: termsFor({ where: "elsewhere", name: x.name, kind: x.kind, configDir: at.configDir, own: at.own, excluded: (p) => left[0].some((e) => p === e || p.startsWith(`${e.replace(/\/$/, "")}/`)) || left[1]?.(p) === true }) };
}
export interface Allowed { may: Thing[]; client: AllowedClient; terms: Map<string, Terms> }
/** What it may ask about. `t`: what this command is about; null: the workshop as a whole, for which one permission is enough. */
export async function allowedFor(client: string, m: Meant, t: Thing | null, all: Thing[], d: { hostDir: string; configDir: string }): Promise<Allowed> {
  const c = existsSync(join(d.hostDir, "workshop.sqlite")) ? atClients(d.hostDir, (s) => s.client(client)) : null, may = c && c.endedAt === null ? stillThere(c, all) : [];
  if (!c || may.length === 0 || (t && !may.includes(t))) {
    if (existsSync(join(d.hostDir, "workshop.sqlite"))) { const k = atClients(d.hostDir, (s) => s.knock(client, Date.now())); if (k.note) await recordClient(d.hostDir, `script:${slug(client)}`, { type: "client.refused", data: { name: client, tool: "kiln", command: m.name!, why: t && may.length > 0 ? "not this one" : "not allowed", ...(t ? { about: t.key } : {}), ...(k.more > 0 ? { more: k.more } : {}) } }); }
    throw new NotAllowed(`${client} may not ask about ${t ? thingWords(t) : "this workshop"}. ${WHERE}`);
  }
  const terms = new Map<string, Terms>();
  for (const x of may) terms.set(x.key, (await termsOf(x, d)).terms);
  const own = t ? terms.get(t.key)! : null; if (own && (own.nothing !== null || !own.texts)) throw new NotAllowed(`${t!.name} works only on this machine, or its rules let no text leave it. The model of ${client} does not run here, so KILN tells it nothing about ${t!.name}`);
  return { may: may.filter((x) => { const y = terms.get(x.key)!; return y.nothing === null && y.texts; }), client: c, terms };
}

const LONG = 24, SHORT = 8, MOST = 2 * 1024 * 1024;
const FRONT = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, LETTER = /[\p{L}\p{N}]/u;
/** Only its letters and digits, small, and where each stood. What is wrapped, indented or marked up otherwise is still the same. */
function bare(text: string): { s: string; at: number[]; starts: number[] } {
  let s = "", within = false; const at: number[] = [], starts: number[] = [];
  for (let i = 0; i < text.length; ) { const ch = String.fromCodePoint(text.codePointAt(i)!); if (LETTER.test(ch)) { if (!within) starts.push(s.length); within = true; const low = ch.toLowerCase(); for (let k = 0; k < low.length; k++) at.push(i); s += low; } else within = false; i += ch.length; }
  return { s, at, starts };
}
const strings = (row: Record<string, unknown>): string[] => { const out: string[] = [], go = (v: unknown): void => { if (typeof v === "string") { if (/^[[{]/.test(v)) try { go(JSON.parse(v)); return; } catch { /* a text that begins so */ } out.push(v); } else if (Array.isArray(v)) v.forEach(go); else if (v && typeof v === "object") Object.values(v).forEach(go); }; Object.values(row).forEach(go); return out; };

export class Curtain {
  private readonly windows = new Set<string>(); private readonly lines = new Set<string>(); private readonly names: RegExp[] = []; private readonly open: string[] = []; private readonly rules: Terms[];
  /** Of a knowledge base, by its path: which pages stay here, by the rules of the factories that use it. */ readonly shut = new Map<string, ((e: Pick<Entry, "path" | "text">) => boolean)[]>();
  /** The pages that it may read. */ readonly pages: Entry[] = [];
  /** How many places were taken out. */ took = 0; secrets = false; cut = false;
  constructor(rules: Terms[]) { this.rules = rules; }
  /** A text that Claude must not get. */
  close(text: string): void {
    const t = text.replace(FRONT, ""), b = bare(t); for (const i of b.starts) if (i + LONG <= b.s.length) this.windows.add(b.s.slice(i, i + LONG)); if (b.s.length >= LONG) this.windows.add(b.s.slice(-LONG));
    for (const l of t.split("\n")) if (!/^\s*#/.test(l)) { const x = bare(l).s; if (x.length >= SHORT) this.lines.add(x); }
  }
  /** A name that tells by itself: more than one word, or the name of a file. A single everyday word is none. */
  name(n: string): void { const t = n.trim(); if (t.length >= 6 && /[\s_-]/.test(t)) this.names.push(new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "giu")); }
  /** What stands in something open is no secret, also where a restricted text says it too. */
  known(text: string): void { this.open.push(text); }
  private openBare: string | null = null;
  private isOpen(x: string): boolean { this.openBare ??= this.open.map((t) => bare(t.replace(FRONT, "")).s).join("\n"); return this.openBare.includes(x); }

  private text(t: string): string {
    const w = withholdSecrets(t); if (w.lines.length > 0) this.secrets = true; const b = bare(w.text), out = new Set<number>(), lineAt: number[] = [0]; for (let i = 0; i < w.text.length; i++) if (w.text[i] === "\n") lineAt.push(i + 1);
    const lineOf = (i: number): number => { let lo = 0, hi = lineAt.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineAt[m]! <= i) lo = m; else hi = m - 1; } return lo; };
    for (const i of b.starts) { const x = b.s.slice(i, i + LONG); if (x.length === LONG && this.windows.has(x) && !this.isOpen(x)) for (let l = lineOf(b.at[i]!); l <= lineOf(b.at[i + LONG - 1]!); l++) out.add(l); }
    return w.text.split("\n").flatMap((l, n, all) => {
      if (out.has(n)) { this.took++; return n > 0 && out.has(n - 1) ? [] : [`${/^\s*/.exec(l)![0]}(left out)`]; }
      const x = bare(l).s; if (this.lines.has(x) && !this.isOpen(x)) { this.took++; return ["(left out)"]; } if (l.trim() !== "" && this.rules.some((r) => !r.name(l))) { this.took++; return ["(left out)"]; }
      let s = l; for (const n2 of this.names) s = s.replace(n2, () => { this.took++; return "(left out)"; });
      s = s.replace(/(?:[\w@.-]+\/)+[\w@.-]*|\b[\w@-]+\.[a-z]{1,5}\b/g, (p) => { if (this.rules.every((r) => r.path(p.replace(/[.]+$/, "")))) return p; this.took++; return "(left out)"; }); return [s];
    }).join("\n");
  }
  private data(v: unknown): unknown { return typeof v === "string" ? this.text(v) : Array.isArray(v) ? v.map((x) => this.data(x)) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.data(x)])) : v; }
  over(said: string): string {
    let t = said; if (Buffer.byteLength(t) > MOST) { t = Buffer.from(t).subarray(0, MOST).toString("utf8").replace(/\uFFFD+$/, ""); this.cut = true; }
    const json = (x: string): string | null => { if (!/^\s*[[{]/.test(x)) return null; try { return JSON.stringify(this.data(JSON.parse(x))); } catch { return null; } }, whole = json(t); if (whole !== null) return `${whole}\n`;
    const each = t.trimEnd().split("\n"), parsed = each.map(json); return parsed.length > 0 && parsed.every((x) => x !== null) ? `${parsed.join("\n")}\n` : this.text(t);
  }
}

export interface Looked { hostDir: string; configDir: string; /** The command may read the knowledge bases that are used where nobody names a factory. */ usual?: boolean }
/** All that is restricted in what this command could show, read now. */
export async function curtainFor(a: Allowed, all: readonly Thing[], d: Looked): Promise<Curtain> {
  const c = new Curtain([...a.may.map((t) => a.terms.get(t.key)!)]), vaults = new Set<string>(), scopes = new Map<string, Scope>(), shut = new Set<string>();
  for (const t of all) {
    const at = await whereIs(t, d.hostDir, d.configDir).catch(() => null);
    for (const b of at?.bases ?? []) {
      if (a.may.includes(t)) c.shut.set(b.path, [...(c.shut.get(b.path) ?? []), ((no, rules) => (e: Pick<Entry, "path" | "text">) => no(e) || !rules.path(e.path))(await a.terms.get(t.key)!.closed(b.path), a.terms.get(t.key)!)]);
      if (vaults.has(b.path)) continue; vaults.add(b.path); scopes.set(b.path, b.scope); const r = await restrictedIn(b.path); for (const p of r.paths) { c.close(await readFile(join(b.path, p), "utf8").catch(() => "")); shut.add(p.replace(/^pages\//, "").replace(/\.md$/i, "")); } for (const n of r.names) c.name(n);
    }
    if (t.kind === "factory" && hasRecord(t.store)) await withReader(t.store, async (r) => { // a feature whose documents are marked, with all of them
      const docs = (await r.docs<GateDocumentDocData>("kiln.gate-document")).map((x) => x.value), closed = new Set(docs.filter((x) => x.files?.some((f) => isMarkedRestricted(f.text))).map((x) => x.feature));
      for (const x of docs) if (closed.has(x.feature)) for (const f of x.files ?? []) { c.close(f.text); const h = /^#\s+(?:[^:\n]{1,30}:\s*)?(.+)$/m.exec(f.text)?.[1]; if (h) c.name(h); }
    }).catch(() => { throw new NotAllowed(`the record of ${t.name} cannot be read, so KILN cannot tell what of it is restricted`); });
  }
  for (const [path, rules] of c.shut) for (const e of await listPages([{ scope: scopes.get(path)!, path }])) if (rules.some((no) => no(e))) { c.close(e.text); c.name(e.title); } else { c.known(e.text); c.pages.push(e); }
  if (d.usual) for (const path of [DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH]) if (!vaults.has(path)) { const r = await restrictedIn(path); for (const p of r.paths) c.close(await readFile(join(path, p), "utf8").catch(() => "")); for (const n of r.names) c.name(n); } // what a command reads that names no factory
  own(c, d, shut); return c;
}
/** The person's own: notes and Feed items that are restricted or may hold a secret, and what a model wrote after it had read something restricted. */
function own(c: Curtain, { hostDir, configDir }: Looked, shut: ReadonlySet<string>): void {
  const bench = join(hostDir, "bench", "bench.db");
  if (existsSync(bench)) {
    const db = openGuardedSqlite(bench); try {
      const rows = (sql: string): Record<string, unknown>[] => db.prepare(sql).all() as Record<string, unknown>[], tables = rows("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => String(r.name)), has = (t: string): boolean => tables.includes(t);
      const folder = has("setting") ? rows("SELECT value FROM setting WHERE key = 'notebookPath'").map((r) => String(r.value)) : [], roots = [...folder, join(configDir, "notebook"), join(hostDir, "notebook")];
      if (has("note")) for (const n of rows("SELECT path, attachment FROM note WHERE restricted = 1 OR (secretFlag IS NOT NULL AND clearedAt IS NULL)")) for (const p of [n.path, n.attachment]) if (typeof p === "string") for (const r of roots) { const f = resolve(r, p); if (existsSync(f)) { try { c.close(readFileSync(f, "utf8")); } catch { /* it is not a text */ } break; } }
      const sessions = new Set<string>(has("source") ? rows("SELECT DISTINCT sessionId FROM source WHERE restricted = 1").map((r) => String(r.sessionId)) : []);
      if (has("source")) for (const r of rows("SELECT text FROM source WHERE restricted = 1")) c.close(String(r.text));
      if (has("knowledge_question")) for (const r of rows("SELECT * FROM knowledge_question")) if (strings({ answer: r.answer }).some((s) => shut.has(s.replace(/^(?:factory|workshop|team)[/:]/, "").replace(/^pages\//, "").replace(/\.md$/i, "")))) sessions.add(String(r.sessionId));
      const deep = new Set<string>(has("deep") ? rows("SELECT id FROM deep WHERE restricted = 1").map((r) => String(r.id)) : []); if (has("deep_session")) for (const r of rows("SELECT sessionId, researchId FROM deep_session")) if (sessions.has(String(r.sessionId))) deep.add(String(r.researchId));
      if (sessions.size + deep.size > 0) for (const t of tables) { if (t === "session" || t === "source" || t === "usage") continue; const columns = rows(`PRAGMA table_info("${t}")`).map((r) => String(r.name)), key = columns.includes("researchId") ? "researchId" : columns.includes("sessionId") ? "sessionId" : null; if (key === null) continue; for (const r of rows(`SELECT * FROM "${t}"`)) if ((key === "researchId" ? deep : sessions).has(String(r[key]))) for (const s of strings(r)) c.close(s); }
    } finally { db.close(); }
  }
  const shop = join(hostDir, "workshop.sqlite"); if (!existsSync(shop)) return; const db = openGuardedSqlite(shop);
  try { for (const r of db.prepare("SELECT id, kind FROM feed_item WHERE secret_flagged = 1 AND cleared_at IS NULL").all() as Pick<FeedItem, "id" | "kind">[]) { const t = textOf(hostDir, r); if (t !== null) c.close(t); } } finally { db.close(); }
}

/** Runs a command for Claude Code. What it says waits until it ends; then it is looked through, and given. */
export async function behind(client: string, a: Allowed, all: readonly Thing[], d: Looked, go: () => number | Promise<number>): Promise<{ code: number; held: boolean; left: number; pages: string[] }> {
  const c = await curtainFor(a, all, d), stores = new Set(a.may.map((t) => resolve(t.store))), v: Viewer = { client, may: (s) => stores.has(resolve(s)), left: new Set() }, said = { out: "", err: "" }, was = { out: process.stdout.write, err: process.stderr.write };
  const keep = (k: "out" | "err") => ((x: string | Uint8Array, e?: unknown, f?: unknown): boolean => { if (said[k].length <= 2 * MOST) said[k] += typeof x === "string" ? x : Buffer.from(x).toString("utf8"); const then = typeof e === "function" ? e : f; if (typeof then === "function") (then as () => void)(); return true; }) as typeof process.stdout.write;
  const every = (fd: number, s: string): void => { const b = Buffer.from(s); for (let i = 0; i < b.length; ) try { i += writeSync(fd, b, i); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EAGAIN") return; } }; let given = false, held = false, left = 0, named: string[] = [];
  const give = (): void => {
    if (given) return; given = true; process.stdout.write = was.out; process.stderr.write = was.err; const out = said.out === "" ? "" : c.over(said.out), err = said.err === "" ? "" : c.over(said.err), pages = [...v.left].filter((x) => x.startsWith("page ")).length, others = [...v.left].filter((x) => x.startsWith("factory ")).length; left = pages + others + c.took; held ||= left > 0 || c.secrets; named = c.pages.filter((e) => out.includes(e.title) || out.includes(e.name)).map((e) => e.name).slice(0, 50);
    const foot = [...(pages ? [`${pages} more page${pages === 1 ? " is" : "s are"} not shown to ${client}`] : []), ...(others ? [`${others} factor${others === 1 ? "y or space is" : "ies or spaces are"} not shown to ${client}, because the person has not allowed it`] : []), ...(c.took ? [`Something restricted was left out for ${client}. The person can read it in KILN`] : []), ...(c.secrets ? ["What looks like a key or a password was left out"] : []), ...(c.cut ? ["The answer was longer than 2 MB and is cut"] : [])];
    every(1, out); every(2, `${err}${foot.map((l) => `${l}.\n`).join("")}`); // beside the answer, so that data stays data
  };
  showTo(v); hidePages(async (b) => { const r = await restrictedIn(b.path), rules = c.shut.get(b.path) ?? []; return (e) => { const no = r.paths.has(e.path) || isMarkedRestricted(e.text) || rules.some((x) => x(e)); if (no) v.left.add(`page ${b.path} ${e.path}`); return no; }; });
  process.stdout.write = keep("out"); process.stderr.write = keep("err"); process.once("exit", give);
  let code: number; try { try { code = await go(); } catch (e) { if (!(e instanceof NotShown)) throw e; said.err += `${e.message}\n`; code = 3; held = true; } give(); return { code, held, left, pages: named }; } finally { give(); process.removeListener("exit", give); showTo(null); hidePages(null); }
}

/** r68 T028 (FR-019): which of these files the guard of the plugin keeps closed: a page that is restricted, by itself or by its source; one whose place a rule of its factory names; and a note of the person that is marked. It says nothing about any other file. */
export async function keptClosed(files: readonly string[], d: { hostDir: string; configDir: string }): Promise<string[]> {
  const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } }, asked = files.map((f) => ({ f, at: real(f) })), out = new Set<string>();
  const look = async (base: string, more: (page: string) => boolean): Promise<void> => { const root = `${real(base)}${sep}`, mine = asked.filter((x) => x.at.startsWith(root)); if (mine.length === 0) return; const { paths } = await restrictedIn(base); for (const x of mine) { const page = x.at.slice(root.length).split(sep).join("/"); if (paths.has(page) || more(page)) out.add(x.f); } };
  for (const x of asked) { try { if (isMarkedRestricted(readFileSync(x.at, "utf8"))) out.add(x.f); } catch { /* it is not a text, or not there */ } }
  for (const t of await thingsOf(d.hostDir, d.configDir)) { const { terms, bases } = await termsOf(t, d); for (const b of bases) await look(b.path, (page) => terms.patterns.length > 0 && !terms.name(page)); }
  for (const p of [DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH]) await look(p, () => false);
  const bench = join(d.hostDir, "bench", "bench.db"); if (existsSync(bench)) { const db = openGuardedSqlite(bench); try {
    const own = db.prepare("SELECT value FROM setting WHERE key = 'notebookPath'").all().map((r) => String(r.value)), roots = [...own, join(d.configDir, "notebook"), join(d.hostDir, "notebook")];
    for (const n of db.prepare("SELECT path, attachment FROM note WHERE restricted = 1 OR (secretFlag IS NOT NULL AND clearedAt IS NULL)").all()) for (const p of [n.path, n.attachment]) if (typeof p === "string") for (const r of roots) for (const x of asked) if (x.at === real(resolve(r, p))) out.add(x.f);
  } catch { /* an older store without these tables */ } finally { db.close(); } }
  return [...out];
}
