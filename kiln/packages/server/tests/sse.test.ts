// `packages/server/src/sse.ts` (r19 T016/T022): the live-push endpoint, tested directly (its own bare
// `node:http` server, bypassing `http.ts`'s session check — that wiring is `http.test.ts`'s own concern) —
// against a REAL factory and REAL events, never a synthetic Event constructed by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { request } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { makeReadModelConsumer, newReadModel, type ReadModel } from "#server/read-model.ts";
import { makeSseHub } from "#server/sse.ts";

interface SseFrame {
  id: number | null;
  event: string | null;
  data: unknown;
}

/** Collects raw SSE text and parses it into frames (one per blank-line-terminated block) as they arrive. */
class SseReader {
  private buffer = "";
  private pending: SseFrame[] = [];
  private waiters: ((f: SseFrame) => void)[] = [];
  feed(chunk: string): void {
    this.buffer += chunk;
    let at: number;
    while ((at = this.buffer.indexOf("\n\n")) >= 0) {
      const block = this.buffer.slice(0, at);
      this.buffer = this.buffer.slice(at + 2);
      const frame: SseFrame = { id: null, event: null, data: null };
      for (const line of block.split("\n")) {
        if (line.startsWith("id: ")) frame.id = Number(line.slice(4));
        else if (line.startsWith("event: ")) frame.event = line.slice(7);
        else if (line.startsWith("data: ")) frame.data = JSON.parse(line.slice(6));
      }
      const w = this.waiters.shift();
      if (w) w(frame);
      else this.pending.push(frame);
    }
  }
  async next(timeoutMs = 4000): Promise<SseFrame> {
    if (this.pending.length) return this.pending.shift()!;
    return new Promise<SseFrame>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timed out waiting for the next SSE frame")), timeoutMs);
      this.waiters.push((f) => {
        clearTimeout(t);
        resolve(f);
      });
    });
  }
}

interface World {
  f: Factory;
  model: ReadModel;
  store: string;
  sseBase: string;
  close(): Promise<void>;
}

async function withWorld(run: (w: World) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k19-sse-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  await f.ready;
  const model = newReadModel();
  const hub = makeSseHub(model, store);
  f.backbone.register(makeReadModelConsumer(model, (batch) => hub.broadcast(batch)));
  const server = createServer((req, res) => void hub.handle(req, res));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    await run({ f, model, store, sseBase: `http://127.0.0.1:${port}`, close: async () => {} });
  } finally {
    server.close();
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

function connect(url: string, lastEventId?: string): Promise<{ reader: SseReader; close: () => void }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers: lastEventId ? { "last-event-id": lastEventId } : {} }, (res) => {
      const reader = new SseReader();
      res.on("data", (chunk: Buffer) => reader.feed(chunk.toString("utf8")));
      resolve({ reader, close: () => req.destroy() });
    });
    req.on("error", reject);
    req.end();
  });
}

test("a fresh connection (no Last-Event-ID) gets a full snapshot, then a live frame for a real committed event", () => withWorld(async (w) => {
  const { reader, close } = await connect(`${w.sseBase}/`);
  try {
    const snapshot = await reader.next();
    assert.equal(snapshot.event, "snapshot");
    assert.ok(snapshot.data, "the snapshot's own data should be present");

    const opened = await w.f.gates.open("k1", { gateId: "gate:f1:gate0:1", gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
    void opened;
    const frame = await reader.next();
    assert.equal(frame.event, null); // a plain event frame, not the snapshot
    assert.equal(typeof frame.id, "number");
    assert.equal((frame.data as { type: string }).type, "gate.opened");
  } finally {
    close();
  }
}));

test("a reconnect with a valid Last-Event-ID replays everything after it, in order, exactly once (User Story 3)", () => withWorld(async (w) => {
  // connect BEFORE the gate opens, so its own event arrives as a live frame (never baked into the snapshot) —
  // that frame's own `id` is the real seq to resume from, never guessed or hardcoded.
  const { reader: probeReader, close: closeProbe } = await connect(`${w.sseBase}/`);
  const snapshot = await probeReader.next();
  void snapshot;
  await w.f.gates.open("k1", { gateId: "gate:f1:gate0:1", gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
  const firstFrame = await probeReader.next();
  closeProbe();
  const firstSeq = firstFrame.id as number;

  await w.f.tasks.create("u1", "kiln.unit", { label: "bare", steps: 1 } as never, { kind: "factory" });

  const { reader, close } = await connect(`${w.sseBase}/`, String(firstSeq));
  try {
    // the replay also carries the plumbing's own `command.accepted` events, interleaved — irrelevant noise
    // here; what User Story 3 actually promises is that the unit's own three events arrive, in order, once.
    const types: string[] = [];
    let first: number | null = null;
    while (types[types.length - 1] !== "unit.settled") {
      const frame = await reader.next();
      if (first === null) first = frame.id as number;
      types.push((frame.data as { type: string }).type);
    }
    assert.deepEqual(types.filter((t) => t.startsWith("unit.")), ["unit.queued", "unit.started", "unit.settled"]);
    assert.ok((first as number) > firstSeq, "every replayed event must be strictly after the resumed-from seq");
  } finally {
    close();
  }
}));

test("a reconnect with a stale Last-Event-ID (one the record never reached) falls back to a full snapshot, never an error", () => withWorld(async (w) => {
  const { reader, close } = await connect(`${w.sseBase}/`, "999999");
  try {
    const frame = await reader.next();
    assert.equal(frame.event, "snapshot");
  } finally {
    close();
  }
}));

test("a reconnect with no Last-Event-ID at all also gets a full snapshot (Acceptance Scenario 3)", () => withWorld(async (w) => {
  const { reader, close } = await connect(`${w.sseBase}/`);
  try {
    const frame = await reader.next();
    assert.equal(frame.event, "snapshot");
  } finally {
    close();
  }
}));
