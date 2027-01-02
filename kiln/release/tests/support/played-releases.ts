// The releases of KILN on GitHub, played on this machine: `latest/download/<file>` and `download/v<version>/<file>`, passed on to another address as GitHub does. A test can cut an answer off, or have it say something else.
import { createServer, type Server } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

export interface PlayedReleases { base: string; latest: string; asked: string[]; /** Bytes after which the answer breaks off. */ cut: number | null; /** Waits this long before each piece. */ slow: number; down: boolean; close(): Promise<void> }
export async function playReleases(shop: string, latest: string): Promise<PlayedReleases> {
  const server: Server = createServer((q, a) => {
    const url = q.url ?? "/"; p.asked.push(url); const no = (): void => { a.writeHead(404).end("Not Found"); }; if (p.down) return no();
    const m = /^\/releases\/(?:latest\/download|download\/v([\w.-]+))\/([\w.-]+)$/.exec(url); if (m) { a.writeHead(302, { location: `/files/${m[1] ?? p.latest}/${m[2]}` }).end(); return; }
    const f = /^\/files\/([\w.-]+)\/([\w.-]+)$/.exec(url), at = f && join(shop, f[1]!, f[2]!); if (!at || !existsSync(at)) return no();
    a.writeHead(200, { "content-length": statSync(at).size }); const from = createReadStream(at); if (p.cut === null && p.slow === 0) { from.pipe(a); return; }
    let sent = 0; from.on("data", (d) => { if (p.cut !== null && sent + d.length > p.cut) { from.destroy(); a.write(d.subarray(0, p.cut - sent), () => a.destroy()); return; } sent += d.length; from.pause(); a.write(d); setTimeout(() => from.resume(), p.slow); }); from.on("end", () => a.end());
  });
  await new Promise<void>((y) => server.listen(0, "127.0.0.1", y));
  const p: PlayedReleases = { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/releases`, latest, asked: [], cut: null, slow: 0, down: false, close: () => new Promise((y) => { server.closeAllConnections(); server.close(() => y()); }) };
  return p;
}
