// r61 T005 (FR-005): the address stays; what cannot be trusted is not used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ADDRESS_FILE, atKeptPort, keepAddress, readAddress } from "#server/door/address.ts";
import { startWebServer } from "#server/http.ts";

const inDir = async (run: (dir: string) => unknown): Promise<void> => { const dir = mkdtempSync(join(tmpdir(), "k61-address-")); try { await run(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const listen = (port: number, secret: string) => startWebServer({ port, secret });

test("the address is the same after a new start, and only the person can read the file", () => inDir(async (dir) => {
  const a = await atKeptPort(dir, listen); await a.server.stop(); assert.deepEqual(a.notes, []);
  assert.equal(statSync(join(dir, ADDRESS_FILE)).mode & 0o777, 0o600); assert.deepEqual(readdirSync(dir), [ADDRESS_FILE], "nothing is left beside it");
  const b = await atKeptPort(dir, listen); await b.server.stop(); assert.deepEqual([b.address, b.server.port], [a.address, a.server.port]); assert.match(a.address.secret, /^[0-9a-f]{64}$/);
}));
test("a taken port gives a new address, which is said and kept; a port the person chose is an error instead", () => inDir(async (dir) => {
  const a = await atKeptPort(dir, listen), b = await atKeptPort(dir, listen); assert.notEqual(b.server.port, a.server.port); assert.match(b.notes.join(), /another program uses port/); assert.notEqual(b.address.secret, a.address.secret, "the program at the old port is the same place for a browser: what the browser kept there opens nothing here");
  await assert.rejects(atKeptPort(dir, listen, a.server.port), { code: "EADDRINUSE" }); await a.server.stop(); await b.server.stop(); assert.equal(readAddress(dir).address.port, b.server.port); assert.equal(readAddress(dir).address.secret, b.address.secret);
  const c = await atKeptPort(dir, listen, a.server.port); await c.server.stop(); assert.notEqual(c.address.secret, b.address.secret); const d = await atKeptPort(dir, listen, a.server.port); await d.server.stop(); assert.equal(d.address.secret, c.address.secret, "the same port again is the same address");
}));
test("a damaged, foreign or open file is not used: the secret is a new one", () => inDir((dir) => {
  keepAddress(dir, { port: 4100, secret: "a".repeat(64), last: "billing" }); assert.equal(readAddress(dir).address.last, "billing"); const file = join(dir, ADDRESS_FILE);
  for (const bad of ["", "{", "[]", "null", JSON.stringify({ version: 1, port: 80, secret: "a".repeat(64) }), JSON.stringify({ version: 1, port: 4100, secret: "short" }), JSON.stringify({ version: 2, port: 4100, secret: "a".repeat(64) })]) { writeFileSync(file, bad); const r = readAddress(dir); assert.match(r.note!, /could not be read/, bad); assert.notEqual(r.address.secret, "a".repeat(64)); assert.equal(r.address.port, null); }
  keepAddress(dir, { port: 4100, secret: "a".repeat(64), last: null }); chmodSync(file, 0o644); assert.match(readAddress(dir).note!, /others on this machine could read/); assert.notEqual(readAddress(dir).address.secret, "a".repeat(64));
  const real = join(dir, "elsewhere"); keepAddress(dir, { port: 4100, secret: "a".repeat(64), last: null }); writeFileSync(real, readFileSync(file), { mode: 0o600 }); rmSync(file); symlinkSync(real, file); assert.match(readAddress(dir).note!, /not a file of yours/); assert.ok(existsSync(real));
}));
