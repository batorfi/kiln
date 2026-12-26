// r36: a made record together with requests and tools at chosen minutes, and the trace of it.
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { noteTool, toolsOf } from "#server/insight/tools-file.ts";
import { traceOf, type Trace } from "#server/insight/trace.ts";
import { featureRecord } from "#server/records.ts";
import { ME, min, T0, write, type Story } from "./made-record.ts";

/** Ends at this minute, and took so many. `unit` null: as an older KILN noted it. */
export interface Asked { at: number; unit: number | null; took?: number; role?: string; model?: string; place?: "local" | "remote"; tokens?: [number, number]; usd?: number }
export interface Used { at: number; unit: number; tool: string; ms?: number; failed?: boolean }
export const ask = (hostDir: string, factory: string, row: string, q: Asked): void => appendFileSync(join(hostDir, "events.jsonl"), `${JSON.stringify({ id: "x", type: "model.request-settled", subject: `factory:${factory}`, time: new Date(T0 + q.at * min).toISOString(), actor: "system", data: { role: q.role ?? "worker", servedModel: q.model ?? "small", locality: q.place ?? "local", factory, row, tokens: { input: q.tokens?.[0] ?? 100, output: q.tokens?.[1] ?? 20 }, costUsd: q.usd ?? 0, ...(q.unit === null ? {} : { unit: q.unit, ms: (q.took ?? 1) * min }) } })}\n`);
export const use = (hostDir: string, factory: string, row: string, u: Used): void => noteTool(hostDir, { factory, row, unit: u.unit, tool: u.tool, at: T0 + u.at * min, ms: u.ms ?? 100, failed: u.failed ?? false });
export async function traced(s: Story, o: { requests?: Asked[]; tools?: Used[]; now?: number; running?: boolean; then?: { entry: number; at: number } } = {}): Promise<Trace> {
  const dir = mkdtempSync(join(tmpdir(), "k36-trace-")), store = join(dir, "s"), hostDir = join(dir, "host"), now = T0 + (o.now ?? 10_000) * min; mkdirSync(hostDir);
  try {
    await write(store, s); for (const q of o.requests ?? []) ask(hostDir, "shop", s.feature, q); for (const u of o.tools ?? []) use(hostDir, "shop", s.feature, u);
    const r = (await featureRecord({ store, feature: s.feature, factory: "shop", hostDir, me: ME, now, ...(o.running === undefined ? {} : { running: o.running }) }))!;
    return traceOf(r, toolsOf(hostDir, "shop", s.feature, now), "shop", now);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
