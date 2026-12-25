// r61 T008 (research R1 to R4, contracts/front-door.md): the front door. One address for all factories of the workshop, or for the one factory of an owner that runs alone. It serves the pages, says what is going on, and passes on what belongs to a factory.
import { startWebServer, type IncomingMessage, type ServerResponse, type WebServer } from "../http.ts";
import { atKeptPort, keepAddress } from "./address.ts";
import { Factories, type Known } from "./factories.ts";
import { Frames, type Frame } from "./frame.ts";
import { FACTORY_PAGES, OLD, PAGE_HEADERS, saying, WORKSHOP_PAGES, type PageAt } from "./pages.ts";
import { ask, isFeed, passes, passOn, say } from "./pass-on.ts";

export interface DoorOptions {
  /** Where the address is kept. */
  dir: string; port?: number; alone: boolean;
  /** The factories that are registered. */
  factories: () => Known[];
  /** The pages and their files, read once: a path of a request never names a file of this machine. */
  files: ReadonlyMap<string, { type: string; body: string }>;
  /** The terminal command that shows the address again. */
  started: string;
  memory?: () => Frame["memory"];
}
export interface Door { readonly port: number; readonly secret: string; /** With the secret in it: for the terminal only. */ readonly url: string; readonly notes: string[]; readonly factories: Factories; /** Looks again at what no event tells: the list of factories, the Feed, the memory. */ look(): void; close(): Promise<void> }

const NOT_RUNNING = "this factory is not running. Start it in a terminal with kiln owner, and this page goes on by itself", LOOK_MS = 30_000;

export async function openDoor(o: DoorOptions): Promise<Door> {
  let last: string | null = null, fed: number | null = null, keep = (): void => {};
  const frames: Frames = new Frames(() => ({ alone: o.alone, factories: factories.now(), usual: factories.usual(last), fed }), o.memory);
  const factories: Factories = new Factories({ list: o.factories, changed: () => { frames.changed(); }, turned: () => void countFed() });
  const countFed = async (): Promise<void> => { const id = factories.usual(last), to = id === null ? null : factories.behind(id), r = to && (await ask<{ waiting: number }>(to, "/feed?only=count")); fed = r && Number.isInteger(r.waiting) ? r.waiting : null; frames.changed(); };

  const html = (res: ServerResponse, status: number, body: string): void => { res.writeHead(status, PAGE_HEADERS).end(body); };
  const lead = (req: IncomingMessage, res: ServerResponse, to: string): void => { res.writeHead(302, { location: to + new URL(req.url ?? "/", "http://127.0.0.1").search, "cache-control": "no-store" }).end(); };
  const inFactory = (id: string, page: string): string => `/f/${encodeURIComponent(id)}/${page}`;
  const page = (res: ServerResponse, p: PageAt): void => {
    const file = p.file && o.files.get(p.file);
    if (file) return html(res, 200, file.body);
    html(res, 200, saying(p.name, [`This page is not built yet. It comes with part ${p.part} of the work on the browser.`, ...(p.until ? [`${p.until}.`] : [])]));
  };
  const nothing = (res: ServerResponse, api: boolean, what: string): void => (api ? say(res, 404, what) : html(res, 404, saying("There is no such page", [`${what[0]!.toUpperCase()}${what.slice(1)}.`])));

  async function pass(req: IncomingMessage, res: ServerResponse, id: string, path: string): Promise<void> {
    if (!passes(req.method, path)) return say(res, 404, "KILN does not know this");
    const to = factories.behind(id);
    if (!to) return say(res, 503, NOT_RUNNING);
    await passOn(req, res, to, path);
    if (isFeed(path) && req.method === "POST") void countFed();
  }
  async function other(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { pathname } = new URL(req.url ?? "/", "http://127.0.0.1"), api = pathname.startsWith("/api/") || /^\/f\/[^/]+\/api\//.test(pathname);
    if (pathname.startsWith("/api/")) {
      const path = pathname.slice(4);
      if (path === "/frame" && req.method === "GET") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(frames.now())); return; }
      if (path === "/frame/events" && req.method === "GET") return frames.follow(req, res);
      // what belongs to the workshop is answered by the factory used last: the Feed, the team, the settings
      const id = factories.usual(last);
      if (isFeed(path) || ["/models-and-policy", "/team-space", "/people"].includes(path)) return id === null ? say(res, 503, "no factory is running. Start one in a terminal with kiln owner") : pass(req, res, id, path);
      return nothing(res, true, "KILN does not know this");
    }
    const m = /^\/f\/([^/]+)(?:\/(.*))?$/.exec(pathname);
    if (m) {
      let id: string; try { id = decodeURIComponent(m[1]!); } catch { return nothing(res, api, "there is no such factory"); }
      if (!factories.has(id)) return nothing(res, api, "there is no such factory in this workshop");
      if (m[2] === undefined) return lead(req, res, inFactory(id, ""));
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
      return id === null ? html(res, 200, saying("No factory yet", ["This page belongs to a factory, and there is none in this workshop. In the terminal: kiln init."])) : lead(req, res, inFactory(id, to.page));
    }
    const file = pathname.endsWith(".html") ? undefined : o.files.get(pathname.slice(1));
    if (file) { res.writeHead(200, { "content-type": file.type, "x-content-type-options": "nosniff", "cache-control": "no-cache" }).end(file.body); return; }
    return nothing(res, false, "KILN has no page at this address");
  }

  const refusal = `KILN does not know this browser. Open the address that \`${o.started}\` printed.`;
  // the original of a fed picture is asked for by the page's own markup, which cannot send the header; its name cannot be guessed
  const byCookie = (path: string): boolean => !/^\/(?:api|f\/[^/]+\/api)\//.test(path) || /^\/(?:api|f\/[^/]+\/api)\/feed\/original$/.test(path);
  const { server, address, notes } = await atKeptPort<WebServer>(o.dir, (port, secret) => startWebServer({ port, secret, door: { other, byCookie, refusal } }), o.port);
  last = address.last;
  keep = () => { try { keepAddress(o.dir, { ...address, last }); } catch { /* it is only where the person was last */ } };
  await factories.tryAll();
  await countFed();
  const look = (): void => { factories.refresh(); void countFed(); }, timer = setInterval(look, LOOK_MS).unref();
  return {
    port: server.port, secret: address.secret, url: `http://127.0.0.1:${server.port}/?secret=${address.secret}`, notes, factories, look,
    close: async () => { clearInterval(timer); factories.close(); frames.close(); await server.stop(); },
  };
}
