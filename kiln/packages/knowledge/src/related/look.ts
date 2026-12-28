// r64 (FR-012 to FR-018, research R8, R9): a look through a whole knowledge base, started by a person. It asks about one page after the other, changes no page, and leaves suggestions. Each page that was read is kept, so a stop, a limit or a
// kill loses nothing and nothing is read twice.
import type { Event } from "#contracts/events/types.ts";
import type { Factory } from "#durable/factory.ts";
import { Refuse } from "#durable/commands.ts";
import { appendEvent } from "#durable/record/append.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { openSpend, type SpendDocData } from "#durable/spend.ts";
import { refused, type RelatedCommand, type RelatedLookDocData, type RelatedReadDocData } from "#durable/types.ts";
import { pricesOf, whereRuns } from "#workers/conversation.ts";
import { KeeperFailed } from "../keeper.ts";
import { ensureVault, inTurn } from "../vault.ts";
import { askAbout, type Linking } from "./after-adding.ts";
import { candidates, checked, lettersFor } from "./ask.ts";
import { asChange, change, decidedBefore, follow, type Place } from "./decide.ts";
import { wordsIn } from "./likely.ts";
import { AtLimit } from "./unit.ts";
import { digestOf, pageKey, viewOf, type Own, type View, wordsDigest as digestNow } from "./view.ts";

export const LOOK_KILL_POINTS = ["look.started", "look.answered", "look.read", "look.ended"] as const;
/** Tokens of an answer before there are any to go by, letters for a token, and letters of the role's own text and the tools. */
const ANSWER = 1_500, LETTERS = 3.5, ROLE = 5_000, LAST_UNITS = 50, LEAST_MOST = 0.05;
export interface Offer {
  scope: Own; /** All pages of the base that may be read, and those that a look would read now. */ total: number; pages: number; leftOut: { restricted: number };
  model: string; where: "local" | "private" | "remote"; likelyUsd: number; mostUsd: number; /** Told from what this model took before. */ minutes: number | null;
  /** The last look that was finished. */ last: { at: number; read: number } | null;
}
export type NoOffer = { why: string };
/** The pages that a look reads: all, or those that are new or changed since they were read. */
const toRead = (v: View, elsewhere: boolean, all: boolean): string[] => [...v.pages].filter(([n, e]) => e.scope === v.scope && !(elsewhere && v.closed.has(n)) && (all || v.read.get(n)?.digest !== digestNow(e.text))).map(([n]) => n).sort();
const recordOf = (storeDir: string): Promise<Event[]> => withReader(storeDir, (r) => collect(readRecord(fromReader(r))));
const middle = (list: number[]): number | null => (list.length === 0 ? null : [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]);
const up = (usd: number): number => Math.ceil(usd * 100) / 100;

/** What a look would do and cost. No model is asked. */
export async function offerFor(d: Linking, scope: Own, all = false): Promise<Offer | NoOffer> {
  const model = d.model(); if (!model) return { why: "no model is set that could look for links: the role “page-linker” needs one" };
  const where = whereRuns(model), elsewhere = where !== "local", price = pricesOf(model); if (!price) return { why: `no price is set for ${model}, so its cost cannot be kept under a limit` };
  await ensureVault(d.vaults[scope]);
  const v = await viewOf(d.vaults, scope, d.storeDir), pages = toRead(v, elsewhere, all), words = wordsIn([...v.pages.values()]), before = (await recordOf(d.storeDir)).filter((e) => e.type === "model.request-settled" && (e.data as { role?: string }).role === "page-linker" && (e.data as { requestedModel?: string }).requestedModel === model).slice(-LAST_UNITS).map((e) => e.data as { tokens: { output: number }; ms?: number });
  const out = middle(before.map((b) => b.tokens.output)) ?? ANSWER, ms = middle(before.flatMap((b) => (b.ms === undefined ? [] : [b.ms])));
  let likely = 0, requests = 0;
  for (const me of pages) {
    const c = candidates(v, words, me, elsewhere); if (!c) continue;
    const l = lettersFor(v, me, c), n = l.list > 0 ? 2 : 1; requests += n;
    likely += ((l.list + (l.judge + l.judgeMost) / 2 + n * ROLE) / LETTERS) * price.input + n * out * price.output;
  }
  const looks = await looksOf(d.storeDir, scope), last = looks.filter((x) => x.state === "done").at(-1);
  return { scope, total: toRead(v, elsewhere, true).length, pages: pages.length, leftOut: { restricted: elsewhere ? [...v.closed].filter((n) => v.pages.get(n)!.scope === scope).length : 0 }, model, where, likelyUsd: likely, mostUsd: likely === 0 ? 0 : Math.max(LEAST_MOST, up(likely * 3)), minutes: ms === null ? null : Math.max(1, Math.round((ms * requests) / 60_000)), last: last ? { at: last.endedAt ?? last.at!, read: last.read ?? 0 } : null };
}

type Kept = RelatedLookDocData & { id: string; scope: Own; pages: string[]; model: string; state: NonNullable<RelatedLookDocData["state"]> };
const looksOf = (storeDir: string, scope: Own): Promise<Kept[]> => withReader(storeDir, async (r) => (await r.docs<RelatedLookDocData>("kiln.related-look")).map((x) => x.value as Kept).filter((x) => x.id && x.scope === scope).sort((a, b) => a.at! - b.at!));
const lookKey = (scope: Own, id: string): string => `${scope}:${id}`;
export interface LookNow { id: string; state: Kept["state"]; why?: string; pages: number; read: number; found: number; dropped: Record<string, number>; model: string; where: string; mostUsd: number; spentUsd: number; by: string; at: number; endedAt?: number; leftOut: { restricted: number } }
/** The last look of a base, as it stands. */
export async function lookNow(storeDir: string, scope: Own): Promise<LookNow | null> {
  const x = (await looksOf(storeDir, scope)).at(-1); if (!x) return null;
  const { read, spend } = await withReader(storeDir, async (r) => ({ read: (await r.docs<RelatedReadDocData>("kiln.related-read")).filter((p) => p.key.startsWith(`${scope}:`) && p.value.look === x.id).map((p) => p.value), spend: await r.snapshot<SpendDocData>("kiln.spend", x.id) }));
  const now = x.state === "done" ? { read: x.read ?? 0, found: x.found ?? 0, dropped: x.dropped ?? {} } : sums(read);
  return { id: x.id, state: x.state, ...(x.why ? { why: x.why } : {}), pages: x.pages.length, ...now, model: x.model, where: x.where!, mostUsd: spend?.limitUsd ?? x.mostUsd!, spentUsd: (spend?.spentUsd ?? 0) + Object.values(spend?.reserved ?? {}).reduce((n, r) => n + r.usd, 0), by: x.by!, at: x.at!, ...(x.endedAt ? { endedAt: x.endedAt } : {}), leftOut: x.leftOut ?? { restricted: 0 } };
}
function sums(read: RelatedReadDocData[]): { read: number; found: number; dropped: Record<string, number> } {
  const dropped: Record<string, number> = {}; for (const p of read) for (const [why, n] of Object.entries(p.dropped ?? {})) dropped[why] = (dropped[why] ?? 0) + n;
  return { read: read.length, found: read.reduce((n, p) => n + (p.found ?? 0), 0), dropped };
}

export type Refused = { refused: "invalid-move"; detail: string };
const no = (detail: string): Refused => ({ refused: "invalid-move", detail });
type At = { at?: (point: string) => void | Promise<void> };
/** What a person does with a look. The same key gives the same answer. */
export async function decideLook(d: Linking & At, scope: Own, key: string, by: string, what: Extract<RelatedCommand, { do: "look" | "stop" | "go-on" | "leave" }>): Promise<LookNow | Refused> {
  const say = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); }, model = d.model(), who = by.replace(/^human@/, "");
  if (what.do === "look") {
    const offer = await offerFor(d, scope, what.all === true), id = `look:${digestOf(`${scope}\n${key}`).slice(0, 24)}`, looks = await looksOf(d.storeDir, scope), open = looks.find((x) => x.state !== "done");
    if (!looks.some((x) => x.id === id)) { // the same key again: it began already
      if ("why" in offer) return no(offer.why);
      if (offer.model !== what.model) return no(`the settings name ${offer.model} now, and not ${what.model}: look again at what it would cost`);
      if (offer.pages === 0) return no("no page is new or changed since it was read");
      if (offer.where === "remote" && !(what.mostUsd > 0)) return no("say what it may cost at most");
      if (open) return no(open.state === "running" ? "a look through this base runs already" : "a look through this base has stopped: go on with it, or leave it at that");
      const v = await viewOf(d.vaults, scope, d.storeDir), pages = toRead(v, offer.where !== "local", what.all === true), at = Date.now();
      const r = await d.f.commands.run(`${id}:start`, "wiki.related-look", { id }, async (tx) => {
        const now = await tx.doc<{ look?: string }>("kiln.related-look", `${scope}:now`, {}); if (now.look !== (looks.at(-1)?.id ?? undefined)) say("somebody has just started a look through this base");
        now.look = id; Object.assign(await tx.doc<RelatedLookDocData>("kiln.related-look", lookKey(scope, id), {}), { id, scope, pages, all: what.all === true, model: offer.model, where: offer.where, mostUsd: what.mostUsd, by, at, state: "running", leftOut: offer.leftOut });
        await openSpend(tx, id, what.mostUsd);
        await appendEvent(tx, { type: "wiki.related-look-started", subject: id, at, actor: by, cause: key, data: { look: id, scope, pages: pages.length, leftOut: offer.leftOut.restricted, model: offer.model, where: offer.where, mostUsd: what.mostUsd, by } });
        return null;
      });
      if (r.status === "refused") return no(r.detail ?? r.reason);
      await d.at?.("look.started");
    }
    void drive(d, scope, id);
    return (await lookNow(d.storeDir, scope))!;
  }
  const had = (await looksOf(d.storeDir, scope)).find((x) => x.id === what.look); if (!had) return no("there is no such look");
  const r = await d.f.commands.run(`${what.look}:${key}`, `wiki.related-${what.do}`, { ...what } as never, async (tx) => {
    const x = (await tx.doc<RelatedLookDocData>("kiln.related-look", lookKey(scope, what.look), {})) as Kept, at = Date.now();
    if (x.state === "done") say("this look is over");
    if (what.do === "stop") {
      if (x.state !== "running") say("it has stopped already");
      Object.assign(x, { state: "stopped", why: `stopped by ${who}`, endedAt: at }); await appendEvent(tx, { type: "wiki.related-look-stopped", subject: x.id, at, actor: by, cause: key, data: { look: x.id, why: "person", read: (await readSoFar(d, scope, x.id)).read, by } });
    } else if (what.do === "leave") { if (x.state === "running") say("it is still running: stop it first"); await over(d, tx, x, by); } else {
      if (x.state === "running") say("it is running");
      if (model === null) say("no model is set that could look for links");
      if (model !== x.model && what.model !== model) say(`the settings name ${model} now, and not ${x.model}: say that it may go on with that one`);
      const spend = await tx.doc<SpendDocData>("kiln.spend", x.id, {}), from = spend.limitUsd ?? 0;
      if (what.mostUsd !== undefined && what.mostUsd < from) say(`it may cost $${from} already: name a higher amount`);
      if (x.state === "limit" && !((what.mostUsd ?? 0) > from)) say(`it stopped at $${from}: name a higher amount`);
      if (what.mostUsd !== undefined && what.mostUsd > from) { spend.raised = [...(spend.raised ?? []), { by, at, fromUsd: from, toUsd: what.mostUsd }]; spend.limitUsd = what.mostUsd; x.mostUsd = what.mostUsd; }
      Object.assign(x, { state: "running", model: model!, where: whereRuns(model!) }); delete x.why; delete x.endedAt;
    }
    return null;
  });
  if (r.status === "refused") return no(r.detail ?? r.reason);
  if (what.do === "go-on") void drive(d, scope, what.look);
  return (await lookNow(d.storeDir, scope))!;
}
const readSoFar = (d: Linking, scope: Own, id: string): Promise<ReturnType<typeof sums>> => withReader(d.storeDir, async (r) => sums((await r.docs<RelatedReadDocData>("kiln.related-read")).filter((p) => p.key.startsWith(`${scope}:`) && p.value.look === id).map((p) => p.value)));
async function over(d: Linking, tx: Parameters<Parameters<Factory["commands"]["run"]>[3]>[0], x: Kept, by: string | null): Promise<void> {
  const s = await readSoFar(d, x.scope, x.id), at = Date.now();
  Object.assign(x, { state: "done", ...s, endedAt: at }); delete x.why;
  await appendEvent(tx, { type: "wiki.related-look-completed", subject: x.id, at, actor: by ?? "factory", cause: `${x.id}:over`, data: { look: x.id, read: s.read, found: s.found, dropped: Object.values(s.dropped).reduce((n, k) => n + k, 0), by } });
}

const drivers = new WeakMap<Factory, Map<string, Promise<void>>>();
/** Reads the pages that are left, one after the other, for as long as the look is to run. One driver for a look, whoever starts it. */
export function drive(d: Linking & At, scope: Own, id: string): Promise<void> {
  let driven = drivers.get(d.f); if (!driven) drivers.set(d.f, (driven = new Map()));
  const there = driven.get(id); if (there) return there;
  let closed = false;
  const run = pages(d, scope, id).catch(async (e: Error) => { // KILN's own fault, or the factory closes: then nothing can be kept, and it goes on with the next start
    await stopped(d, scope, id, "failed", `KILN could not go on: ${e.message.split("\n")[0].slice(0, 200)}`, "model").catch(() => { closed = true; });
  }).finally(() => driven.delete(id)).then(async () => { if (!closed && (await stateOf(d, scope, id).catch(() => null)) === "running") return drive(d, scope, id); }); // somebody let it go on while it was ending
  driven.set(id, run); return run;
}
const stateOf = (d: Linking, scope: Own, id: string): Promise<Kept["state"] | null> => withReader(d.storeDir, async (r) => (await r.snapshot<Kept>("kiln.related-look", lookKey(scope, id)))?.state ?? null);
async function stopped(d: Linking, scope: Own, id: string, state: "limit" | "failed" | "stopped", why: string, code: "limit" | "model" | "settings"): Promise<void> {
  const at = Date.now();
  await d.f.commands.run(`${id}:stopped:${at}`, "wiki.related-stopped", { id, at }, async (tx) => {
    const x = await tx.doc<RelatedLookDocData>("kiln.related-look", lookKey(scope, id), {}); if (x.state !== "running") return null;
    Object.assign(x, { state, why, endedAt: at }); await appendEvent(tx, { type: "wiki.related-look-stopped", subject: id, at, actor: "factory", cause: `${id}:stopped`, data: { look: id, why: code, read: (await readSoFar(d, scope, id)).read, by: null } });
    return null;
  });
}
async function pages(d: Linking & At, scope: Own, id: string): Promise<void> {
  const place: Place = { f: d.f, vaults: d.vaults, scope, storeDir: d.storeDir, ...(d.at ? { at: d.at } : {}) };
  for (;;) {
    const x = (await looksOf(d.storeDir, scope)).find((l) => l.id === id)!, v = await viewOf(d.vaults, scope, d.storeDir); if (x.state !== "running") return;
    if (d.model() !== x.model) return stopped(d, scope, id, "stopped", `the settings name ${d.model() ?? "no model"} now, and not ${x.model}`, "settings");
    const me = x.pages.find((n) => v.read.get(n)?.look !== id);
    if (me === undefined) { await d.f.commands.run(`${id}:over`, "wiki.related-over", { id }, async (tx) => { const l = (await tx.doc<RelatedLookDocData>("kiln.related-look", lookKey(scope, id), {})) as Kept; if (l.state === "running") await over(d, tx, l, null); return null; }); await d.at?.("look.ended"); return; }
    const page = `look-${digestOf(`${id}\n${me}`).slice(0, 24)}`, before = await decidedBefore(place, page);
    let got: { found: number; dropped: Record<string, number>; asked: string[] } = { found: before?.done.length ?? 0, dropped: before?.dropped ?? {}, asked: [] };
    if (!before && v.pages.has(me)) {
      // a pair that this look has judged from its other page is not judged again
      const done = new Set([...v.read].filter(([, r]) => r.look === id && r.asked?.includes(me)).map(([n]) => n)), ask = (n: number) => askAbout(d, scope, me, { key: `related:${id}:${digestOf(me).slice(0, 16)}${n > 1 ? `:${n}` : ""}`, model: x.model, look: id, not: (o) => done.has(o) });
      let read: "nothing" | "unreadable" | typeof got = "unreadable";
      for (let n = 1; n <= 2 && read === "unreadable"; n++) {
        let said: Awaited<ReturnType<typeof ask>>;
        try { said = await ask(n).catch((e) => { if (e instanceof KeeperFailed) return ask(n); throw e; }); } catch (e) {
          if (e instanceof AtLimit) return stopped(d, scope, id, "limit", "the next request could cost more than it may", "limit");
          if (e instanceof KeeperFailed) return stopped(d, scope, id, "failed", `${x.model} did not answer: ${e.message.split("\n")[0].slice(0, 200)}`, "model");
          throw e;
        }
        await d.at?.("look.answered");
        read = said === null ? "nothing" : await inTurn(d.vaults[scope], async () => {
          const now = await follow(place), kept = await decidedBefore(place, page); if (kept) return { found: kept.done.length, dropped: kept.dropped ?? {}, asked: said.others }; // a kill had left it half done, and it was just brought to its end
          const c = now.pages.has(me) ? checked(now, me, said.others.filter((o) => now.pages.has(o)), said.text) : { found: [], dropped: {} }; if (!c) return "unreadable";
          const dropped = c.dropped as Record<string, number>, r = c.found.length === 0 ? null : await change(place, now, { decision: page, what: "found", by: "factory", person: false, summary: "", ...(Object.keys(dropped).length > 0 ? { dropped } : {}) }, c.found.map((f) => asChange(f, id)));
          return { found: r?.done.length ?? 0, dropped, asked: said.others };
        });
      }
      got = read === "nothing" ? got : read === "unreadable" ? { ...got, dropped: { unreadable: 1 } } : read;
    }
    const digest = v.pages.has(me) ? digestNow(v.pages.get(me)!.text) : "";
    await d.f.commands.run(`${id}:read:${digestOf(me).slice(0, 24)}`, "wiki.related-read", { id, page: digestOf(me) }, async (tx) => { Object.assign(await tx.doc<RelatedReadDocData>("kiln.related-read", pageKey(scope, me), {}), { digest, at: Date.now(), look: id, ...got }); return null; });
    await d.at?.("look.read");
  }
}
/** After a start: a look that ran when the process ended goes on by itself, unless the settings name another model now. */
export async function resumeLooks(d: Linking): Promise<string[]> {
  const open = (await Promise.all((["factory", "workshop"] as const).map((s) => looksOf(d.storeDir, s)))).flat().filter((x) => x.state === "running");
  for (const x of open) void drive(d, x.scope, x.id);
  return open.map((x) => x.id);
}
