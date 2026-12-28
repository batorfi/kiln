// r34 T011 (data-model.md §1, FR-010): the bench's private store — `<KILN home>/bench/bench.db`. Everything a person writes or asks at their bench, and everything a private
// session reads or answers, is here and nowhere else; the factory's store knows sessions by identifier only. The directory and the file are readable by the user's account alone.
import { chmodSync, closeSync, mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import type { TurnResult, TurnUsage } from "#durable/types.ts";
import type { Part } from "#durable/concept/documents.ts";
import type { Citation, CodeLabel } from "#knowledge/concepts/page.ts";
import type { Idea } from "./concept/ideas.ts";
import { SPIKE_SCHEMA, SpikeRecords } from "./spike/records.ts";
import { LINK_SCHEMA, Links } from "./links.ts";
import { DEEP_SCHEMA, DeepRecords } from "./deep/records.ts";

export type SessionKind = "research" | "takeaways" | "tend" | "ask" | "concept" | "explore" | "as-is" | "compare" | "opinion" | "knowledge" | "spike" | "report" | "feed" | "deep"; // r67: one step of a deep research; r54: sorting one fed item; r56: a question to the knowledge base; r60: a page of how the code is, what differs from it, and what another model says of a draft
/** `asking` (r35): it waits for a person, without the lane. */
export type SessionState = "planned" | "waiting" | "running" | "asking" | "complete" | "cancelled" | "stopped";
export const STOP_CODES = ["cap-time", "cap-spend", "model-unavailable", "egress-blocked", "round-limit", "timeout", "limit", "internal"] as const;
export type StopCode = (typeof STOP_CODES)[number];
const NEXT: Record<SessionState, readonly SessionState[]> = {
  planned: ["waiting", "cancelled", "stopped"],
  waiting: ["running", "asking", "cancelled", "stopped"],
  running: ["waiting", "asking", "complete", "cancelled", "stopped"],
  asking: ["waiting", "running", "cancelled", "stopped"],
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
  web: { allowed: boolean; addresses: string[]; hosts: string[]; maxPages: number; linkDepth: number; searchHost?: string; /** r59 (FR-057): who is asked, how often at most, and what one costs, if that is known. */ search?: { name: string; max: number; usdEach?: number }; /** Where a search result may lead: host patterns. */ resultHosts?: string[] };
  role: string;
  /** r59 (R9): the role whose web permission counts, when it is not `role`: research begun in a concept session is the concept-maker's. */
  askedBy?: string;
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
// r59 (data-model.md §1): a concept being worked out. Its text is a file; here is what KILN knows about that text, and the conversation, which its author can delete.
export type DraftState = "open" | "approved" | "dropped";
export interface ConceptDraft { id: string; factoryId: string; part: Part; name: string; /** Within the bench's folder. */ path: string; /** Of the file as KILN last read or wrote it. */ digest: string; baseVersion: number; lastIdea: number; /** Parts approved together with this one. */ also: Part[]; state: DraftState; createdAt: number }
export type SuggestionOp = "add" | "change" | "remove" | "compose";
export interface ConceptSuggestion {
  n: number; draftId: string; op: SuggestionOp; ideaId: string | null; section: string | null; text: string; paragraphs: { text: string; ideas: string[] }[]; reason: string; assumption: boolean; /** KILN found the person's own words in it (`said.ts`). */ yours?: boolean;
  /** Digests of the ideas' words it was made for: changed since, it is outdated. */ basis: Record<string, string>; /** A finding taken in: what it rests on. */ citations: Citation[]; /** r60: it was read from the code, and this is how it is known. */ code?: CodeLabel; sessionId: string | null; state: "open" | "accepted" | "dropped" | "outdated";
}
export interface ConceptMessage { n: number; draftId: string; from: "person" | "concept-maker"; text: string; detail: { question?: { text: string; why: string }; open?: string[]; tooDeep?: string; notes?: string[] }; sessionId: string | null; at: number }
/** r60 (R22): what another model said of a draft. Its author's alone, and no part of the conversation. */
export type RemarkKind = "contradiction" | "premise" | "missing";
export interface Remark { n: number; kind: RemarkKind; /** Of the draft. */ ideas: string[]; /** Of approved pages. */ pages: { page: string; idea: string }[]; why: string; /** How it could read instead. */ instead?: string; section?: string; /** Digests of the ideas' words it was made for. */ basis: Record<string, string> }
export interface ConceptOpinion { sessionId: string; draftId: string; model: string; /** False: it did not answer in the agreed form. */ usable: boolean; remarks: Remark[]; /** Remarks on what does not exist, or beyond the most KILN keeps. */ dropped: number; read: string[]; leftOut: string[]; inPart: boolean; at: number }
/** r43 (data-model.md §5): a question about an explore space, and its checked answer. Its author's alone until they keep it. */
export interface ExploreQuestion { sessionId: string; space: string; mode: "ask" | "trace"; text: string; commit: string; /** JSON, written when it has been checked. */ answer: string | null; keptAs: string | null; askedAt: number }
/** r56 (FR-025): a question to the knowledge base, and what KILN found when it checked the reply. Its author's alone until they file it. */
export interface KnowledgeQuestion { sessionId: string; text: string; scopes: string[]; feature: string | null; /** Where the model that was named to the person runs. */ place: "local" | "private" | "remote"; /** JSON, written when it has been checked. */ answer: string | null; filed: { scope: string; page: string } | null; askedAt: number }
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
CREATE TABLE IF NOT EXISTS concept_draft (id TEXT PRIMARY KEY, factoryId TEXT NOT NULL, part TEXT NOT NULL, name TEXT NOT NULL, path TEXT NOT NULL, digest TEXT NOT NULL, baseVersion INTEGER NOT NULL, lastIdea INTEGER NOT NULL, also TEXT NOT NULL, state TEXT NOT NULL, createdAt INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS concept_one_open ON concept_draft (factoryId, name) WHERE state = 'open';
CREATE TABLE IF NOT EXISTS concept_idea (draftId TEXT NOT NULL REFERENCES concept_draft(id), id TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY (draftId, id));
CREATE TABLE IF NOT EXISTS concept_suggestion (draftId TEXT NOT NULL REFERENCES concept_draft(id), n INTEGER NOT NULL, state TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY (draftId, n));
CREATE TABLE IF NOT EXISTS concept_message (draftId TEXT NOT NULL REFERENCES concept_draft(id), n INTEGER NOT NULL, "from" TEXT NOT NULL, text TEXT NOT NULL, detail TEXT NOT NULL, sessionId TEXT, at INTEGER NOT NULL, PRIMARY KEY (draftId, n));
CREATE TABLE IF NOT EXISTS concept_opinion (sessionId TEXT PRIMARY KEY REFERENCES session(id), draftId TEXT NOT NULL REFERENCES concept_draft(id), content TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS search_asked (sessionId TEXT NOT NULL REFERENCES session(id), words TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS search_use (month TEXT PRIMARY KEY, count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS explore_question (sessionId TEXT PRIMARY KEY REFERENCES session(id), space TEXT NOT NULL, mode TEXT NOT NULL, text TEXT NOT NULL, "commit" TEXT NOT NULL, answer TEXT, keptAs TEXT, askedAt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS knowledge_question (sessionId TEXT PRIMARY KEY REFERENCES session(id), text TEXT NOT NULL, scopes TEXT NOT NULL, feature TEXT, place TEXT NOT NULL, answer TEXT, filed TEXT, askedAt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS agent_question (sessionId TEXT PRIMARY KEY REFERENCES session(id), elsewhere INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
type Row = Record<string, unknown>;
type Value = string | number | null;

export class BenchStore {
  readonly dir: string;
  readonly #db: ReturnType<typeof openGuardedSqlite>;
  readonly #now: () => number;
  /** r35: spikes, their commands and what was measured. */
  readonly spikes: SpikeRecords;
  /** r35: which work belongs to which candidate. */
  readonly links: Links;
  /** r67: deep researches. */
  readonly deep: DeepRecords;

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
    this.#db.exec(SCHEMA + SPIKE_SCHEMA + LINK_SCHEMA + DEEP_SCHEMA);
    this.links = new Links({ all: (q, ...v) => this.#all(q, ...v), run: (q, ...v) => this.#run(q, ...v), now: this.#now });
    this.deep = new DeepRecords({ get: (q, ...v) => this.#get(q, ...v), all: (q, ...v) => this.#all(q, ...v), run: (q, ...v) => this.#run(q, ...v), tx: (c) => this.#tx(c), now: this.#now, id: newId, session: (id) => this.session(id), createSession: (n) => this.createSession(n) }, (ids) => {
      for (const id of ids) { this.#forgotten(id); for (const t of ["round", "source", "refusal", "webpage", "search_asked"]) this.#run(`DELETE FROM ${t} WHERE sessionId = ?`, id); this.#run("DELETE FROM session WHERE id = ?", id); }
    });
    this.spikes = new SpikeRecords({ get: (q, ...v) => this.#get(q, ...v), all: (q, ...v) => this.#all(q, ...v), run: (q, ...v) => this.#run(q, ...v), tx: (c) => this.#tx(c), now: this.#now, id: newId, session: (id) => this.session(id), createSession: (n) => this.createSession(n) });
  }
  close(): void { this.#db.close(); }

  #get(sql: string, ...v: Value[]): Row | undefined { return this.#db.prepare(sql).get(...v) as Row | undefined; }
  #all(sql: string, ...v: Value[]): Row[] { return this.#db.prepare(sql).all(...v) as Row[]; }
  #run(sql: string, ...v: Value[]): number { return Number(this.#db.prepare(sql).run(...v).changes); }
  /** All or nothing, and serialised against another process using the same bench. */
  #tx<T>(change: () => T): T {
    if (this.#db.isTransaction) return change(); // part of a larger change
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

  // ── questions about an explore space (r43) ──────────────────────────────────
  /** r44: a question that another agent asks through this person's KILN. It is on none of their lists, and is deleted when it is answered. `elsewhere`: that agent's model does not run on this machine. */
  #ofAgent(sessionId: string, agent?: { elsewhere: boolean }): void { if (agent) this.#run("INSERT INTO agent_question (sessionId, elsewhere) VALUES (?, ?)", sessionId, agent.elsewhere ? 1 : 0); }
  agentQuestion(sessionId: string): { elsewhere: boolean } | undefined { const r = this.#get("SELECT elsewhere FROM agent_question WHERE sessionId = ?", sessionId); return r && { elsewhere: r.elsewhere === 1 }; }
  askExplore(q: { factoryId: string; space: string; mode: "ask" | "trace"; text: string; commit: string; agent?: { elsewhere: boolean } }): ExploreQuestion {
    return this.#tx(() => {
      const s = this.createSession({ kind: "explore", factoryId: q.factoryId });
      this.#run('INSERT INTO explore_question (sessionId, space, mode, text, "commit", askedAt) VALUES (?, ?, ?, ?, ?, ?)', s.id, q.space, q.mode, q.text, q.commit, this.#now()); this.#ofAgent(s.id, q.agent);
      return this.exploreQuestion(s.id)!;
    });
  }
  exploreQuestion(sessionId: string): ExploreQuestion | undefined { return this.#get("SELECT * FROM explore_question WHERE sessionId = ?", sessionId) as unknown as ExploreQuestion | undefined; }
  exploreQuestions(space: string): ExploreQuestion[] { return this.#all("SELECT * FROM explore_question WHERE space = ? AND sessionId NOT IN (SELECT sessionId FROM agent_question) ORDER BY askedAt, rowid", space) as unknown as ExploreQuestion[]; }
  setExploreAnswer(sessionId: string, answer: string): void { this.#run("UPDATE explore_question SET answer = ? WHERE sessionId = ?", answer, sessionId); }
  setExploreKept(sessionId: string, page: string): void { this.#run("UPDATE explore_question SET keptAs = ? WHERE sessionId = ?", page, sessionId); }
  /** The question, its answer, every reply and everything that was read for it. What it cost stays counted. */
  forgetExplore(sessionId: string): void { this.#forget(sessionId, "explore", "explore_question"); }
  #forget(sessionId: string, kind: SessionKind, table: "explore_question" | "knowledge_question"): void {
    this.#tx(() => {
      for (const t of [table, "round", "source", "refusal", "agent_question"]) this.#run(`DELETE FROM ${t} WHERE sessionId = ?`, sessionId);
      this.#run("DELETE FROM session WHERE id = ? AND kind = ?", sessionId, kind);
    });
    this.#db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  // ── questions to the knowledge base (r56) ───────────────────────────────────
  askKnowledge(q: { factoryId: string; text: string; scopes: string[]; feature?: string; model: string; place: KnowledgeQuestion["place"]; agent?: { elsewhere: boolean } }): KnowledgeQuestion {
    return this.#tx(() => {
      const s = this.createSession({ kind: "knowledge", factoryId: q.factoryId, model: q.model });
      this.#run("INSERT INTO knowledge_question (sessionId, text, scopes, feature, place, askedAt) VALUES (?, ?, ?, ?, ?, ?)", s.id, q.text, JSON.stringify(q.scopes), q.feature ?? null, q.place, this.#now()); this.#ofAgent(s.id, q.agent);
      return this.knowledgeQuestion(s.id)!;
    });
  }
  #asked(r: Row | undefined): KnowledgeQuestion | undefined { return r && ({ ...r, scopes: JSON.parse(r.scopes as string), filed: r.filed === null ? null : JSON.parse(r.filed as string) } as unknown as KnowledgeQuestion); }
  knowledgeQuestion(sessionId: string): KnowledgeQuestion | undefined { return this.#asked(this.#get("SELECT * FROM knowledge_question WHERE sessionId = ?", sessionId)); }
  /** The newest first. */
  knowledgeQuestions(factoryId?: string): KnowledgeQuestion[] { return this.#all("SELECT q.* FROM knowledge_question q JOIN session s ON s.id = q.sessionId WHERE (? IS NULL OR s.factoryId = ?) AND q.sessionId NOT IN (SELECT sessionId FROM agent_question) ORDER BY q.askedAt DESC, q.rowid DESC", factoryId ?? null, factoryId ?? null).map((r) => this.#asked(r)!); }
  setKnowledgeAnswer(sessionId: string, answer: string): void { this.#run("UPDATE knowledge_question SET answer = ? WHERE sessionId = ?", answer, sessionId); }
  setKnowledgeFiled(sessionId: string, filed: { scope: string; page: string }): void { this.#run("UPDATE knowledge_question SET filed = ? WHERE sessionId = ?", JSON.stringify(filed), sessionId); }
  /** The question, its answer, every reply and everything that was read for it. A page it was filed as stays, and what it cost stays counted. */
  forgetKnowledge(sessionId: string): void { this.#forget(sessionId, "knowledge", "knowledge_question"); }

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
  /** The copies of its pages, as files beside the store. */
  #forgotten(sessionId: string): void { for (const p of this.ownWebPages(sessionId)) for (const end of ["txt", "original"]) rmSync(join(this.dir, "web", `${p.id}.${end}`), { force: true }); }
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

  // ── concepts (r59) ─────────────────────────────────────────────────────────
  #draft(r: Row | undefined): ConceptDraft | undefined { return r && ({ ...r, also: JSON.parse(r.also as string) } as unknown as ConceptDraft); }
  setConceptAlso(id: string, also: Part[]): void { this.#run("UPDATE concept_draft SET also = ? WHERE id = ?", JSON.stringify(also), id); }
  addConceptDraft(d: Pick<ConceptDraft, "factoryId" | "part" | "name" | "baseVersion" | "lastIdea" | "also"> & { path(id: string): string }): ConceptDraft {
    const id = newId("d");
    this.#run("INSERT INTO concept_draft (id, factoryId, part, name, path, digest, baseVersion, lastIdea, also, state, createdAt) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, 'open', ?)", id, d.factoryId, d.part, d.name, d.path(id), d.baseVersion, d.lastIdea, JSON.stringify(d.also), this.#now());
    return this.conceptDraft(id)!;
  }
  conceptDraft(id: string): ConceptDraft | undefined { return this.#draft(this.#get("SELECT * FROM concept_draft WHERE id = ?", id)); }
  conceptDrafts(factoryId: string, state?: DraftState): ConceptDraft[] { return this.#all("SELECT * FROM concept_draft WHERE factoryId = ? ORDER BY rowid", factoryId).map((r) => this.#draft(r)!).filter((d) => !state || d.state === state); }
  /** The one draft of a concept being worked on. */
  openConcept(factoryId: string, name: string): ConceptDraft | undefined { return this.#draft(this.#get("SELECT * FROM concept_draft WHERE factoryId = ? AND name = ? AND state = 'open'", factoryId, name)); }
  /** r60 T009: drafts made in an explore space (their place is the space) go to the factory it becomes, with their conversations. One whose name is being worked on there already stays, and is named. */
  moveConcepts(from: string, to: string): { moved: string[]; stayed: string[] } {
    return this.#tx(() => {
      const [moved, stayed]: [string[], string[]] = [[], []];
      for (const d of this.conceptDrafts(from)) {
        if (d.state === "open" && this.openConcept(to, d.name)) { stayed.push(d.name); continue; }
        for (const s of this.conceptSessions(d.id)) this.#run("UPDATE session SET factoryId = ? WHERE id = ?", to, s.id);
        this.#run("UPDATE concept_draft SET factoryId = ? WHERE id = ?", to, d.id);
        moved.push(d.name);
      }
      return { moved, stayed };
    });
  }
  setConceptState(id: string, state: DraftState): void { this.#run("UPDATE concept_draft SET state = ? WHERE id = ?", state, id); }
  setConceptBase(id: string, baseVersion: number): void { this.#run("UPDATE concept_draft SET baseVersion = ? WHERE id = ?", baseVersion, id); }
  ideas(draftId: string): Idea[] { return this.#all("SELECT content FROM concept_idea WHERE draftId = ? ORDER BY CAST(SUBSTR(id, 2) AS INTEGER)", draftId).map((r) => JSON.parse(r.content as string) as Idea); }
  /** What a draft's file says now, and whose each idea is: always changed together. */
  saveIdeas(draftId: string, digest: string, lastIdea: number, ideas: Idea[], answered: { n: number; state: ConceptSuggestion["state"] }[] = []): void {
    this.#tx(() => {
      this.#run("UPDATE concept_draft SET digest = ?, lastIdea = ? WHERE id = ?", digest, lastIdea, draftId);
      this.#run("DELETE FROM concept_idea WHERE draftId = ?", draftId);
      for (const i of ideas) this.#run("INSERT INTO concept_idea (draftId, id, content) VALUES (?, ?, ?)", draftId, i.id, JSON.stringify(i));
      for (const a of answered) this.#run("UPDATE concept_suggestion SET state = ? WHERE draftId = ? AND n = ?", a.state, draftId, a.n);
    });
  }
  conceptSuggestions(draftId: string, state?: ConceptSuggestion["state"]): ConceptSuggestion[] {
    return this.#all("SELECT * FROM concept_suggestion WHERE draftId = ? ORDER BY n", draftId).map((r) => ({ ...(JSON.parse(r.content as string) as ConceptSuggestion), n: r.n as number, draftId, state: r.state as ConceptSuggestion["state"] })).filter((s) => !state || s.state === state);
  }
  /** A reply's whole effect, once: its message and what it suggests. A second time for the same session changes nothing. */
  addReply(draftId: string, sessionId: string, message: Pick<ConceptMessage, "text" | "detail">, suggestions: Omit<ConceptSuggestion, "n" | "draftId" | "state" | "sessionId">[]): void {
    this.#tx(() => {
      if (this.#get("SELECT 1 FROM concept_message WHERE draftId = ? AND sessionId = ? AND \"from\" = 'concept-maker'", draftId, sessionId)) return;
      this.#message(draftId, "concept-maker", message.text, message.detail, sessionId);
      for (const s of suggestions) this.#suggest(draftId, { ...s, sessionId });
    });
  }
  addConceptSuggestions(draftId: string, suggestions: Omit<ConceptSuggestion, "n" | "draftId" | "state">[]): number[] { return this.#tx(() => suggestions.map((s) => this.#suggest(draftId, s))); }
  #suggest(draftId: string, s: Omit<ConceptSuggestion, "n" | "draftId" | "state">): number {
    const n = (this.#get("SELECT COALESCE(MAX(n), 0) + 1 AS n FROM concept_suggestion WHERE draftId = ?", draftId) as { n: number }).n;
    this.#run("INSERT INTO concept_suggestion (draftId, n, state, content) VALUES (?, ?, 'open', ?)", draftId, n, JSON.stringify(s));
    return n;
  }
  setConceptSuggestions(draftId: string, ns: number[], state: ConceptSuggestion["state"]): void { this.#tx(() => { for (const n of ns) this.#run("UPDATE concept_suggestion SET state = ? WHERE draftId = ? AND n = ? AND state = 'open'", state, draftId, n); }); }
  conceptMessages(draftId: string): ConceptMessage[] { return this.#all("SELECT * FROM concept_message WHERE draftId = ? ORDER BY n", draftId).map((r) => ({ ...r, detail: JSON.parse(r.detail as string) }) as unknown as ConceptMessage); }
  #message(draftId: string, from: ConceptMessage["from"], text: string, detail: ConceptMessage["detail"], sessionId: string | null): void {
    this.#run('INSERT INTO concept_message (draftId, n, "from", text, detail, sessionId, at) VALUES (?, (SELECT COALESCE(MAX(n), 0) + 1 FROM concept_message WHERE draftId = ?), ?, ?, ?, ?, ?)', draftId, draftId, from, text, JSON.stringify(detail), sessionId, this.#now());
  }
  /** r60 (FR-032): what a conversation begins with, when a person came from somewhere. */
  addConceptOpening(draftId: string, text: string): void { this.#tx(() => this.#message(draftId, "concept-maker", text, {}, null)); }
  /** One turn of a conversation: a session, and what the person said to begin it. */
  addConceptTurn(draftId: string, turn: object, said?: string): Session {
    const draft = this.conceptDraft(draftId);
    if (!draft) throw new BenchStoreError(`no draft ${draftId}`);
    return this.#tx(() => {
      const s = this.createSession({ kind: "concept", factoryId: draft.factoryId, question: JSON.stringify({ ...turn, draftId }) });
      if (said !== undefined) this.#message(draftId, "person", said, {}, s.id);
      return s;
    });
  }
  /** r60 T100: which model answered; a session that was made for one has it already. */
  answeredBy(id: string, model: string): void { this.#run("UPDATE session SET model = ? WHERE id = ? AND model IS NULL", model, id); }
  /** The models whose words went into a concept's drafts here. `unknown`: one answered before KILN wrote it down. An opinion's model counts once something of it was taken in. */
  conceptModels(factoryId: string, name: string): { models: string[]; unknown: boolean } {
    const all = new Set<string>();
    for (const d of this.conceptDrafts(factoryId).filter((x) => x.name === name)) {
      for (const m of JSON.parse((this.#get("SELECT value FROM setting WHERE key = ?", `concept-models:${d.id}`)?.value as string | undefined) ?? "[]") as string[]) all.add(m);
      for (const s of this.conceptSessions(d.id)) if (s.state === "complete") all.add(s.model ?? "?");
      const taken = new Set(this.conceptSuggestions(d.id, "accepted").map((s) => s.sessionId));
      for (const s of this.conceptSessions(d.id, "opinion")) if (taken.has(s.id)) all.add(s.model ?? "?");
    }
    return { models: [...all].filter((m) => m !== "?"), unknown: all.has("?") };
  }
  beginOpinion(draftId: string, model: string): Session {
    const draft = this.conceptDraft(draftId);
    if (!draft) throw new BenchStoreError(`no draft ${draftId}`);
    return this.createSession({ kind: "opinion", factoryId: draft.factoryId, model, question: JSON.stringify({ draftId }) });
  }
  /** Once for a session, however often its step is done. */
  addOpinion(o: Omit<ConceptOpinion, "at">): void { this.#run("INSERT OR IGNORE INTO concept_opinion (sessionId, draftId, content, at) VALUES (?, ?, ?, ?)", o.sessionId, o.draftId, JSON.stringify(o), this.#now()); }
  opinions(draftId: string): ConceptOpinion[] { return this.#all("SELECT content, at FROM concept_opinion WHERE draftId = ? ORDER BY rowid", draftId).map((r) => ({ ...(JSON.parse(r.content as string) as ConceptOpinion), at: r.at as number })); }
  conceptSessions(draftId: string, kind: "concept" | "opinion" = "concept"): Session[] { return this.sessions({ kind }).filter((s) => s.question !== null && (JSON.parse(s.question) as { draftId?: string }).draftId === draftId); }
  /** R14: the conversation and everything that was only ever suggested. What the person took into the draft, whose it was, and the day's costs stay. */
  forgetConversation(draftId: string): { messages: number; suggestions: number } {
    const sessions = [...this.conceptSessions(draftId), ...this.conceptSessions(draftId, "opinion")], draft = this.conceptDraft(draftId);
    const out = this.#tx(() => {
      if (draft) { const { models, unknown } = this.conceptModels(draft.factoryId, draft.name); this.#run("INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", `concept-models:${draftId}`, JSON.stringify([...models, ...(unknown ? ["?"] : [])])); } // whose words are in the draft stays known: a second opinion is another model's
      this.#run("DELETE FROM concept_opinion WHERE draftId = ?", draftId);
      for (const s of sessions) {
        this.#run("DELETE FROM round WHERE sessionId = ?", s.id);
        this.#run("UPDATE session SET question = NULL, errorDetail = NULL WHERE id = ?", s.id);
      }
      return { messages: this.#run("DELETE FROM concept_message WHERE draftId = ?", draftId), suggestions: this.#run("DELETE FROM concept_suggestion WHERE draftId = ?", draftId) };
    });
    this.#db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    return out;
  }
  /** r59 T045 (R17): one search is about to be made: counted, paid for and its words kept, together and before it leaves. False: the month's limit is reached, and nothing changed. */
  beginSearch(sessionId: string, words: string, perMonth: number, usd: number): boolean {
    return this.#tx(() => {
      if (!this.countSearch(perMonth)) return false;
      this.#run("INSERT INTO search_asked (sessionId, words, at) VALUES (?, ?, ?)", sessionId, words, this.#now());
      this.#run("INSERT INTO usage (day, sessionId, ms, usd) VALUES (?, ?, 0, ?) ON CONFLICT (day, sessionId) DO UPDATE SET usd = usd + excluded.usd", localDay(this.#now()), sessionId, usd);
      return true;
    });
  }
  /** The words that left for the search provider, in order; asked twice, they stand twice. */
  searched(sessionId: string): string[] { return this.#all("SELECT words FROM search_asked WHERE sessionId = ? ORDER BY rowid", sessionId).map((r) => r.words as string); }
  /** One more search this month, unless the limit is reached. Counted before it is made. No words. */
  countSearch(limit: number): boolean {
    const month = localDay(this.#now()).slice(0, 7);
    return this.#run("INSERT INTO search_use (month, count) SELECT ?, 1 WHERE ? > 0 ON CONFLICT (month) DO UPDATE SET count = count + 1 WHERE count < ?", month, limit, limit) === 1;
  }
  searchesThisMonth(): number { return (this.#get("SELECT count FROM search_use WHERE month = ?", localDay(this.#now()).slice(0, 7))?.count as number | undefined) ?? 0; }

  // ── settings ────────────────────────────────────────────────────────────────
  setting(key: "notebookPath" | "notebookKind" | "suggestions" | "remoteKeeper" | "transcriber" | "owner" | "focus" | "focusEnded"): string | undefined { return this.#get("SELECT value FROM setting WHERE key = ?", key)?.value as string | undefined; }
  setSetting(key: "notebookPath" | "notebookKind" | "suggestions" | "remoteKeeper" | "transcriber" | "owner" | "focus" | "focusEnded", value: string): void { this.#run("INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value); }
}
