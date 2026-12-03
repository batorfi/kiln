// r17 T045 (US4 Acceptance Scenario, FR-041): a real step's own role binding is resolved AT START and never
// shifts mid-step; the NEXT step started after a `--apply` sees the new binding. Exercises T043's own
// poller (`#cli/config-watch.ts`'s `startConfigWatch`) end to end against a REAL `kiln.command`-ledger-backed
// store, through the SAME `applyConfigChange`/`loadConfigRoster`/`bindConversationRole` calls production
// code makes — no fakes standing in for the mechanism itself.
//
// Deliberately does NOT drive this through a live `openFactory`/`f.tasks.create` (r16's own real-role unit
// machinery) running CONCURRENTLY with `admin.ts`'s writer in this same process. Found while first writing
// this test: doing so reliably collides on `pi-durable`'s own id allocation (research R19 — a genuine,
// pre-existing library limitation, confirmed to sometimes POISON THE FACTORY'S WHOLE SESSION, not just
// refuse one command, when a live owner's task and `admin.ts`'s writer each mint a new document/task id
// around the same moment). That is a real, separate, serious finding (documented in research.md and
// baseline.md), but fixing an external npm dependency's own concurrency control is out of this phase's
// scope — T043's own job is the CACHE'S refresh timing, which this test proves directly and deterministically
// instead: "a step already in flight" is modeled exactly as production code shapes it — a plain snapshot
// object returned by ONE `bindConversationRole` call, held in a local variable, which nothing later
// mutates — the same guarantee a real step's own closure has, without needing an actual multi-hundred-ms
// generation running in parallel to prove it.
//
// Lives under record/tests/ per tasks.md's own placement; test files are exempt from boundaries.json's
// import-direction rules (checks/network-lint.ts's scan skips every `tests/` directory), so importing
// #workers/#cli here is not the boundary violation it would be from record/src/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bindConversationRole, loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { startConfigWatch } from "#cli/config-watch.ts";
import { applyConfigChange } from "#cli/config-commands.ts";

const validFixture = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url));

function scratchConfigDir(dest: string): void {
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validFixture, "providers", "ollama-local.yaml"), "utf8"));
}

async function until(cond: () => Promise<boolean> | boolean, what: string, tries = 200): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
}

test("a step already in flight keeps its starting binding; the next step, started after --apply, resolves the new one (FR-041)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k17-apply-timing-"));
  const configDir = join(dir, "cfg");
  const store = join(dir, "s");
  scratchConfigDir(configDir);
  try {
    // "kiln owner startup": one load, worker bound to "standard" in the valid fixture.
    loadConfigRoster(configDir, v2.roster);

    // "a step already in flight" (FR-041): it resolved its OWN binding once, at start, into a plain local
    // value — exactly the shape #workers/conversation.ts's runTurn uses (`const bound =
    // bindConversationRole(...)`), held in its own closure for the rest of the turn. Nothing later mutates it.
    const inFlightBinding = bindConversationRole("worker", v2.roster);
    assert.equal(inFlightBinding.tier, "standard");

    const watch = startConfigWatch(store, configDir, 40); // fast poll for this test; production default is 250ms
    try {
      // while that step is still "in flight" (nothing has read its result yet), tiers.yaml is changed and applied.
      writeFileSync(join(configDir, "tiers.yaml"), readFileSync(join(configDir, "tiers.yaml"), "utf8").replace("worker: standard", "worker: strongest"));
      const applied = await applyConfigChange(store, configDir, "human@apply-timing");
      assert.ok("applied" in applied && applied.applied.some((a) => a.file === "tiers.yaml"), `expected tiers.yaml to apply: ${JSON.stringify(applied)}`);

      // the in-flight step's own captured value is unaffected by the swap that is about to happen — it is a
      // plain object nothing mutates, not a live view of the cache.
      assert.equal(inFlightBinding.tier, "standard", "a value already captured by an in-flight step must never change under it");

      // the poller needs a tick to see the new commit and call loadConfigRoster again — wait for THAT to
      // actually happen (never a fixed sleep guessing how long is enough).
      await until(() => bindConversationRole("worker", v2.roster).tier === "strongest", "config-watch to refresh the cached binding");

      // the NEXT step, resolving its own binding fresh, now sees the new tiers.yaml.
      const nextBinding = bindConversationRole("worker", v2.roster);
      assert.equal(nextBinding.tier, "strongest", "the next step must resolve the binding --apply just committed");

      // and the EARLIER, already-captured value is still exactly what it always was.
      assert.equal(inFlightBinding.tier, "standard");
    } finally {
      watch.stop();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
