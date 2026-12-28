// r64 (FR-007 to FR-009, research R5): what belongs with a page that was just added. A consumer of the record, so no gate, step or addition waits for it, and a model that fails holds up nothing.
import type { Event } from "#contracts/events/types.ts";
import type { Factory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { RelatedReadDocData } from "#durable/types.ts";
import { whereRuns } from "#workers/conversation.ts";
import { ensureVault, gitWith, inTurn } from "../vault.ts";
import { KeeperFailed } from "../keeper.ts";
import { candidates, checked, readList, tellJudge, tellList, type Found } from "./ask.ts";
import { asChange, change, decidedBefore, follow, namesRestricted, type Place } from "./decide.ts";
import { wordsIn } from "./likely.ts";
import { askUnit } from "./unit.ts";
import { digestOf, pageKey, takesLines, viewOf, type Own, type Vaults, type View, wordsDigest } from "./view.ts";

export interface Linking { f: Factory; vaults: Vaults; storeDir: string; /** The model of the role `page-linker`, as it is set now. Null: none, and nothing is linked. */ model: () => string | null; /** What this factory asked of models so far, from the log of its workshop. Left out: nothing is known of times and costs. */ requests?: () => ModelRequest[] }
export interface ModelRequest { unit: number | null; role: string; model: string; /** Tokens that it answered with. */ answered: number; ms: number | null; usd: number }
export interface Added { from: string; scope: Own; pages: string[] }
const KINDS = new Set(["wiki.ingest-completed", "wiki.answer-filed", "wiki.digest-added", "wiki.page-edited"]), MOST_TRIES = 2;
type Told = { unit?: string; commit?: string | null };
/** An addition is known by the unit that wrote it, and a person's page by its commit. */
const fromOf = (e: Event): string | null => { const d = e.data as Told; return !KINDS.has(e.type) || !d.commit ? null : e.type === "wiki.page-edited" ? `page-${d.commit.slice(0, 12)}` : (d.unit ?? null); };
/** The pages that are new with this commit, in whichever of the two bases it is. A page that only got another name is not new. */
export async function newIn(vaults: Vaults, e: Event): Promise<Added | null> {
  const from = fromOf(e), commit = (e.data as Told).commit; if (from === null || !/^[0-9a-f]{7,64}$/.test(commit ?? "")) return null;
  for (const scope of ["factory", "workshop"] as const) {
    const r = await gitWith(vaults[scope], ["show", "--format=", "--name-only", "-z", "-M", "--diff-filter=A", commit!, "--", "pages"]);
    if (r.code === 0) return { from, scope, pages: r.out.split("\0").filter((p) => /^pages\/.+\.md$/.test(p)).map((p) => p.slice("pages/".length, -3)) };
  }
  return null;
}
const recordOf = (storeDir: string): Promise<Event[]> => withReader(storeDir, (r) => collect(readRecord(fromReader(r))));
/** How often an addition was looked at, and whether the last time led to an answer. */
export function triesOf(all: readonly Event[], from: string): { n: number; failed: boolean } { const mine = all.filter((e) => e.type === "wiki.related-found" && (e.data as { from: string }).from === from); return { n: mine.length, failed: (mine.at(-1)?.data as { failed?: boolean } | undefined)?.failed === true }; }

/** Asks about one page, in two short requests. What may be sent is looked at right before each of them. Null: there is nothing to ask. */
export async function askAbout(d: Linking, scope: Own, me: string, o: { key: string; model: string; look?: string; made?: (id: number) => void; /** Pages that need no asking. */ not?: (other: string) => boolean }, signal?: AbortSignal): Promise<{ others: string[]; text: string } | null> {
  const elsewhere = whereRuns(o.model) !== "local", now = async (): Promise<View> => viewOf(d.vaults, scope, d.storeDir), ask = (step: "list" | "judge", told: string): Promise<string> => askUnit(d.f, d.storeDir, { key: `${o.key}:${step}`, step, model: o.model, workspace: d.vaults[scope], told, ...(o.look ? { look: o.look } : {}), ...(o.made ? { made: o.made } : {}) }, signal);
  let v = await now(); const c = candidates(v, wordsIn([...v.pages.values()]), me, elsewhere, o.not); if (!c) return null;
  const more = c.list.length === 0 ? [] : (readList(c, await ask("list", tellList(v, me, c))) ?? []);
  v = await now(); const others = [...c.near, ...more].filter((n) => v.pages.has(n) && !(elsewhere && v.closed.has(n)));
  if (others.length === 0 || !v.pages.has(me) || (elsewhere && v.closed.has(me))) return null;
  return { others, text: await ask("judge", tellJudge(v, me, others)) };
}

const atWork = new WeakMap<Factory, Set<string>>();
const runningIn = (f: Factory): Set<string> => { let s = atWork.get(f); if (!s) atWork.set(f, (s = new Set())); return s; };
/** Whether KILN looks at this addition now. */
export const isLooking = (f: Factory, unit: string): boolean => runningIn(f).has(unit);
/** Looks at one addition. Again after a kill it finds its units and its decisions as they were. */
export async function linkAdded(d: Linking, a: Added, n: number, signal?: AbortSignal): Promise<void> {
  const model = d.model(), place: Place = { f: d.f, vaults: d.vaults, scope: a.scope, storeDir: d.storeDir }, vault = d.vaults[a.scope], busy = a.from, running = runningIn(d.f);
  if (!model || running.has(busy)) return;
  running.add(busy);
  try {
    let dropped = 0, failed = false; const done = new Set<string>(), units = new Set<number>(), start = await viewOf(d.vaults, a.scope, d.storeDir), mine = a.pages.filter((p) => takesLines(start, p));
    if (mine.length === 0) return;
    for (const me of mine) {
      const decision = `added-${digestOf(`${a.scope}\n${a.from}\n${me}`).slice(0, 24)}`, before = await decidedBefore(place, decision);
      if (before) { before.done.forEach((k) => done.add(k)); dropped += sum(before.dropped); continue; }
      let said: Awaited<ReturnType<typeof askAbout>>;
      try { said = await askAbout(d, a.scope, me, { key: `related:${a.scope}:${a.from}:${n}:${digestOf(me).slice(0, 12)}`, model, made: (id) => units.add(id) }, signal); } catch (e) { if (!(e instanceof KeeperFailed)) throw e; failed = true; break; } // the next page would fail as this one did
      if (!said) continue;
      const r = await inTurn(vault, async () => {
        const v = await follow(place), kept = await decidedBefore(place, decision); if (kept) { kept.done.forEach((k) => done.add(k)); return { found: [] as Found[], dropped: kept.dropped ?? {} }; } // a kill had left it half done, and it was just brought to its end
        if (!v.pages.has(me)) return { found: [] as Found[], dropped: {} };
        const c = checked(v, me, said.others.filter((x) => v.pages.has(x)), said.text); if (!c || c.found.length === 0) return c;
        const made = await change(place, v, { decision, what: "found", by: "factory", person: false, summary: `related: what belongs with ${me}`, ...(sum(c.dropped) > 0 ? { dropped: c.dropped as Record<string, number> } : {}) }, c.found.map((f) => asChange(f, a.from, mine)));
        made.done.forEach((k) => done.add(k)); return c;
      });
      if (!r) { failed = true; break; }
      dropped += sum(r.dropped);
    }
    const docs = (await viewOf(d.vaults, a.scope, d.storeDir)).docs, all = [...docs.values()].filter((x) => x.from === a.from);
    const data = { from: a.from, scope: a.scope, set: all.filter((x) => (x.lines ?? []).length > 0).length, suggested: all.reduce((k, x) => k + (x.wants ?? []).length, 0), dropped, model, usd: (d.requests?.() ?? []).reduce((n, r) => (r.unit !== null && units.has(r.unit) ? n + r.usd : n), 0), ...(failed ? { failed } : {}) }, key = `related-found:${a.from}:${n}`;
    await d.f.commands.run(key, "wiki.related-found", { from: a.from, n }, async (tx) => { await appendEvent(tx, { type: "wiki.related-found", subject: `wiki-addition:${a.from}`, at: Date.now(), actor: "factory", cause: key, data }); return null; });
    // a look need not read what was read now
    if (!failed) await d.f.commands.run(`related-read:${a.from}:${n}`, "wiki.related-read", { from: a.from, n }, async (tx) => { for (const me of mine) { const e = start.pages.get(me); if (e) Object.assign(await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(a.scope, me), {}), { digest: wordsDigest(e.text), at: Date.now() }); } return null; });
  } finally { running.delete(busy); }
}
const sum = (o?: Partial<Record<string, number>>): number => Object.values(o ?? {}).reduce<number>((n, x) => n + (x ?? 0), 0);

/** `from`: pages that were there before this was are left to a look through the whole base. */
export function makeRelatedConsumer(d: Linking, from = 1): Consumer {
  return {
    name: "knowledge-related", version: 1, from, mode: "effect",
    async deliver(batch, signal) {
      // a page may have been restricted just now: the open ones do not wait for the next look to stop naming it
      if (batch.some((e) => e.type === "wiki.page-edited")) for (const scope of ["factory", "workshop"] as const) if (namesRestricted(await viewOf(d.vaults, scope, d.storeDir))) await inTurn(d.vaults[scope], () => follow({ f: d.f, vaults: d.vaults, scope, storeDir: d.storeDir }));
      for (const e of batch) {
        const here = fromOf(e); if (here === null) continue;
        const all = await recordOf(d.storeDir), last = new Map(all.filter((x) => x.seq <= e.seq && fromOf(x) !== null).map((x) => [fromOf(x)!, x])); // also one that failed before is tried once more
        for (const [id, x] of last) {
          const t = triesOf(all, id); if (id === here ? t.n > 0 : !t.failed || t.n >= MOST_TRIES) continue; // two events may tell of one addition
          const a = await newIn(d.vaults, x); if (a && a.pages.length > 0) await linkAdded(d, a, t.n + 1, signal);
        }
      }
    },
  };
}
/** "Look again": a person asks for it, for an addition that a model failed at. It is begun, and not waited for. */
export async function lookAgain(d: Linking, scope: Own, unit: string): Promise<{ status: "started" } | { refused: "invalid-move"; detail: string }> {
  const no = (detail: string) => ({ refused: "invalid-move" as const, detail });
  if (!d.model()) return no("no model is set for linking pages");
  await ensureVault(d.vaults[scope]);
  const all = await recordOf(d.storeDir), e = all.findLast((x) => fromOf(x) === unit), a = e && (await newIn(d.vaults, e)), t = triesOf(all, unit);
  if (!a || a.scope !== scope || a.pages.length === 0) return no("there is no such addition with a new page here");
  if (runningIn(d.f).has(unit)) return no("KILN is looking at it already");
  if (t.n > 0 && !t.failed) return no("KILN has looked at this addition already: a look through the whole base reads what is new since");
  void linkAdded(d, a, t.n + 1).catch((x: Error) => console.error(`note: an addition could not be looked at: ${x.message}`));
  return { status: "started" };
}
