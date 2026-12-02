// r17 T050 (research R20) — a REAL `unit.started` version-1 event, read back from the actual record of a bare
// scripted unit run through the in-process factory, with `unit.ts`'s catalog entry temporarily reverted to its
// pre-r17 (v1-only, current=1) shape so the real commit is genuinely schema-tagged "unit.started/1" — not
// reconstructed or hand-typed. Needed because `fixtures/stores/r14-outbox-samples.json` predates
// `unit.started`'s own existence (r15) and its own pipeline (`upcastEntry`) is for r13/r14's pre-schema
// "outbox" entries only (any later type maps to "record.unknown" there) — it cannot supply a sample for a
// type/version that already has a real schema field. See research R20 for the full gap.
//   node tests/tools/make-r17-unit-started-sample.ts   →   fixtures/stores/r17-versioned-samples.json
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";

const OUT = fileURLToPath(new URL("../../fixtures/stores/r17-versioned-samples.json", import.meta.url));
const T0 = Date.UTC(2026, 11, 1);

const dir = mkdtempSync(join(tmpdir(), "k17-unit-sample-"));
const store = join(dir, "s");
let tick = 0;
const f = await openFactory({ store, now: () => T0 + 1000 * tick++ });
try {
  await f.ready;
  await f.tasks.create("u1", "kiln.unit", { label: "bare", steps: 1, stepMs: 1 } as never, { kind: "factory" });
  for (let i = 0; i < 200; i++) {
    const outbox = (await f.inspect()).outbox;
    if (outbox.some((e: any) => e.type === "unit.settled")) break;
    await new Promise((r) => setTimeout(r, 25));
  }
} finally {
  await f.close().catch(() => {});
}

const reader = await openReader(store);
let events;
try {
  events = await collect(readRecord(fromReader(reader)));
} finally {
  await reader.close();
}
rmSync(dir, { recursive: true, force: true });

const started = events.filter((e) => e.type === "unit.started");
if (started.length !== 1 || started[0].schema !== "unit.started/1") {
  throw new Error(`expected one real unit.started/1 event, got ${JSON.stringify(started)}`);
}
writeFileSync(OUT, `${JSON.stringify(started, null, 1)}\n`);
console.log("wrote", OUT, "—", JSON.stringify(started[0]));
