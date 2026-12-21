// r28 (US3, T037/038/042, SETUP-6, FR-061…063): `seedWorkshopKnowledge` is deterministic and needs no live
// model (fast, always run); the real detached-worker ingest is gated on the SAME live-model tier
// `init-commands.test.ts` already uses — real `kiln`, real git, real Ollama, no mocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { readSetupState } from "#record/config/read.ts";
import { probeLiveModel, skipOption } from "../../../tests/live-gate.ts";
import { kiln } from "./support/kiln.ts";
import { seedWorkshopKnowledge } from "../src/knowledge-ingest.ts";

// Found during implementation (r28, US "Polish," T055, SC-006): a real `kiln init` writes the owner's
// private key via `os.homedir()`, never `--config-dir` — `home` below is a throwaway `HOME` so that write
// lands inside this test's own sandbox instead of the real machine's `~/.config/kiln/team-keys/`
// (`init-commands.test.ts`'s own `world()` found and fixed the same leak first).
function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28knowledge-ingest-"));
  const home = mkdtempSync(join(tmpdir(), "k28knowledge-ingest-home-"));
  // A fake HOME hides the real machine's own global git config too — wiki/vault commits need SOME identity.
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n");
  return { dir, home, cleanup: () => (rmSync(dir, { recursive: true, force: true }), rmSync(home, { recursive: true, force: true })) };
}

test("seedWorkshopKnowledge writes the machine/model pages citing their own raw measurement, and is idempotent across a repeated call (FR-062)", async () => {
  const w = world();
  try {
    const report = { checks: [{ name: "memory", status: "pass" as const, detail: "64 GB" }], recommendation: { factories: 1, modelSizeHint: "medium", memoryBudgetGB: 32, concurrency: 1 } };
    const checked = [{ id: "demo:7b", provider: "ollama-local", family: "demo", version: "1", capabilities: { toolCalling: true, streaming: true, contextTokens: 8192, tokensPerSec: 10 } }];
    const first = await seedWorkshopKnowledge(w.dir, report as any, checked as any);
    assert.ok(first.commit);
    assert.ok(existsSync(join(w.dir, ".git")));
    const machinePage = await readVaultFile(w.dir, "pages/machine.md");
    assert.match(machinePage ?? "", /raw\/setup-machine\.md/);
    const modelsPage = await readVaultFile(w.dir, "pages/models.md");
    assert.match(modelsPage ?? "", /demo:7b/);

    const second = await seedWorkshopKnowledge(w.dir, report as any, checked as any);
    assert.equal(second.commit, first.commit, "a second call must never re-commit (idempotent, research.md's own commitUnitWork discipline)");
  } finally {
    w.cleanup();
  }
});

test("a real kiln init --no-browser's own knowledge step ingests a ticked source on the lane in the background, producing a wiki.ingest-completed event and a wiki readable as an ordinary git vault (FR-061/FR-063)", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    // Found during implementation (r28, US "Polish," T056, re-verifying the full suite): US4 (research.md R13)
    // made first_roadmap a real, synchronous planner unit that also now refuses without a constitution approval
    // (FR-047) — this walk needs both `--constitution-approve true` and the SAME 600s ceiling
    // `init-commands.test.ts`'s own full-walk tests already budget, not the 90s this test needed back when
    // first_roadmap was still a placeholder.
    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { HOME: w.home }, 600_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);

    const state = readSetupState(w.dir);
    const knowledgeChoices = (state?.steps.knowledge as { choices?: { ticked?: string[] } } | undefined)?.choices;
    const factoryChoices = (state?.steps.first_factory as { choices?: { factory?: { wikiPath?: string; storePath?: string } } } | undefined)?.choices?.factory;
    assert.ok(factoryChoices?.wikiPath && factoryChoices?.storePath, "the first-factory step must have recorded the factory's own wiki/store paths");
    const wikiPath = factoryChoices!.wikiPath!;
    const storePath = factoryChoices!.storePath!;

    if ((knowledgeChoices?.ticked ?? []).length === 0) {
      t.skip("nothing was proposed to ingest against a brand-new empty repository (no README/docs/etc.) — nothing to wait for");
      return;
    }

    // the detached worker runs independently of `kiln init`'s own already-exited process (FR-061) — poll the
    // record directly (the SAME offline-reader pattern `operations.ts`'s own `lookupIngestState` already
    // uses) for up to the SAME 600s ceiling `keeper.ts`'s own `awaitKeeperOutput` documents a real local model
    // can genuinely need.
    const deadline = Date.now() + 600_000;
    let completed = false;
    while (Date.now() < deadline) {
      const events = await withReader(storePath, (reader) => collect(readRecord(fromReader(reader))));
      if (events.some((e) => e.type === "wiki.ingest-completed")) {
        completed = true;
        break;
      }
      await new Promise((res) => setTimeout(res, 2000));
    }
    assert.ok(completed, "wiki.ingest-completed never landed within 600s");

    assert.ok(existsSync(join(wikiPath, ".git")), "the wiki is a real git repository, readable without any KILN-specific tool (FR-063)");
    assert.ok(existsSync(join(wikiPath, "index.md")));
  } finally {
    w.cleanup();
  }
});
