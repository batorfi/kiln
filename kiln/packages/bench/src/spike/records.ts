// r35 T005 (data-model.md): spikes, their commands and what was measured, in the private store. Nothing of this is known to the factory but identifiers and numbers.
import type { Session } from "../store.ts";

export type SpikeState = "open" | "time-up" | "concluded" | "abandoned" | "handed-on";
export type Answer = "yes" | "no" | "partly";
export interface Spike {
  id: string; factoryId: string; /** The repository it is about. */ repo: string; question: string; judgedBy: string; branch: string; /** The commit it began from, and the name that commit had. */ base: string; baseName: string;
  /** Its worktree, until it is removed. */ folder: string | null;
  minutes: number; usedSeconds: number; state: SpikeState; paused: boolean; answer: Answer | null; reportNote: string | null; candidate: string | null; because: string | null;
  /** The person was told what a command can do, and said that they read each one. */ warnedAt: number | null;
  createdAt: number; endedAt: number | null;
}
export type CommandState = "asked" | "allowed" | "refused" | "running" | "done" | "failed" | "stopped" | "interrupted";
export interface MovedBranch { ref: string; from: string | null; to: string | null }
export interface LeftProcess { pid: number; name: string }
export interface Command {
  id: string; spikeId: string; /** None when the person ran it. */ sessionId: string | null; /** The round of the session that asked: one round asks once. */ asked: number | null;
  text: string; purpose: string; state: CommandState; /** The yes covers the same words for the rest of this spike. */ standing: boolean; /** The yes was given earlier, to the same words. */ byStanding: boolean;
  /** Why it was refused, or what ended it. */ because: string | null; commit: string | null; /** Files that changed since the last command that was allowed. */ changed: number;
  minutes: number; /** Of its process group, while it runs. */ pid: number | null; askedAt: number; startedAt: number | null; ms: number | null; exit: number | null; output: string; outputCut: boolean;
  secretFlag: string | null; clearedAt: number | null; /** Other work of KILN went on at the same time. Null: nobody could tell. */ busy: boolean | null; /** Somebody asked for its end; whoever runs it looks here. */ stopAsked: boolean; /** The KILN process that runs it. */ runner: number | null; moved: MovedBranch[]; left: LeftProcess[]; /** Runs of one repeated command share it. */ series: string | null;
}
/** `ran`: KILN's own (time, exit code, size). `output`: found in the output of the runs. */
export interface Measurement { id: string; spikeId: string; name: string; value: string; unit: string | null; commandIds: string[]; found: "ran" | "output"; median: number | null; lowest: number | null; highest: number | null }
export interface Said { n: number; spikeId: string; sessionId: string; text: string; /** The round it was given to the model in. */ round: number | null; at: number }

/** r35 (FR-072): what came with a spike that a colleague handed on. Their runs are theirs: they are shown, and never measured from. */
export interface CameFrom { ref: string; by: string; at: string; runs: { text: string; state: string; exit: number | null; ms: number | null; output?: string; outputCut?: boolean }[]; measured: { name: string; value: string; unit: string | null }[]; leftOut: number }
export type Place = "local" | "private" | "remote";

export class SpikeError extends Error { override name = "SpikeError"; }

export const SPIKE_SCHEMA = `
CREATE TABLE IF NOT EXISTS spike (id TEXT PRIMARY KEY, factoryId TEXT NOT NULL, repo TEXT NOT NULL, question TEXT NOT NULL, judgedBy TEXT NOT NULL, branch TEXT NOT NULL, base TEXT NOT NULL, baseName TEXT NOT NULL, folder TEXT, minutes INTEGER NOT NULL, usedSeconds INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0, answer TEXT, reportNote TEXT, candidate TEXT, because TEXT, warnedAt INTEGER, createdAt INTEGER NOT NULL, endedAt INTEGER);
CREATE TABLE IF NOT EXISTS spike_session (sessionId TEXT PRIMARY KEY REFERENCES session(id), spikeId TEXT NOT NULL REFERENCES spike(id), locality TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS spike_command (id TEXT PRIMARY KEY, spikeId TEXT NOT NULL REFERENCES spike(id), sessionId TEXT, asked INTEGER, text TEXT NOT NULL, purpose TEXT NOT NULL, state TEXT NOT NULL, standing INTEGER NOT NULL DEFAULT 0, byStanding INTEGER NOT NULL DEFAULT 0, because TEXT, "commit" TEXT, changed INTEGER NOT NULL DEFAULT 0, minutes INTEGER NOT NULL, pid INTEGER, askedAt INTEGER NOT NULL, startedAt INTEGER, ms INTEGER, exit INTEGER, output TEXT NOT NULL DEFAULT '', outputCut INTEGER NOT NULL DEFAULT 0, secretFlag TEXT, clearedAt INTEGER, busy INTEGER, stopAsked INTEGER NOT NULL DEFAULT 0, runner INTEGER, moved TEXT NOT NULL DEFAULT '[]', "left" TEXT NOT NULL DEFAULT '[]', series TEXT, UNIQUE (sessionId, asked));
CREATE TABLE IF NOT EXISTS spike_measurement (id TEXT PRIMARY KEY, spikeId TEXT NOT NULL REFERENCES spike(id), name TEXT NOT NULL, content TEXT NOT NULL, UNIQUE (spikeId, name));
CREATE TABLE IF NOT EXISTS spike_rests (spikeId TEXT NOT NULL REFERENCES spike(id), path TEXT NOT NULL, PRIMARY KEY (spikeId, path));
CREATE TABLE IF NOT EXISTS spike_up (spikeId TEXT PRIMARY KEY REFERENCES spike(id), at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spike_from (spikeId TEXT PRIMARY KEY REFERENCES spike(id), content TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS spike_said (spikeId TEXT NOT NULL REFERENCES spike(id), n INTEGER NOT NULL, sessionId TEXT NOT NULL, text TEXT NOT NULL, round INTEGER, at INTEGER NOT NULL, PRIMARY KEY (spikeId, n));
`;
type Row = Record<string, unknown>;
type Value = string | number | null;
/** What the store lends: its connection stays its own. */
export interface Db { get(sql: string, ...v: Value[]): Row | undefined; all(sql: string, ...v: Value[]): Row[]; run(sql: string, ...v: Value[]): number; tx<T>(change: () => T): T; now(): number; id(prefix: string): string; session(id: string): Session | undefined; createSession(s: { kind: "spike" | "deep"; factoryId: string; question?: string; model: string; parentId?: string }): Session }

const NEXT: Record<CommandState, readonly CommandState[]> = {
  asked: ["allowed", "refused"], allowed: ["running", "refused"], running: ["done", "failed", "stopped", "interrupted"], interrupted: ["allowed", "refused"], refused: [], done: [], failed: [], stopped: [],
};
const LIVE: readonly SpikeState[] = ["open", "time-up"];
/** Sleep, or KILN not running: a longer gap between two looks at the clock is not time in use (R8). */
const GAP_MS = 120_000;
export const isLive = (s: Spike): boolean => LIVE.includes(s.state);
export const isWaiting = (c: Command): boolean => c.state === "asked" || c.state === "interrupted";
export const secondsLeft = (s: Spike): number => Math.max(0, s.minutes * 60 - s.usedSeconds);

export class SpikeRecords {
  readonly #db: Db;
  constructor(db: Db) { this.#db = db; }

  // ── spikes ──
  add(s: Pick<Spike, "factoryId" | "repo" | "question" | "judgedBy" | "base" | "baseName" | "minutes" | "candidate"> & { branch(id: string): string; folder(id: string): string }): Spike {
    const id = this.#db.id("sp");
    this.#db.run("INSERT INTO spike (id, factoryId, repo, question, judgedBy, branch, base, baseName, folder, minutes, state, candidate, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)", id, s.factoryId, s.repo, s.question, s.judgedBy, s.branch(id), s.base, s.baseName, s.folder(id), s.minutes, s.candidate, this.#db.now());
    return this.spike(id)!;
  }
  /** It could not be set up: as if it had never been. */
  drop(id: string): void { this.#db.run("DELETE FROM spike_from WHERE spikeId = ?", id); this.#db.run("DELETE FROM spike_rests WHERE spikeId = ?", id); this.#db.run("DELETE FROM spike WHERE id = ?", id); }
  #spike(r: Row | undefined): Spike | undefined { return r && ({ ...r, paused: r.paused === 1 } as unknown as Spike); }
  spike(id: string): Spike | undefined { return this.#spike(this.#db.get("SELECT * FROM spike WHERE id = ?", id)); }
  must(id: string): Spike { const s = this.spike(id); if (!s) throw new SpikeError(`no spike ${id}`); return s; }
  /** The newest first. */
  spikes(o: { live?: boolean } = {}): Spike[] { return this.#db.all("SELECT * FROM spike ORDER BY createdAt DESC, rowid DESC").map((r) => this.#spike(r)!).filter((s) => !o.live || isLive(s)); }
  extend(id: string, minutes: number): Spike {
    return this.#db.tx(() => {
      this.#mustLive(id);
      this.#db.run("UPDATE spike SET minutes = CASE state WHEN 'time-up' THEN MAX(minutes, usedSeconds / 60) ELSE minutes END + ?, state = 'open' WHERE id = ?", minutes, id);
      return this.spike(id)!;
    });
  }
  pause(id: string, paused: boolean): Spike { this.#mustLive(id); this.#db.run("UPDATE spike SET paused = ? WHERE id = ?", paused ? 1 : 0, id); return this.spike(id)!; }
  /** Every command that still waits is withdrawn with it. */
  end(id: string, state: "concluded" | "abandoned" | "handed-on", o: { answer?: Answer; because?: string; reportNote?: string } = {}): Spike {
    return this.#db.tx(() => {
      const s = this.must(id);
      if (s.state === state) return s;
      this.#mustLive(id);
      if (this.commands(id).some((c) => c.state === "running")) throw new SpikeError(`a command of ${id} still runs: stop it first`);
      this.#db.run("UPDATE spike SET state = ?, answer = ?, because = ?, reportNote = ?, endedAt = ? WHERE id = ?", state, o.answer ?? null, o.because ?? null, o.reportNote ?? null, this.#db.now(), id);
      this.#db.run("UPDATE spike_command SET state = 'refused', because = 'the spike ended' WHERE spikeId = ? AND state IN ('asked', 'allowed', 'interrupted')", id);
      return this.spike(id)!;
    });
  }
  setFrom(id: string, f: CameFrom): void { this.#db.run("INSERT INTO spike_from (spikeId, content) VALUES (?, ?)", id, JSON.stringify(f)); }
  cameFrom(id: string): CameFrom | null { const r = this.#db.get("SELECT content FROM spike_from WHERE spikeId = ?", id); return r ? (JSON.parse(r.content as string) as CameFrom) : null; }
  setReport(id: string, noteId: string): void { this.#db.run("UPDATE spike SET reportNote = ? WHERE id = ?", noteId, id); }
  /** Files of the product that the spike changed, as they were where it began. When they change, what it measured may no longer hold. */
  setRests(id: string, paths: string[]): void { this.#db.tx(() => { this.#db.run("DELETE FROM spike_rests WHERE spikeId = ?", id); for (const p of paths) this.#db.run("INSERT INTO spike_rests (spikeId, path) VALUES (?, ?)", id, p); }); }
  rests(id: string): string[] { return this.#db.all("SELECT path FROM spike_rests WHERE spikeId = ? ORDER BY path", id).map((r) => r.path as string); }
  /** The spike whose report this note is. */
  reportedIn(noteId: string): Spike | undefined { return this.#spike(this.#db.get("SELECT * FROM spike WHERE reportNote = ?", noteId)); }
  setFolderGone(id: string): void { this.#db.run("UPDATE spike SET folder = NULL WHERE id = ?", id); }
  setWarned(id: string): void { this.#db.run("UPDATE spike SET warnedAt = COALESCE(warnedAt, ?) WHERE id = ?", this.#db.now(), id); }
  #mustLive(id: string): Spike { const s = this.must(id); if (!isLive(s)) throw new SpikeError(`spike ${id} is ${s.state}`); return s; }

  /** R8: a look at the clock. Adds what passed since the last look, by whichever factory it was made, to every spike that is open and not paused. Returns those whose time is now up. */
  tick(): Spike[] {
    return this.#db.tx(() => {
      const now = this.#db.now(), last = Number(this.#db.get("SELECT value FROM setting WHERE key = 'spikeClock'")?.value ?? now), passed = now - last;
      this.#db.run("INSERT INTO setting (key, value) VALUES ('spikeClock', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", String(passed >= 1000 && passed <= GAP_MS ? last + Math.floor(passed / 1000) * 1000 : passed < 1000 && passed >= 0 ? last : now));
      if (passed < 1000 || passed > GAP_MS) return [];
      this.#db.run("UPDATE spike SET usedSeconds = usedSeconds + MIN(?, MAX(0, (? - createdAt) / 1000)) WHERE state = 'open' AND paused = 0", Math.floor(passed / 1000), now);
      const up = this.#db.all("SELECT * FROM spike WHERE state = 'open' AND usedSeconds >= minutes * 60").map((r) => this.#spike(r)!);
      for (const s of up) { this.#db.run("UPDATE spike SET state = 'time-up' WHERE id = ?", s.id); this.#db.run("INSERT INTO spike_up (spikeId, at) VALUES (?, ?) ON CONFLICT (spikeId) DO UPDATE SET at = excluded.at", s.id, now); }
      return up.map((s) => this.spike(s.id)!);
    });
  }

  /** When its time was last over. */
  upSince(id: string): number | null { return (this.#db.get("SELECT at FROM spike_up WHERE spikeId = ?", id)?.at as number | undefined) ?? null; }

  // ── an agent's work in it ──
  addSession(spikeId: string, task: string, model: string, locality: Place): Session {
    return this.#db.tx(() => {
      const s = this.#mustLive(spikeId), session = this.#db.createSession({ kind: "spike", factoryId: s.factoryId, question: task, model });
      this.#db.run("INSERT INTO spike_session (sessionId, spikeId, locality) VALUES (?, ?, ?)", session.id, spikeId, locality);
      return session;
    });
  }
  sessions(spikeId: string): Session[] { return this.#db.all("SELECT sessionId FROM spike_session WHERE spikeId = ? ORDER BY rowid", spikeId).map((r) => this.#db.session(r.sessionId as string)!); }
  ofSession(sessionId: string): Spike | undefined { const r = this.#db.get("SELECT spikeId FROM spike_session WHERE sessionId = ?", sessionId); return r && this.spike(r.spikeId as string); }
  /** Where its model ran when the person agreed to it. */
  placeOf(sessionId: string): Place | undefined { return this.#db.get("SELECT locality FROM spike_session WHERE sessionId = ?", sessionId)?.locality as Place | undefined; }
  say(spikeId: string, sessionId: string, text: string): void { this.#db.run("INSERT INTO spike_said (spikeId, n, sessionId, text, at) VALUES (?, (SELECT COALESCE(MAX(n), 0) + 1 FROM spike_said WHERE spikeId = ?), ?, ?, ?)", spikeId, spikeId, sessionId, text, this.#db.now()); }
  said(spikeId: string): Said[] { return this.#db.all("SELECT * FROM spike_said WHERE spikeId = ? ORDER BY n", spikeId) as unknown as Said[]; }
  /** What the person said that the model has not heard, given to it in this round. The same round, done again, hears the same. */
  hear(sessionId: string, round: number): Said[] {
    this.#db.run("UPDATE spike_said SET round = ? WHERE sessionId = ? AND round IS NULL", round, sessionId);
    return this.#db.all("SELECT * FROM spike_said WHERE sessionId = ? AND round = ? ORDER BY n", sessionId, round) as unknown as Said[];
  }

  // ── commands ──
  #command(r: Row | undefined): Command | undefined { return r && ({ ...r, standing: r.standing === 1, byStanding: r.byStanding === 1, outputCut: r.outputCut === 1, busy: r.busy === null ? null : r.busy === 1, stopAsked: r.stopAsked === 1, moved: JSON.parse(r.moved as string), left: JSON.parse(r.left as string) } as unknown as Command); }
  command(id: string): Command | undefined { return this.#command(this.#db.get("SELECT * FROM spike_command WHERE id = ?", id)); }
  mustCommand(id: string): Command { const c = this.command(id); if (!c) throw new SpikeError(`no command ${id}`); return c; }
  commands(spikeId: string): Command[] { return this.#db.all("SELECT * FROM spike_command WHERE spikeId = ? ORDER BY rowid", spikeId).map((r) => this.#command(r)!); }
  waiting(): Command[] { return this.#db.all("SELECT c.* FROM spike_command c JOIN spike s ON s.id = c.spikeId WHERE c.state IN ('asked', 'interrupted') AND c.sessionId IS NOT NULL AND s.state IN ('open', 'time-up') ORDER BY c.rowid").map((r) => this.#command(r)!); }
  askedIn(sessionId: string, round: number): Command | undefined { return this.#command(this.#db.get("SELECT * FROM spike_command WHERE sessionId = ? AND asked = ?", sessionId, round)); }
  /** One request of an agent. Asked again for the same round, it is the same request. A standing yes to exactly these words answers it at once. */
  ask(c: { spikeId: string; sessionId: string; round: number; text: string; purpose: string; commit: string | null; changed: number; minutes: number }): Command {
    return this.#db.tx(() => {
      const there = this.askedIn(c.sessionId, c.round);
      if (there) return there;
      const id = this.#db.id("c"), yes = this.#db.get("SELECT 1 FROM spike_command WHERE spikeId = ? AND text = ? AND standing = 1", c.spikeId, c.text) !== undefined;
      this.#db.run('INSERT INTO spike_command (id, spikeId, sessionId, asked, text, purpose, state, byStanding, "commit", changed, minutes, askedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, c.spikeId, c.sessionId, c.round, c.text, c.purpose, yes ? "allowed" : "asked", yes ? 1 : 0, c.commit, c.changed, c.minutes, this.#db.now());
      return this.command(id)!;
    });
  }
  /** The person's own: it needs no yes. */
  addOwn(c: { spikeId: string; text: string; commit: string | null; minutes: number; series?: string }): Command {
    this.#mustLive(c.spikeId);
    const id = this.#db.id("c");
    this.#db.run("INSERT INTO spike_command (id, spikeId, text, purpose, state, \"commit\", minutes, askedAt, series) VALUES (?, ?, ?, '', 'allowed', ?, ?, ?, ?)", id, c.spikeId, c.text, c.commit, c.minutes, this.#db.now(), c.series ?? null);
    return this.command(id)!;
  }
  #move(id: string, to: CommandState): Command {
    const c = this.mustCommand(id);
    if (!NEXT[c.state].includes(to)) throw new SpikeError(c.state === to ? `command ${id} is already ${to}` : `command ${id} is ${c.state}: it cannot become ${to}`);
    this.#db.run("UPDATE spike_command SET state = ? WHERE id = ?", to, id);
    return c;
  }
  /** `seen`: the words the person was shown. */
  allow(id: string, seen: string, standing: boolean): Command {
    return this.#db.tx(() => {
      const c = this.mustCommand(id), s = this.#mustLive(c.spikeId);
      if (c.text !== seen) throw new SpikeError(`command ${id} is not the one you were shown`);
      if (s.warnedAt === null) throw new SpikeError("say first that you read each command before you allow it");
      if (s.state !== "open") throw new SpikeError(`the time of ${s.id} is up: give it more time first, or end it`);
      this.#move(id, "allowed");
      this.#db.run("UPDATE spike_command SET standing = ?, because = NULL WHERE id = ?", standing ? 1 : 0, id);
      return this.command(id)!;
    });
  }
  /** A no counts for this one request. It also ends a yes that the same words had. */
  refuse(id: string, because: string | null): Command {
    return this.#db.tx(() => {
      const c = this.#move(id, "refused");
      this.#db.run("UPDATE spike_command SET because = ? WHERE id = ?", because, id);
      this.#db.run("UPDATE spike_command SET standing = 0 WHERE spikeId = ? AND text = ?", c.spikeId, c.text);
      return this.command(id)!;
    });
  }
  /** The last time the person said no to the same words, before this request. */
  earlierNo(c: Command): Command | undefined { return this.commands(c.spikeId).filter((x) => x.id !== c.id && x.text === c.text && x.state === "refused" && x.askedAt <= c.askedAt).at(-1); }
  /** Saved before anything starts: a command that was begun is never begun again by itself (FR-011). */
  begin(id: string, commit: string, busy: boolean | null): Command {
    return this.#db.tx(() => {
      const c = this.mustCommand(id), s = this.#mustLive(c.spikeId);
      if (s.state !== "open") throw new SpikeError(`the time of ${s.id} is up`);
      if (this.commands(s.id).some((x) => x.state === "running")) throw new SpikeError(`another command of ${s.id} still runs`);
      this.#move(id, "running");
      this.#db.run('UPDATE spike_command SET "commit" = ?, busy = ?, startedAt = ?, runner = ?, stopAsked = 0 WHERE id = ?', commit, busy === null ? null : busy ? 1 : 0, this.#db.now(), process.pid, id);
      return this.command(id)!;
    });
  }
  setPid(id: string, pid: number): void { this.#db.run("UPDATE spike_command SET pid = ? WHERE id = ? AND state = 'running'", pid, id); }
  finish(id: string, r: { state: "done" | "failed" | "stopped"; because: string | null; ms: number; exit: number | null; output: string; outputCut: boolean; secretFlag: string | null; busy: boolean | null; moved: MovedBranch[]; left: LeftProcess[] }): Command {
    return this.#db.tx(() => {
      this.#move(id, r.state);
      this.#db.run('UPDATE spike_command SET because = ?, ms = ?, exit = ?, output = ?, outputCut = ?, secretFlag = ?, busy = CASE WHEN busy = 1 THEN 1 ELSE ? END, moved = ?, "left" = ?, pid = NULL WHERE id = ?', r.because, Math.round(r.ms), r.exit, r.output, r.outputCut ? 1 : 0, r.secretFlag, r.busy === null ? null : r.busy ? 1 : 0, JSON.stringify(r.moved), JSON.stringify(r.left), id);
      return this.command(id)!;
    });
  }
  interrupt(id: string): void { this.#db.tx(() => { this.#move(id, "interrupted"); this.#db.run("UPDATE spike_command SET because = 'KILN was closed while it ran', pid = NULL, standing = 0 WHERE id = ?", id); }); }
  askToStop(id: string): void { this.#db.run("UPDATE spike_command SET stopAsked = 1 WHERE id = ? AND state = 'running'", id); }
  /** The agent's work was stopped: what it still asked for is asked no longer. */
  withdraw(sessionId: string): void { this.#db.run("UPDATE spike_command SET state = 'refused', because = 'the work was stopped' WHERE sessionId = ? AND state IN ('asked', 'allowed', 'interrupted')", sessionId); }
  clear(id: string): void { this.mustCommand(id); this.#db.run("UPDATE spike_command SET clearedAt = ? WHERE id = ?", this.#db.now(), id); }

  // ── what was measured ──
  /** Measured again under the same name, the later one counts. */
  measure(m: Omit<Measurement, "id">): Measurement {
    const s = this.must(m.spikeId);
    if (!isLive(s) && s.state !== "concluded") throw new SpikeError(`spike ${s.id} is ${s.state}`);
    const id = this.#db.id("m");
    this.#db.run("INSERT INTO spike_measurement (id, spikeId, name, content) VALUES (?, ?, ?, ?) ON CONFLICT (spikeId, name) DO UPDATE SET content = excluded.content", id, m.spikeId, m.name, JSON.stringify(m));
    return this.measurements(m.spikeId).find((x) => x.name === m.name)!;
  }
  measurements(spikeId: string): Measurement[] { return this.#db.all("SELECT id, content FROM spike_measurement WHERE spikeId = ? ORDER BY rowid", spikeId).map((r) => ({ ...(JSON.parse(r.content as string) as Measurement), id: r.id as string })); }
}
