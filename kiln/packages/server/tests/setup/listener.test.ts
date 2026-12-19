// r28 (T014, contracts/first-run.md): `kiln init`'s own browser listener — the SAME refusal `kiln owner`'s
// own web server already gives an unauthenticated request (`http.test.ts`'s own precedent), and the SAME
// session cookie on a successful one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSetupListener } from "#server/setup/listener.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28listener-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("a request with no secret gets the same 403 kiln owner's own listener returns", async () => {
  const w = world();
  try {
    const listener = await startSetupListener({ configDir: w.dir });
    try {
      const base = listener.url.split("/?")[0];
      const r = await fetch(`${base}/`);
      assert.equal(r.status, 403);
      assert.equal(await r.text(), "refused");
    } finally {
      await listener.stop();
    }
  } finally {
    w.cleanup();
  }
});

test("a request with the secret succeeds and sets the session cookie", async () => {
  const w = world();
  try {
    const listener = await startSetupListener({ configDir: w.dir });
    try {
      const r = await fetch(listener.url);
      assert.equal(r.status, 200);
      const cookie = r.headers.get("set-cookie") ?? "";
      assert.match(cookie, new RegExp(`kiln_secret=${listener.secret}`));
      const body = (await r.json()) as { steps: Record<string, unknown> };
      assert.deepEqual(body.steps, {});
    } finally {
      await listener.stop();
    }
  } finally {
    w.cleanup();
  }
});

test("two listeners started back to back each mint their own, different one-time secret", async () => {
  const w = world();
  try {
    const a = await startSetupListener({ configDir: w.dir });
    const b = await startSetupListener({ configDir: w.dir });
    try {
      assert.notEqual(a.secret, b.secret);
    } finally {
      await a.stop();
      await b.stop();
    }
  } finally {
    w.cleanup();
  }
});
