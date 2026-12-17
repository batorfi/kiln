// r27 (OBS-5, contracts/broken-guarantee-events.md): `raiseBrokenGuarantee` is the ONE shared surfacing path
// every named condition's own catch site calls — critical, permanent, unsnoozable, and committed as a
// permanent `health.broken-guarantee` event, regardless of which of the five conditions it is given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WorkshopStore, BrokenGuaranteeNeverSnoozed } from "#workshop/store.ts";
import { raiseBrokenGuarantee, type BrokenGuaranteeCondition } from "#server/health/broken-guarantee.ts";

function withStore<T>(run: (hostDir: string, store: WorkshopStore) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "k27-bg-"));
  const store = new WorkshopStore(dir);
  try {
    return run(dir, store);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const CONDITIONS: BrokenGuaranteeCondition[] = ["gate-settled-without-move", "judge-off-strongest", "disallowed-egress", "non-identical-rebuild", "two-store-owners", "judge-served-model-mismatch"];

for (const condition of CONDITIONS) {
  test(`${condition} raises a critical, permanent, unsnoozable signal and a committed health.broken-guarantee event`, () => {
    withStore((hostDir, store) => {
      raiseBrokenGuarantee(hostDir, store, { condition, subject: "subject-1", headline: "h", whyItMatters: "w", evidence: { x: 1 }, directorAction: null }, 1000);

      const [signal] = store.listSignals();
      assert.ok(signal);
      assert.equal(signal.severity, "critical");
      assert.equal(signal.brokenGuarantee, true);
      assert.equal(signal.domain, "record");
      assert.equal(signal.conditionKey, condition);
      assert.throws(() => store.snoozeSignal(signal.id, 2000, 1500), BrokenGuaranteeNeverSnoozed);

      const lines = readFileSync(join(hostDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
      const committed = lines.find((e) => e.type === "health.broken-guarantee");
      assert.ok(committed, "no health.broken-guarantee event committed");
      assert.equal(committed.data.condition, condition);
    });
  });
}

test("a second, distinct occurrence of the SAME condition commits a SECOND permanent event, never folded into the first", () => {
  withStore((hostDir, store) => {
    raiseBrokenGuarantee(hostDir, store, { condition: "two-store-owners", subject: "store-a", headline: "h1", whyItMatters: "w", evidence: {}, directorAction: null }, 1000);
    raiseBrokenGuarantee(hostDir, store, { condition: "two-store-owners", subject: "store-a", headline: "h1 again", whyItMatters: "w", evidence: {}, directorAction: null }, 2000);

    const lines = readFileSync(join(hostDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.filter((e) => e.type === "health.broken-guarantee").length, 2);
    assert.equal(store.listSignals().length, 1, "the SAME (domain, conditionKey, subject) still updates one signal row");
  });
});

test("pruneHealthTelemetry never removes a broken-guarantee signal — it is never resolved, so it is never a prune candidate", () => {
  withStore((hostDir, store) => {
    raiseBrokenGuarantee(hostDir, store, { condition: "two-store-owners", subject: "store-a", headline: "h", whyItMatters: "w", evidence: {}, directorAction: null }, 1000);
    store.pruneHealthTelemetry(0, 999_999_999);
    assert.equal(store.listSignals().length, 1);
  });
});
