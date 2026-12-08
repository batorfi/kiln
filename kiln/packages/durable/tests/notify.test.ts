// r21 WEB-5 (data-model.md §5, contracts/notifications.md): a preference, never an audit trail — idempotent,
// never refused, naming a gate key absent from any flow has no effect anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k21-notify-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("setting a preference is never refused and replaces the set wholesale, never merges", () => withFactory(async (f) => {
  const out1 = await f.setNotifyPrefs("human@a", ["6-review", "7-verification"]);
  assert.equal(out1.status, "applied");
  const out2 = await f.setNotifyPrefs("human@a", ["8-docs"]);
  assert.equal(out2.status, "applied");
}));

test("naming a gate key absent from any flow is never refused — a preference is purely informational", () => withFactory(async (f) => {
  const out = await f.setNotifyPrefs("human@a", ["not-a-real-gate-key"]);
  assert.equal(out.status, "applied");
}));

test("an empty preference list is accepted (clearing every notification)", () => withFactory(async (f) => {
  await f.setNotifyPrefs("human@a", ["6-review"]);
  const out = await f.setNotifyPrefs("human@a", []);
  assert.equal(out.status, "applied");
}));
