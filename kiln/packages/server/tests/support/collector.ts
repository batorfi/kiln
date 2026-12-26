// r36: a played program that collects traces, on this machine. It keeps what it is sent, and answers as a test tells it to.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface Got { path: string; method: string; type: string; body: any; raw: string }
export interface Collector { port: number; got: Got[]; /** What it answers from now on. */ answer: (req: IncomingMessage, res: ServerResponse) => void; spans(): any[]; close(): Promise<void> }
export const TAKEN = (_req: IncomingMessage, res: ServerResponse): void => { res.writeHead(200, { "content-type": "application/json" }).end("{}"); };
export async function collector(port = 0): Promise<Collector> {
  const c: Collector = { port, got: [], answer: TAKEN, spans: () => c.got.flatMap((g) => g.body.resourceSpans.flatMap((r: any) => r.scopeSpans.flatMap((s: any) => s.spans))), close: () => new Promise((yes) => { server.closeAllConnections(); server.close(() => yes()); }) };
  const server = createServer((req, res) => { let raw = ""; req.setEncoding("utf8"); req.on("data", (x) => { raw += x; }); req.on("end", () => { c.got.push({ path: req.url!, method: req.method!, type: String(req.headers["content-type"]), body: JSON.parse(raw), raw }); c.answer(req, res); }); });
  await new Promise<void>((yes) => server.listen(port, "127.0.0.1", yes)); c.port = (server.address() as AddressInfo).port; return c;
}
