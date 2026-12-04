// `kiln director accept|reject|ask-draft|ask` (r18 T021/T022/T029/T039), through the REAL command line and a
// REAL spawned `kiln owner` — `accept`/`reject` go through its live channel; `ask-draft`/`ask` never touch it
// (offline reads). A draft/proposal is seeded through `durable/src/admin.ts`'s ownerless writer, BEFORE the
// owner starts — found directly (not assumed) that seeding concurrently with a live, fully-wired owner
// (real lane/workers, config-watch's own poller) can hit the exact pre-existing id-allocation collision r17's
// own research R19 already documented ("ID <n> already belongs to document"); `director/src/store.ts`'s
// `runRetrying` absorbs that when the two genuinely overlap (proven in `durable/tests/record/proposal.test.ts`,
// an in-process factory with no such background activity), but the clean, deterministic way to seed TEST
// fixtures here is simply to never overlap with the owner's own lifetime at all — a real draft/proposal's
// production creation path (`commitDraftCreated`, from a real `planner.ts`) runs as the owner's OWN
// connection in the first place (`Factory.commands`), so this ordering is test-harness-only, not a product gap.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { openAdminWriter } from "#durable/admin.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { commitDraftChecked, commitDraftCreated, seedDraftTarget, writeProposedContent } from "#director/store.ts";
import { newDraft } from "#contracts/director/draft.ts";
import { startKilnOwner, kiln, json, type KilnOwner } from "./support/kiln.ts";

// code review finding: reuse the production hash, never a locally re-implemented one.
const sha256 = sha256Hex;

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k18-director-cli-"));
  const store = join(dir, "s");
  const env = { TMPDIR: dir };
  let owner: KilnOwner | undefined;
  return {
    dir, store, env,
    async startOwner(): Promise<KilnOwner> {
      owner = startKilnOwner(store, env);
      await owner.ready;
      return owner;
    },
    cleanup() {
      owner?.kill();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("kiln director accept applies exactly the proposal's target, through the real owner channel", async (t) => {
  const w = world();
  t.after(() => w.cleanup());

  const writer = await openAdminWriter(w.store);
  let draftId!: string;
  let proposalId!: string;
  try {
    await seedDraftTarget(writer, "row:cli-test", "original text");
    const { ref, digest } = await writeProposedContent(writer, "proposed text");
    const draft = newDraft({
      kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "x" }],
      proposals: [{ proposalId: "pending", targetRef: "row:cli-test", originalDigest: sha256("original text"), proposedRef: ref, proposedDigest: digest, reason: "cli test", decision: "pending" }],
    });
    draft.proposals[0].proposalId = `${draft.draftId}:0`;
    await commitDraftCreated(writer, draft);
    await commitDraftChecked(writer, draft, { result: "pass", faults: [] });
    draftId = draft.draftId;
    proposalId = draft.proposals[0].proposalId;
  } finally {
    await writer.close();
  }
  await w.startOwner();

  const r = await kiln(["director", "accept", proposalId, "--store", w.store, "--draft", draftId, "--key", "k-cli-1", "--by", "human@cli-test"], w.env);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(json(r).status, "applied");

  const askDraft = await kiln(["director", "ask-draft", draftId, "--store", w.store], w.env);
  assert.equal(askDraft.code, 0, askDraft.stderr);
  assert.deepEqual(json(askDraft), { draftId, label: "draft", status: "checked, passed" });
});

test("kiln director ask-draft shows a failed check labelled 'failed check', naming every fault — never silently omitted", async (t) => {
  const w = world();
  t.after(() => w.cleanup());

  const writer = await openAdminWriter(w.store);
  let draftId!: string;
  try {
    const draft = newDraft({ kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "x" }], references: { roles: ["ghost-role"] } });
    await commitDraftCreated(writer, draft);
    await commitDraftChecked(writer, draft, { result: "fail", faults: [{ code: "unresolved-role", detail: 'names role "ghost-role"' }] });
    draftId = draft.draftId;
  } finally {
    await writer.close();
  }
  await w.startOwner();

  const r = await kiln(["director", "ask-draft", draftId, "--store", w.store], w.env);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(json(r), { draftId, label: "failed check", faults: [{ code: "unresolved-role", detail: 'names role "ghost-role"' }] });
});

test("kiln director ask answers a factual question offline, citing its source, and refuses an unsupported template by name", async (t) => {
  const w = world();
  t.after(() => w.cleanup());
  await w.startOwner();

  const r = await kiln(["director", "ask", "state", "--store", w.store], w.env);
  assert.equal(r.code, 0, r.stderr);
  assert.match(json(r).answer, /task\(s\) known to the record/);

  const bad = await kiln(["director", "ask", "philosophy", "--store", w.store], w.env);
  assert.equal(bad.code, 1);
  assert.equal(json(bad).refused, "unsupported-template");
});

test("a repeated accept with the same key is a repeat, not a second effect; an unreachable owner is reported by name", async (t) => {
  const w = world();
  t.after(() => w.cleanup());

  const writer = await openAdminWriter(w.store);
  let draftId!: string;
  let proposalId!: string;
  try {
    await seedDraftTarget(writer, "row:repeat-cli", "original text");
    const { ref, digest } = await writeProposedContent(writer, "proposed text");
    const draft = newDraft({
      kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "x" }],
      proposals: [{ proposalId: "pending", targetRef: "row:repeat-cli", originalDigest: sha256("original text"), proposedRef: ref, proposedDigest: digest, reason: "cli test", decision: "pending" }],
    });
    draft.proposals[0].proposalId = `${draft.draftId}:0`;
    await commitDraftCreated(writer, draft);
    draftId = draft.draftId;
    proposalId = draft.proposals[0].proposalId;
  } finally {
    await writer.close();
  }
  await w.startOwner();

  const first = await kiln(["director", "accept", proposalId, "--store", w.store, "--draft", draftId, "--key", "k-repeat-cli", "--by", "human@cli-test"], w.env);
  assert.equal(json(first).status, "applied");
  const second = await kiln(["director", "accept", proposalId, "--store", w.store, "--draft", draftId, "--key", "k-repeat-cli", "--by", "human@cli-test"], w.env);
  assert.equal(json(second).status, "repeat");

  const unreachable = await kiln(["director", "accept", proposalId, "--store", join(w.dir, "no-such-store"), "--draft", draftId, "--key", "k-x", "--by", "human@cli-test"], w.env);
  assert.equal(unreachable.code, 3);
  assert.equal(json(unreachable).error, "unreachable");
});
