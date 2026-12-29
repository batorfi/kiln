// Submitting a move (FR-012 … FR-016, contracts/gate-contract.md). The first caller takes the decision step's slot; everyone else is judged against the STORED record — never against memory:
//   same key + equal move → repeat · same key + other move → key-conflict · another key → stale (the record existed when we arrived) or lost-race (it appeared while we waited for the slot).
// A move is validated against the gate's STORED vocabulary, must name a decider and the brief the gate was opened with (invalid-move otherwise). `committed` is returned only after the
// commit resolved: it means durable.
import { SAFE_POINT, safePointFault } from "../walk/commands.ts";
import { MERGE, mergeFault } from "../walk/merge.ts";
import { KEY_MAX, refused, type FeatureMove, type GateId, type Key, type Move, type MoveRecord, type Outcome } from "../types.ts";
import { canonicalJson, plain, sha256Hex } from "../canonical.ts";
import { isActor } from "#contracts/events/grammar.ts";
import type { Services } from "../services.ts";
import { gateExists, type GateDocData, type MoveDocData } from "./documents.ts";
import { featureOfGateId, flowOfGate } from "./flow.ts";
import { cleanCloneRefusal } from "./clean-clone-guard.ts";
import { conceptRefusal } from "./concept-guard.ts";
import { inTime } from "./known.ts";
import { sentWith } from "./answers.ts";
import { clarifiedFault, type ClarifyDocData } from "./clarify.ts";
import { looksAgainst, looksFault } from "../walk/criteria.ts";
import { acceptsFault, notAccepted, type ObjectionsDocData } from "../walk/objections.ts";
import { asksPages, rowStates, whyNotReady } from "../roadmap/ready.ts";
import { stateVersion } from "../walk/full-brief.ts";
import { readWorkshopConfig, writeFactoryFile } from "#record/config/read.ts";
import { prepareFactorySettings } from "#record/config/factory-settings.ts";
import { roleFor, rosterEntries } from "#record/config/roster.ts";
import { applyThrough } from "../record/config-apply.ts";

// Equal means equal in EVERY field the record holds (r14: the note, the target and the admission decisions too) — compared as canonical JSON, so key order never matters.
/** A move's identity for `repeat` / `key-conflict`: every field the record holds, with a note taken as its DIGEST — so a move whose feature was archived (its note text gone, its digest kept) still repeats. */
const identity = (m: Move): unknown => {
  const { note, ...rest } = m;
  return note !== undefined ? { ...rest, noteDigest: sha256Hex(note) } : rest;
};
const sameMove = (a: Move, b: Move): boolean => canonicalJson(identity(a)) === canonicalJson(identity(b));

const FIX_ROUNDS = [0, 1, 2, 3];
const ADMIT_KEYS = ["require", "overrideTriage", "fixRounds", "factorySettings", "row", "limitUsd"];
/** r63: the factory's own Roadmap gate, and not the one in front of a feature that a command began. */
const isRoadmapGate = (g: GateDocData): boolean => (g.gateKey as string) === "gate0" && /^roadmap-gate:/.test(g.openKey ?? "");
const FACTORY_SETTINGS_KEYS = ["profile", "egress", "budget", "tierOverrides"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The r14 fields of a move, judged against the gate's STORED document (never against the walk's memory). Returns the refusal detail, or `null` when they are fine. */
function judgeExtras(g: GateDocData, move: Move, wrote: boolean, configDir: string | undefined, factoryId: string): string | null {
  if (move.note !== undefined && typeof move.note !== "string") return "the note is a string";
  if (move.target !== undefined && typeof move.target !== "string") return "the target is a gate key, @build or roadmap";
  const needsNote = g.noteRequired ?? [];
  if (move.answers !== undefined && (typeof move.answers !== "string" || !/^[0-9a-f]{64}$/.test(move.answers))) return "answers is the digest of what was written beside the document";
  if (needsNote.includes(move.kind) && !wrote && (typeof move.note !== "string" || move.note.trim() === "")) return `a corrective move needs a note ("${move.kind}" at this gate carries the next step's instruction)`;
  if (move.target !== undefined) {
    if (move.kind !== "reject") return "a target belongs to a reject";
    const allowed = [g.gateKey as string, ...(g.returnsTo ?? [])];
    if (!allowed.includes(move.target)) return `"${move.target}" is not a place this gate can send work (allowed: ${allowed.join(", ")})`;
  }
  if (move.accepts !== undefined) { if (!["approve", "revise", "reject", "restart"].includes(move.kind)) return "accepts does not belong to this move"; const f = acceptsFault(move.accepts); if (f) return f; }
  if (move.clarified !== undefined && (!Number.isInteger(move.clarified) || move.clarified < 0)) return "clarified is the number of the last change by a clarification";
  if (move.preparedWith !== undefined && (typeof move.preparedWith !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,59}$/u.test(move.preparedWith))) return "preparedWith is the name of an agent";
  if (move.looked !== undefined) { if (!["approve", "revise", "reject", "restart"].includes(move.kind)) return "looked does not belong to this move"; const f = looksFault(move.looked); if (f) return f; }
  if (move.admit !== undefined) {
    if (g.gateKey !== "gate0" || move.kind !== "approve") return "admit belongs to the Roadmap gate's approve";
    if (!isObj(move.admit)) return "admit is an object";
    const extra = Object.keys(move.admit).filter((k) => !ADMIT_KEYS.includes(k));
    if (extra.length) return `admit has no field ${extra.join(", ")} (allowed: ${ADMIT_KEYS.join(", ")})`;
    const a = move.admit;
    if (a.fixRounds !== undefined && !FIX_ROUNDS.includes(a.fixRounds as number)) return "fixRounds must be 0, 1, 2 or 3";
    if (a.overrideTriage !== undefined && typeof a.overrideTriage !== "boolean") return "overrideTriage is true or false";
    if (a.require !== undefined) {
      if (!Array.isArray(a.require) || a.require.some((k) => typeof k !== "string")) return "require is a list of gate keys";
      const flow = flowOfGate({ configDir }, g);
      const conditional = (flow?.gates ?? []).filter((x) => x.appliesWhen).map((x) => x.key as string);
      const bad = (a.require as string[]).find((k) => !conditional.includes(k));
      if (bad !== undefined) return `"${bad}" is not a gate a person can require (only the conditional gates: ${conditional.join(", ")})`;
    }
    if (a.row !== undefined && (typeof a.row !== "string" || a.row === "" || !isRoadmapGate(g))) return "row names the feature that begins, at the factory's own Roadmap gate";
    if (a.limitUsd !== undefined && (typeof a.limitUsd !== "number" || !Number.isFinite(a.limitUsd) || a.limitUsd < 0 || a.limitUsd > 10_000 || !isRoadmapGate(g))) return "limitUsd is an amount in dollars from 0 to 10000, at the factory's own Roadmap gate";
    if (a.factorySettings !== undefined) {
      if (!isObj(a.factorySettings)) return "factorySettings is an object";
      const extraFs = Object.keys(a.factorySettings).filter((k) => !FACTORY_SETTINGS_KEYS.includes(k));
      if (extraFs.length) return `factorySettings has no field ${extraFs.join(", ")} (allowed: ${FACTORY_SETTINGS_KEYS.join(", ")})`;
      if (configDir === undefined) return "factorySettings cannot be checked: no kiln.config/ directory is configured";
      const prepared = prepareFactorySettings(configDir, factoryId, a.factorySettings);
      if (!prepared.ok) return `factorySettings would fail "kiln check config": ${prepared.detail}`;
    }
  }
  return null;
}

/** `inNameOf`: only KILN's own delegation gives it (`delegation.ts`), never a caller from outside. Then this person must be a Decider, and not the delegation, which is on no roster. */
export async function submitMove(s: Services, gateId: GateId, key: Key, move: Move, inNameOf?: string): Promise<Outcome> {
  await s.hooks.at("move.received");
  const out = await decide(s, gateId, key, move, inNameOf);
  await s.hooks.at("move.ack-sent"); // the outcome is determined and is being handed back to the caller
  return out;
}

async function decide(s: Services, gateId: GateId, key: Key, move: Move, inNameOf?: string): Promise<Outcome> {
  if (!s.ready) return refused("not-ready", { detail: "the owner has not finished starting; retry the same key" });
  try {
    if (typeof key !== "string" || key.trim() === "" || key.length > KEY_MAX) return refused("invalid-move", { detail: "the key is a non-empty string of at most 200 characters" });
    if (typeof move !== "object" || move === null) return refused("invalid-move", { detail: "the move is not an object" });
    if (typeof move.decidedBy !== "string" || move.decidedBy.trim() === "") return refused("invalid-move", { detail: "decidedBy is empty: a move with no decider is refused" });
    if (!isActor(move.decidedBy)) return refused("invalid-move", { detail: `decidedBy "${move.decidedBy}" is not an actor id (<name>@<token>, e.g. human@batorfi, or script:<name>)` });
    if (typeof move.kind !== "string") return refused("invalid-move", { detail: "the move has no kind" });
    if ("noteDigest" in move) return refused("invalid-move", { detail: "noteDigest is what the archive leaves of a note: a caller sends the note, never its digest" });
    // r39 (PPL-1, FR-010-015, research.md R4): a no-op when `kiln init` has never reached the workshop step
    // at all (no `workshop.yaml` — every durable test fixture today, and every factory predating r28/r39) —
    // the SAME "absent degrades to never acting" discipline every other optional config-derived check here
    // already follows. Once `workshop.yaml` exists, whoever decides a move must hold the Decider role on its
    // own roster (or the synthetic single-owner shape `rosterEntries` derives when no real roster is set).
    const workshop = readWorkshopConfig(s.configDir);
    const decider = inNameOf ?? move.decidedBy;
    if (workshop && !roleFor(rosterEntries(workshop), decider, "Decider")) {
      // r39 (TEAM-5, FR-023/FR-024/FR-026, research.md R4): not on THIS workshop's own roster is not yet a
      // refusal — an active cross-workshop `delegated-decider`/`hand-over` grant to `move.decidedBy`, covering
      // this gate or its own feature, is treated as equivalent to a roster entry for the span it covers.
      const feature = featureOfGateId(gateId);
      const grant = feature ? await s.team?.activeGrantFor(decider, feature, gateId) : null;
      if (!grant) return refused("not-authorized", { detail: `"${decider}" does not hold the Decider role on this workshop's own roster` });
    }
    if (typeof move.briefRef !== "string" || move.briefRef === "") return refused("invalid-move", { detail: "the move names no brief: a decision is made on a brief that was shown" });
    // r20 (FR-008, data-model.md §3): a decision is made on facts that were shown, not merely a brief that was opened with — checked right alongside briefRef, the other "which version was this
    // judged against" field. The LIVE comparison (facts may have changed since) happens once the gate's own stored document is in hand, below.
    if (typeof move.stateVersion !== "string" || move.stateVersion === "") return refused("invalid-move", { detail: "the move names no state version: a decision is made on facts that were shown" });

    const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
    if (!gateExists(g)) return refused("unknown-gate");
    // r14: a gate a feature-level move withdrew is not settled and takes no move: the move that ended it is the winner
    const ended = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
    if (!ended?.record && ended?.withdrawn) return refused("stale", { winner: ended.withdrawn.key, detail: "the gate was withdrawn by a feature-level move" });
    if ((move.kind as string) === "mitigate") return refused("invalid-move", { detail: `"mitigate" is not a move a person can make (it is the factory's automatic fix round, never a settlement)` });
    // r20 (research.md R4): the SAME wording `moveOptions()` gives the brief's "unavailable, and why" for exactly this case — kept as the ORIGINAL, unconditional vocabulary check (not routed
    // through moveOptions()'s own enumeration, which only ever lists the closed MOVE_KINDS set) so an arbitrary string that is not even a move kind at all is refused exactly as it always was.
    if (!g.vocabulary.includes(move.kind)) return refused("invalid-move", { detail: `"${move.kind}" is not a move of this gate (allowed: ${g.vocabulary.join(", ")})` });
    if (move.briefRef !== g.briefRef) return refused("invalid-move", { detail: "the move names a different brief than the one this gate was opened with" });
    const extras = judgeExtras(g, move, move.answers !== undefined, s.configDir, s.factoryId);
    if (extras) return refused("invalid-move", { detail: extras });
    // r29 (GREEN-5, research.md R9): a flow that asks for it is not approved at Verification until a clean clone passes.
    const cleanClone = await cleanCloneRefusal(s, g, gateId, move.kind);
    if (cleanClone) return refused("invalid-move", { detail: cleanClone });
    // r63 (FR-001, FR-002): the person says which feature begins, so that it is the one they read; and nothing begins that could not go on
    if (s.work && move.kind === "approve" && !ended?.record && isRoadmapGate(g)) {
      const row = move.admit?.row, [rows, start] = await Promise.all([rowStates(s), s.work.start()]), not = row === undefined ? "say which feature begins (admit.row)" : whyNotReady(rows, row) ?? ((start.missing.join("; ") || null) ?? (move.admit!.require === undefined && asksPages(rows.find((r) => r.id === row)?.row, start) ? "say whether it changes what people see (--shows yes, or --shows no). The roadmap names no files for it, and this project has pages" : null));
      if (not) return refused("invalid-move", { detail: `cannot-begin: ${not}` });
    }
    const concepts = await conceptRefusal(s, g, move.kind);
    if (concepts) return refused("invalid-move", { detail: concepts });
    // r35 (FR-020): a branch with code from a spike is not merged. Not asked again for a gate that was settled: a repeat gets the answer it had.
    const spike = g.gateKey === "9-pr" && move.kind === "approve" && !ended?.record ? await s.pullRequest?.spikeCode?.(featureOfGateId(gateId) ?? "") : null;
    if (spike) return refused("invalid-move", { detail: spike });

    // r63 T030 (FR-033): nothing is built before a person allowed the commands, and they were tried where the build begins
    const unready = g.gateKey === SAFE_POINT && move.kind === "approve" && !ended?.record ? await safePointFault(s, gateId) : null;
    if (unready) return refused("invalid-move", { detail: unready });
    // r63 T038 (FR-036): nothing is sent that conflicts, fails, or holds a key. Said while the gate is still open, so that every way back is there
    const unfit = g.gateKey === MERGE && move.kind === "approve" && !ended?.record ? await mergeFault(s, gateId, move.decidedBy) : null; if (unfit) return refused("invalid-move", { detail: unfit });

    // only the fields the record holds: an unknown field is neither stored nor part of a repeat
    move = { kind: move.kind, decidedBy: move.decidedBy, briefRef: move.briefRef, stateVersion: move.stateVersion, ...(move.preparedWith !== undefined ? { preparedWith: move.preparedWith } : {}), ...(move.note !== undefined ? { note: move.note } : {}), ...(move.target !== undefined ? { target: move.target } : {}), ...(move.admit !== undefined ? { admit: plain(move.admit) } : {}), ...(move.answers !== undefined ? { answers: move.answers } : {}), ...(move.accepts?.length ? { accepts: plain(move.accepts) } : {}), ...(move.looked?.length ? { looked: plain(move.looked) } : {}), ...(move.clarified ? { clarified: move.clarified } : {}) };
    // r65 (R6): what is decided is the document that was read, also when a clarification changed it since
    const clarifying = ended?.record ? null : clarifiedFault(await s.store.snapshot<ClarifyDocData>("kiln.clarify", gateId), move); if (clarifying) return clarifying;
    // r63 (FR-013, FR-016): what the person wrote goes out with their move. Not asked again for a gate that was settled: then the draft is empty
    const with_ = ended?.record ? { sent: null } : await sentWith(s, gateId, move); if ("status" in with_) return with_;
    // r63 (FR-021): a judge does not decide, and nobody approves over what it said without a word
    const against = ended?.record || (move.kind !== "approve" && !move.accepts?.length) ? null : notAccepted(s.work ? (await s.store.snapshot<ObjectionsDocData>("kiln.objections", featureOfGateId(gateId) ?? ""))?.list : undefined, g.gateKey as string, move.accepts, move.kind !== "approve"); if (against) return refused("invalid-move", { detail: against });
    const unasked = ended?.record || !move.looked ? null : await looksAgainst(s, gateId, move.looked); if (unasked) return refused("invalid-move", { detail: unasked });
    // r35 (R11): read before the slot is taken, so that it goes into the same commit as the decision. It never holds one up: not by failing, and not by taking long
    const known = g.gateKey === "gate0" && !ended?.record && s.evidence ? await inTime(s.evidence.forRoadmap(featureOfGateId(gateId))) : undefined;
    let how: "arrived" | "raced" = "arrived";
    for (let attempt = 0; attempt < 8; attempt++) {
      const doc = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
      const rec = doc?.record ?? null;
      // FR-010: everything above and this record-based judgment are UNCHANGED — a resubmission against an already-settled or already-withdrawn gate is judged by the stored record alone, exactly
      // as before r20. Only once we know there is NOTHING decided yet does r20's own check apply: this move is about to compete to BE the decision, so it must be judged against facts as they
      // are RIGHT NOW, not as they were when the brief was shown (FR-008) — checked fresh on every attempt, since a race that loops here can itself span a live change.
      if (rec) return judge(plain(rec), key, move, how);
      if (doc?.withdrawn) return refused("stale", { winner: doc.withdrawn.key, detail: "the gate was withdrawn by a feature-level move" });
      const current = await stateVersion(s, gateId, g);
      if (move.stateVersion !== current) return refused("stale", { detail: "the gate's own facts changed since this brief was shown; re-read the brief and move again" });
      const slot = s.slots.get(gateId);
      if (!slot || !slot.registered) {
        if (slot?.taken && slot.inflight) {
          await slot.inflight; // someone is committing right now: judge against what they stored
          how = "raced";
          continue;
        }
        return refused("not-ready", { detail: "the decision step has not (re-)registered; retry the same key" });
      }
      if (slot.taken) {
        await slot.inflight; // the first caller took the slot: wait for its commit, then judge against the store
        how = "raced";
        continue;
      }
      slot.taken = true;
      let finish!: () => void;
      slot.inflight = new Promise<void>((r) => (finish = r));
      const result = await new Promise<"committed" | "lost" | { error: string }>((resolve) => slot.deliver?.({ key, move, ...(known !== undefined ? { known } : {}), ...(with_.sent ? { sent: with_.sent } : {}), done: resolve }));
      finish();
      if (typeof result === "object") return refused("store-error", { detail: result.error });
      if (result === "committed") {
        const stored = (await s.store.snapshot<MoveDocData>("kiln.move", gateId))?.record;
        // r33 (data-model.md §3, research.md R2): the move record now exists — `admit.factorySettings`'s own
        // write and `config.changed` commit happen AFTER, never before, so a refusal never leaves an orphaned
        // file change with no move to justify it. `judgeExtras` already ran this SAME check moments ago
        // (ahead of the retry loop above) and it passed; re-running it fresh here, rather than reusing that
        // result, catches the vanishingly rare case where `factories/<factoryId>.yaml` itself changed in
        // between — if THAT still fails, the move has already committed (a true fact) and cannot be undone,
        // so this throws, caught by `decide()`'s own wrapper below as a `store-error` naming the real cause.
        if (move.admit?.factorySettings) {
          const prepared = prepareFactorySettings(s.configDir, s.factoryId, move.admit.factorySettings);
          if (!prepared.ok) throw new Error(`factorySettings committed on the move but failed to apply: ${prepared.detail}`);
          writeFactoryFile(s.configDir, s.factoryId, prepared.file);
          const applied = await applyThrough(s, move.decidedBy);
          if ("refused" in applied) throw new Error(`factorySettings committed on the move but "kiln check config --apply" refused it: ${applied.refused.map((r) => `${r.code}: ${r.detail}`).join("; ")}`);
        }
        return { status: "committed", record: plain(stored as MoveRecord) };
      }
      how = "raced"; // "lost": a record appeared; judge against it
    }
    return refused("store-error", { detail: "gave up after repeated races" });
  } catch (e) {
    return refused("store-error", { detail: (e as Error).message });
  }
}

function judge(rec: MoveRecord, key: Key, move: Move, how: "arrived" | "raced"): Outcome {
  if (rec.key !== key) return refused(how === "arrived" ? "stale" : "lost-race", { winner: rec.key });
  return sameMove(rec.move, move) ? { status: "repeat", record: rec } : refused("key-conflict", { original: key });
}

// ── r14: delivering a FEATURE-LEVEL move to the gate that is open ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type WithdrawResult = "committed" | "gate-ended" | "not-ready" | { error: string };

/**
 * Hands a withdrawal to the open gate's decision step through the SAME single-shot slot a person's move uses, so first-move-wins and exactly-once are the one proved mechanism. The decision step's
 * single commit writes the withdrawal (never a move record). `gate-ended`: the gate already has a move or a withdrawal — judge against the store again.
 */
export async function deliverWithdraw(s: Services, gateId: GateId, key: Key, move: FeatureMove): Promise<WithdrawResult> {
  await s.hooks.at("walk.withdraw-received");
  for (let attempt = 0; attempt < 8; attempt++) {
    const doc = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
    if (doc?.record || doc?.withdrawn) return "gate-ended";
    const slot = s.slots.get(gateId);
    if (!slot || !slot.registered) {
      if (slot?.taken && slot.inflight) {
        await slot.inflight;
        continue;
      }
      return "not-ready";
    }
    if (slot.taken) {
      await slot.inflight;
      continue;
    }
    slot.taken = true;
    let finish!: () => void;
    slot.inflight = new Promise<void>((r) => (finish = r));
    const result = await new Promise<"committed" | "lost" | { error: string }>((resolve) => slot.deliver?.({ kind: "withdraw", key, move, done: resolve }));
    finish();
    if (typeof result === "object") return { error: result.error };
    if (result === "committed") return "committed";
    // "lost": a move or another withdrawal got there first — judge against the store
  }
  return { error: "gave up after repeated races" };
}
