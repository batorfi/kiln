// r34 T011 (data-model.md §1, FR-010): the bench's private store — `<KILN home>/bench/bench.db`. Everything a person writes or asks at their bench, and everything a private
// session reads or answers, is here and nowhere else; the factory's store knows sessions by identifier only. The directory and the file are readable by the user's account alone.
import { chmodSync, closeSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import type { TurnResult, TurnUsage } from "#durable/types.ts";

export type SessionKind = "research" | "takeaways" | "tend" | "ask";
export type SessionState = "planned" | "waiting" | "running" | "complete" | "cancelled" | "stopped";
export const STOP_CODES = ["cap-time", "cap-spend", "model-unavailable", "egress-blocked", "round-limit", "timeout", "internal"] as const;
export type StopCode = (typeof STOP_CODES)[number];
const NEXT: Record<SessionState, readonly SessionState[]> = {
  planned: ["waiting", "cancelled", "stopped"],
  waiting: ["running", "cancelled", "stopped"],
  running: ["waiting", "complete", "cancelled", "stopped"],
  complete: [], cancelled: [], stopped: [],
};

export interface Session {
  id: string;
  kind: SessionKind;
  factoryId: string;
  state: SessionState;
  question: string | null;
  planId: string | null;
  model: string | null;
  parentId: string | null;
  createdAt: number;
  endedAt: number | null;
  stopCode: StopCode | null;
  errorDetail: string | null;
}
export interface PlanContent {
  commit: string | null;
  codePaths: string[];
  vaults: ("factory" | "workshop")[];
  noteIds: string[];
  web: { allowed: boolean; addresses: string[]; hosts: string[]; maxPages: number; linkDepth: number; searchHost?: string; /** Where a search result may lead: host patterns. */ resultHosts?: string[] };
  role: string;
  model: string;
  locality: "local" | "private" | "remote";
  estimate: { minutes?: number; usd?: number; runs?: number };
  /** Everything that leaves this machine, in words. Empty: nothing does. */
  leaves: string[];
}
export interface Plan extends PlanContent { id: string; sessionId: string; digest: string; confirmedAt: number | null }
export interface Note { id: string; path: string; digest: string; source: string; capturedAt: number; attachment: string | null; secretFlag: string | null; clearedAt: number | null; sourceVault: string | null; restricted: boolean }
/** One address a session asked for: what came, or why nothing did. */
export interface WebRow { id: string; sessionId: string; address: string; finalAddress: string; depth: number; title: string; text: string; links: string[]; refused: string | null; readAt: number }
export interface SourceRow { id: string; sessionId: string; type: string; ref: string; commit: string | null; url: string | null; readAt: number; digest: string; text: string; restricted: boolean }
export interface Suggestion { id: string; type: string; noteIds: string[]; target: string | null; text: string; key: string; state: "open" | "accepted" | "dismissed" }
export type PromotionState = "drafting" | "awaiting-confirmation" | "writing" | "done" | "cancelled" | "refused";
export interface Promotion { id: string; noteIds: string[]; tier: "factory" | "workshop" | "team"; factoryId: string | null; takeaways: string; origins: string[]; state: PromotionState; pages: string[]; commit: string | null; sessionId: string | null }
export interface RoundRow { turn: TurnResult; usage: TurnUsage[] }

export class BenchStoreError extends Error { override name = "BenchStoreError"; }
export const sha256 = (text: string | Uint8Array): string => createHash("sha256").update(text).digest("hex");
/** Random and short: it is typed by people, and it says nothing about what it names — it may appear in shared logs. */
export const newId = (prefix: string): string => `${prefix}-${randomBytes(5).toString("hex")}`;
/** The machine's own local date: daily caps follow the person's day. */
export const localDay = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS note (id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, digest TEXT NOT NULL, source TEXT NOT NULL, capturedAt INTEGER NOT NULL, attachment TEXT, secretFlag TEXT, clearedAt INTEGER, sourceVault TEXT, restricted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, kind TEXT NOT NULL, factoryId TEXT NOT NULL, state TEXT NOT NULL, question TEXT, planId TEXT, model TEXT, parentId TEXT, createdAt INTEGER NOT NULL, endedAt INTEGER, stopCode TEXT, errorDetail TEXT);
CREATE TABLE IF NOT EXISTS plan (id TEXT PRIMARY KEY, sessionId TEXT NOT NULL REFERENCES session(id), content TEXT NOT NULL, digest TEXT NOT NULL, confirmedAt INTEGER);
CREATE TRIGGER IF NOT EXISTS plan_confirmed_is_final BEFORE UPDATE ON plan WHEN OLD.confirmedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'a confirmed plan cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS plan_confirmed_is_kept BEFORE DELETE ON plan WHEN OLD.confirmedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'a confirmed plan cannot be changed'); END;
CREATE TABLE IF NOT EXISTS round (sessionId TEXT NOT NULL REFERENCES session(id), n INTEGER NOT NULL, turn TEXT NOT NULL, usage TEXT NOT NULL, PRIMARY KEY (sessionId, n));
CREATE TABLE IF NOT EXISTS source (id TEXT PRIMARY KEY, sessionId TEXT NOT NULL REFERENCES session(id), type TEXT NOT NULL, ref TEXT NOT NULL, "commit" TEXT, url TEXT, readAt INTEGER NOT NULL, digest TEXT NOT NULL, text TEXT NOT NULL, restricted INTEGER NOT NULL DEFAULT 0, UNIQUE (sessionId, type, ref, digest));
CREATE TABLE IF NOT EXISTS refusal (sessionId TEXT NOT NULL REFERENCES session(id), what TEXT NOT NULL, why TEXT NOT NULL, PRIMARY KEY (sessionId, what, why));
CREATE TABLE IF NOT EXISTS webpage (id TEXT PRIMARY KEY, sessionId TEXT NOT NULL REFERENCES session(id), address TEXT NOT NULL, finalAddress TEXT NOT NULL, depth INTEGER NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, links TEXT NOT NULL, refused TEXT, readAt INTEGER NOT NULL, UNIQUE (sessionId, address));
CREATE TABLE IF NOT EXISTS suggestion (id TEXT PRIMARY KEY, type TEXT NOT NULL, noteIds TEXT NOT NULL, target TEXT, text TEXT NOT NULL, key TEXT NOT NULL UNIQUE, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tended (noteId TEXT PRIMARY KEY, digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS promotion (id TEXT PRIMARY KEY, noteIds TEXT NOT NULL, tier TEXT NOT NULL, factoryId TEXT, takeaways TEXT NOT NULL, origins TEXT NOT NULL, state TEXT NOT NULL, pages TEXT NOT NULL, "commit" TEXT, sessionId TEXT);
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, sessionId TEXT NOT NULL, ms INTEGER NOT NULL, usd REAL NOT NULL, PRIMARY KEY (day, sessionId));
CREATE TABLE IF NOT EXISTS setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
type Row = Record<string, unknown>;
type Value = string | number | null;

export class BenchStore {
  readonly dir: string;
  readonly #db: ReturnType<typeof openGuardedSqlite>;
  readonly #now: () => number;

  constructor(kilnHome: string, opts: { now?: () => number } = {}) {
    this.dir = join(kilnHome, "bench");
    this.#now = opts.now ?? Date.now;
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    chmodSync(this.dir, 0o700); // it may have existed with wider access
    writeFileSync(join(this.dir, ".gitignore"), "*\n", { mode: 0o600 }); // should the KILN home be inside a repository, none of this can be committed there
    const file = join(this.dir, "bench.db");
    closeSync(openSync(file, "a", 0o600)); // created closed to others BEFORE SQLite writes anything; its journal copies the file's mode
    chmodSync(file, 0o600);
    this.#db = openGuardedSqlite(file);
    this.#db.exec("PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON;");
    this.#db.exec(SCHEMA);
  }
  close(): void { this.#db.close(); }

  #get(sql: string, ...v: Value[]): Row | undefined { return this.#db.prepare(sql).get(...v) as Row | undefined; }
  #all(sql: string, ...v: Value[]): Row[] { return this.#db.prepare(sql).all(...v) as Row[]; }
  #run(sql: string, ...v: Value[]): number { return Number(this.#db.prepare(sql).run(...v).changes); }
  /** All or nothing, and serialised against another process using the same bench. */
  #tx<T>(change: () => T): T {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      const out = change();
      this.#db.exec("COMMIT");
      return out;
    } catch (e) {
      this.#db.exec("ROLLBACK");
      throw e;
    }
  }

  // ── sessions ────────────────────────────────────────────────────────────────
  createSession(s: { kind: SessionKind; factoryId: string; question?: string; model?: string; parentId?: string }): Session {
    const id = newId("s");
    this.#run("INSERT INTO session (id, kind, factoryId, state, question, model, parentId, createdAt) VALUES (?, ?, ?, 'planned', ?, ?, ?, ?)", id, s.kind, s.factoryId, s.question ?? null, s.model ?? null, s.parentId ?? null, this.#now());
    return this.session(id)!;
  }
  session(id: string): Session | undefined { return this.#get("SELECT * FROM session WHERE id = ?", id) as unknown as Session | undefined; }
  sessions(filter: { factoryId?: string; kind?: SessionKind } = {}): Session[] {
    return (this.#all("SELECT * FROM session ORDER BY createdAt, id") as unknown as Session[]).filter((s) => (!filter.factoryId || s.factoryId === filter.factoryId) && (!filter.kind || s.kind === filter.kind));
  }
  /** Moves a session along the states of data-model.md §1. Already there: nothing changes. A move that is not allowed throws. */
  setState(id: string, to: SessionState, end: { stopCode?: StopCode; errorDetail?: string } = {}): Session {
    return this.#tx(() => {
      const s = this.session(id);
      if (!s) throw new BenchStoreError(`no session ${id}`);
      if (s.state === to) return s;
      if (!NEXT[s.state].includes(to)) throw new BenchStoreError(`session ${id} is ${s.state}: it cannot become ${to}`);
      this.#run("UPDATE session SET state = ?, endedAt = ?, stopCode = ?, errorDetail = ? WHERE id = ?", to, NEXT[to].length === 0 ? this.#now() : null, end.stopCode ?? null, end.errorDetail ?? null, id);
      return this.session(id)!;
    });
  }

  // ── plans ───────────────────────────────────────────────────────────────────
  /** Adds a plan and makes it the session's current one. An edit is a new plan; a session that already left `planned` keeps the plan it was confirmed with. */
  addPlan(sessionId: string, content: PlanContent): Plan {
    return this.#tx(() => {
      const s = this.session(sessionId);
      if (s?.state !== "planned") throw new BenchStoreError(`session ${sessionId} is ${s?.state ?? "unknown"}: its plan can no longer change`);
      if (s.planId && this.plan(s.planId)?.confirmedAt) throw new BenchStoreError(`session ${sessionId}'s plan is confirmed: it can no longer change`);
      const id = newId("k");
      const text = JSON.stringify(content);
      this.#run("INSERT INTO plan (id, sessionId, content, digest) VALUES (?, ?, ?, ?)", id, sessionId, text, sha256(text));
      this.#run("UPDATE session SET planId = ?, model = ? WHERE id = ?", id, content.model, sessionId);
      return this.plan(id)!;
    });
  }
  plan(id: string): Plan | undefined {
    const r = this.#get("SELECT * FROM plan WHERE id = ?", id);
    return r && { ...(JSON.parse(r.content as string) as PlanContent), id: r.id as string, sessionId: r.sessionId as string, digest: r.digest as string, confirmedAt: r.confirmedAt as number | null };
  }
  /** Confirms the session's current plan if it is still the one the person saw. */
  confirmPlan(sessionId: string, digest: string): { status: "confirmed" | "repeated" | "changed"; plan: Plan } {
    return this.#tx(() => {
      const s = this.session(sessionId);
      const plan = s?.planId ? this.plan(s.planId) : undefined;
      if (!s || !plan) throw new BenchStoreError(`session ${sessionId} has no plan`);
      if (plan.digest !== digest) return { status: "changed", plan };
      if (plan.confirmedAt) return { status: "repeated", plan };
      if (s.state !== "planned") throw new BenchStoreError(`session ${sessionId} is ${s.state}`);
      this.#run("UPDATE plan SET confirmedAt = ? WHERE id = ?", this.#now(), plan.id);
      return { status: "confirmed", plan: this.plan(plan.id)! };
    });
  }

  // ── rounds and what they cost ───────────────────────────────────────────────
  round(sessionId: string, n: number): RoundRow | undefined {
    const r = this.#get("SELECT turn, usage FROM round WHERE sessionId = ? AND n = ?", sessionId, n);
    return r && { turn: JSON.parse(r.turn as string), usage: JSON.parse(r.usage as string) };
  }
  /** Saves a finished round and adds its cost to the day, together. A round that is already there is kept: the first answer is the one that counts. */
  saveRound(sessionId: string, n: number, turn: TurnResult, usage: TurnUsage[]): void {
    this.#tx(() => {
      if (this.#run("INSERT OR IGNORE INTO round (sessionId, n, turn, usage) VALUES (?, ?, ?, ?)", sessionId, n, JSON.stringify(turn), JSON.stringify(usage)) === 1) this.#spend(sessionId, usage);
    });
  }
  /** The cost of a reply that led to no round (it failed). */
  addUsage(sessionId: string, usage: TurnUsage[]): void { this.#tx(() => this.#spend(sessionId, usage)); }
  #spend(sessionId: string, usage: TurnUsage[]): void {
    if (usage.length === 0) return;
    const [ms, usd] = [usage.reduce((n, u) => n + u.ms, 0), usage.reduce((n, u) => n + u.costUsd, 0)];
    this.#run("INSERT INTO usage (day, sessionId, ms, usd) VALUES (?, ?, ?, ?) ON CONFLICT (day, sessionId) DO UPDATE SET ms = ms + excluded.ms, usd = usd + excluded.usd", localDay(this.#now()), sessionId, Math.round(ms), usd);
  }
  spentToday(): { ms: number; usd: number } {
    return this.#get("SELECT COALESCE(SUM(ms), 0) AS ms, COALESCE(SUM(usd), 0) AS usd FROM usage WHERE day = ?", localDay(this.#now())) as { ms: number; usd: number };
  }
  spentBy(sessionId: string): { ms: number; usd: number } {
    return this.#get("SELECT COALESCE(SUM(ms), 0) AS ms, COALESCE(SUM(usd), 0) AS usd FROM usage WHERE sessionId = ?", sessionId) as { ms: number; usd: number };
  }

  // ── what was read ───────────────────────────────────────────────────────────
  addSource(s: { sessionId: string; type: string; ref: string; commit?: string; url?: string; text: string; restricted?: boolean }): SourceRow {
    const digest = sha256(s.text);
    this.#run('INSERT OR IGNORE INTO source (id, sessionId, type, ref, "commit", url, readAt, digest, text, restricted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', newId("r"), s.sessionId, s.type, s.ref, s.commit ?? null, s.url ?? null, this.#now(), digest, s.text, s.restricted ? 1 : 0);
    return this.#all("SELECT * FROM source WHERE sessionId = ? AND type = ? AND ref = ? AND digest = ?", s.sessionId, s.type, s.ref, digest).map((r) => ({ ...r, restricted: r.restricted === 1 }) as unknown as SourceRow)[0]!;
  }
  /** In the order they were first read. */
  sources(sessionId: string): SourceRow[] { return this.#all("SELECT * FROM source WHERE sessionId = ? ORDER BY rowid", sessionId).map((r) => ({ ...r, restricted: r.restricted === 1 }) as unknown as SourceRow); }
  /** What a session asked for and did not get. */
  addRefusal(sessionId: string, what: string, why: string): void { this.#run("INSERT OR IGNORE INTO refusal (sessionId, what, why) VALUES (?, ?, ?)", sessionId, what, why); }
  refusals(sessionId: string): { what: string; why: string }[] { return this.#all("SELECT what, why FROM refusal WHERE sessionId = ? ORDER BY rowid", sessionId) as { what: string; why: string }[]; }
  /** A session's sources after those of the sessions it follows: the numbers [S1], [S2]… of a conversation. */
  numberedSources(sessionId: string): SourceRow[] {
    const parent = this.session(sessionId)?.parentId;
    const before = parent ? this.numberedSources(parent) : [];
    return [...before, ...this.sources(sessionId).filter((s) => !before.some((b) => b.ref === s.ref && b.digest === s.digest))]; // read again, it keeps its number
  }
  addWebPage(p: Omit<WebRow, "id" | "readAt" | "refused"> & { refused?: string }): WebRow {
    this.#run("INSERT OR IGNORE INTO webpage (id, sessionId, address, finalAddress, depth, title, text, links, refused, readAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", newId("w"), p.sessionId, p.address, p.finalAddress, p.depth, p.title, p.text, JSON.stringify(p.links), p.refused ?? null, this.#now());
    return this.ownWebPages(p.sessionId).find((r) => r.address === p.address)!;
  }
  ownWebPages(sessionId: string): WebRow[] { return this.#all("SELECT * FROM webpage WHERE sessionId = ? ORDER BY rowid", sessionId).map((r) => ({ ...r, links: JSON.parse(r.links as string) }) as unknown as WebRow); }
  /** With those of the sessions it follows. */
  webPages(sessionId: string): WebRow[] {
    const parent = this.session(sessionId)?.parentId;
    return [...(parent ? this.webPages(parent) : []), ...this.ownWebPages(sessionId)];
  }

  // ── notes ───────────────────────────────────────────────────────────────────
  addNote(n: Omit<Note, "id" | "clearedAt"> & { id?: string }): Note {
    const id = n.id ?? newId("n");
    this.#run("INSERT INTO note (id, path, digest, source, capturedAt, attachment, secretFlag, sourceVault, restricted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", id, n.path, n.digest, n.source, n.capturedAt, n.attachment, n.secretFlag, n.sourceVault, n.restricted ? 1 : 0);
    return this.note(id)!;
  }
  #note(r: Row | undefined): Note | undefined { return r && ({ ...r, restricted: r.restricted === 1 } as unknown as Note); }
  note(id: string): Note | undefined { return this.#note(this.#get("SELECT * FROM note WHERE id = ?", id)); }
  noteAt(path: string): Note | undefined { return this.#note(this.#get("SELECT * FROM note WHERE path = ?", path)); }
  notes(): Note[] { return this.#all("SELECT * FROM note ORDER BY capturedAt, rowid").map((r) => this.#note(r)!); }
  /** The file changed: remember its new digest, and what a fresh secret scan found. An earlier clearance does not cover new text. */
  setNoteContent(id: string, digest: string, secretFlag: string | null): void { this.#run("UPDATE note SET digest = ?, secretFlag = ?, clearedAt = NULL WHERE id = ? AND digest <> ?", digest, secretFlag, id, digest); }
  /** KILN itself added its link line: the text its owner cleared is unchanged. */
  setNoteDigest(id: string, digest: string): void { this.#run("UPDATE note SET digest = ? WHERE id = ?", digest, id); }
  /** Its owner renamed the file. */
  moveNote(id: string, path: string): void { this.#run("UPDATE note SET path = ? WHERE id = ?", path, id); }
  clearNote(id: string): void { this.#run("UPDATE note SET clearedAt = ? WHERE id = ?", this.#now(), id); }

  // ── suggestions ─────────────────────────────────────────────────────────────
  /** False when the same suggestion was already made, whatever became of it: a dismissed one never comes back. */
  addSuggestion(s: Omit<Suggestion, "id" | "state">): boolean {
    return this.#run("INSERT OR IGNORE INTO suggestion (id, type, noteIds, target, text, key, state) VALUES (?, ?, ?, ?, ?, ?, 'open')", newId("g"), s.type, JSON.stringify(s.noteIds), s.target, s.text, s.key) === 1;
  }
  suggestion(id: string): Suggestion | undefined { return this.suggestions().find((s) => s.id === id); }
  /** A day's one look at the notebook, whichever factory asks first. Undefined: it was already done, or begun, today. */
  beginTending(factoryId: string, noteIds: string[]): Session | undefined {
    return this.#tx(() => {
      const today = localDay(this.#now());
      if (this.sessions({ kind: "tend" }).some((s) => localDay(s.createdAt) === today)) return undefined;
      return this.createSession({ kind: "tend", factoryId, question: JSON.stringify(noteIds) });
    });
  }
  /** The text of a note as the keeper last looked at it. */
  tendedDigest(noteId: string): string | undefined { return this.#get("SELECT digest FROM tended WHERE noteId = ?", noteId)?.digest as string | undefined; }
  setTended(noteId: string, digest: string): void { this.#run("INSERT INTO tended (noteId, digest) VALUES (?, ?) ON CONFLICT (noteId) DO UPDATE SET digest = excluded.digest", noteId, digest); }
  suggestions(state?: Suggestion["state"]): Suggestion[] {
    return this.#all("SELECT * FROM suggestion ORDER BY rowid").map((r) => ({ ...r, noteIds: JSON.parse(r.noteIds as string) }) as unknown as Suggestion).filter((s) => !state || s.state === state);
  }
  answerSuggestion(id: string, state: "accepted" | "dismissed"): boolean { return this.#run("UPDATE suggestion SET state = ? WHERE id = ? AND state = 'open'", state, id) === 1; }

  // ── promotions ──────────────────────────────────────────────────────────────
  addPromotion(p: Pick<Promotion, "noteIds" | "tier" | "factoryId" | "origins">): Promotion {
    const id = newId("p");
    this.#run("INSERT INTO promotion (id, noteIds, tier, factoryId, takeaways, origins, state, pages) VALUES (?, ?, ?, ?, '', ?, 'drafting', '[]')", id, JSON.stringify(p.noteIds), p.tier, p.factoryId, JSON.stringify(p.origins));
    return this.promotion(id)!;
  }
  promotion(id: string): Promotion | undefined {
    const r = this.#get("SELECT * FROM promotion WHERE id = ?", id);
    return r && ({ ...r, noteIds: JSON.parse(r.noteIds as string), origins: JSON.parse(r.origins as string), pages: JSON.parse(r.pages as string) } as unknown as Promotion);
  }
  promotions(): Promotion[] { return this.#all("SELECT id FROM promotion ORDER BY rowid").map((r) => this.promotion(r.id as string)!); }
  updatePromotion(id: string, change: Partial<Pick<Promotion, "takeaways" | "state" | "pages" | "commit" | "sessionId">>): Promotion {
    return this.#tx(() => {
      const p = this.promotion(id);
      if (!p) throw new BenchStoreError(`no promotion ${id}`);
      if (["done", "cancelled", "refused"].includes(p.state)) throw new BenchStoreError(`promotion ${id} is ${p.state}`);
      const n = { ...p, ...change };
      this.#run('UPDATE promotion SET takeaways = ?, state = ?, pages = ?, "commit" = ?, sessionId = ? WHERE id = ?', n.takeaways, n.state, JSON.stringify(n.pages), n.commit, n.sessionId, id);
      return this.promotion(id)!;
    });
  }

  // ── settings ────────────────────────────────────────────────────────────────
  setting(key: "notebookPath" | "notebookKind" | "suggestions" | "remoteKeeper" | "transcriber" | "owner"): string | undefined { return this.#get("SELECT value FROM setting WHERE key = ?", key)?.value as string | undefined; }
  setSetting(key: "notebookPath" | "notebookKind" | "suggestions" | "remoteKeeper" | "transcriber" | "owner", value: string): void { this.#run("INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value); }
}
