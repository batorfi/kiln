// `packages/server/src/http.ts` (r19 T006/T010): a bare `node:http` server — loopback only, no routing
// framework (WEB-1's own words), no new dependency (research R2). Every route passes through `session.ts`'s
// `checkRequest` first; a failing check short-circuits before any route handler ever runs.
import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { checkRequest, type SessionCheckRequest } from "./session.ts";

// Re-exported so a route's own handler (e.g. `cli/src/gate-commands.ts`) can type `req`/`res` without
// importing `node:http` itself — that file is outside `checks/network-allowlist.json` (it never listens or
// connects over a port/host of its own), and `tests/no-network.test.ts` forbids the bare substring
// "node:http" anywhere outside the allowlist, type-only import or not (the SAME reason `sse.ts`'s own entry
// there names: a file that only ever needs these two TYPES, never a listener of its own).
export type { IncomingMessage, ServerResponse };

export const LOOPBACK_HOST = "127.0.0.1";

export interface Route {
  path: string;
  /** Default `"GET"`. r20: a `"POST"` route is always state-changing (FR-029/030) — the one new rule a write
   * needs beyond every read's own Host/Origin/secret check. */
  method?: "GET" | "POST";
  handle(req: IncomingMessage, res: ServerResponse): void | Promise<void>;
}

/** r20: the request's JSON body, for a `"POST"` route's own handler — never read by the session check itself,
 * since the secret and `decidedBy` (WEB-2, research.md R8) travel by header/session, not the body. Rejects on
 * malformed JSON or a body over 1 MiB (a move or an evidence request is small; this is not a file upload surface). */
export class BodyTooLarge extends Error { override name = "BodyTooLarge"; constructor() { super("body too large"); } }
/** r56: `most` for the one route that takes a document. Of a body that is too large nothing more is kept; its end is waited for, so that the refusal can be read, unless it never ends. */
export function readJsonBody(req: IncomingMessage, most = 1024 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = "", seen = 0;
    req.setEncoding("utf8"); // a letter of more than one byte may arrive in two chunks
    req.on("data", (chunk: string) => {
      seen += chunk.length;
      if (seen <= most) data += chunk;
      else { data = ""; if (seen > 64 * 1024 * 1024) { reject(new BodyTooLarge()); req.destroy(); } }
    });
    req.on("end", () => {
      if (seen > most) return reject(new BodyTooLarge());
      try {
        resolve(data === "" ? {} : JSON.parse(data));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const routeKey = (method: string, path: string): string => `${method} ${path}`;

export interface WebServerOptions {
  secret: string;
  routes?: Route[];
  /** 0 = an ephemeral port chosen by the OS (the default — matches the per-launch, per-store nature of this
   * server; no fixed port is reserved for it). */
  port?: number;
  /** r61: this is the front door that browsers use, and not a factory behind it. */
  door?: {
    /** Answers everything that has no route of its own. */
    other: Route["handle"];
    /** Which addresses a browser may read without the header: pages and their files. For the rest a cookie is not enough, because a browser sends it to every port of this machine. */
    byCookie(pathname: string): boolean;
    /** What somebody reads who has no right to be here. */
    refusal: string;
  };
}

/** What the cookie of a front door holds. It opens pages, which hold nothing of anybody, and the secret cannot be found from it. */
const pageKey = (secret: string): string => createHash("sha256").update(`kiln page ${secret}`).digest("hex");
const same = (a: string, b: string): boolean => { const [x, y] = [a, b].map((v) => createHash("sha256").update(v).digest()); return timingSafeEqual(x!, y!); };
/** At a front door host and origin fit to the port too: another program of this machine is another place. */
function mayEnter(req: IncomingMessage, secret: string, port: number, door: NonNullable<WebServerOptions["door"]>): boolean {
  const hosts = ["127.0.0.1", "localhost", "[::1]"].map((h) => `${h}:${port}`), { host, origin } = req.headers, reading = req.method === "GET";
  if (host === undefined || !hosts.includes(host) || (origin !== undefined && origin !== `http://${host}`)) return false;
  const header = req.headers[SECRET_HEADER];
  if (header !== undefined) return typeof header === "string" && same(header, secret);
  let url: URL;
  try { url = new URL(req.url ?? "/", "http://127.0.0.1"); } catch { return false; }
  if (!reading || !door.byCookie(url.pathname)) return false;
  const asked = url.searchParams.get("secret");
  if (asked !== null) return same(asked, secret);
  const cookie = new RegExp(`(?:^|;\\s*)kiln_${port}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.cookie ?? "");
  return cookie !== null && same(cookie[1]!, pageKey(secret));
}

export interface WebServer {
  readonly port: number;
  addRoute(route: Route): void;
  stop(): Promise<void>;
}

/** r20 (FR-030, research.md R7): the custom header a cross-site form/script cannot attach — checked FIRST, so a
 * state-changing request that carries it is never penalized for also carrying an ambient cookie. */
export const SECRET_HEADER = "x-kiln-secret";

function extractSecret(req: IncomingMessage): { secret: string | undefined; fromHeader: boolean } {
  const header = req.headers[SECRET_HEADER];
  if (typeof header === "string" && header !== "") return { secret: header, fromHeader: true };
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const fromQuery = url.searchParams.get("secret");
  if (fromQuery) return { secret: fromQuery, fromHeader: false };
  const cookie = req.headers.cookie;
  const match = cookie ? /(?:^|;\s*)kiln_secret=([^;]+)/.exec(cookie) : null;
  return { secret: match ? decodeURIComponent(match[1]) : undefined, fromHeader: false };
}

/** Binds loopback only (FR-001) — no configuration option this row provides to widen it. */
export async function startWebServer(opts: WebServerOptions): Promise<WebServer> {
  const routes = new Map<string, Route["handle"]>();
  for (const r of opts.routes ?? []) routes.set(routeKey(r.method ?? "GET", r.path), r.handle);

  let port = 0;
  const server: Server = createServer((req, res) => {
    // r61: an address or a cookie that cannot be read is somebody's request too, and comes before any check. It must not end this process.
    const refused = (): void => { if (res.headersSent) { res.destroy(); return; } res.writeHead(403, { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff" }).end(opts.door?.refusal ?? "refused"); };
    void (async () => {
      const method = (req.method ?? "GET").toUpperCase();
      const stateChanging = method !== "GET";
      if (opts.door) {
        if (!mayEnter(req, opts.secret, port, opts.door)) { refused(); return; }
        const { pathname } = new URL(req.url ?? "/", "http://127.0.0.1");
        if (opts.door.byCookie(pathname)) res.setHeader("set-cookie", `kiln_${port}=${pageKey(opts.secret)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`); // an address that was kept opens again (FR-005)
        try { await (routes.get(routeKey(method, pathname)) ?? opts.door.other)(req, res); } catch { if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: "KILN could not do this" })); else res.destroy(); }
        return;
      }
      const { secret, fromHeader } = extractSecret(req);
      const sessionReq: SessionCheckRequest = { host: req.headers.host, origin: req.headers.origin, secret, secretFromHeader: fromHeader };
      if (!checkRequest(sessionReq, opts.secret, undefined, stateChanging).ok) {
        // the same, generic refusal regardless of WHICH check failed (User Story 1 Acceptance Scenario 2) — a wrong secret, a wrong Host, and a write with no header all look identical from outside.
        res.writeHead(403, { "content-type": "text/plain" }).end("refused");
        return;
      }
      // r58: a page's own declarative <link>/<script src> requests carry no secret of their own — the browser
      // issues them, not the page's JS, so there is no call site to append `?secret=` to. Mirroring the secret
      // onto a cookie (already read by `extractSecret` above; never sufficient alone for a state-changing
      // request, `checkRequest`'s own `stateChanging` rule) lets those same-origin requests authenticate
      // ambiently, the one case a cookie is the right tool rather than a loophole. `SameSite=Strict` keeps it
      // off any cross-site request entirely, including a top-level navigation from another origin.
      res.setHeader("set-cookie", `kiln_secret=${opts.secret}; Path=/; HttpOnly; SameSite=Strict`);
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const handle = routes.get(routeKey(method, url.pathname));
      if (!handle) {
        res.writeHead(404, { "content-type": "text/plain" }).end("not found");
        return;
      }
      try {
        await handle(req, res);
      } catch {
        if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" }).end("internal error");
      }
    })().catch(refused);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, LOOPBACK_HOST, () => resolve());
  });
  const address = server.address();
  port = typeof address === "object" && address ? address.port : 0;

  return {
    port,
    addRoute(route) {
      routes.set(routeKey(route.method ?? "GET", route.path), route.handle);
    },
    stop: () => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }), // r61: a page that listens would hold the end up for ever
  };
}
