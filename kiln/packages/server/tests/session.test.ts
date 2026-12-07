// `packages/server/src/session.ts` (r19 T005/T009/T011): loadOrCreateSecret against a real factory, and
// checkRequest as a pure function — no server needed for either.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { checkRequest, loadOrCreateSecret } from "#server/session.ts";

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k19-session-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("loadOrCreateSecret seeds a fresh secret the first time, and returns the SAME one on every later call against the same store", () => withFactory(async (f) => {
  const first = await loadOrCreateSecret(f.commands);
  assert.equal(typeof first, "string");
  assert.ok(first.length >= 32, "the secret should be unguessable, not a short token");
  const second = await loadOrCreateSecret(f.commands);
  assert.equal(second, first, "a restart against the same store must reuse the same secret (Clarifications)");
}));

test("loadOrCreateSecret against a DIFFERENT store returns a different secret", async () => {
  const dirs = [mkdtempSync(join(tmpdir(), "k19-session-a-")), mkdtempSync(join(tmpdir(), "k19-session-b-"))];
  const factories = await Promise.all(dirs.map((d) => openFactory({ store: join(d, "s") })));
  try {
    await Promise.all(factories.map((f) => f.ready));
    const secrets = await Promise.all(factories.map((f) => loadOrCreateSecret(f.commands)));
    assert.notEqual(secrets[0], secrets[1]);
  } finally {
    await Promise.all(factories.map((f) => f.close().catch(() => {})));
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  }
});

test("checkRequest: the correct secret and a loopback Host/Origin passes", () => {
  assert.deepEqual(checkRequest({ host: "127.0.0.1:4100", origin: "http://127.0.0.1:4100", secret: "s" }, "s"), { ok: true });
});

test("checkRequest: a missing, empty or wrong secret is refused, identically to a Host/Origin mismatch", () => {
  const bad = [
    { host: "127.0.0.1", secret: undefined },
    { host: "127.0.0.1", secret: "" },
    { host: "127.0.0.1", secret: "wrong" },
    { host: "evil.example.com", secret: "s" },
    { host: "127.0.0.1", origin: "http://evil.example.com", secret: "s" },
  ];
  for (const req of bad) assert.deepEqual(checkRequest(req, "s"), { ok: false }, JSON.stringify(req));
});

test("checkRequest: a missing Host is refused — never treated as an exemption (Edge Cases)", () => {
  assert.deepEqual(checkRequest({ secret: "s" }, "s"), { ok: false });
});

test("checkRequest: a missing Origin is NOT itself a refusal — a plain top-level navigation carries none (FR-003's own 'where present')", () => {
  assert.deepEqual(checkRequest({ host: "127.0.0.1", secret: "s" }, "s"), { ok: true });
});

test("r20 (FR-029/030): a state-changing request needs the secret by header, not only correct — a cookie/query-sourced secret is refused even though it is otherwise right", () => {
  assert.deepEqual(checkRequest({ host: "127.0.0.1", secret: "s", secretFromHeader: false }, "s", undefined, true), { ok: false });
  assert.deepEqual(checkRequest({ host: "127.0.0.1", secret: "s", secretFromHeader: true }, "s", undefined, true), { ok: true });
});

test("r20: the header-secret rule applies ONLY to state-changing requests — a read with no header-sourced secret still passes", () => {
  assert.deepEqual(checkRequest({ host: "127.0.0.1", secret: "s", secretFromHeader: false }, "s", undefined, false), { ok: true });
  assert.deepEqual(checkRequest({ host: "127.0.0.1", secret: "s" }, "s"), { ok: true }, "stateChanging defaults to false — every pre-r20 call site is unaffected");
});

test("checkRequest: a bracketed IPv6 loopback literal with a port is recognized, not mangled by its own internal colons", () => {
  assert.deepEqual(checkRequest({ host: "[::1]:4100", origin: "http://[::1]:4100", secret: "s" }, "s"), { ok: true });
  assert.deepEqual(checkRequest({ host: "[::1]", secret: "s" }, "s"), { ok: true }, "no port at all must still work");
});
