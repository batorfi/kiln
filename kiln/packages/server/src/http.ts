// `packages/server/src/http.ts` (r19 T006/T010): a bare `node:http` server — loopback only, no routing
// framework (WEB-1's own words), no new dependency (research R2). Every route passes through `session.ts`'s
// `checkRequest` first; a failing check short-circuits before any route handler ever runs.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { checkRequest, type SessionCheckRequest } from "./session.ts";

export const LOOPBACK_HOST = "127.0.0.1";

export interface Route {
  path: string;
  handle(req: IncomingMessage, res: ServerResponse): void | Promise<void>;
}

export interface WebServerOptions {
  secret: string;
  routes?: Route[];
  /** 0 = an ephemeral port chosen by the OS (the default — matches the per-launch, per-store nature of this
   * server; no fixed port is reserved for it). */
  port?: number;
}

export interface WebServer {
  readonly port: number;
  addRoute(route: Route): void;
  stop(): Promise<void>;
}

function extractSecret(req: IncomingMessage): string | undefined {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const fromQuery = url.searchParams.get("secret");
  if (fromQuery) return fromQuery;
  const cookie = req.headers.cookie;
  const match = cookie ? /(?:^|;\s*)kiln_secret=([^;]+)/.exec(cookie) : null;
  return match ? decodeURIComponent(match[1]) : undefined;
}

/** Binds loopback only (FR-001) — no configuration option this row provides to widen it. */
export async function startWebServer(opts: WebServerOptions): Promise<WebServer> {
  const routes = new Map<string, Route["handle"]>();
  for (const r of opts.routes ?? []) routes.set(r.path, r.handle);

  const server: Server = createServer((req, res) => {
    void (async () => {
      const sessionReq: SessionCheckRequest = { host: req.headers.host, origin: req.headers.origin, secret: extractSecret(req) };
      if (!checkRequest(sessionReq, opts.secret).ok) {
        // the same, generic refusal regardless of WHICH check failed (User Story 1 Acceptance Scenario 2)
        res.writeHead(403, { "content-type": "text/plain" }).end("refused");
        return;
      }
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const handle = routes.get(url.pathname);
      if (!handle) {
        res.writeHead(404, { "content-type": "text/plain" }).end("not found");
        return;
      }
      try {
        await handle(req, res);
      } catch {
        if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" }).end("internal error");
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, LOOPBACK_HOST, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    port,
    addRoute(route) {
      routes.set(route.path, route.handle);
    },
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
