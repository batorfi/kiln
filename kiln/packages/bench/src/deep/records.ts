// r67 (data-model.md): a deep research in the private store: its brief, plan, steps, findings, the versions of its page, and what it may still spend. The factory hears a number and counts, never a word of it.
import { findSecretLike } from "#record/config/secrets.ts";
import type { SourceRow, Session } from "../store.ts";
import { sha256 } from "../store.ts";
import type { Db } from "../spike/records.ts";
import type { Purse } from "#durable/types.ts";
import { briefDigest, DeepError, type Brief, type Length } from "./brief.ts";

export type DeepState = "brief" | "asking" | "planning" | "plan" | "researching" | "writing" | "review" | "revising" | "stopped" | "completed";
export type WhyStopped = "person" | "search" | "model" | "policy" | "cap" | "internal";
export interface Deep {
  id: string; factoryId: string; title: string | null; length: Length; state: DeepState;
  /** Where it goes on when it is stopped. */ was: DeepState | null; why: WhyStopped | null; /** The same in a sentence. */ says: string | null;
  model: string | null; locality: "local" | "private" | "remote" | null; limitUsd: number; restricted: boolean; createdAt: number; endedAt: number | null;
  /** In the knowledge base: the page, and the factory's own. */ kept: Kept | null;
}
export interface Kept { page: string; source: string; version: number; at: number; meaning?: { page: string; source: string } }
export type Decided = "person" | "suggested" | "skipped";
export interface Question { n: number; question: string; why: string; suggestion: string; answer: string | null; decided: Decided | null }
export interface PlanRow { n: number; content: string; /** The words with which a person asked for it. */ asked: string | null; digest: string; approvedAt: number | null }
export type StepState = "running" | "done" | "closed";
/** `closed`: the limit was reached before it was done. */
export interface Step { name: string; sessionId: string; state: StepState }
export interface Finding { n: number; section: number; text: string; source: number; quote: string; questions: number[]; /** Why it does not count. */ dropped: string | null }
export type By = "kiln" | "person";
/** One place of the page. A person's own part is never given to a step for changing. */
export interface Part {
  id: string; /** Of a point about the factory. */ title?: string; text: string; findings: number[]; by: By; kind?: "prose" | "list" | "table" | "code"; /** It states what no source says. */ conclusion?: true; /** Style that KILN could not mend. */ weak?: string;
  /** Words of this part that are highlighted, and the insights or points that lead here. */ passages?: { words: string; for: string }[];
  /** An answer: how sure, and why. */ sure?: string; why?: string;
  /** What it means for the factory: the page and its version, words of it, and whether the finding speaks against it. */ rests?: { part: string; page: string; title: string; version: number; words: string; against: boolean };
}
export interface Version { n: number; from: number | null; by: string; parts: Part[]; digest: string; at: number }
export interface Comment { n: number; version: number; part: string; /** Words of the part that it is about. */ words: string | null; text: string; state: "open" | "answered"; answer: string | null }
/** The share of the limit that finding out may use. The rest is kept, so that there is always a page. */
export const RESEARCH_SHARE = 0.6;

export const DEEP_SCHEMA = `
CREATE TABLE IF NOT EXISTS deep (id TEXT PRIMARY KEY, factoryId TEXT NOT NULL, title TEXT, length TEXT NOT NULL, state TEXT NOT NULL, was TEXT, why TEXT, says TEXT, model TEXT, locality TEXT, limitUsd REAL NOT NULL, restricted INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL, endedAt INTEGER, kept TEXT);
CREATE TABLE IF NOT EXISTS deep_brief (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY (researchId, n));
CREATE TABLE IF NOT EXISTS deep_question (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, question TEXT NOT NULL, why TEXT NOT NULL, suggestion TEXT NOT NULL, answer TEXT, decided TEXT, PRIMARY KEY (researchId, n));
CREATE TABLE IF NOT EXISTS deep_plan (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, content TEXT NOT NULL, asked TEXT, digest TEXT NOT NULL, approvedAt INTEGER, PRIMARY KEY (researchId, n));
CREATE TRIGGER IF NOT EXISTS deep_plan_approved_is_final BEFORE UPDATE ON deep_plan WHEN OLD.approvedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'an approved plan cannot be changed'); END;
CREATE TABLE IF NOT EXISTS deep_step (researchId TEXT NOT NULL REFERENCES deep(id), name TEXT NOT NULL, sessionId TEXT NOT NULL REFERENCES session(id), state TEXT NOT NULL, PRIMARY KEY (researchId, name));
CREATE TABLE IF NOT EXISTS deep_session (sessionId TEXT PRIMARY KEY REFERENCES session(id), researchId TEXT NOT NULL REFERENCES deep(id), step TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS deep_note (researchId TEXT NOT NULL REFERENCES deep(id), step TEXT NOT NULL, name TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY (researchId, step, name));
CREATE TABLE IF NOT EXISTS deep_finding (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, section INTEGER NOT NULL, text TEXT NOT NULL, source INTEGER NOT NULL, quote TEXT NOT NULL, questions TEXT NOT NULL, dropped TEXT, PRIMARY KEY (researchId, n));
CREATE TABLE IF NOT EXISTS deep_version (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, "from" INTEGER, "by" TEXT NOT NULL, parts TEXT NOT NULL, digest TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (researchId, n));
CREATE TRIGGER IF NOT EXISTS deep_version_is_final BEFORE UPDATE ON deep_version BEGIN SELECT RAISE(ABORT, 'a version is never changed'); END;
CREATE TABLE IF NOT EXISTS deep_comment (researchId TEXT NOT NULL REFERENCES deep(id), n INTEGER NOT NULL, version INTEGER NOT NULL, part TEXT NOT NULL, words TEXT, text TEXT NOT NULL, state TEXT NOT NULL, answer TEXT, PRIMARY KEY (researchId, n));
CREATE TABLE IF NOT EXISTS deep_purse (id TEXT PRIMARY KEY, researchId TEXT NOT NULL REFERENCES deep(id), step TEXT NOT NULL, usd REAL NOT NULL, settled INTEGER NOT NULL);
`;
const TABLES = ["deep_purse", "deep_comment", "deep_version", "deep_finding", "deep_note", "deep_session", "deep_step", "deep_plan", "deep_question", "deep_brief", "deep"];
/** From where to where. `stopped` goes back to where it was. */
const NEXT: Record<DeepState, readonly DeepState[]> = {
  brief: ["asking"], asking: ["brief", "planning", "stopped"], planning: ["plan", "brief", "stopped"], plan: ["planning", "brief", "researching"],
  researching: ["writing", "stopped"], writing: ["review", "stopped"], review: ["revising", "writing", "researching", "completed"], revising: ["review", "stopped"],
  stopped: ["asking", "planning", "researching", "writing", "revising", "brief"], completed: ["review"],
};
type Row = Record<string, unknown>;
const cents = (n: number): number => Math.round(n * 1e6) / 1e6;

export class DeepRecords {
  readonly #db: Db; readonly #plain: (sessionIds: string[]) => void;
  /** `forget`: takes the replies and copies of these sessions out of the store. */
  constructor(db: Db, forget: (sessionIds: string[]) => void) { this.#db = db; this.#plain = forget; }

  // ── the research ──
  add(r: { factoryId: string; brief: Brief; limitUsd: number }): Deep {
    return this.#db.tx(() => {
      const last = this.#db.get("SELECT COALESCE(MAX(CAST(SUBSTR(id, 3) AS INTEGER)), 0) AS n FROM (SELECT id FROM deep UNION SELECT value AS id FROM setting WHERE key = 'deepLast')")!.n as number, id = `r-${last + 1}`;
      this.#db.run("INSERT INTO setting (key, value) VALUES ('deepLast', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", id); // a number is never given out twice, also after the last one was dropped
      this.#db.run("INSERT INTO deep (id, factoryId, length, state, limitUsd, createdAt) VALUES (?, ?, ?, 'brief', ?, ?)", id, r.factoryId, r.brief.length, r.limitUsd, this.#db.now());
      this.#db.run("INSERT INTO deep_brief (researchId, n, content) VALUES (?, 1, ?)", id, JSON.stringify(r.brief));
      return this.must(id);
    });
  }
  #deep(r: Row | undefined): Deep | undefined { return r && ({ ...r, restricted: r.restricted === 1, kept: r.kept === null ? null : JSON.parse(r.kept as string) } as unknown as Deep); }
  get(id: string): Deep | undefined { return this.#deep(this.#db.get("SELECT * FROM deep WHERE id = ?", id)); }
  must(id: string): Deep { const d = this.get(id); if (!d) throw new DeepError(`there is no research ${id.slice(0, 40)}`); return d; }
  /** The newest first. */
  all(factoryId?: string): Deep[] { return this.#db.all("SELECT * FROM deep ORDER BY createdAt DESC, rowid DESC").map((r) => this.#deep(r)!).filter((d) => factoryId === undefined || d.factoryId === factoryId); }
  /** Already there: nothing changes. A move that is not allowed throws. */
  move(id: string, to: DeepState, o: { why?: WhyStopped; says?: string } = {}): Deep {
    return this.#db.tx(() => {
      const d = this.must(id);
      if (d.state === to) return d;
      if (!NEXT[d.state].includes(to)) throw new DeepError(`${id} is ${WORDS[d.state]}: this cannot be done now`);
      this.#db.run("UPDATE deep SET state = ?, was = ?, why = ?, says = ?, endedAt = ? WHERE id = ?", to, to === "stopped" ? d.state : null, o.why ?? null, o.says ?? null, to === "completed" ? this.#db.now() : null, id);
      return this.must(id);
    });
  }
  set(id: string, c: Partial<Pick<Deep, "title" | "model" | "locality" | "restricted" | "limitUsd" | "kept">>): void {
    for (const [k, v] of Object.entries(c)) this.#db.run(`UPDATE deep SET ${k} = ? WHERE id = ?`, k === "kept" && v !== null ? JSON.stringify(v) : typeof v === "boolean" ? Number(v) : (v as string | number | null), id);
  }
  /** All of it goes, with what was read for it. What it cost stays counted with the day. */
  drop(id: string): void {
    const d = this.must(id), sessions = this.sessions(id);
    if (d.state === "completed") throw new DeepError(`${id} is completed: take it back first`);
    this.#db.tx(() => { for (const t of TABLES) this.#db.run(`DELETE FROM ${t} WHERE ${t === "deep" ? "id" : "researchId"} = ?`, id); this.#plain(sessions); });
  }

  // ── the brief and its questions ──
  brief(id: string): Brief { return JSON.parse(this.#db.get("SELECT content FROM deep_brief WHERE researchId = ? ORDER BY n DESC LIMIT 1", id)!.content as string) as Brief; }
  /** How often it was changed: a step made for an earlier one is done again. */
  briefNumber(id: string): number { return this.#db.get("SELECT MAX(n) AS n FROM deep_brief WHERE researchId = ?", id)!.n as number; }
  setBrief(id: string, b: Brief): void {
    this.#db.tx(() => {
      const d = this.must(id);
      if (!["brief", "asking", "planning", "plan"].includes(d.state) && !(d.state === "stopped" && ["asking", "planning"].includes(d.was!))) throw new DeepError("its plan is approved: the brief can no longer change");
      if (JSON.stringify(this.brief(id)) === JSON.stringify(b)) return;
      this.#db.run("INSERT INTO deep_brief (researchId, n, content) VALUES (?, ?, ?)", id, this.briefNumber(id) + 1, JSON.stringify(b));
      this.#db.run("UPDATE deep SET length = ?, state = 'brief', was = NULL, why = NULL, says = NULL WHERE id = ?", b.length, id);
      this.#db.run("DELETE FROM deep_question WHERE researchId = ? AND decided IS NULL", id); // asked about other words
    });
  }
  questions(id: string): Question[] { return this.#db.all("SELECT n, question, why, suggestion, answer, decided FROM deep_question WHERE researchId = ? ORDER BY n", id) as unknown as Question[]; }
  /** What a step asked: once. */
  ask(id: string, all: Pick<Question, "question" | "why" | "suggestion">[]): void {
    const from = this.questions(id).at(-1)?.n ?? 0;
    all.forEach((q, i) => this.#db.run("INSERT INTO deep_question (researchId, n, question, why, suggestion) VALUES (?, ?, ?, ?, ?)", id, from + i + 1, q.question, q.why, q.suggestion));
  }
  /** Null: this question is decided already. */
  answer(id: string, n: number, decided: Decided, text?: string): Question | null {
    const q = this.questions(id).find((x) => x.n === n);
    if (!q) throw new DeepError(`there is no question ${n}`);
    const answer = decided === "suggested" ? q.suggestion : decided === "person" ? (text ?? "").trim() : null;
    if (answer === "") throw new DeepError("say something, take the suggestion or leave the question out");
    if (answer !== null && answer.length > 2_000) throw new DeepError("an answer has at most 2,000 characters");
    if (answer !== null && findSecretLike(answer)) throw new DeepError("it holds what looks like a password or a key: take it out before anything is sent");
    return this.#db.run("UPDATE deep_question SET answer = ?, decided = ? WHERE researchId = ? AND n = ? AND decided IS NULL", answer, decided, id, n) === 1 ? this.questions(id).find((x) => x.n === n)! : null;
  }
  skipRest(id: string): void { this.#db.run("UPDATE deep_question SET decided = 'skipped' WHERE researchId = ? AND decided IS NULL", id); }
  digestOfBrief(id: string): string { return briefDigest(this.brief(id), this.questions(id)); }

  // ── the plan ──
  addPlan(id: string, content: string, asked?: string): PlanRow {
    return this.#db.tx(() => {
      if (this.approved(id)) throw new DeepError("its plan is approved: it can no longer change");
      const n = (this.plan(id)?.n ?? 0) + 1;
      this.#db.run("INSERT INTO deep_plan (researchId, n, content, asked, digest) VALUES (?, ?, ?, ?, ?)", id, n, content, asked ?? null, sha256(`${this.digestOfBrief(id)}\n${content}`));
      return this.plan(id)!;
    });
  }
  /** The last one. */
  plan(id: string): PlanRow | undefined { return this.#db.get("SELECT n, content, asked, digest, approvedAt FROM deep_plan WHERE researchId = ? ORDER BY n DESC LIMIT 1", id) as unknown as PlanRow | undefined; }
  approved(id: string): PlanRow | undefined { const p = this.plan(id); return p?.approvedAt ? p : undefined; }
  /** FR-009: only the plan that was shown, for the brief as it is. */
  approve(id: string, digest: string): "approved" | "repeated" | "changed" {
    return this.#db.tx(() => {
      const p = this.plan(id), d = this.must(id);
      if (!p) throw new DeepError(`${id} has no plan yet`);
      if (digest.length < 8 || !p.digest.startsWith(digest) || p.digest !== sha256(`${this.digestOfBrief(id)}\n${p.content}`)) return "changed";
      if (p.approvedAt) return "repeated";
      if (d.state !== "plan") throw new DeepError(`${id} is ${WORDS[d.state]}: there is nothing to approve now`);
      this.#db.run("UPDATE deep_plan SET approvedAt = ? WHERE researchId = ? AND n = ?", this.#db.now(), id, p.n);
      this.#db.run("UPDATE deep SET state = 'researching' WHERE id = ?", id);
      return "approved";
    });
  }

  // ── steps ──
  steps(id: string): Step[] { return this.#db.all("SELECT name, sessionId, state FROM deep_step WHERE researchId = ? ORDER BY rowid", id) as unknown as Step[]; }
  step(id: string, name: string): Step | undefined { return this.steps(id).find((s) => s.name === name); }
  /** Every session it ever had, in their order: they follow each other, so a source keeps its number and a page is fetched once. */
  sessions(id: string): string[] { return this.#db.all("SELECT sessionId FROM deep_session WHERE researchId = ? ORDER BY rowid", id).map((r) => r.sessionId as string); }
  ofSession(sessionId: string): { research: Deep; step: string } | undefined { const r = this.#db.get("SELECT researchId, step FROM deep_session WHERE sessionId = ?", sessionId); return r && { research: this.must(r.researchId as string), step: r.step as string }; }
  /** The session of a step. There is one that can still run, or a new one is made. */
  begin(id: string, name: string, model: string): Session {
    return this.#db.tx(() => {
      const d = this.must(id), now = this.step(id, name), old = now && this.#db.session(now.sessionId);
      if (old && !["stopped", "cancelled", "complete"].includes(old.state)) return old;
      const s = this.#db.createSession({ kind: "deep", factoryId: d.factoryId, model, parentId: this.sessions(id).at(-1) });
      this.#db.run("INSERT INTO deep_step (researchId, name, sessionId, state) VALUES (?, ?, ?, 'running') ON CONFLICT (researchId, name) DO UPDATE SET sessionId = excluded.sessionId, state = 'running'", id, name, s.id);
      this.#db.run("INSERT INTO deep_session (sessionId, researchId, step) VALUES (?, ?, ?)", s.id, id, name);
      return s;
    });
  }
  endStep(id: string, name: string, state: "done" | "closed" = "done"): void { this.#db.run("UPDATE deep_step SET state = ? WHERE researchId = ? AND name = ?", state, id, name); }
  /** To be gone on with: what it knew stays. */
  reopen(id: string, name: string): void { this.#db.run("DELETE FROM deep_step WHERE researchId = ? AND name = ?", id, name); }
  /** To be done again, with nothing that it knew. */
  undoStep(id: string, name: string): void { this.#db.run("DELETE FROM deep_step WHERE researchId = ? AND name = ?", id, name); this.#db.run("DELETE FROM deep_note WHERE researchId = ? AND step = ?", id, name); }
  /** What a step has worked out so far. The first word counts, so a step that is done again after a kill finds it as it was. */
  note<T>(id: string, step: string, name: string): T | undefined { const r = this.#db.get("SELECT content FROM deep_note WHERE researchId = ? AND step = ? AND name = ?", id, step, name); return r && (JSON.parse(r.content as string) as T); }
  notes(id: string, step: string): { name: string; content: unknown }[] { return this.#db.all("SELECT name, content FROM deep_note WHERE researchId = ? AND step = ? ORDER BY rowid", id, step).map((r) => ({ name: r.name as string, content: JSON.parse(r.content as string) as unknown })); }
  keep(id: string, step: string, name: string, content: unknown): boolean { return this.#db.run("INSERT OR IGNORE INTO deep_note (researchId, step, name, content) VALUES (?, ?, ?, ?)", id, step, name, JSON.stringify(content)) === 1; }
  /** The last word counts. */
  put(id: string, step: string, name: string, content: unknown): void { this.#db.run("INSERT INTO deep_note (researchId, step, name, content) VALUES (?, ?, ?, ?) ON CONFLICT (researchId, step, name) DO UPDATE SET content = excluded.content", id, step, name, JSON.stringify(content)); }
  forgetNote(id: string, step: string, name: string): void { this.#db.run("DELETE FROM deep_note WHERE researchId = ? AND step = ? AND name = ?", id, step, name); }
  /** A change of several tables: all of it or nothing. */
  together<T>(change: () => T): T { return this.#db.tx(change); }

  // ── findings ──
  findings(id: string): Finding[] { return this.#db.all("SELECT n, section, text, source, quote, questions, dropped FROM deep_finding WHERE researchId = ? ORDER BY n", id).map((r) => ({ ...r, questions: JSON.parse(r.questions as string) }) as unknown as Finding); }
  addFindings(id: string, all: Omit<Finding, "n">[]): void {
    let n = (this.#db.get("SELECT COALESCE(MAX(n), 0) AS n FROM deep_finding WHERE researchId = ?", id)!.n as number);
    for (const f of all) this.#db.run("INSERT INTO deep_finding (researchId, n, section, text, source, quote, questions, dropped) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, ++n, f.section, f.text, f.source, f.quote, JSON.stringify(f.questions), f.dropped);
  }

  // ── the page ──
  versions(id: string): Version[] { return this.#db.all('SELECT n, "from", "by", parts, digest, at FROM deep_version WHERE researchId = ? ORDER BY n', id).map((r) => ({ ...r, parts: JSON.parse(r.parts as string) }) as unknown as Version); }
  version(id: string, n?: number): Version | undefined { const all = this.versions(id); return n === undefined ? all.at(-1) : all.find((v) => v.n === n); }
  /** The same words again are no new version. */
  addVersion(id: string, parts: Part[], by: string, from?: number): Version {
    const last = this.version(id), text = JSON.stringify(parts), digest = sha256(text);
    if (last?.digest === digest) return last;
    this.#db.run('INSERT INTO deep_version (researchId, n, "from", "by", parts, digest, at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, (last?.n ?? 0) + 1, from ?? last?.n ?? null, by, text, digest, this.#db.now());
    return this.version(id)!;
  }
  comments(id: string, state?: Comment["state"]): Comment[] { return (this.#db.all("SELECT n, version, part, words, text, state, answer FROM deep_comment WHERE researchId = ? ORDER BY n", id) as unknown as Comment[]).filter((c) => !state || c.state === state); }
  addComment(id: string, c: Pick<Comment, "version" | "part" | "words" | "text">): Comment {
    const n = (this.comments(id).at(-1)?.n ?? 0) + 1;
    this.#db.run("INSERT INTO deep_comment (researchId, n, version, part, words, text, state) VALUES (?, ?, ?, ?, ?, ?, 'open')", id, n, c.version, c.part, c.words, c.text);
    return this.comments(id).at(-1)!;
  }
  takeComment(id: string, n: number): boolean { return this.#db.run("DELETE FROM deep_comment WHERE researchId = ? AND n = ? AND state = 'open'", id, n) === 1; }
  answerComment(id: string, n: number, answer: string): void { this.#db.run("UPDATE deep_comment SET state = 'answered', answer = ? WHERE researchId = ? AND n = ?", answer, id, n); }

  // ── what it may spend (R6) ──
  /** With what is reserved: a reservation that a kill left over counts as spent, so the sum can be too high and never too low. */
  spent(id: string): number { return cents(this.#db.get("SELECT COALESCE(SUM(usd), 0) AS usd FROM deep_purse WHERE researchId = ?", id)!.usd as number); }
  /** What a step may still use. Finding out leaves the rest for writing. */
  left(id: string, step: string): number { return cents(this.must(id).limitUsd * (/^(?:write|read-again|around|meaning|revise)/.test(step) ? 1 : RESEARCH_SHARE) - this.spent(id)); }
  /** False: there is no room for it. */
  pay(id: string, step: string, usd: number, settled = true): string | null {
    return this.#db.tx(() => {
      if (cents(usd) > this.left(id, step)) return null;
      const pay = this.#db.id("y");
      this.#db.run("INSERT INTO deep_purse (id, researchId, step, usd, settled) VALUES (?, ?, ?, ?, ?)", pay, id, step, cents(usd), settled ? 1 : 0);
      return pay;
    });
  }
  purse(id: string, step: string): Purse {
    return { reserve: async (usd) => this.pay(id, step, usd, false), settle: async (pay, usd) => { this.#db.run("UPDATE deep_purse SET usd = ?, settled = 1 WHERE id = ? AND settled = 0", cents(Math.max(0, usd)), pay); } };
  }
  raise(id: string, toUsd: number): void {
    const { limitUsd } = this.must(id);
    if (!Number.isFinite(toUsd) || toUsd <= limitUsd || toUsd > 100) throw new DeepError(`the limit is $${limitUsd.toFixed(2)}: name a higher one, at most $100`);
    this.set(id, { limitUsd: toUsd });
  }
}
/** For a person. */
export const WORDS: Record<DeepState, string> = { brief: "a brief", asking: "a brief that KILN asks about", planning: "being planned", plan: "a plan that waits for a yes", researching: "being researched", writing: "being written", review: "waiting for a review", revising: "being revised", stopped: "stopped", completed: "completed" };
export type { SourceRow };
