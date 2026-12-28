// r34: pretend web sites on this machine. Names resolve to a public address; only then does the test's `dial` lead to the local server — so every check of web.ts runs as it does for real.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { WebOptions } from "#bench/web.ts";

export const PUBLIC = "93.184.216.34";
export interface Sites { net: Required<Pick<WebOptions, "resolve" | "dial">>; asked: { host: string; path: string; headers: IncomingMessage["headers"]; method: string; body: string }[]; dialled: string[]; names: Record<string, string[]> }
type Page = string | ((req: IncomingMessage, res: ServerResponse, body: string) => void);
/** `pages` is keyed by "host/path". A text is served as HTML. */
export async function withSites(pages: Record<string, Page>, run: (s: Sites) => Promise<void>): Promise<void> {
  const asked: Sites["asked"] = [];
  const dialled: string[] = [];
  const names: Record<string, string[]> = {};
  const server = createServer((req, res) => {
    const host = String(req.headers.host);
    const entry = { host, path: req.url!, headers: req.headers, method: req.method!, body: "" };
    asked.push(entry);
    req.on("data", (d: Buffer) => { entry.body += d.toString("utf8"); });
    if (req.method === "POST") return void req.on("end", () => serve(req, res, host, entry.body));
    serve(req, res, host, "");
  });
  const serve = (req: IncomingMessage, res: ServerResponse, host: string, body: string): void => {
    const page = pages[`${host}${req.url}`] ?? pages[`${host}${req.url!.split("?")[0]}?`];
    if (page === undefined) return void res.writeHead(404).end();
    if (typeof page === "function") return page(req, res, body);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "set-cookie": "id=1" }).end(page);
  };
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  try {
    await run({ asked, dialled, names, net: { resolve: async (h) => names[h] ?? [PUBLIC], dial: (address) => { dialled.push(address); return { host: "127.0.0.1", port, plain: true }; } } });
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
}
export const redirect = (to: string, status = 302): Page => (_q, res) => { res.writeHead(status, { location: to }).end(); };
export const answer = (status: number, type = "text/html", body: string | Buffer = "", headers: Record<string, string> = {}): Page => (_q, res) => { res.writeHead(status, { "content-type": type, ...headers }).end(body); };
