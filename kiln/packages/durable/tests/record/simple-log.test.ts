// r25 (research.md R2c): the supervisor's own lightweight event log — appended events keep arriving in order,
// with a well-formed envelope, and `kiln check record`'s own `committedTypes` scanner recognizes a file that
// calls `appendEvent({ type: "...", ... })` (checked by the SOURCE file this test lives beside, not by this
// test itself — see `checks/record.ts`'s own regex).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEvent, readEvents } from "#durable/record/simple-log.ts";

function withLog(run: (logPath: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k25-simple-log-"));
  try {
    run(join(dir, "events.jsonl"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a log that does not exist yet reads as empty, never created by a read", () => withLog((logPath) => {
  assert.deepEqual(readEvents(logPath), []);
}));

test("events are appended in order, each with a well-formed envelope", () => withLog((logPath) => {
  appendEvent(logPath, { type: "workshop.factory-registered", subject: "factory:alpha", actor: "human@batorfi", data: { factoryId: "alpha", store: "/tmp/a", name: "alpha" } });
  appendEvent(logPath, { type: "workshop.factory-retired", subject: "factory:alpha", actor: "human@batorfi", data: { factoryId: "alpha" } });
  const events = readEvents(logPath);
  assert.equal(events.length, 2);
  assert.equal(events[0].type, "workshop.factory-registered");
  assert.equal(events[1].type, "workshop.factory-retired");
  assert.ok(events[0].id !== events[1].id, "two events never share an id");
  assert.match(events[0].id, /^[0-9a-f-]{36}$/);
  assert.ok(new Date(events[0].time).toISOString() === events[0].time, "time is ISO-8601");
}));

test("an optional cause is carried through when given, omitted when not", () => withLog((logPath) => {
  appendEvent(logPath, { type: "host.lease-granted", subject: "lease:alpha:qwen2.5:7b", actor: "factory", cause: "cmd:req-1", data: { factoryId: "alpha", model: "qwen2.5:7b", shared: false } });
  appendEvent(logPath, { type: "host.model-loaded", subject: "model:qwen2.5:7b", actor: "factory", data: { model: "qwen2.5:7b", sizeBytes: 1 } });
  const [withCause, withoutCause] = readEvents(logPath);
  assert.equal(withCause.cause, "cmd:req-1");
  assert.equal(withoutCause.cause, undefined);
}));
