// r68 T008 (FR-010, FR-015, research R3, R4): the steps that an agent prepared and only a person carries out. They lie in the workshop's store, because the command line, the front door and a person's own terminal are processes of their own.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { WorkshopStore } from "./store.ts";

/** `waits`: for the person. `taken`: a person confirmed it, and it runs; one that stays so was cut off, and nobody knows how far it got. */
export type StepState = "waits" | "taken" | "done" | "refused" | "thrown-away" | "older-state" | "too-old" | "over";
export interface StepText { /** Where it stands, for the person: "Your answer to Q1". */ at: string; text: string }
export interface StepAbout { /** `factory:billing` or `space:legacy-shop`. */ key: string; /** What it is and no other can be. */ place: string; name: string }
export interface Step {
  number: number; client: string; command: string; argv: string[]; cwd: string; about: StepAbout | null; feature: string | null; gate: string | null;
  says: string; costs: string | null; sends: string | null; deletes: string | null; texts: StepText[]; /** Files that the command names, as they were, by the word in `argv`; and what was piped into it. */ files: Record<string, string>; piped: string | null;
  /** What it belongs to, as it was. Null: nothing that could change. */ print: string | null;
  state: StepState; at: number; endsAt: number; endedAt: number | null; endedBy: string | null; answer: string | null;
}
export type NewStep = Omit<Step, "number" | "state" | "at" | "endsAt" | "endedAt" | "endedBy" | "answer">;
export const STEP_MS = 7 * 24 * 3600_000;
const KEPT_MS = 90 * 24 * 3600_000, ANSWER_MOST = 4000;
const SCHEMA = `CREATE TABLE IF NOT EXISTS prepared_step (number INTEGER PRIMARY KEY AUTOINCREMENT, same TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, ends_at INTEGER NOT NULL, ended_at INTEGER, ended_by TEXT, answer TEXT, step TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS prepared_step_state ON prepared_step (state);`;
interface Row { number: number; state: StepState; at: number; ends_at: number; ended_at: number | null; ended_by: string | null; answer: string | null; step: string }
const toStep = (r: Row): Step => ({ ...(JSON.parse(r.step) as NewStep), number: r.number, state: r.state, at: r.at, endsAt: r.ends_at, endedAt: r.ended_at, endedBy: r.ended_by, answer: r.answer });

export class PreparedSteps {
  private readonly db: ReturnType<typeof openGuardedSqlite>;
  constructor(hostDir: string) {
    const file = join(hostDir, "workshop.sqlite"); if (!existsSync(file)) new WorkshopStore(hostDir).close(); // it closes the file to others on this machine
    this.db = openGuardedSqlite(file); this.db.exec(SCHEMA);
  }
  close(): void { this.db.close(); }
  private alone<T>(run: () => T): T { this.db.exec("BEGIN IMMEDIATE"); try { const out = run(); this.db.exec("COMMIT"); return out; } catch (e) { this.db.exec("ROLLBACK"); throw e; } }
  /** The same command for the same state is the same step: asking twice makes no second one. */
  keep(step: NewStep, now: number): { step: Step; fresh: boolean } {
    const same = JSON.stringify([step.client, step.argv, step.cwd, step.about?.place ?? null, step.files, step.piped, step.print]);
    return this.alone(() => {
      const was = this.db.prepare("SELECT * FROM prepared_step WHERE same = ? AND state = 'waits' AND ends_at > ?").get(same, now) as Row | undefined; if (was) return { step: toStep(was), fresh: false };
      this.db.prepare("DELETE FROM prepared_step WHERE ended_at IS NOT NULL AND ended_at < ?").run(now - KEPT_MS);
      const { lastInsertRowid } = this.db.prepare("INSERT INTO prepared_step (same, state, at, ends_at, step) VALUES (?, 'waits', ?, ?, ?)").run(same, now, now + STEP_MS, JSON.stringify(step));
      return { step: this.one(Number(lastInsertRowid))!, fresh: true };
    });
  }
  one(number: number): Step | null { const r = this.db.prepare("SELECT * FROM prepared_step WHERE number = ?").get(number) as Row | undefined; return r ? toStep(r) : null; }
  /** Those that wait, the oldest first; with `all` also those that ended, the newest first. */
  list(all = false): Step[] { return (this.db.prepare(all ? "SELECT * FROM prepared_step ORDER BY number DESC LIMIT 200" : "SELECT * FROM prepared_step WHERE state = 'waits' ORDER BY number").all() as unknown as Row[]).map(toStep); }
  /** Those whose seven days are over. They are given back once, for the record. */
  tooOld(now: number): Step[] { return this.alone(() => { const old = (this.db.prepare("SELECT * FROM prepared_step WHERE state = 'waits' AND ends_at <= ?").all(now) as unknown as Row[]).map(toStep); for (const s of old) this.set(s.number, "waits", "too-old", now, null, null); return old; }); }
  private set(number: number, from: StepState, to: StepState, now: number, by: string | null, answer: string | null): boolean {
    return this.db.prepare("UPDATE prepared_step SET state = ?, ended_at = ?, ended_by = COALESCE(?, ended_by), answer = ? WHERE number = ? AND state = ?").run(to, now, by, answer === null ? null : answer.slice(-ANSWER_MOST), number, from).changes === 1;
  }
  /** A person confirms it. True for one of them only, also when two do so at the same moment. */
  take(number: number, by: string, now: number): boolean { return this.db.prepare("UPDATE prepared_step SET state = 'taken', ended_at = ?, ended_by = ? WHERE number = ? AND state = 'waits' AND ends_at > ?").run(now, by, number, now).changes === 1; }
  finish(number: number, how: "done" | "refused", answer: string, now: number): boolean { return this.set(number, "taken", how, now, null, answer); }
  drop(number: number, why: "thrown-away" | "older-state" | "over", by: string | null, now: number): boolean { return this.set(number, "waits", why, now, by, null); }
}
