// `packages/director/src/store.ts` (r18 T019/T020): committing a planner's draft and its check outcome.
// `director` is allowed to import `durable` (`checks/boundaries.json`'s pre-existing layer entry), but ONLY
// through `durable`'s own exported surface — never a raw `Services` object, which `durable`'s own `Factory`
// never hands outside itself. Both operations go through `CommandApi.run` (`f.commands.run`, the exact method
// `cli/src/model-commands.ts` already uses for a config/model fact with no owner-channel involvement at all),
// using `Date.now()` directly for the event's `at` — the same precedent `model-commands.ts` already set for
// CLI/non-Services callers. `kiln.draft/<draftId>`'s own reads go through a fresh, offline `openReader` (the
// same "read from outside, never an owner" convention `record-commands.ts`'s own header states).
//
// Accepting/rejecting a PROPOSAL is a DIFFERENT case (research R8): it runs through the owner's live channel
// from a separate CLI process, so its commit logic lives in `durable/src/record/proposal.ts` instead, sharing
// `contracts/src/director/draft.ts`'s types — never here, and never calling into `director` from `durable`.
import { appendEvent } from "#durable/record/append.ts";
import { openReader } from "#durable/library/open.ts";
import { writeConfigBlob } from "#durable/record/config-blob.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { pairOf } from "#durable/record/refs.ts";
import type { Tx } from "#durable/store.ts";
import type { CommandApi, CommandOutcome } from "#durable/types.ts";
import type { RoadmapSessionDocData } from "#durable/types.ts";
import type { Draft, DraftCheckResult } from "#contracts/director/draft.ts";

/** research R19 (r17, re-confirmed here): an ownerless writer (`durable/src/admin.ts`'s `openAdminWriter`,
 * used by test harnesses and by `cli/src/config-commands.ts`'s own precedent) and a live owner's own
 * connection can collide on the underlying library's own id allocation when a commit from each lands around
 * the same moment — a genuine, pre-existing limitation, never this row's bug. `commitDraftCreated`'s own
 * production call path (from a real `planner.ts`, through `Factory.commands`) runs as the OWNER's own
 * connection and never hits this; a bare `commands.run`-shaped caller that happens to be a SEPARATE
 * connection (any `AdminWriter`) is covered by retrying the exact way `config-commands.ts`'s own
 * `applyConfigChange` already does. */
export async function runRetrying<T>(commands: CommandApi, key: string, kind: string, request: Parameters<CommandApi["run"]>[2], effect: (tx: Tx) => Promise<T>, tries = 20): Promise<CommandOutcome<T>> {
  for (let i = 0; ; i++) {
    const r = await commands.run(key, kind, request, effect);
    if (!(r.status === "refused" && r.reason === "store-error") || i >= tries) return r;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** Step 1 of contracts/director-draft.md: a planner unit's output becomes a stored draft, announced by exactly
 * one `director.draft-created` event. `actor: "director"` by default — the event-actor grammar names this
 * literal specifically for the director's own orchestration facts, never a person's or a task's own act. */
export async function commitDraftCreated(commands: CommandApi, draft: Draft, actor = "director"): Promise<CommandOutcome<{ draftId: string }>> {
  const key = `draft-created:${draft.draftId}`;
  return runRetrying(commands, key, "draft.create", { draftId: draft.draftId, kind: draft.kind, unit: draft.unit, tier: draft.tier }, async (tx: Tx) => {
    await tx.doc<Draft>("kiln.draft", draft.draftId, draft);
    const digest = sha256Hex(canonicalJson(draft));
    await appendEvent(tx, {
      type: "director.draft-created",
      subject: `draft:${draft.draftId}`,
      at: Date.now(),
      actor,
      cause: key,
      data: { draftId: draft.draftId, kind: draft.kind, unit: draft.unit, tier: draft.tier, draftRef: `kiln.draft:${draft.draftId}`, draftDigest: digest },
    });
    return { draftId: draft.draftId };
  });
}

/** Step 2 of contracts/director-draft.md: the deterministic check's outcome is recorded on the SAME draft
 * document (never a second source of truth — data-model.md §3) and announced by `director.draft-checked`. */
export async function commitDraftChecked(commands: CommandApi, draft: Draft, result: DraftCheckResult, actor = "director"): Promise<CommandOutcome<{ draftId: string; result: "pass" | "fail" }>> {
  const key = `draft-checked:${draft.draftId}`;
  return runRetrying(commands, key, "draft.check", { draftId: draft.draftId, result: result.result, faults: result.faults }, async (tx: Tx) => {
    const stored = await tx.doc<Draft>("kiln.draft", draft.draftId, draft);
    stored.checked = result;
    // the full {code, detail}[] list lives on the draft document alone (`stored.checked.faults`, just set
    // above); the event names only short codes plus a locator+hash of that same list — never the free text
    // "detail" strings inline (the grammar's FORBIDDEN_KEYS refuses "code" outright; builder.ts's own
    // contentPair convention extends the same discipline to "detail").
    await appendEvent(tx, {
      type: "director.draft-checked",
      subject: `draft:${draft.draftId}`,
      at: Date.now(),
      actor,
      cause: key,
      data: { draftId: draft.draftId, result: result.result, faultCodes: result.faults.map((f) => f.code), faultsRef: `kiln.draft:${draft.draftId}#checked.faults`, faultsDigest: sha256Hex(canonicalJson(result.faults)) },
    });
    return { draftId: draft.draftId, result: result.result };
  });
}

/** Seeds (or re-seeds, to a DIFFERENT value) a proposal target's live content — the stand-in for "the
 * engineer's row already has a value" (`durable/src/record/proposal.ts`'s `kiln.draft-target`). Test/CLI-level
 * only: this row builds no real hook from any row kind into this mechanism (Clarifications). */
export async function seedDraftTarget(commands: CommandApi, targetRef: string, content: string): Promise<void> {
  await runRetrying(commands, `seed-target:${targetRef}:${sha256Hex(content)}`, "draft-target.seed", { targetRef, digest: sha256Hex(content) }, async (tx: Tx) => {
    // `content: null` matches `durable/src/record/proposal.ts`'s own `DraftTarget` seed — "never seeded"
    // must stay distinguishable from a target whose real content happens to be the empty string.
    const target = await tx.doc<{ content: string | null }>("kiln.draft-target", targetRef, { content: null });
    target.content = content;
    // `runCommand`'s own effect-result handling (`plain(result)`, `JSON.parse(JSON.stringify(...))`) throws on
    // `undefined` — every effect here returns a real, plain JSON value, never implicitly `undefined`.
    return { targetRef };
  });
}

/** Writes a proposal's "proposed" text as a write-once, content-addressed blob (reusing r17's
 * `config-blob.ts` — generic text storage despite its name, not config-specific) and returns the
 * `proposedRef`/`proposedDigest` pair a `DraftProposal` needs. */
export async function writeProposedContent(commands: CommandApi, content: string): Promise<{ ref: string; digest: string }> {
  let out: { ref: string; digest: string } | undefined;
  await runRetrying(commands, `write-proposed:${sha256Hex(content)}`, "draft-proposed.write", { digest: sha256Hex(content) }, async (tx: Tx) => {
    out = await writeConfigBlob(tx, content);
    return out;
  });
  return out!;
}

/** r22 (data-model.md §6, contracts/shaping-session.md): appends `text` to `kiln.roadmap-session`'s own
 * `turns` array (the SAME append-only discipline `kiln.steer`'s own `entries` already follows) and returns
 * the `turnRef`/`turnDigest` pair the caller's own event names — never the text itself (FR-006). */
async function appendSessionTurn(tx: Tx, sessionId: string, text: string, by: string | undefined, at: number): Promise<Record<string, string>> {
  const doc = await tx.doc<RoadmapSessionDocData>("kiln.roadmap-session", sessionId, { turns: [] });
  const turns = doc.turns ?? [];
  const index = turns.length;
  doc.turns = [...turns, { text, by, at }];
  return pairOf("turn", { kind: "roadmap-session", sessionId, index }, text);
}

/** contracts/shaping-session.md "The planner asks": a scheduled planner step's `PlannerQuestion` output
 * becomes `roadmap.planner-asked`. `citesBriefEntries` naming a brief entry that does not exist is refused
 * by the CALLER before this is invoked (validated against the CURRENT brief — this function never reads it). */
export async function commitPlannerAsked(commands: CommandApi, sessionId: string, text: string, citesBriefEntries: readonly string[], draftId?: string, actor = "director"): Promise<CommandOutcome<{ sessionId: string }>> {
  const at = Date.now();
  const key = `planner-asked:${sessionId}:${sha256Hex(text)}:${at}`;
  return runRetrying(commands, key, "roadmap.planner-asked", { sessionId, citesBriefEntries }, async (tx: Tx) => {
    const pair = await appendSessionTurn(tx, sessionId, text, actor, at);
    await appendEvent(tx, { type: "roadmap.planner-asked", subject: "factory", at, actor, cause: key, data: { sessionId, citesBriefEntries: [...citesBriefEntries], ...(draftId ? { draftId } : {}), ...pair } });
    return { sessionId };
  });
}

/** contracts/shaping-session.md "The engineer asks back": ONLY the synthesis path (a record-answered
 * template commits nothing, r18 FR-043 unchanged) becomes `roadmap.synthesis-answered`. */
export async function commitSynthesisAnswered(commands: CommandApi, sessionId: string, answer: string, askedBy: string): Promise<CommandOutcome<{ sessionId: string }>> {
  const at = Date.now();
  const key = `synthesis-answered:${sessionId}:${sha256Hex(answer)}:${at}`;
  return runRetrying(commands, key, "roadmap.synthesis-answered", { sessionId, askedBy }, async (tx: Tx) => {
    const pair = await appendSessionTurn(tx, sessionId, answer, askedBy, at);
    await appendEvent(tx, { type: "roadmap.synthesis-answered", subject: "factory", at, actor: askedBy, cause: key, data: { sessionId, askedBy, ...pair } });
    return { sessionId };
  });
}

/** contracts/shaping-session.md "Alternatives" step 2: before the alternative's own draft is even scheduled. */
export async function commitAlternativeRequested(commands: CommandApi, sessionId: string, request: string, requestedBy: string, estimatedUnits: number): Promise<CommandOutcome<{ sessionId: string }>> {
  const at = Date.now();
  const key = `alternative-requested:${sessionId}:${sha256Hex(request)}:${at}`;
  return runRetrying(commands, key, "roadmap.alternative-requested", { sessionId, requestedBy, estimatedUnits }, async (tx: Tx) => {
    const pair = await appendSessionTurn(tx, sessionId, request, requestedBy, at);
    await appendEvent(tx, { type: "roadmap.alternative-requested", subject: "factory", at, actor: requestedBy, cause: key, data: { sessionId, requestedBy, estimatedUnits, ...pair } });
    return { sessionId };
  });
}

/** Offline read, for `kiln director ask-draft` (contracts/director-draft.md Step 3) — never through the owner
 * channel: a draft is read the same way `record show` reads anything, through a fresh `Reader`. */
export async function readDraft(storeDir: string, draftId: string): Promise<Draft | undefined> {
  const reader = await openReader(storeDir);
  try {
    return await reader.snapshot<Draft>("kiln.draft", draftId);
  } finally {
    await reader.close();
  }
}
