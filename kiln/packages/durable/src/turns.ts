// r66 (research.md R8): one after another, over all processes of this machine. Two factories, a command and the browser may write to one place at the same moment.
//   · the lock is a write transaction on a small SQLite file, open as long as the turn lasts. The system frees it when its process ends, in whatever way. A lock file with a process number would not do:
//     a number can be given to another program, and then nobody knows whether the holder still lives;
//   · inside of one process turns stay in order;
//   · a turn inside a turn goes on in it, and two of them at once follow each other;
//   · beside the lock lies a folder that is there only during a turn: it says who has it. Found at the start of a turn, it says that the one before was killed.
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { openGuardedSqlite } from "./simple-sqlite.ts";

export interface Writer { who: string; since: number }
export interface TurnOptions {
  who?: string;
  /** What the holder before left, when it was killed. It runs first in this turn; if this is killed too, it runs again. */
  onLeft?: (left: Writer) => Promise<void>;
  /** The work threw. It runs before the turn ends. */
  onFailed?: () => Promise<void>;
}
interface Turn { at: string; open: boolean; /** The last of the turns inside this one. */ last: Promise<unknown>; up: Turn | undefined }

const RETRY_MS = 25, FAIR_MS = 500;
const now = new AsyncLocalStorage<Turn | undefined>();
const queues = new Map<string, Promise<unknown>>();
/** Without a reference here the database would be cleaned up in the middle of a turn, and its lock with it. */
type Lock = ReturnType<typeof openGuardedSqlite>;
const held = new Map<string, Lock>();
let me = "";
/** What others read while they wait for this process. */
export const nameTurns = (who: string): void => { me = who; };

export const turnFolder = (at: string): string => resolve(at);
const lockFile = (at: string): string => `${resolve(at)}.sqlite`, whoFile = (at: string): string => join(resolve(at), "who.json");
const readWho = (at: string): Writer | null => { try { const w = JSON.parse(readFileSync(whoFile(at), "utf8")) as Writer; return typeof w.who === "string" && typeof w.since === "number" ? w : { who: "another KILN process", since: 0 }; } catch { return existsSync(resolve(at)) ? { who: "another KILN process", since: 0 } : null; } };

/** The lock, or null while another has it. */
function take(at: string): Lock | null {
  const db = openGuardedSqlite(lockFile(at)); db.exec("PRAGMA busy_timeout = 0"); // whoever waits does so without holding up this process
  try { db.exec("BEGIN IMMEDIATE"); return db; } catch (e) {
    db.close();
    if (/locked|busy/i.test((e as Error).message)) return null;
    throw e;
  }
}
const free = (db: Lock): void => { try { db.exec("ROLLBACK"); } finally { db.close(); } };
/** Since when this process waits for its turn at a place. */
const waiting = new Map<string, number>();
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const inside = (at: string): Turn | undefined => { for (let t = now.getStore(); t; t = t.up) if (t.at === at && t.open) return t; return undefined; };

/** Is this work in a turn at this place? */
export const hasTurn = (at: string): boolean => inside(resolve(at)) !== undefined;
/** Work that only begins during a turn and is not part of it, as a task that a commit starts. */
export const outsideTurns = <T>(run: () => T): T => now.run(undefined, run);

/** Who writes there now, for a person who waits. Null when nobody does. */
export function whoHasTurn(at: string): Writer | null {
  const who = existsSync(lockFile(at)) ? readWho(at) : null;
  if (!who || held.has(resolve(at))) return who;
  const db = take(at); if (db) free(db);
  return db ? null : who;
}

/** This process waits there: for whom, and since when. Null when it does not. */
export function waitsForTurn(at: string): Writer | null { const since = waiting.get(resolve(at)); return since === undefined ? null : { who: whoHasTurn(at)?.who ?? "another KILN process", since }; }

/** `at`: a path in a folder that is there. The lock is `<at>.sqlite`, and `<at>/` is there during a turn. */
export function takeTurn<T>(at: string, run: () => Promise<T>, o: TurnOptions = {}): Promise<T> {
  at = resolve(at);
  const outer = inside(at);
  if (outer) {
    const mine = outer.last.then(() => within({ at, open: true, last: Promise.resolve(), up: outer }, run));
    outer.last = mine.catch(() => {});
    return mine;
  }
  const mine = (queues.get(at) ?? Promise.resolve()).then(() => alone(at, run, o)), done = mine.catch(() => {});
  queues.set(at, done);
  void done.then(() => { if (queues.get(at) === done) { queues.delete(at); began.delete(at); } });
  return mine;
}
/** To its end, with every turn that began inside. */
async function within<T>(turn: Turn, run: () => Promise<T>): Promise<T> {
  try { return await now.run(turn, run); } finally {
    for (let last; last !== turn.last;) { last = turn.last; await last; }
    turn.open = false;
  }
}
/** Since when this process takes one turn after another there, without a break for others. */
const began = new Map<string, number>();
async function alone<T>(at: string, run: () => Promise<T>, o: TurnOptions): Promise<T> {
  if (Date.now() - (began.get(at) ?? Date.now()) > FAIR_MS) { began.delete(at); await pause(2 * RETRY_MS); }
  let db: Lock | null;
  try { while ((db = take(at)) === null) { if (!waiting.has(at)) waiting.set(at, Date.now()); began.delete(at); await pause(RETRY_MS); } } finally { waiting.delete(at); }
  held.set(at, db);
  if (!began.has(at)) began.set(at, Date.now());
  const turn: Turn = { at, open: true, last: Promise.resolve(), up: now.getStore() };
  try {
    return await within(turn, async () => {
      const left = readWho(at);
      if (left) await o.onLeft?.(left);
      rmSync(at, { recursive: true, force: true });
      mkdirSync(at);
      writeFileSync(`${whoFile(at)}.new`, JSON.stringify({ who: o.who || me || "another KILN process", since: Date.now() } satisfies Writer));
      renameSync(`${whoFile(at)}.new`, whoFile(at));
      try { return await run(); } catch (e) { await o.onFailed?.(); throw e; }
    });
  } finally {
    try { rmSync(at, { recursive: true, force: true }); } finally { held.delete(at); free(db); }
  }
}
