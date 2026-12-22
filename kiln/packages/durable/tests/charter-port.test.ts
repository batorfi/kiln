// r29 (T032, research.md R4): the Experience-design / UI-review yardstick cites the charter the injected port
// names — THIS factory's — and reads "not yet available" without one, never falling back to KILN's own files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import type { CharterApi, GateSpec } from "#durable/types.ts";

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

async function yardstickWith(charter: CharterApi | undefined, gateKey: string): Promise<Record<string, unknown>> {
  const dir = mkdtempSync(join(tmpdir(), "k29-charter-port-"));
  const f = await openFactory({ store: join(dir, "s"), ...(charter ? { charter } : {}) });
  try {
    await f.ready;
    const id = `gate:fa:${gateKey}:1`;
    assert.equal((await f.gates.open("k1", spec(id, gateKey))).status, "opened");
    return ((await f.brief(id))!.yardstick ?? {}) as Record<string, unknown>;
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const port: CharterApi = { charter: async () => ({ id: "experience-charter", version: "3.2.0", text: "x" }), designSystem: async () => ({ id: "design-system", version: "2.1.0" }) };

test("a wired port's own charter and design-system versions are what both interface gates cite", async () => {
  for (const gate of ["2a-experience", "6a-ui-review"]) {
    const y = await yardstickWith(port, gate);
    assert.deepEqual(y.charter, { id: "experience-charter", version: "3.2.0" }, gate);
    assert.deepEqual(y.designSystem, { id: "design-system", version: "2.1.0" }, gate);
  }
});

test("no port, or a port with no charter yet, reads 'not yet available' — never KILN's own meta-repository charter", async () => {
  const none = await yardstickWith(undefined, "2a-experience");
  assert.equal(none.charter, "not yet available");
  assert.equal(none.designSystem, "not yet available");
  const empty = await yardstickWith({ charter: async () => null, designSystem: async () => null }, "6a-ui-review");
  assert.equal(empty.charter, "not yet available");
});
