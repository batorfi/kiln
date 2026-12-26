// r36: a record with entries at chosen minutes, so that every time in a test can be worked out by hand. It is written with KILN's own `appendEvent`, which refuses what the catalog does not allow.
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "#durable/library/open.ts";
import { appendEvent } from "#durable/record/append.ts";
import { featureRecord, type FeatureRecord } from "#server/records.ts";

export const T0 = Date.UTC(2026, 11, 14), ME = "human@anna", min = 60_000, D = "a".repeat(64);
export interface Made { minute: number; type: string; subject: string; actor: string; data: object; run: string | null }
/** One feature, entry by entry. Each call says when, in minutes. */
export class Story {
  readonly all: Made[] = []; private unit = 100; private readonly rounds = new Map<string, number>(); readonly feature: string;
  constructor(feature = "retry") { this.feature = feature; }
  put(minute: number, type: string, data: object, o: { subject?: string; actor?: string; run?: string | null } = {}): this { this.all.push({ minute, type, subject: o.subject ?? this.feature, actor: o.actor ?? "factory", data, run: o.run === undefined ? `run:${this.feature}` : o.run }); return this; }
  open(minute: number, key: string): string { const round = (this.rounds.get(key) ?? 0) + 1; this.rounds.set(key, round); const id = `gate:${this.feature}:${key}:${round}`; this.put(minute, "gate.opened", { briefRef: D, gateKey: key, flow: "v2", round }, { subject: id }); return id; }
  settle(minute: number, key: string, move = "approve", by = ME): this { const id = `gate:${this.feature}:${key}:${this.rounds.get(key)}`; return this.put(minute, "gate.settled", { key: `m:${id}`, move, decidedBy: by }, { subject: id, actor: by }); }
  gate(from: number, to: number, key: string, move = "approve", by = ME): this { this.open(from, key); return this.settle(to, key, move, by); }
  admit(minute: number, applies: Record<string, boolean> = { "2a-experience": true, "6a-ui-review": true }): this { return this.put(minute, "walk.admitted", { gate: `gate:${this.feature}:gate0:1`, required: [], cap: 2, overrideTriage: false, applicability: Object.fromEntries(Object.entries(applies).map(([k, a]) => [k, { applies: a, why: "rule" }])), skipped: [], flow: "v2" }); }
  back(minute: number, from: string, target: string, recross: string[], kind = "reject"): this { return this.put(minute, "walk.returned", { from, round: this.rounds.get(from), kind, target, recross, noteRef: `move:gate:${this.feature}:${from}:${this.rounds.get(from)}#note`, noteDigest: D }); }
  begin(minute: number, label: string, real = false): number { const unit = ++this.unit; this.put(minute, "unit.queued", { unit, label, owner: "task:1" }, { subject: `unit:${unit}` }); return this.again(minute, unit, label, real); }
  again(minute: number, unit: number, label: string, real = false): number { this.put(minute, "unit.started", { unit, label, owner: "task:1", roleVersion: real ? 1 : null }, { subject: `unit:${unit}` }); return unit; }
  end(minute: number, unit: number, label: string): this { return this.put(minute, "unit.settled", { unit, label, owner: "task:1" }, { subject: `unit:${unit}` }); }
  step(from: number, to: number, label: string): this { return this.end(to, this.begin(from, label), label); }
  lane(minute: number, unit: number, on: boolean, why?: "owner-restart"): this { return on ? this.put(minute, "lane.acquired", { holder: unit, model: "m", hold: false }, { subject: "lane" }) : this.put(minute, "lane.released", { holder: unit, ...(why ? { reason: why } : {}) }, { subject: "lane" }); }
  start(minute: number): this { return this.put(minute, "server.started", { contract: 1, libraryVersion: "1.0.0" }, { subject: "factory", actor: "system", run: null }); }
}
/** Its entries go in as they were called, not sorted: a story that is out of order is a fault of the test, and the record would move its times. Several stories are laid into each other. */
export async function write(store: string, ...stories: Story[]): Promise<void> {
  for (const s of stories) s.all.forEach((e, i) => { if (i > 0 && e.minute < s.all[i - 1]!.minute) throw new Error(`minute ${e.minute} (${e.type}) comes after ${s.all[i - 1]!.minute}`); });
  const all = stories.length === 1 ? stories[0]!.all : stories.flatMap((s) => s.all).map((e, i) => ({ e, i })).sort((a, b) => a.e.minute - b.e.minute || a.i - b.i).map((x) => x.e);
  const st = await openStore({ dir: store, now: Date.now, kinds: [] } as never); await st.commit(async (tx) => { for (const e of all) await appendEvent(tx, { type: e.type, subject: e.subject, at: T0 + e.minute * min, actor: e.actor, cause: "made", correlation: e.run, data: e.data }); }); await st.close();
}
export async function told(s: Story, o: { requests?: number[]; running?: boolean } = {}): Promise<FeatureRecord> {
  const dir = mkdtempSync(join(tmpdir(), "k36-made-")), store = join(dir, "s"), hostDir = join(dir, "host"); mkdirSync(hostDir);
  try {
    await write(store, s);
    for (const m of o.requests ?? []) appendFileSync(join(hostDir, "events.jsonl"), `${JSON.stringify({ seq: 1, type: "model.request-settled", subject: "factory:shop", time: new Date(T0 + m * min).toISOString(), actor: "system", data: { role: "worker", servedModel: "m", locality: "local", factory: "shop", row: s.feature, tokens: { input: 1, output: 1 }, costUsd: 0 } })}\n`);
    return (await featureRecord({ store, feature: s.feature, factory: "shop", hostDir, me: ME, ...(o.running === undefined ? {} : { running: o.running }) }))!;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
