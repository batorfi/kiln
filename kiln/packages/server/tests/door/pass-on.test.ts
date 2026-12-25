// r61 T007 (research R3): what must not work at the front door. A mistake here would open every factory of the workshop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { connect } from "node:net";
import type { Known } from "#server/door/factories.ts";
import { raw, withDoor } from "./support.ts";

test("without the secret, from another host or from another place nothing answers, and no refusal says which it was", () => withDoor(async ({ door, get }) => {
  const host = `127.0.0.1:${door.port}`, s = { "x-kiln-secret": door.secret }, tries: Record<string, string>[] = [
    { host }, { host, "x-kiln-secret": "wrong" }, { host, "x-kiln-secret": "" }, { host, "x-kiln-secret": "behind-a" }, { ...s, host: "evil.example" }, { ...s, host: "127.0.0.1" }, { ...s, host: `127.0.0.1:${door.port + 1}` }, { ...s, host: `localhost.evil.example:${door.port}` },
    { ...s, host, origin: "http://evil.example" }, { ...s, host, origin: "null" }, { ...s, host, origin: "http://127.0.0.1:1" }, { ...s, host, origin: `https://${host}` }, { ...s, host, origin: `http://localhost:${door.port}` },
  ], said = new Set<string>();
  for (const headers of tries) for (const [path, method] of [["/", "GET"], ["/api/frame", "GET"], ["/f/a/api/gate", "GET"], ["/f/a/api/bench/act", "POST"]] as const) { const r = await raw(door.port, path, { method, headers }); assert.equal(r.status, 403, `${method} ${path} ${JSON.stringify(headers)}`); assert.equal(r.headers["set-cookie"], undefined); said.add(r.text); }
  assert.equal(said.size, 1); assert.doesNotMatch([...said][0]!, /[0-9a-f]{20}/); assert.equal((await get("/", { origin: `http://${host}` })).status, 200);
}, { before: ["a"] }));
test("the cookie opens pages and nothing else, and the secret is not in it; an address with the secret opens pages only", () => withDoor(async ({ door }) => {
  const host = `127.0.0.1:${door.port}`, first = await raw(door.port, `/f/a/?secret=${door.secret}`, { headers: { host } }), cookie = String(first.headers["set-cookie"]);
  assert.equal(first.status, 200); assert.match(cookie, /HttpOnly; SameSite=Strict/); assert.ok(!cookie.includes(door.secret)); const pair = cookie.split(";")[0]!.replace(/^\[?"?/, "");
  for (const p of ["/", "/f/a/bench", "/shared.css", "/s17-bench.html"]) assert.ok([200, 302].includes((await raw(door.port, p, { headers: { host, cookie: `x=1; ${pair}` } })).status), p);
  for (const p of ["/api/frame", "/api/frame/events", "/f/a/api/gate", "/f/a/api/events", "/f/a/api/feed", "/api/feed", `/api/frame?secret=${door.secret}`, `/f/a/api/gate?secret=${door.secret}`]) assert.equal((await raw(door.port, p, { headers: { host, cookie: pair } })).status, 403, p);
  assert.equal((await raw(door.port, "/f/a/api/bench/act", { method: "POST", body: "{}", headers: { host, cookie: pair } })).status, 403); assert.equal((await raw(door.port, "/", { headers: { host, cookie: pair.replace(/=./, "=0").slice(0, -1) + "0" } })).status, 403);
}, { before: ["a"] }));
test("only listed paths reach a factory, by either method, however the path is written", () => withDoor(async ({ door, get, post, add }) => {
  const a = await add("a"); assert.ok(await door.factories.up({ id: "a", name: "a", store: a.store }));
  for (const p of ["/not-on-the-list", "/", "", "/s8-knowledge.html", "/%67ate", "//gate", "/gate/", "/gate/../not-on-the-list", "/%2e%2e/not-on-the-list", "/..%2fnot-on-the-list", "/bench/act", "/GATE", "/gate%00", "/http://evil.example/", "/__proto__", "/constructor"]) assert.notEqual((await get(`/f/a/api${p}`)).status, 200, p);
  for (const p of ["/gate", "/not-on-the-list", "/events"]) assert.equal((await post(`/f/a/api${p}`)).status, 404, p);
  for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"]) assert.notEqual((await raw(a.port, "/x", { method })).status, 200);
  assert.deepEqual(a.heard, []); assert.equal((await get("/f/a/api/gate")).status, 200);
}));
test("the factory's secret never reaches the browser, and nothing of the browser reaches the factory but what was asked", () => withDoor(async ({ get, post, door, add }) => {
  const a = await add("a"); assert.ok(await door.factories.up({ id: "a", name: "a", store: a.store }));
  const r = await get("/f/a/api/gate?id=gate%3Af%3A1&secret=mine", { cookie: "kiln_x=1", authorization: "Bearer x", "x-forwarded-for": "1.2.3.4", referer: "http://x/?secret=1", "x-other": "1" }); assert.deepEqual([r.status, r.json], [200, { from: "a" }]);
  assert.equal(r.headers["x-inner"], undefined); assert.equal(r.headers["set-cookie"], undefined); assert.ok(!JSON.stringify([r.headers, r.text]).includes("behind-a"));
  const [h] = a.heard; assert.equal(h!.url, "/gate?id=gate%3Af%3A1"); assert.deepEqual(Object.keys(h!.headers).sort(), ["connection", "host", "x-kiln-secret"]); assert.equal(h!.headers["x-kiln-secret"], "behind-a"); assert.ok(!JSON.stringify(h).includes(door.secret));
  assert.equal((await post("/f/a/api/bench/act", { command: "é" })).status, 200); assert.equal(a.heard[1]!.body, '{"command":"é"}'); const all = JSON.stringify([(await get("/api/frame")).text, (await get("/f/a/")).text]); assert.ok(!all.includes("behind-a") && !all.includes(a.store) && !all.includes(String(a.port)) && !all.includes(door.secret), "nor where it is");
}));
test("a body that is too large is refused, whether it says so or not, and the factory gets no whole of it", () => withDoor(async ({ door, post, add }) => {
  const a = await add("a"); await door.factories.up({ id: "a", name: "a", store: a.store }); const big = 41 * 1024 * 1024;
  assert.equal((await post("/f/a/api/bench/act", "x".repeat(big))).status, 413);
  const status = await new Promise<string>((resolve, reject) => { const s = connect(door.port, "127.0.0.1"); let got = ""; s.on("data", (d) => { got += d; if (got.includes("\r\n")) { resolve(got.split("\r\n")[0]!); s.destroy(); } }); s.on("error", (e) => (got ? undefined : reject(e)));
    s.write(`POST /f/a/api/bench/act HTTP/1.1\r\nHost: 127.0.0.1:${door.port}\r\nX-Kiln-Secret: ${door.secret}\r\nTransfer-Encoding: chunked\r\n\r\n`); const part = "x".repeat(1024 * 1024); let n = 0; const more = (): void => { while (n++ < 42) if (!s.write(`100000\r\n${part}\r\n`)) { s.once("drain", more); return; } }; more(); });
  assert.match(status, / 413 /); assert.deepEqual(a.heard, []); assert.equal((await post("/f/a/api/bench/act", { still: "works" })).status, 200);
}));
test("an owner that ends in the middle of an answer or of a stream leaves the door standing, and the page hears a sentence", () => withDoor(async ({ door, get, post, add, until }) => {
  let cut: () => void = () => {}; const a = await add("a", [{ path: "/bench", handle: (q, r) => { r.writeHead(200, { "content-type": "application/json" }); r.write("{"); cut = () => q.socket.destroy(); } }, { path: "/roadmap/ask", method: "POST", handle: (q) => { q.socket.destroy(); } }]);
  await door.factories.up({ id: "a", name: "a", store: a.store }); const half = get("/f/a/api/bench"); await until("the answer to begin", () => cut.toString().includes("destroy")); cut(); await assert.rejects(half);
  const r = await post("/f/a/api/roadmap/ask"); assert.equal(r.status, 503); assert.match(r.json.error, /does not answer/);
  await a.stop(); await until("the end to be seen", () => door.factories.now()[0]!.state === "not running"); const gone = await get("/f/a/api/gate"); assert.equal(gone.status, 503); assert.match(gone.json.error, /is not running/); assert.ok(!gone.text.includes(a.store));
}));
/** One request as it is written, by nobody in particular. */
const wire = (port: number, text: string): Promise<string> => new Promise((resolve) => { const s = connect(port, "127.0.0.1", () => s.end(text)); let got = ""; s.on("data", (d) => { got += d; }); s.on("error", () => resolve(got)); s.on("close", () => resolve(got)); });
test("an address or a cookie that cannot be read ends neither the door nor a factory, with the secret or without", () => withDoor(async ({ door, get, add }) => {
  const a = await add("a"); await door.factories.up({ id: "a", name: "a", store: a.store });
  for (const [port, secret] of [[door.port, door.secret], [a.port, a.secret]] as const) for (const target of ["//", "http://[", "/%", "*"]) for (const more of ["", `X-Kiln-Secret: ${secret}\r\n`, "Cookie: kiln_secret=%zz\r\n"]) assert.match(await wire(port, `GET ${target} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n${more}\r\n`), /^HTTP\/1\.1 [2-5]\d\d /, `${target} ${more}`);
  assert.equal((await get("/f/a/api/gate")).status, 200);
}));
test("an answer of a factory is no page: nothing in it runs where the browser keeps the secret", () => withDoor(async ({ door, get, add }) => {
  const a = await add("a", [{ path: "/bench/note", handle: (_q, r) => { r.writeHead(200, { "content-type": "text/html" }).end("<script src=/frame.js></script>"); } }, { path: "/feed/original", handle: (_q, r) => { r.writeHead(200, { "content-type": "image/png", "content-security-policy": "sandbox" }).end("x"); } }]); await door.factories.up({ id: "a", name: "a", store: a.store });
  const h = (await get("/f/a/api/bench/note")).headers; assert.equal(h["content-security-policy"], "default-src 'none'; sandbox"); assert.equal(h["cross-origin-resource-policy"], "same-origin"); assert.equal(h["x-content-type-options"], "nosniff"); assert.equal((await get("/api/feed/original")).headers["content-security-policy"], "sandbox");
}));
test("a factory that speaks otherwise, or a list that cannot be read, takes nothing away from the others", () => { let broken = false; const known: Known[] = []; return withDoor(async ({ door, get, add, listed, until }) => {
  const a = await add("a"), b = await add("b"); b.snapshot = { nothing: true }; (a as { needs: unknown }).needs = { other: 1 }; known.push(...listed);
  const states = (): string[] => door.factories.now().map((f) => f.state); door.look(); await door.factories.tryAll(); await until("one to be followed and the other to be left", () => String(states()) === "idle,not running");
  known.length = 0; broken = true; door.look(); await b.stop(); await new Promise((r) => setTimeout(r, 150)); assert.deepEqual(states(), ["idle", "not running"]); assert.equal((await get("/f/a/api/gate")).status, 200);
}, { factories: () => { if (broken) throw new Error("locked"); return known; } }); });
