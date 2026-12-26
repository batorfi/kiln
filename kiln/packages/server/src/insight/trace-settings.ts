// r36 T030, T035 (FR-043, FR-050, research R12): what is kept of traces on this machine, and whether they go to a program beside KILN. It belongs to this machine and not to the settings of a factory, which can be shared with a team.
// Beside it, for each factory, stands how far the sending came. The two are apart, so that a sending that ends late can never turn on again what a person turned off.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";

export const KEEP_DAYS = 90, MOST_DAYS = 3650, PORT = 4318;
export type Host = "127.0.0.1" | "::1";
export interface TraceSettings { on: boolean; host: Host; port: number; /** Who changed it last, and when. */ by: string | null; at: number | null; /** What was in the record already when it was turned on: only what is after it goes. */ from: number; keepDays: number }
const file = (hostDir: string): string => join(hostDir, "traces", "export.json"), FIRST: TraceSettings = { on: false, host: "127.0.0.1", port: PORT, by: null, at: null, from: 0, keepDays: KEEP_DAYS };
export const goodPort = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 65_535;
export const goodDays = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= MOST_DAYS;
const object = (path: string): Record<string, unknown> => { try { const x = JSON.parse(readFileSync(path, "utf8")); return typeof x === "object" && x !== null && !Array.isArray(x) ? x : {}; } catch { return {}; } };
/** Written beside it and then put in its place, so nobody reads half of it. */
export function put(path: string, value: object): void { mkdirSync(dirname(path), { recursive: true, mode: 0o700 }); const to = `${path}.${process.pid}.new`; writeFileSync(to, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 }); renameSync(to, path); }

/** A file that cannot be read, or an address that is not on this machine, sends nothing. */
export function traceSettings(hostDir: string, factory: string): TraceSettings {
  const all = object(file(hostDir)), x = (Object.hasOwn(all, factory) ? all[factory] : {}) as Partial<TraceSettings>, here = (x?.host === "127.0.0.1" || x?.host === "::1") && goodPort(x.port);
  return { on: x?.on === true && here && Number.isSafeInteger(x.from), host: here ? x.host! : FIRST.host, port: here ? x.port! : FIRST.port, by: typeof x?.by === "string" ? x.by : null, at: Number.isSafeInteger(x?.at) ? x.at! : null, from: Number.isSafeInteger(x?.from) ? x.from! : 0, keepDays: goodDays(x?.keepDays) ? x.keepDays : KEEP_DAYS };
}
/** Those for which something was set here. */
export const factoriesWithTraces = (hostDir: string): string[] => Object.keys(object(file(hostDir)));
/** Changes it, and notes who did in the workshop's events. */
export function setTraces(hostDir: string, factory: string, change: Partial<Pick<TraceSettings, "on" | "host" | "port" | "from" | "keepDays">>, by: string, now = Date.now()): TraceSettings {
  const all = object(file(hostDir)), was = traceSettings(hostDir, factory), sends = "on" in change || "port" in change || "host" in change, next: TraceSettings = { ...was, ...change, ...(sends ? { by, at: now } : {}) };
  if (!goodPort(next.port) || !goodDays(next.keepDays) || (next.host !== "127.0.0.1" && next.host !== "::1")) throw new RangeError("this is not a setting for traces");
  appendEvent(join(hostDir, "events.jsonl"), { type: "trace.settings-changed", subject: `factory:${factory}`, actor: by, data: { factory, export: next.on ? "on" : "off", port: next.port, keepDays: next.keepDays } }, () => now); // first: a change that nobody can look up is worse than one that was noted and not made
  put(file(hostDir), Object.fromEntries([...Object.entries(all).filter(([k]) => k !== factory), [factory, next]])); return next;
}
