// r25: the supervisor's own composition root, end to end — a real channel, a real registry, a real scheduler
// (against a fake Ollama HTTP layer, the same `withFakeFetch` pattern `host/tests/scheduler.test.ts` uses), a
// real worktree-free host dir. Confirms `kiln workshop start` (this function, under the hood) actually comes
// up, answers a client over its own channel, and refuses a second supervisor on the SAME host dir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StoreOwned } from "#durable/types.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import { startSupervisor, type Supervisor } from "#server/supervisor/supervisor.ts";
import { WorkshopStore } from "#workshop/store.ts";

type FakeCall = { url: string; init?: RequestInit };
const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 });
const TAGS = (models: Array<{ name: string; size: number }>) => json({ models });
const GENERATE_DONE = (reason: "load" | "unload") => json({ done: true, done_reason: reason });

async function withSupervisor<T>(run: (hostDir: string, repoRoot: string) => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/api/tags")) return TAGS([{ name: "m1", size: 100 }]);
    if (u.endsWith("/api/generate")) return GENERATE_DONE("load");
    return json({});
  }) as typeof fetch;
  const root = mkdtempSync(join(tmpdir(), "k25-supervisor-"));
  try {
    return await run(join(root, "host"), join(root, "repo"));
  } finally {
    globalThis.fetch = original;
    rmSync(root, { recursive: true, force: true });
  }
}

test("a client can register a factory, list it back, and request a lease, all through one real channel", () =>
  withSupervisor(async (hostDir, repoRoot) => {
    const supervisor = await startSupervisor({ hostDir, repoRoot, budgetBytes: 1_000_000 });
    try {
      const client = await connect(supervisor.channel.socketPath);
      try {
        const registered = (await client.registerFactory("/tmp/factory-a", "alpha")) as { factoryId: string };
        assert.equal(registered.factoryId, "alpha");
        const listed = (await client.listFactories()) as Array<{ factoryId: string }>;
        assert.deepEqual(listed.map((f) => f.factoryId), ["alpha"]);

        const grant = (await client.requestLease("alpha", "m1")) as { loaded: boolean; shared: boolean };
        assert.equal(grant.loaded, true);
        assert.equal(grant.shared, false);
      } finally {
        client.close();
      }
    } finally {
      await supervisor.close();
    }
  }));

test("a second supervisor on the SAME host dir is refused — one supervisor per host, same as one owner per store", () =>
  withSupervisor(async (hostDir, repoRoot) => {
    let first: Supervisor | undefined;
    try {
      first = await startSupervisor({ hostDir, repoRoot, budgetBytes: 1_000_000 });
      await assert.rejects(() => startSupervisor({ hostDir, repoRoot, budgetBytes: 1_000_000 }), StoreOwned);
    } finally {
      await first?.close();
    }
    // r27 (US2, quickstart.md §2): the refusal itself is surfaced as telemetry — a real, critical,
    // never-snoozable broken-guarantee signal, never a second, independent detection of an already-prevented race.
    const store = new WorkshopStore(hostDir);
    try {
      const open = store.listSignals();
      assert.equal(open.length, 1);
      assert.equal(open[0]!.domain, "record");
      assert.equal(open[0]!.conditionKey, "two-store-owners");
      assert.equal(open[0]!.severity, "critical");
      assert.equal(open[0]!.brokenGuarantee, true);
      assert.throws(() => store.snoozeSignal(open[0]!.id, Date.now() + 60_000, Date.now()));
    } finally {
      store.close();
    }
  }));
