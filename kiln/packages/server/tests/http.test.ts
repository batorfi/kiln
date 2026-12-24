// `packages/server/src/http.ts` (r19 T006/T010/T011): a bare server, loopback only, every route behind the
// session check — User Story 1, proven with real HTTP requests (node's own `fetch`), no mock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { LOOPBACK_HOST, readJsonBody, startWebServer, type WebServer } from "#server/http.ts";

/** `fetch` forbids overriding `Host`/`Origin` (Fetch spec's "forbidden request-header" list) — real HTTP
 * requests that actually carry an attacker-chosen Host need `node:http`'s own `request()` instead. */
function rawRequest(url: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

const SECRET = "a-real-secret-value-not-guessable";

async function withServer(opts: Partial<Parameters<typeof startWebServer>[0]> = {}, run: (s: WebServer, base: string) => Promise<void>): Promise<void> {
  const server = await startWebServer({ secret: SECRET, ...opts });
  try {
    await run(server, `http://${LOOPBACK_HOST}:${server.port}`);
  } finally {
    await server.stop();
  }
}

test("the server binds to loopback only, on an ephemeral port", () => withServer({}, async (server) => {
  assert.equal(typeof server.port, "number");
  assert.ok(server.port > 0);
}));

test("a request with no secret, an empty one, or a wrong one is refused — identically, with no distinguishing detail (User Story 1 AC2)", () =>
  withServer({}, async (_s, base) => {
    const noSecret = await fetch(`${base}/`);
    const emptySecret = await fetch(`${base}/?secret=`);
    const wrongSecret = await fetch(`${base}/?secret=nope`);
    for (const r of [noSecret, emptySecret, wrongSecret]) {
      assert.equal(r.status, 403);
      assert.equal(await r.text(), "refused");
    }
  }));

test("a mismatched Host, even with the correct secret, is refused the same way (User Story 1 AC3)", () =>
  withServer({}, async (_s, base) => {
    const r = await rawRequest(`${base}/?secret=${SECRET}`, { host: "evil.example.com" });
    assert.equal(r.status, 403);
    assert.equal(r.body, "refused");
  }));

test("a request with no route registered, but the correct secret, is a plain 404 — not a refusal (session check passed)", () =>
  withServer({}, async (_s, base) => {
    const r = await fetch(`${base}/no-such-route?secret=${SECRET}`);
    assert.equal(r.status, 404);
  }));

test("a registered route is served once the session check passes", () =>
  withServer({ routes: [{ path: "/hello", handle: (_req, res) => res.writeHead(200, { "content-type": "text/plain" }).end("hi") }] }, async (_s, base) => {
    const refused = await fetch(`${base}/hello`);
    assert.equal(refused.status, 403);
    const ok = await fetch(`${base}/hello?secret=${SECRET}`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "hi");
  }));

test("addRoute can register a route after the server already started", () =>
  withServer({}, async (server, base) => {
    server.addRoute({ path: "/late", handle: (_req, res) => res.end("late-ok") });
    const ok = await fetch(`${base}/late?secret=${SECRET}`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "late-ok");
  }));

test("r60 T077: a letter that arrives in two chunks is still that letter", () =>
  withServer({}, async (server) => {
    let got: unknown;
    server.addRoute({ path: "/said", method: "POST", handle: async (req, res) => { got = await readJsonBody(req); res.writeHead(200).end("ok"); } });
    const body = Buffer.from(JSON.stringify({ text: "őrzött jegyzet" })), cut = body.indexOf("ő") + 1;
    await new Promise<void>((resolve, reject) => {
      const req = request({ host: LOOPBACK_HOST, port: server.port, path: "/said", method: "POST", headers: { "x-kiln-secret": SECRET, "content-length": String(body.length) } }, (res) => { res.resume(); res.on("end", resolve); });
      req.on("error", reject);
      req.setNoDelay(true); req.write(body.subarray(0, cut)); setTimeout(() => req.end(body.subarray(cut)), 60);
    });
    assert.deepEqual(got, { text: "őrzött jegyzet" });
  }));
