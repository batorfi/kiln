// The board of this machine, played in memory (r66).
import { circle, over, type OnBoard } from "#contracts/meetings.ts";
import type { OthersApi, PairTrial, TellRow } from "#durable/types.ts";

/** A feature of another factory. */
export const other = (x: Partial<OnBoard> = {}): OnBoard => ({ store: "/other", feature: "vouchers", factory: "shop-web", project: "p", projectName: "shop", title: "Vouchers", repo: "/r", branch: "v", head: null, base: "b", baseName: "main", documents: "specs/002-vouchers", gate: "5-checkpoint", gateName: "Implementation", place: 7, places: 12, round: 1, state: "working", task: 4, of: 9, built: false, planned: [{ path: "src/retry.ts", task: { n: 3, title: "Show the voucher", built: 7 } }], changed: ["src/retry.ts"], waitsFor: null, began: 1, since: 1, at: 1, ...x });
/** A board in memory, with these rows of others. */
export function playedBoard(others: OnBoard[]): OthersApi & { told: TellRow[][]; others: OnBoard[]; quietOnes: string[]; results: { by: { store: string; feature: string }; trial: PairTrial }[]; mine: Map<string, OnBoard>; becomes(rows: OnBoard[]): void } {
  const waiting = new Set<() => void>();
  const mine = new Map<string, OnBoard>(), b = { told: [] as TellRow[][], others, quietOnes: [] as string[], mine,
    tell: async (rows: TellRow[], all?: boolean) => { b.told.push(rows); if (all) mine.clear(); for (const r of rows) mine.set(r.feature, { ...r, store: "/me", factory: "shop", project: "p", projectName: "shop", repo: "/r", waitsFor: mine.get(r.feature)?.waitsFor ?? null }); },
    see: async () => ({ store: "/me", factory: "shop", project: "p", projectName: "shop", all: [...mine.values(), ...b.others], quiet: b.quietOnes }),
    wait: async (feature: string, o: { store: string; feature: string }) => {
      const rows = [...mine.values(), ...b.others], me = mine.get(feature)!, to = rows.find((r) => r.store === o.store && r.feature === o.feature); if (!to) return "unknown" as const; if (over(to.state)) return "over" as const;
      const chain = circle(me, o, (f) => rows.find((r) => r.store === f.store && r.feature === f.feature)?.waitsFor ?? null); if (chain) return { circle: chain.map((c) => rows.find((r) => r.store === c.store && r.feature === c.feature)!) };
      me.waitsFor = { store: to.store, feature: to.feature, title: to.title, factory: to.factory }; return "done" as const; },
    unwait: async (feature: string) => { const m = mine.get(feature); if (m) m.waitsFor = null; },
    /** Another process changes the board. */
    becomes: (rows: OnBoard[]) => { b.others = rows; for (const w of [...waiting]) w(); },
    changed: (signal: AbortSignal) => new Promise<void>((r) => { if (signal.aborted) return r(); const done = (): void => { waiting.delete(done); r(); }; waiting.add(done); signal.addEventListener("abort", done, { once: true }); }),
    results: [] as { by: { store: string; feature: string }; trial: PairTrial }[], found: async (feature: string, trial: PairTrial) => { b.results.unshift({ by: { store: "/me", feature }, trial }); }, foundBy: async (feature: string) => b.results.filter((r) => r.by.feature !== feature && r.trial.other.feature === feature),
    quiet: async (p: string, on: boolean) => { b.quietOnes = on ? [...b.quietOnes, p] : b.quietOnes.filter((x) => x !== p); } };
  return b;
}
