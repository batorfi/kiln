// r25 (US2, FR-010-017): two factories sharing one model pool, against a fake Ollama HTTP layer — the SAME
// `withFakeFetch` pattern `lane/tests/residency.test.ts` already uses for the real `Residency` underneath.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Scheduler } from "#host/scheduler.ts";

type FakeCall = { url: string; init?: RequestInit };

async function withFakeFetch<T>(handler: (call: FakeCall) => Promise<Response> | Response, fn: (calls: FakeCall[], hostDir: string) => Promise<T>): Promise<T> {
  const calls: FakeCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  const hostDir = mkdtempSync(join(tmpdir(), "k25-scheduler-"));
  try {
    return await fn(calls, hostDir);
  } finally {
    globalThis.fetch = original;
    rmSync(hostDir, { recursive: true, force: true });
  }
}

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 });
const TAGS = (models: Array<{ name: string; size: number }>) => json({ models });
const GENERATE_DONE = (reason: "load" | "unload") => json({ done: true, done_reason: reason });

test("two factories requesting the SAME model: one real load, the second is marked shared", () =>
  withFakeFetch(
    (call) => (call.url.endsWith("/api/tags") ? TAGS([{ name: "m1", size: 100 }]) : GENERATE_DONE("load")),
    async (calls, hostDir) => {
      const scheduler = new Scheduler({ budgetBytes: 1_000_000, hostDir });
      const first = await scheduler.requestLease("alpha", "m1");
      const second = await scheduler.requestLease("beta", "m1");
      assert.equal(first.loaded, true);
      assert.equal(first.shared, false);
      assert.equal(second.loaded, false, "the second factory's own request is not a real load");
      assert.equal(second.shared, true);
      const generateCalls = calls.filter((c) => c.url.endsWith("/api/generate"));
      assert.equal(generateCalls.length, 1, "Ollama is asked to load the model exactly once");
    },
  ));

test("a lease that would exceed the budget queues, never fails, and is granted once the holder releases", () =>
  withFakeFetch(
    (call) => {
      if (call.url.endsWith("/api/tags")) return TAGS([{ name: "big", size: 900 }, { name: "big2", size: 200 }]);
      if (call.url.endsWith("/api/generate")) return GENERATE_DONE(JSON.parse(String(call.init!.body)).keep_alive === 0 ? "unload" : "load");
      return json({});
    },
    async (_calls, hostDir) => {
      const scheduler = new Scheduler({ budgetBytes: 1_000, hostDir });
      const firstGrant = await scheduler.requestLease("alpha", "big"); // 900 bytes, fits
      assert.equal(firstGrant.loaded, true);

      let secondSettled = false;
      const secondPromise = scheduler.requestLease("beta", "big2").then((g) => {
        secondSettled = true;
        return g;
      });
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(secondSettled, false, "a budget-exceeding request stays pending, never settles with a refusal");

      await scheduler.releaseLease("alpha", "big");
      const second = await secondPromise;
      assert.equal(second.loaded, true, "freed budget admits the waiting request");
    },
  ));

test("a model mid-generation is never unloaded while another factory still holds it", () =>
  withFakeFetch(
    (call) => (call.url.endsWith("/api/tags") ? TAGS([{ name: "m1", size: 100 }]) : GENERATE_DONE("load")),
    async (calls, hostDir) => {
      const scheduler = new Scheduler({ budgetBytes: 1_000_000, hostDir });
      await scheduler.requestLease("alpha", "m1");
      await scheduler.requestLease("beta", "m1");
      await scheduler.releaseLease("alpha", "m1"); // alpha releases; beta still holds it
      const unloadCalls = calls.filter((c) => c.url.endsWith("/api/generate") && JSON.parse(String(c.init!.body)).keep_alive === 0);
      assert.equal(unloadCalls.length, 0, "the model is never unloaded while beta still holds it");
    },
  ));
