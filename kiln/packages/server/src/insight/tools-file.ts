// r36 T030 (FR-043, research R8): which tools the steps of a feature used, and when. One file per feature in the workshop's folder, a line per use: step, tool, begin, how long, whether it failed. Never what it was asked or what it answered.
// It is telemetry: no gate, decision or measure reads it, it may be lost, and it ages out. So nothing that goes wrong here may stop a step.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex } from "#durable/canonical.ts";
import { traceSettings } from "./trace-settings.ts";

export interface ToolUse { unit: number; tool: string; at: number; ms: number; failed: boolean }
export interface ToolsKept { uses: ToolUse[]; /** They were kept until then. */ goneAt: number | null }
const DAY = 86_400_000;

/** The name itself where it is a plain one. Otherwise, and where a disk could take two names for one, a number of it. */
const plain = (name: string): string => /^[a-z0-9][a-z0-9_-]{0,79}(\.[a-z0-9_-]{1,20})*$/.test(name) ? name : `x-${sha256Hex(name).slice(0, 24)}`;
export const tracesDir = (hostDir: string, factory: string): string => join(hostDir, "traces", plain(factory.replaceAll(".", "_") === factory ? factory : `${factory}/`));
export const toolsPath = (hostDir: string, factory: string, feature: string): string => join(tracesDir(hostDir, factory), `${plain(feature)}.jsonl`);

/** Never throws: a full disk costs the line, and not the step. */
export function noteTool(hostDir: string, r: { factory: string; row: string } & ToolUse): void {
  try {
    const file = toolsPath(hostDir, r.factory, r.row), line = `${JSON.stringify({ unit: r.unit, tool: r.tool, at: r.at, ms: r.ms, failed: r.failed })}\n`;
    try { appendFileSync(file, line, { mode: 0o600 }); } catch { mkdirSync(tracesDir(hostDir, r.factory), { recursive: true, mode: 0o700 }); appendFileSync(file, line, { mode: 0o600 }); }
  } catch { /* told nowhere: the trace is shorter by it */ }
}
const whole = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
function read(file: string): { uses: ToolUse[]; gone: number | null } {
  const uses: ToolUse[] = []; let gone: number | null = null, text = ""; try { text = readFileSync(file, "utf8"); } catch { return { uses, gone }; }
  for (const line of text.split("\n")) { if (line === "") continue; try { const x = JSON.parse(line); if (whole(x?.gone)) gone = x.gone; else if (whole(x?.unit) && whole(x.at) && whole(x.ms) && typeof x.tool === "string") uses.push({ unit: x.unit, tool: x.tool, at: x.at, ms: x.ms, failed: x.failed === true }); } catch { /* half a line, from a stop in the middle of it */ } }
  return { uses, gone };
}
const lastOf = (uses: readonly ToolUse[]): number => uses.reduce((n, u) => Math.max(n, u.at + u.ms), 0);
/** What is too old is not told, also when nobody has taken it away yet. */
export function toolsOf(hostDir: string, factory: string, feature: string, now = Date.now()): ToolsKept {
  const { uses, gone } = read(toolsPath(hostDir, factory, feature)), until = lastOf(uses) + traceSettings(hostDir, factory).keepDays * DAY;
  return uses.length > 0 && until <= now ? { uses: [], goneAt: until } : { uses, goneAt: gone };
}
/** Takes away what is older than it is to be kept: all tools of a feature at once, so many days after the last one. The day stays in the file. Never throws. */
export function ageOut(hostDir: string, factory: string, now = Date.now()): number {
  let n = 0; const dir = tracesDir(hostDir, factory), keep = traceSettings(hostDir, factory).keepDays * DAY; if (!existsSync(dir)) return 0;
  try {
    for (const name of readdirSync(dir)) try {
      const file = join(dir, name); if (!name.endsWith(".jsonl") || statSync(file).mtimeMs + keep > now) continue;
      const { uses } = read(file); if (uses.length === 0 || lastOf(uses) + keep > now) continue;
      writeFileSync(`${file}.new`, `${JSON.stringify({ gone: lastOf(uses) + keep })}\n`, { mode: 0o600 }); renameSync(`${file}.new`, file); n++;
    } catch { /* the next look finds it again */ }
  } catch { /* as above */ }
  return n;
}
