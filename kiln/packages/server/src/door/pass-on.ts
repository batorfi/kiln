// r61 T007 (research R3): how a request for one factory reaches that factory's owner. Only the paths of a fixed list, with headers of its own: the factory's secret never reaches the browser, and no cookie or header of the browser reaches the factory.
// Who may ask at all was checked before (`http.ts`). It calls this machine only: 127.0.0.1, at the port that the owner named over its own socket.
import { request, type IncomingMessage, type ServerResponse } from "node:http";
import { LOOPBACK_HOST, SECRET_HEADER } from "../http.ts";
import type { Event } from "#contracts/events/types.ts";

export interface Behind { port: number; secret: string }
/** Everything a page may ask of a factory. A test holds this list to what an owner serves. */
export const PASSED: Record<"GET" | "POST", ReadonlySet<string>> = {
  GET: new Set(["/events", "/now", "/credit", "/gate/read", "/gate/document", "/gate/change", "/gate/drawing", "/notify/prefs", "/gate", "/needs", "/roadmap", "/roadmap/compare", "/roadmap/why", "/roadmap/pages", "/scan", "/foundations",
    "/concepts", "/concepts/check", "/concepts/differences", "/concepts/links", "/concepts/draft", "/concepts/opinion", "/concepts/page", "/concepts/prd", "/concepts/proposal", "/concepts/session", "/concepts/shareable", "/concepts/trace", "/concepts/versions",
    "/knowledge", "/knowledge/document", "/knowledge/findings", "/knowledge/for-zed", "/knowledge/learnings", "/knowledge/page", "/knowledge/question", "/knowledge/questions", "/knowledge/related", "/knowledge/revert", "/knowledge/search", "/knowledge/source", "/knowledge/work",
    "/bench", "/bench/asked", "/bench/branches", "/bench/candidate", "/bench/command", "/bench/deep", "/bench/deep/completing", "/bench/deep/offer", "/bench/deep/one", "/bench/focus", "/bench/note", "/bench/promotion", "/bench/research", "/bench/search", "/bench/shared", "/bench/spike", "/bench/team",
    "/feed", "/feed/item", "/feed/original", "/place/editor", "/place/lines"]),
  POST: new Set(["/gate/decide", "/gate/draft", "/gate/act", "/notify/set-prefs",
    "/roadmap/act", "/scan/act", "/foundations/act",
    "/concepts/act", "/concepts/picture", "/knowledge/act", "/bench/act", "/bench/deep/act", "/feed/act", "/feed/capture", "/feed/upload", "/place/open", "/place/copy"]),
};
export const passes = (method: string | undefined, path: string): boolean => (method === "GET" || method === "POST") && PASSED[method].has(path);
/** The Feed belongs to the workshop, so any factory that runs answers for it. */
export const isFeed = (path: string): boolean => path === "/feed" || path.startsWith("/feed/");

/** The largest thing a page sends is a file of 25 MB as base64. */
const MOST_BODY = 40 * 1024 * 1024;
const FROM_BROWSER = ["content-type", "content-length", "last-event-id"], TO_BROWSER = ["content-type", "content-length", "content-disposition", "content-security-policy", "x-content-type-options", "referrer-policy", "cache-control"];
export const say = (res: ServerResponse, status: number, error: string, more: object = {}): void => { if (res.headersSent) { res.destroy(); return; } res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify({ error, ...more })); };
const GONE = "this factory has ended or does not answer. What you typed is still here", OVER = "it is larger than 25 MB";

/** Resolves when the answer is complete or cannot be completed. It never rejects. */
export function passOn(req: IncomingMessage, res: ServerResponse, to: Behind, path: string): Promise<void> {
  return new Promise((resolve) => {
    const query = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, headers: Record<string, string> = { [SECRET_HEADER]: to.secret };
    query.delete("secret");
    for (const h of FROM_BROWSER) { const v = req.headers[h]; if (typeof v === "string") headers[h] = v; }
    let over = Number(req.headers["content-length"] ?? 0) > MOST_BODY, seen = 0;
    if (over) { req.resume(); say(res, 413, OVER); return resolve(); }
    const up = request({ host: LOOPBACK_HOST, port: to.port, method: req.method, path: `${path}${query.size > 0 ? `?${query}` : ""}`, headers, agent: false }, (answer) => {
      const status = answer.statusCode ?? 502;
      // a refusal here is about KILN's own two halves, never about the person: what the browser may do was decided before
      if (status === 403 && !String(answer.headers["content-type"]).startsWith("application/json")) { answer.resume(); say(res, 503, GONE); return resolve(); }
      // an answer is read by a page and is no page itself: opened on its own, nothing in it runs in the place where the browser keeps the secret
      const out: Record<string, string> = { "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin", "content-security-policy": "default-src 'none'; sandbox" };
      for (const h of TO_BROWSER) { const v = answer.headers[h]; if (typeof v === "string") out[h] = v; }
      res.writeHead(status, out); res.flushHeaders();
      answer.pipe(res);
      answer.on("error", () => { res.destroy(); resolve(); }); answer.on("aborted", () => res.destroy()); answer.on("close", resolve);
    });
    up.on("error", () => { if (!over) say(res, 503, GONE); resolve(); });
    res.on("close", () => { up.destroy(); resolve(); }); // the page was left
    req.on("data", (c: Buffer) => { seen += c.length; if (seen > MOST_BODY && !over) { over = true; req.unpipe(up); up.destroy(); req.resume(); say(res, 413, OVER); resolve(); } });
    req.on("error", () => up.destroy());
    req.pipe(up);
  });
}

/** One question of the front door itself. Null: no answer that can be used. */
export function ask<T>(to: Behind, path: string, waitMs = 5000): Promise<T | null> {
  return new Promise((resolve) => {
    const r = request({ host: LOOPBACK_HOST, port: to.port, path, headers: { [SECRET_HEADER]: to.secret }, agent: false, timeout: waitMs }, (a) => {
      let text = ""; a.setEncoding("utf8"); a.on("data", (c: string) => { text += c; }); a.on("error", () => resolve(null));
      a.on("end", () => { try { resolve(a.statusCode === 200 ? (JSON.parse(text) as T) : null); } catch { resolve(null); } });
    });
    r.on("timeout", () => r.destroy()); r.on("error", () => resolve(null)); r.end();
  });
}
/** An act that the front door asks of a factory itself. Status 0: it does not answer. */
export function tell(to: Behind, path: string, body: object, waitMs = 60_000): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve) => {
    const text = JSON.stringify(body), none = (): void => resolve({ status: 0, body: { error: "this factory does not answer" } });
    const r = request({ host: LOOPBACK_HOST, port: to.port, method: "POST", path, headers: { [SECRET_HEADER]: to.secret, "content-type": "application/json", "content-length": Buffer.byteLength(text) }, agent: false, timeout: waitMs }, (a) => {
      let said = ""; a.setEncoding("utf8"); a.on("data", (c: string) => { said += c; }); a.on("error", none);
      a.on("end", () => { try { resolve({ status: a.statusCode ?? 0, body: JSON.parse(said) as Record<string, unknown> }); } catch { none(); } });
    });
    r.on("timeout", () => r.destroy()); r.on("error", none); r.end(text);
  });
}
/** Follows what a factory does. `ended` is called once, also when it never began. */
export function follow(to: Behind, on: { snapshot(s: unknown): void; event(e: Event): void; ended(): void }): { stop(): void } {
  let over = false;
  const end = (): void => { if (!over) { over = true; on.ended(); } };
  const r = request({ host: LOOPBACK_HOST, port: to.port, path: "/events", headers: { [SECRET_HEADER]: to.secret }, agent: false }, (a) => {
    if (a.statusCode !== 200) { a.resume(); r.destroy(); return end(); }
    let rest = ""; a.setEncoding("utf8");
    a.on("data", (c: string) => {
      rest += c;
      for (let at; (at = rest.indexOf("\n\n")) >= 0; ) {
        const lines = rest.slice(0, at).split("\n"); rest = rest.slice(at + 2);
        const data = lines.find((l) => l.startsWith("data: ")); if (!data || over) continue;
        // a factory of another version may say it otherwise: then it is not followed, and the others are
        try { const what = JSON.parse(data.slice(6)) as unknown; if (lines.includes("event: snapshot")) on.snapshot(what); else on.event(what as Event); } catch { r.destroy(); return end(); }
      }
    });
    a.on("close", end); a.on("error", end);
  });
  r.on("error", end); r.end();
  return { stop: () => { over = true; r.destroy(); } };
}
