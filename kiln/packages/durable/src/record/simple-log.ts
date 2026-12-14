// r25 (research.md R2b/R2c, a correction found while implementing): the supervisor's own store does NOT reuse
// `factory.ts`'s `openFactory` — that composition root is deeply wired to gates, walks, roadmap and wiki, none
// of which the supervisor needs. What the registry, worktree records, and the host scheduler's own audit trail
// actually need is far smaller: a few simple tables (SQLite, the SAME `node:sqlite` primitive `owner-lock.ts`
// already uses directly) plus an append-only event log for `kiln check record`'s own catalog-dead-type scanner
// to recognize as committed. This file is that log — generic, reusable by BOTH `host` and `workshop` (neither
// imports the other; both already import `durable`), using the SAME event envelope shape (`type`, `subject`,
// `actor`, `cause`, `data`) every other committed event already has, and the SAME `uuid7(time, seq)` id scheme
// (`contracts/src/events/id.ts`) — `seq` is this log's own line count, so ids still sort by (time, seq).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { uuid7 } from "#contracts/events/id.ts";

export interface SimpleLogEvent {
  id: string;
  time: string;
  type: string;
  subject: string;
  actor: string;
  cause?: string;
  data: unknown;
}

/** Appends one event to `logPath` (created, with its directory, on first use). Returns the event actually
 * written, with its own `id`/`time` filled in. */
export function appendEvent(logPath: string, event: { type: string; subject: string; actor: string; cause?: string; data: unknown }, now: () => number = Date.now): SimpleLogEvent {
  mkdirSync(dirname(logPath), { recursive: true });
  const seq = existsSync(logPath) ? readFileSync(logPath, "utf8").split("\n").filter((l) => l.trim() !== "").length : 0;
  const nowMs = now();
  const full: SimpleLogEvent = { id: uuid7(nowMs, seq), time: new Date(nowMs).toISOString(), ...event };
  appendFileSync(logPath, `${JSON.stringify(full)}\n`);
  return full;
}

/** Every event ever appended to `logPath`, in order — `[]` when the log does not exist yet (never created by a read). */
export function readEvents(logPath: string): SimpleLogEvent[] {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as SimpleLogEvent);
}
