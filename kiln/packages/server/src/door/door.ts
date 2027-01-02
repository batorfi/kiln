// r61 T008 (research R1 to R4, contracts/front-door.md): the front door. One address for all factories of the workshop, or for the one factory of an owner that runs alone. It serves the pages, says what is going on, and passes on what belongs to a factory.
import { startWebServer, type IncomingMessage, type Route, type ServerResponse, type WebServer } from "../http.ts";
import { AtHand, Unknown, type Asked } from "./at-hand.ts";
import { atKeptPort, keepAddress } from "./address.ts";
import { Insights, NoSuch } from "../insight/insights.ts";
import type { Story } from "./demo.ts";
import { Factories, type Known } from "./factories.ts";
import { Frames, type Frame } from "./frame.ts";
import { DEMO_PAGE, DEMO_PAGES, DRAWING_POLICY, FACTORY_PAGES, OLD, PAGE_HEADERS, saying, WORKSHOP_PAGES, type PageAt } from "./pages.ts";
import { ask, isFeed, passes, passOn, say } from "./pass-on.ts";

export interface DoorOptions {
  /** Where the address is kept. */
  dir: string; port?: number; alone: boolean;
  /** Where the workshop keeps its things, and who uses it here. */
  hostDir: string; me: () => string;
  /** The factories that are registered. */
  factories: () => Known[];
  /** The pages and their files, read once: a path of a request never names a file of this machine. */
  files: ReadonlyMap<string, { type: string; body: string }>;
  /** The terminal command that shows the address again. */
  started: string;
  memory?: () => Frame["memory"];
  /** r61 part 4: what belongs to the workshop and to no factory: Health, the settings, the list of factories. It is made with the door in hand, because a change is seen on every page. */
  workshop?: (door: Pick<Door, "look" | "factories">) => Route[];
  /** r61 part 5 (FR-042): what the team asks of the person here, each with its own page. It waits also when no factory runs. */
  asked?: () => Asked[];
  /** How many entries of Health need a look. */
  health?: () => number;
  /** r32 T024 (FR-018): the door of the demo. Whatever else is asked of it, it only reads. `leave`: the page that the person came from. */
  demo?: { story: Story; drawings: ReadonlyMap<string, string>; leave: string | null; /** Removes the demo and ends this door. It is the one thing that can be done here. */ remove: () => Promise<void> };
}
export interface Door { readonly port: number; readonly secret: string; /** With the secret in it: for the terminal only. */ readonly url: string; readonly notes: string[]; readonly factories: Factories; /** Looks again at what no event tells: the list of factories, the Feed, the memory. */ look(): void; close(): Promise<void> }

const NOT_RUNNING = "this factory is not running. Start it in a terminal with kiln owner, and this page goes on by itself", LOOK_MS = 30_000;

const IN_DEMO = "This is a demo. Nothing can be decided, changed or started in it", DEMO_READS = new Set(["/records"]);

/** Whoever decides was here, so the account of what happened begins again. */
const DECIDES = new Set(["/gate/decide"]);
async function readJson(req: IncomingMessage): Promise<unknown> { let text = ""; req.setEncoding("utf8"); for await (const c of req) { text += c as string; if (text.length > 64 * 1024) throw new RangeError("this is too large"); } try { return JSON.parse(text || "{}"); } catch { throw new RangeError("this is not JSON"); } }
function readSeen(x: unknown): { at: number; seen: Record<string, number> } {
  const v = x as { at?: unknown; seen?: unknown } | null; if (typeof v !== "object" || v === null || Object.keys(v).some((k) => k !== "at" && k !== "seen") || !Number.isSafeInteger(v.at) || typeof v.seen !== "object" || v.seen === null || Object.values(v.seen).some((n) => !Number.isSafeInteger(n) || (n as number) < 0)) throw new RangeError("say up to where it was read");
  return v as { at: number; seen: Record<string, number> };
}

export async function openDoor(o: DoorOptions): Promise<Door> {
  let last: string | null = null, fed: number | null = null, health: number | null = null, asked: Asked[] = [], keep = (): void => {};
  const frames: Frames = new Frames(() => ({ alone: o.alone, factories: factories.now(), usual: factories.usual(last), fed, health, asks: asked.length, ...(o.demo ? { demo: true as const } : {}) }), o.memory);
  const countHealth = (): void => { try { health = o.health?.() ?? null; } catch { health = null; } try { asked = o.asked?.() ?? []; } catch { asked = []; } };
  const factories: Factories = new Factories({ list: o.factories, changed: () => { frames.changed(); }, turned: () => void countFed() });
  const countFed = async (): Promise<void> => { const id = factories.usual(last), to = id === null ? null : factories.behind(id), r = to && (await ask<{ waiting: number }>(to, "/feed?only=count")); fed = r && Number.isInteger(r.waiting) ? r.waiting : null; frames.changed(); };

  const atHand = new AtHand({ hostDir: o.hostDir, me: o.me, factories: () => factories, ...(o.asked ? { asked: o.asked } : {}) });
  const insights = new Insights({ hostDir: o.hostDir, me: o.me, factories: () => { const now = new Map(factories.now().map((f) => [f.id, f.state])); return factories.places().map((f) => ({ ...f, running: now.get(f.id) !== "not running" })); } });
  const here = (): void => { if (!o.demo) void atHand.here().catch(() => {}); }; // it is only where an account begins
  const answer = (res: ServerResponse, status: number, body: object): void => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(body)); };
  /** What the door knows by itself. False: it is something else. `id`: in the address of a factory. */
  async function own(req: IncomingMessage, res: ServerResponse, path: string, id?: string): Promise<boolean> {
    const q = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, num = (n: string): number | undefined => { const x = q.get(n); if (x === null) return undefined; if (!/^[0-9]{1,15}$/.test(x)) throw new RangeError(`${n} is a number`); return Number(x); }, text = (n: string): string | undefined => { const x = q.get(n); if (x === null || x === "") return undefined; if (x.length > 200) throw new RangeError(`${n} is too long`); return x; };
    const read: Record<string, () => Promise<object>> = id === undefined
      ? { "/today": () => atHand.today(), "/flows": () => atHand.flows(), "/needs": () => atHand.needs(), "/coming-back": () => atHand.comingBack(), "/records": () => atHand.records({ factory: text("factory"), outcome: text("outcome"), text: text("text"), from: num("from") }),
          "/past": () => atHand.allAt(num("time") ?? NaN), "/insights": () => insights.all({ factory: text("factory"), days: num("days") }), "/insights/cases": () => insights.cases({ factory: text("factory"), days: num("days"), measure: text("measure") ?? "", group: text("group") ?? "", which: text("which"), from: num("from") }), "/insights/gate": () => insights.gate(text("key") ?? "") }
      : { "/record/feature": () => atHand.feature(id, text("name") ?? "", num("entry")), "/record/step": () => atHand.step(id, num("unit") ?? NaN, text("name"), num("after")), "/record/trace": () => atHand.trace(id, text("name") ?? "", num("entry")), "/record/at": () => atHand.at(id, { entry: num("entry"), time: num("time") }), "/record/why": () => atHand.why(id, num("entry") ?? NaN), "/record/entries": () => atHand.entries(id, { feature: text("feature"), before: num("before") }), "/record/whole": () => atHand.whole(id, text("feature")) };
    const go = req.method === "GET" && Object.hasOwn(read, path) ? read[path]! : req.method === "POST" && id === undefined && path === "/coming-back/close" ? async () => { await atHand.seen(readSeen(await readJson(req))); return { closed: true }; } : null;
    if (!go) return false;
    try { answer(res, 200, await go()); } catch (e) {
      if (e instanceof RangeError) say(res, 400, e.message); else if (e instanceof Unknown || e instanceof NoSuch) say(res, 404, e.message); else say(res, 500, "the record cannot be read now. Nothing was changed");
    }
    return true;
  }
  const html = (res: ServerResponse, status: number, body: string): void => { res.writeHead(status, PAGE_HEADERS).end(body); };
  const lead = (req: IncomingMessage, res: ServerResponse, to: string): void => { res.writeHead(302, { location: to + new URL(req.url ?? "/", "http://127.0.0.1").search, "cache-control": "no-store" }).end(); };
  const inFactory = (id: string, page: string): string => `/f/${encodeURIComponent(id)}/${page}`;
  const page = (res: ServerResponse, p: PageAt): void => {
    const file = o.files.get(p.file);
    here();
    if (file) return html(res, 200, file.body);
    html(res, 500, saying(p.name, ["A file of KILN is missing, so this page cannot be shown."]));
  };
  const nothing = (res: ServerResponse, api: boolean, what: string): void => (api ? say(res, 404, what) : html(res, 404, saying("There is no such page", [`${what[0]!.toUpperCase()}${what.slice(1)}.`])));

  async function pass(req: IncomingMessage, res: ServerResponse, id: string, path: string): Promise<void> {
    if (!passes(req.method, path)) return say(res, 404, "KILN does not know this");
    const to = factories.behind(id);
    if (!to) return say(res, 503, NOT_RUNNING);
    await passOn(req, res, to, path);
    if (DECIDES.has(path) && req.method === "POST" && res.statusCode === 200) void atHand.seen().catch(() => {});
    if (isFeed(path) && req.method === "POST") void countFed();
  }
  /** The demo, before every other rule: what is not reading is refused, and what is not named here is not there. */
  async function inDemo(demo: NonNullable<DoorOptions["demo"]>, req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void> {
    if (req.method === "POST" && pathname === "/api/demo/remove") { const x = await readJson(req).catch(() => null) as { confirmed?: unknown } | null; if (x?.confirmed !== true) return say(res, 422, "say that the demo is to be removed"); await demo.remove(); return answer(res, 200, { removed: true }); }
    if (req.method !== "GET") return say(res, 403, IN_DEMO);
    if (pathname === "/api/demo") return answer(res, 200, { ...demo.story, leave: demo.leave });
    if (pathname === "/api/demo/drawing") { const text = demo.drawings.get(new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("name") ?? ""); if (text === undefined) return say(res, 404, "there is no such drawing"); res.writeHead(200, { ...PAGE_HEADERS, "content-security-policy": DRAWING_POLICY }).end(text); return; }
    if (pathname === "/api/frame") return answer(res, 200, frames.now()); if (pathname === "/api/frame/events") return frames.follow(req, res);
    const m = /^\/f\/([^/]+)\/(.*)$/.exec(pathname), id = m && m[1] === demo.story.factory ? m[1] : null, missing = (): void => nothing(res, pathname.startsWith("/api/") || m?.[2]?.startsWith("api/") === true, "this is not part of the demo");
    if (id !== null && m![2]!.startsWith("api/")) { if (!(await own(req, res, m![2]!.slice(3), id))) missing(); return; }
    if (id !== null && m![2] === "") { res.writeHead(302, { location: "/" }).end(); return; } // the shop itself: its twelve gates
    if (id !== null) return Object.hasOwn(FACTORY_PAGES, m![2]!) && DEMO_PAGES.has(m![2]!) ? page(res, FACTORY_PAGES[m![2]!]!) : missing();
    if (pathname.startsWith("/api/")) { if (!DEMO_READS.has(pathname.slice(4)) || !(await own(req, res, pathname.slice(4)))) missing(); return; }
    if (pathname === "/") return page(res, DEMO_PAGE); if (DEMO_PAGES.has(pathname)) return page(res, WORKSHOP_PAGES[pathname]!);
    const file = pathname.endsWith(".html") ? undefined : o.files.get(pathname.slice(1)); if (file) { res.writeHead(200, { "content-type": file.type, "x-content-type-options": "nosniff", "cache-control": "no-cache" }).end(file.body); return; }
    missing();
  }
  async function other(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { pathname } = new URL(req.url ?? "/", "http://127.0.0.1"), api = pathname.startsWith("/api/") || /^\/f\/[^/]+\/api\//.test(pathname);
    if (o.demo) return inDemo(o.demo, req, res, pathname);
    if (pathname.startsWith("/api/")) {
      const path = pathname.slice(4);
      if (path === "/frame" && req.method === "GET") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(frames.now())); return; }
      if (path === "/frame/events" && req.method === "GET") return frames.follow(req, res);
      if (await own(req, res, path)) return;
      const mine = ofWorkshop.find((r) => r.path === path && (r.method ?? "GET") === req.method); if (mine) return void (await mine.handle(req, res));
      // the Feed belongs to the workshop, and the factory used last answers for it
      const id = factories.usual(last);
      if (isFeed(path)) return id === null ? say(res, 503, "no factory is running. Start one in a terminal with kiln owner") : pass(req, res, id, path);
      return nothing(res, true, "KILN does not know this");
    }
    const m = /^\/f\/([^/]+)(?:\/(.*))?$/.exec(pathname);
    if (m) {
      let id: string; try { id = decodeURIComponent(m[1]!); } catch { return nothing(res, api, "there is no such factory"); }
      if (!factories.has(id)) return nothing(res, api, "there is no such factory in this workshop");
      if (m[2] === undefined) return lead(req, res, inFactory(id, ""));
      if (m[2].startsWith("api/") && (await own(req, res, m[2].slice(3), id))) return;
      if (m[2].startsWith("api/")) return pass(req, res, id, m[2].slice(3));
      const p = Object.hasOwn(FACTORY_PAGES, m[2]) ? FACTORY_PAGES[m[2]]! : undefined;
      if (req.method !== "GET" || !p) return nothing(res, false, "KILN has no page at this address");
      if (last !== id) { last = id; keep(); frames.changed(); }
      return page(res, p);
    }
    if (req.method !== "GET") return nothing(res, true, "KILN does not know this");
    if (Object.hasOwn(WORKSHOP_PAGES, pathname)) {
      if (pathname === "/" && o.alone) { const id = factories.usual(last); if (id !== null) return lead(req, res, inFactory(id, "")); }
      return page(res, WORKSHOP_PAGES[pathname]!);
    }
    if (Object.hasOwn(OLD, pathname)) {
      const to = OLD[pathname]!, id = to.ofFactory ? factories.usual(last) : null;
      if (!to.ofFactory) return lead(req, res, to.page);
      return id === null ? html(res, 200, saying("No factory yet", ["This page belongs to a factory, and there is none in this workshop. Setup makes the first one: open the page /setup."])) : lead(req, res, inFactory(id, to.page));
    }
    const file = pathname.endsWith(".html") ? undefined : o.files.get(pathname.slice(1));
    if (file) { res.writeHead(200, { "content-type": file.type, "x-content-type-options": "nosniff", "cache-control": "no-cache" }).end(file.body); return; }
    return nothing(res, false, "KILN has no page at this address");
  }

  const ofWorkshop: Route[] = o.workshop?.({ look: () => look(), factories }) ?? [];
  const refusal = `KILN does not know this browser. Open the address that \`${o.started}\` printed.`;
  // the original of a fed picture and the drawing of a screen are asked for by the page's own markup, which cannot send the header; the name of the one and the digest of the other cannot be guessed
  const byCookie = (path: string): boolean => !/^\/(?:api|f\/[^/]+\/api)\//.test(path) || /^\/(?:api|f\/[^/]+\/api)\/(?:feed\/original|gate\/drawing|demo\/drawing)$/.test(path);
  const { server, address, notes } = await atKeptPort<WebServer>(o.dir, (port, secret) => startWebServer({ port, secret, door: { other, byCookie, refusal } }), o.port);
  last = address.last;
  keep = () => { try { keepAddress(o.dir, { ...address, last }); } catch { /* it is only where the person was last */ } };
  countHealth();
  await factories.tryAll();
  await countFed();
  const look = (): void => { factories.refresh(); countHealth(); frames.changed(); void countFed(); }, timer = setInterval(look, LOOK_MS).unref();
  return {
    port: server.port, secret: address.secret, url: `http://127.0.0.1:${server.port}/?secret=${address.secret}`, notes, factories, look,
    close: async () => { clearInterval(timer); factories.close(); frames.close(); await server.stop(); },
  };
}
