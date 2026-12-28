// r63 T010 (FR-050, FR-051, research R11): what a feature may spend on models elsewhere. Before each request the most that it can cost is reserved, in a commit of its own; the real cost replaces it afterwards.
// A reservation that nobody replaced stays, and counts as spent: KILN died in between, or the request ended in a way that does not say what it cost. So the sum can be too high and never too low.
import { randomUUID } from "node:crypto";
import { isActor } from "#contracts/events/grammar.ts";
import { runCommand, Refuse } from "./commands.ts";
import { appendEvent } from "./record/append.ts";
import type { Services } from "./services.ts";
import type { Tx } from "./store.ts";
import { refused, type CommandOutcome, type Purse, type SpendState, type TaskId } from "./types.ts";

/** Filled in at the Roadmap gate, and used when a caller names no limit: a feature without one does not exist. */
export const LIMIT_USD = 5;
export const MOST_LIMIT_USD = 10_000;
export interface SpendDocData {
  feature?: string; limitUsd?: number; spentUsd?: number;
  reserved?: Record<string, { usd: number; unit: TaskId; at: number }>;
  raised?: { by: string; at: number; fromUsd: number; toUsd: number }[];
  /** A step waits here, and what its request can cost. */
  stopped?: { unit: TaskId; at: number; needsUsd: number } | null;
}
const cents = (n: number): number => Math.round(n * 1e6) / 1e6;
const sumOf = (d: SpendDocData): number => cents((d.spentUsd ?? 0) + Object.values(d.reserved ?? {}).reduce((n, r) => n + r.usd, 0));
const stateOf = (d: SpendDocData): SpendState => ({ limitUsd: d.limitUsd!, spentUsd: sumOf(d), ...(d.stopped ? { stopped: { at: d.stopped.at, needsUsd: d.stopped.needsUsd } } : {}) });

export async function openSpend(tx: Tx, feature: string, limitUsd: number): Promise<void> { Object.assign(await tx.doc<SpendDocData>("kiln.spend", feature, {}), { feature, limitUsd, spentUsd: 0, reserved: {}, raised: [], stopped: null }); }
/** Null: this feature has no limit of its own, because a command began it. */
export async function spendOf(s: Pick<Services, "store">, feature: string): Promise<SpendState | null> { const d = await s.store.snapshot<SpendDocData>("kiln.spend", feature); return d?.limitUsd === undefined ? null : stateOf(d); }

/** What one step pays from. `refusedNow` says after a turn that the turn ended here, and not in a fault. */
/** What a step says that ends at the limit instead of waiting there. */
export const AT_LIMIT = "the next request could go over what this feature may spend";
/** `ends`: the step does not wait for a higher limit, so the feature does not stand still because of it. */
export function purseFor(s: Services, feature: string, unit: TaskId, ends = false): Purse & { refusedNow(): boolean } {
  let refusedAt = false;
  return {
    refusedNow: () => { const was = refusedAt; refusedAt = false; return was; },
    reserve: async (mostUsd) => {
      const id = randomUUID(), usd = cents(mostUsd), at = s.now();
      const ok = await s.store.commit(async (tx) => {
        const d = await tx.doc<SpendDocData>("kiln.spend", feature, {}), spent = sumOf(d);
        if (spent + usd <= d.limitUsd!) { d.reserved = { ...d.reserved, [id]: { usd, unit, at } }; d.stopped = null; return true; }
        if (ends) return false;
        if (!d.stopped) await appendEvent(tx, { type: "spend.stopped", subject: feature, at, actor: "factory", cause: `task:${unit}`, data: { feature, unit: Number(unit), spentUsd: spent, limitUsd: d.limitUsd!, needsUsd: usd } });
        d.stopped = { unit, at: d.stopped?.at ?? at, needsUsd: usd };
        return false;
      });
      if (!ok) { refusedAt = true; if (!ends) s.watch.notify(feature); return null; }
      await s.hooks.at("feature.spend-reserved");
      return id;
    },
    settle: (id, costUsd) => s.store.commit(async (tx) => {
      const d = await tx.doc<SpendDocData>("kiln.spend", feature, {}), { [id]: mine, ...others } = d.reserved ?? {};
      if (mine) { d.reserved = others; d.spentUsd = cents((d.spentUsd ?? 0) + Math.max(0, costUsd)); }
    }),
  };
}
/** Until there is room for what the stopped request can cost, or the owner closes. It holds no timer. */
export async function untilRaised(s: Services, feature: string, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    const armed = s.watch.arm(feature);
    let gone = (): void => {};
    try {
      const now = await spendOf(s, feature);
      if (!now?.stopped || now.spentUsd + now.stopped.needsUsd <= now.limitUsd) return;
      await Promise.race([armed.promise.catch(() => {}), new Promise<void>((r) => { gone = () => r(); signal.addEventListener("abort", gone, { once: true }); })]);
      if (s.watch.over) return;
    } finally { armed.disarm(); signal.removeEventListener("abort", gone); }
  }
}
/** A person's answer to the stop, or before one. The same key gives the same answer again. */
export async function raiseLimit(s: Services, key: string, feature: string, toUsd: number, by: string): Promise<CommandOutcome<SpendState>> {
  const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };
  if (!isActor(by) || !/^[^:]+@/.test(by)) return refused("not-authorized", { detail: "only a person can change what a feature may spend" });
  const r = await runCommand<never>(s, key, "spend.raise", { feature, toUsd } as never, async (tx) => {
    const d = await tx.doc<SpendDocData>("kiln.spend", feature, {});
    if (d.limitUsd === undefined) no(`the feature "${feature}" has no limit of its own`);
    if (typeof toUsd !== "number" || !Number.isFinite(toUsd) || toUsd > MOST_LIMIT_USD) no(`the limit is an amount in dollars, at most ${MOST_LIMIT_USD}`);
    if (toUsd <= d.limitUsd!) no(`the limit is $${d.limitUsd} now; name a higher one`);
    const at = s.now(), fromUsd = d.limitUsd!;
    d.raised = [...(d.raised ?? []), { by, at, fromUsd, toUsd }]; d.limitUsd = toUsd;
    await appendEvent(tx, { type: "spend.raised", subject: feature, at, actor: by, cause: key, data: { feature, fromUsd, toUsd } });
    return stateOf(d) as never;
  }, by);
  if (r.status === "applied") s.watch.notify(feature);
  return r as CommandOutcome<SpendState>;
}
