// r28 T045 (US4, FR-074) — makes the read-only demo factory fixture `downloadDemoFactory` ships: a SCRIPTED,
// in-process walk (`durable/tests/walk/support.ts`'s own `drive`/`INTERFACE`, the SAME helper
// `tests/tools/make-r14-store.ts` already established this exact convention with) through every gate from
// gate0 to Merge — a real, inspectable record (`kiln gate brief`/`kiln record show` both work against it
// directly), never a hand-written stub. Run it once, like make-r14-store.ts:
//   node --experimental-strip-types tests/tools/make-demo-factory.ts
// It closes the factory cleanly (so the file is checkpointed, no -wal) and copies factory.sqlite to
// fixtures/stores/demo-factory/ — not byte-reproducible (random conversation ids), so the committed copy is
// the record, same precedent as make-r14-store.ts's own header.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory } from "#durable/factory.ts";
import { drive, INTERFACE } from "../../packages/durable/tests/walk/support.ts";
import type { OpenGateView } from "#durable/walk/view.ts";

const here = fileURLToPath(new URL("../../fixtures/stores/", import.meta.url));
const T0 = Date.UTC(2026, 0, 1);

const dir = mkdtempSync(join(tmpdir(), "k28-demo-factory-"));
const store = join(dir, "s");
let tick = 0;
const f = await openFactory({ store, now: () => T0 + 1000 * tick++ });
try {
  await f.ready;
  await f.walks.admit("demo-admit-1", "demo-feature", INTERFACE);
  // `decidedBy: "human@demo"` — not `drive`'s own default `script:r14` (meaningless noise read back from a
  // demo meant to be opened and inspected), a clearly demo-labeled actor instead.
  const demoApprove = (g: OpenGateView) => ({ kind: "approve" as const, decidedBy: "human@demo", ...(g.gateKey === "gate0" ? { admit: {} } : {}) });
  const d = await drive(f, "demo-feature", demoApprove);
  if (d.last.status !== "done") throw new Error(`the demo walk ended ${d.last.status}, not done`);
} finally {
  await f.close();
}
mkdirSync(join(here, "demo-factory"), { recursive: true });
copyFileSync(join(store, "factory.sqlite"), join(here, "demo-factory", "factory.sqlite"));
rmSync(dir, { recursive: true, force: true });
console.log("made demo-factory");
process.exit(0);
