// r69 (FR-017, R2): for how many days the words of a step are kept after its end, for each factory. It belongs to this machine and is no setting of the factory, which can be shared with a team.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { put } from "./trace-settings.ts";

/** 0: only while the step runs. */
export const COURSE_DAYS = 14, MOST_COURSE_DAYS = 90;
export const goodCourseDays = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= MOST_COURSE_DAYS;
const file = (hostDir: string): string => join(hostDir, "courses", "keep.json");
const all = (hostDir: string): Record<string, unknown> => { try { const x = JSON.parse(readFileSync(file(hostDir), "utf8")); return typeof x === "object" && x !== null && !Array.isArray(x) ? x : {}; } catch { return {}; } };
export function courseDays(hostDir: string, factory: string): number { const x = all(hostDir), d = Object.hasOwn(x, factory) ? x[factory] : undefined; return goodCourseDays(d) ? d : COURSE_DAYS; }
export function setCourseDays(hostDir: string, factory: string, days: number, by: string, now = Date.now()): number {
  if (!goodCourseDays(days)) throw new RangeError(`the days are a number from 0 to ${MOST_COURSE_DAYS}`); const was = courseDays(hostDir, factory); if (was === days) return days;
  appendEvent(join(hostDir, "events.jsonl"), { type: "course.kept-changed", subject: `factory:${factory}`, actor: by, data: { factory, from: was, to: days } }, () => now); // first: as with the traces
  put(file(hostDir), Object.fromEntries([...Object.entries(all(hostDir)).filter(([k]) => k !== factory), [factory, days]])); return days;
}
