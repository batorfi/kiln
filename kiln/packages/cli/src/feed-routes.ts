// r54 T024 (contracts/feed.md, research.md R13): the Feed screen's own routes. Every act is `feed-service.ts`, as in the terminal, by the owner of this workshop's bench: a request never says who asks.
// What others or a model will read takes two steps: the first answers with exactly that and its digest, the second carries the digest. What was fed is data: a picture of a known type is shown, and every other file is only ever a download.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { FEED_STEPS } from "#contracts/feed.ts";
import type { Factory } from "#durable/factory.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { SORTER } from "#bench/feed-session.ts";
import { readConfig } from "#record/config/read.ts";
import { inPlain } from "#bench/spike/command.ts";
import { secretLines } from "./bench-team.ts";
import { mayHoldSecret, readRawContent, realOf, sortingSetting, STANDS, type FeedItem, type FeedOrigin, type FeedRouting, type SortingSetting } from "#server/feed-store.ts";
import { BodyTooLarge, readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import { faultIn, type Kind } from "./bench-fields.ts";
import { benchModelFor } from "./bench-port.ts";
import { inPage } from "./bench-routes.ts";
import { digestOf } from "./bench-views.ts";
import { CandidateError, viewsOf } from "./candidate-service.ts";
import { json } from "./concept-routes.ts";
import { reached } from "./feed-commands.ts";
import { feedDocument, textOf } from "./feed-document.ts";
import { fileOf, FeedRefused, FeedSecret, FeedService, FeedUnreachable, isPlace, kindOfFile, PLACES, placesOf, type FeedView, type Reach } from "./feed-service.ts";
import { gatesAhead } from "./gate-links.ts";
import { knowledgeAt } from "./knowledge-service.ts";

export interface FeedRoutesDeps { f: Factory; storeDir: string; hostDir: string; configDir: string; repoPath: string; vaults: { factory: string; workshop: string } }
class Fault extends Error { readonly status: number; readonly more: object; constructor(status: number, message: string, more: object = {}) { super(message); this.status = status; this.more = more; } }
interface Asked { desk: Desk; feed: FeedService }
type Fields = Record<string, unknown>;
/** A file of 25 MB as base64, with room for its name. */
const MOST_BODY = 36 * 1024 * 1024;
/** What one page shows of a text. All of it is in the original. */
const MOST_SHOWN = 200_000;
/** How long an answer waits for the reader of a knowledge page. It reads on without anybody waiting. */
const PATIENCE = 1500;
const SAID = new Set(["FeedRefused", "CandidateError", "NotebookError", "SpikeError", "ConfigError", "Refuse"]);
export const mayAskFeed = {
  route: { id: "text", place: "text", target: "text?", feature: "text?", name: "text?", sentence: "text?", assumes: "list?", confirmed: "text?" },
  unroute: { choice: "text" }, sort: { id: "text" }, clear: { id: "text" }, settings: { sorting: "text?", folder: "text?", confirmed: "text?" }, share: { id: "text", confirmed: "text?" },
} satisfies Record<string, Record<string, Kind>>;
type ActName = keyof typeof mayAskFeed;
/** A model reads what a person cannot see. So where a text is shown before it goes on, such characters are counted, and shown by their codes. A picture character is made of several, and hides nothing. */
export function unseen(text: string): { count: number; text: string } | null {
  const { hidden, text: shown } = inPlain(text.replace(/\r\n/g, "\n").replace(/\t/g, "    ").replace(/^\uFEFF/, "")), pictures = [...text.matchAll(/\p{RGI_Emoji}/gv)].reduce((n, m) => n + inPlain(m[0]).hidden, 0);
  return hidden > pictures ? { count: hidden - pictures, text: shown } : null;
}

/** By what a file is and never by its name: an SVG or a page of HTML can run code, so neither is on this list. */
export function pictureType(b: Buffer): string | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (/^GIF8[79]a/.test(b.toString("latin1", 0, 6))) return "image/gif";
  return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null;
}
const WAYS: [RegExp, string][] = [[/^cli-/, "terminal"], [/^web-/, "screen"], [/^code:/, "editor"], [/^folder:/, "folder"]];
const wayOf = (source: string): string | null => WAYS.find(([re]) => re.test(source))?.[1] ?? null;
/** A path as a person writes it. */
const atHome = (path: string): string => { const home = realOf(homedir()); return path === home || path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path; };
const maybe = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
/** A page as the person knows it by name. Its address stays out: it can carry the secret of the session. */
function pageOf(v: unknown): { origin?: FeedOrigin } {
  const page = typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
  return page ? { origin: { page } } : {};
}

export function feedRoutes(d: FeedRoutesDeps): { routes: Route[]; /** Waits a moment for what goes on behind an answer. What is not done then is carried on at the next start. */ stop(): Promise<void> } {
  const going = new Set<Promise<unknown>>(), own = resolve(d.storeDir);
  const reach: Reach = { store: own, factoryId: d.f.factoryId, act: (key, c, by) => d.f.feedAct(key, c, by) as ReturnType<Reach["act"]>, candidate: (c, by) => d.f.candidate(c, by), ingest: (n, t, focus, by) => d.f.wikiIngest(n, t, focus, by) as ReturnType<NonNullable<Reach["ingest"]>> };
  const modelFor = (role: string): { model: string; locality: string } | null => { try { return benchModelFor(readConfig(d.configDir), d.f.factoryId, role); } catch { return null; } };
  async function as<T>(run: (x: Asked) => Promise<T>): Promise<T> {
    const desk = openDesk({ hostDir: d.hostDir, configDir: d.configDir, vaults: d.vaults });
    try {
      const sorter = modelFor(SORTER), feed = new FeedService({ hostDir: d.hostDir, configDir: d.configDir, owner: desk.owner, desk, vaults: d.vaults, sorter: () => sorter });
      try { return await run({ desk, feed }); } finally { feed.close(); }
    } finally { desk.store.close(); }
  }
  const failed = (res: ServerResponse, e: unknown): void => {
    const x = e instanceof Error ? e : new Error(String(e)), error = inPage(x.message);
    if (e instanceof BodyTooLarge) return json(res, 413, { error: "it is larger than 25 MB" });
    if (e instanceof Fault) return json(res, e.status, { error, ...e.more });
    if (e instanceof FeedUnreachable) return json(res, 503, { error: "the factory it was sent to does not answer. Nothing was changed" });
    if (e instanceof FeedSecret) return json(res, 422, { error, secret: true, line: e.line });
    if (e instanceof FeedRefused && e.kind) return json(res, e.kind === "absent" ? 404 : 409, { error });
    if (x.name === "DeskError") return json(res, 403, { error });
    if (x.name === "NoteChanged" || (e instanceof CandidateError && e.stale)) return json(res, 409, { error });
    if (SAID.has(x.name) || x.constructor === Error) return json(res, 422, { error });
    json(res, 500, { error: "something went wrong in KILN" });
  };
  const look = (path: string, see: (x: Asked, q: (name: string) => string) => Promise<object>): Route => ({ path, handle: async (req: IncomingMessage, res: ServerResponse) => {
    try { const p = new URL(req.url ?? "/", "http://127.0.0.1").searchParams; json(res, 200, await as((x) => see(x, (n) => p.get(n) ?? ""))); } catch (e) { failed(res, e); }
  } });
  const change = (path: string, most: number, run: (x: Asked, b: Fields) => Promise<object>): Route => ({ path, method: "POST", handle: async (req, res) => {
    try {
      const b = await readJsonBody(req, most).catch((e) => { if (e instanceof BodyTooLarge) throw e; return null; });
      if (b === null || typeof b !== "object" || Array.isArray(b)) throw new Fault(400, "that is not something this page can ask for");
      json(res, 200, await as((x) => run(x, b as Fields)));
    } catch (e) { failed(res, e); }
  } });

  // ── what is shown ──
  const row = (v: FeedView): object => ({
    id: v.item.id, kind: v.item.kind, title: v.title, at: v.item.capturedAt, way: wayOf(v.item.source), file: fileOf(v.item), origin: v.item.origin, standing: v.standing, aside: v.item.aside,
    without: v.without, secret: mayHoldSecret(v.item), drafts: (v.proposal?.destinations ?? []).map((p) => p.destination), went: v.trail.filter((r) => STANDS.includes(r.state)).map((r) => r.destination), again: v.fedAgain,
  });
  const sorting = ({ feed }: Asked): object => { const s = feed.sorting(), m = modelFor(SORTER); return { ...s, by: s.by?.replace(/^human@/, "") ?? null, model: m?.model ?? null, where: m?.locality ?? null }; };
  /** Only its owner sees which folder it is. */
  const folder = ({ feed }: Asked): object => { const f = feed.folder(); return { ...f, path: f.path === null ? null : atHome(f.path), by: f.by?.replace(/^human@/, "") ?? null }; };
  /** A gate by what a person calls it. One that is closed has no title any more. */
  const targetName = (r: FeedRouting, gates: { id: string; title: string }[]): string | null => {
    if (r.target === null) return null;
    if (r.destination === "step-question") return FEED_STEPS[r.target as keyof typeof FEED_STEPS]?.name ?? r.target;
    const m = /^gate:(.+):([^:]+):\d+$/.exec(r.target);
    return gates.find((g) => g.id === r.target)?.title ?? (m ? `${m[2]} of ${m[1]}` : r.target);
  };
  async function item(x: Asked, id: string): Promise<object> {
    const { feed, desk } = x;
    feed.must(id);
    await feed.carryOn(reach); // so that it says what became of a choice: used at a decided gate, read by a step
    const i = feed.must(id), v = feed.view(i), text = textOf(d.hostDir, i), raw = readRawContent(d.hostDir, id), places = await placesOf(reach, desk.owner), ahead = await gatesAhead(d.storeDir), p = v.proposal;
    return {
      ...row(v), factory: d.f.factoryId, you: desk.owner.replace(/^human@/, ""), text: text === null ? null : text.slice(0, MOST_SHOWN), cut: text !== null && text.length > MOST_SHOWN, bytes: raw?.length ?? null, picture: raw !== null && pictureType(raw) !== null,
      cleared: i.clearedAt, line: mayHoldSecret(i) && text !== null ? secretLines(text)[0] ?? null : null, times: feed.store.fedAgain(id).map((c) => ({ at: c.at, way: wayOf(c.source) })),
      draft: p ? { gist: p.gist, findings: (p.findings as { findings?: string[] } | null)?.findings ?? [], model: p.model, where: p.locality, at: p.sortedAt, places: p.destinations } : null,
      trail: v.trail.map((r) => ({ id: r.id, place: r.destination, target: r.target, targetName: targetName(r, places.gates), feature: r.detail.feature ?? null, state: r.state, at: r.routedAt, until: r.unroutedAt, by: r.routedBy.replace(/^human@/, ""), why: r.detail.why ? inPage(r.detail.why) : null, made: r.made, elsewhere: r.detail.store !== undefined && resolve(r.detail.store) !== own, back: r.state === "active" && r.destination !== "knowledge-page" })),
      places: Object.entries(PLACES).map(([place, w]) => ({ place, back: w.back })), gates: places.gates, sorting: sorting(x), sharing: feed.sharing(id),
      steps: Object.entries(FEED_STEPS).map(([step, s]) => ({ step, name: s.name, features: ahead.filter((f) => f.gates.some((g) => g.key === s.gate)).map((f) => ({ id: f.id, name: f.name })) })),
    };
  }

  // ── acts ──
  /** The first time it says what would be; with the digest of exactly that, it is done. */
  async function twice(a: Fields, seen: object, of: unknown, go: () => Promise<object>): Promise<object> {
    const digest = digestOf(of);
    if (a.confirmed === undefined) return { seen, digest };
    if (a.confirmed !== digest) throw new Fault(409, "it would be something else now: look at it again", { seen, digest });
    return go();
  }
  const outcome = (r: FeedRouting | null): object => ({ choice: r?.id ?? null, state: r?.state ?? null, made: r?.made ?? null });
  async function route(x: Asked, a: Fields): Promise<object> {
    const { feed } = x, id = a.id as string, to = a.place as string, target = maybe(a.target), feature = maybe(a.feature), at = async (): Promise<Reach> => reach;
    if (!isPlace(to)) throw new Fault(400, "there is no such place");
    if ((to !== "gate-evidence" && to !== "step-question" && target !== null) || (to !== "step-question" && feature !== null) || (to !== "candidate" && ["name", "sentence", "assumes"].some((k) => a[k] !== undefined))) throw new Fault(400, "that does not belong to this place");
    feed.must(id);
    const go = async (more: Parameters<FeedService["route"]>[2] = {}): Promise<object> => outcome((await feed.route(id, to, { target, feature, reach: at, ...more })).routing);
    if (to === "candidate") {
      const words = { name: a.name as string | undefined, sentence: a.sentence as string | undefined, assumptions: (a.assumes as string[] | undefined)?.map((s) => s.trim()).filter(Boolean) };
      const p = await feed.candidate(id, reach, words), k = knowledgeAt({ ...d, factoryId: d.f.factoryId }, d.storeDir), [candidate] = await viewsOf(k, [p.seen]), like = await viewsOf(k, p.like), { name, sentence, assumptions } = p.command;
      return twice(a, { candidate, like }, [p.command, p.like.map((c) => [c.id, c.state])], () => go({ words: { name, sentence, assumptions } }));
    }
    if (to === "gate-evidence" || to === "step-question") {
      if (to === "gate-evidence" && target === null) throw new Fault(400, "name the gate");
      if (to === "step-question" && (target === null || !Object.hasOwn(FEED_STEPS, target))) throw new Fault(400, "name the step");
      const gate = to === "gate-evidence" ? (await placesOf(reach, x.desk.owner)).gates.find((g) => g.id === target) : null;
      if (gate === undefined) throw new Fault(409, "this gate does not wait for a decision any more");
      const seen = feed.toOthers(id, to);
      return twice(a, { ...seen, unseen: unseen(seen.text), target: gate?.title ?? FEED_STEPS[target as keyof typeof FEED_STEPS].name, feature }, [to, id, target, feature, seen], go);
    }
    if (to === "knowledge-page") {
      const doc = feedDocument(d.hostDir, id), m = modelFor("keeper");
      if ("why" in doc) throw new FeedRefused(doc.why);
      if (!m) throw new FeedRefused("no model is set up that could write the pages");
      return twice(a, { text: doc.text, unseen: unseen(doc.text), secret: mayHoldSecret(feed.must(id)), model: m.model, where: m.locality }, [doc.name, doc.text, m.model, m.locality], () => behind(id));
    }
    return go();
  }
  /** A model reads the source and writes the pages, which takes as long as it does. The choice says how it went. */
  async function behind(id: string): Promise<object> {
    const work = as(async ({ feed }) => outcome((await feed.route(id, "knowledge-page", { reach: async () => reach })).routing));
    const held = work.catch(() => { /* said below, or kept with the choice */ }).finally(() => going.delete(held));
    going.add(held);
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([work, new Promise<object>((r) => { timer = setTimeout(() => r({ choice: null, state: "sending", made: null }), PATIENCE); })]).finally(() => clearTimeout(timer));
  }
  /** FR-031: letter for letter what leaves. */
  async function share({ feed }: Asked, a: Fields): Promise<object> {
    const id = a.id as string, s = await feed.prepareShare(id), seen = { title: s.title, text: s.text, version: s.version, by: s.member };
    return twice(a, { ...seen, unseen: unseen(s.text) }, seen, async () => { const r = await feed.share(id, s); return { ...r, why: r.why === null ? null : inPage(r.why) }; });
  }
  const DO: Record<ActName, (x: Asked, a: Fields) => Promise<object>> = {
    route, share,
    async unroute({ feed, desk }, a) {
      const choice = a.choice as string, there = feed.store.getRouting(choice)?.detail.store, back = (r: Reach): Promise<FeedRouting> => feed.unroute(choice, async () => r);
      const r = there === undefined || resolve(there) === own ? await back(reach) : existsSync(there) ? await reached(there, desk.hostDir, back) : (() => { throw new FeedUnreachable("its factory is gone"); })();
      return { ...outcome(r), stays: r.detail.why ? inPage(r.detail.why) : null };
    },
    sort: async ({ feed }, a) => ({ standing: feed.sort(a.id as string).standing }),
    clear: async ({ feed }, a) => ({ standing: feed.clear(a.id as string).standing }),
    async settings(x, a) {
      const both = (): object => ({ ...sorting(x), folder: folder(x) });
      if ((a.sorting === undefined) === (a.folder === undefined)) throw new Fault(400, "change one setting at a time");
      if (a.folder === "off") { x.feed.setFolder(null); return both(); }
      if (a.folder !== undefined) {
        const p = x.feed.planFolder(a.folder as string), seen = { path: atHome(p.path), files: p.files, sorting: sortingSetting(x.feed.store) };
        return twice(a, seen, [p, seen.sorting], async () => { x.feed.setFolder(p.path); return both(); });
      }
      if (!["local", "elsewhere", "off"].includes(a.sorting as string)) throw new Fault(400, "sorting is on this machine, elsewhere or off");
      if (sortingSetting(x.feed.store) !== a.sorting) x.feed.sorting(a.sorting as SortingSetting);
      return both();
    },
  };
  const kept = ({ feed }: Asked, i: FeedItem): object => ({ id: i.id, secret: mayHoldSecret(i), again: feed.store.fedAgain(i.id).length });
  /** A name and never a path: what a page sends is no place on this machine. */
  const named = (v: string): string => v.split(/[/\\]/).at(-1)!.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 200) || "file";

  const routes: Route[] = [
    { path: "/feed", handle: async (req, res) => {
      try {
        const only = new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("only") === "count";
        json(res, 200, await as(async (x) => {
          if (only) return { waiting: x.feed.waiting() };
          const all = x.feed.list(), of = (s: string): number => all.filter((v) => v.standing === s).length;
          return { you: x.desk.owner.replace(/^human@/, ""), factory: d.f.factoryId, counts: { waiting: of("waiting"), unsorted: of("unsorted"), "dealt-with": of("dealt-with"), all: all.length }, items: all.map(row), sorting: sorting(x), folder: folder(x) };
        }));
      } catch (e) { failed(res, e); }
    } },
    look("/feed/item", (x, q) => item(x, q("id"))),
    { path: "/feed/original", handle: async (req, res) => {
      try {
        const q = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, { i, bytes } = await as(async ({ feed }) => { const it = feed.must(q.get("id") ?? ""); return { i: it, bytes: readRawContent(d.hostDir, it.id) }; });
        if (bytes === null) throw new Fault(404, "what was fed is not there any more");
        const type = q.has("save") ? null : pictureType(bytes), name = fileOf(i) ?? `feed-${i.id}.txt`;
        res.writeHead(200, {
          "content-type": type ?? "application/octet-stream", "content-length": bytes.length, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "referrer-policy": "no-referrer",
          "content-disposition": type ? "inline" : `attachment; filename="original"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
        }).end(bytes);
      } catch (e) { failed(res, e); }
    } },
    change("/feed/capture", 26 * 1024 * 1024, async (x, b) => {
      if (typeof b.text !== "string" || b.text.trim() === "") throw new Fault(400, "there is nothing in it");
      return kept(x, x.feed.capture({ bytes: Buffer.from(b.text, "utf8"), kind: /^https?:\/\/\S+$/.test(b.text.trim()) ? "link" : "text", source: "web-text", way: "screen", ...pageOf(b.page) }));
    }),
    change("/feed/upload", MOST_BODY, async (x, b) => {
      if (typeof b.file !== "string" || typeof b.name !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(b.file)) throw new Fault(400, "send one file with its name");
      const name = named(b.name);
      return kept(x, x.feed.capture({ bytes: Buffer.from(b.file, "base64"), kind: kindOfFile(name), source: `web-file:${name}`, way: "screen", ...pageOf(b.page) }));
    }),
    change("/feed/act", 1024 * 1024, async (x, b) => {
      const { command, ...a } = b;
      if (typeof command !== "string" || !Object.hasOwn(mayAskFeed, command)) throw new Fault(400, "that is not something this page can ask for");
      const wrong = faultIn(mayAskFeed[command as ActName], a); if (wrong) throw new Fault(400, `"${command}" ${wrong}`);
      return { done: await DO[command as ActName](x, a) };
    }),
  ];
  return { routes, async stop() { await Promise.race([Promise.all(going), new Promise((r) => { setTimeout(r, 2000).unref(); })]); } };
}
