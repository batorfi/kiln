// `packages/knowledge/src/digest-consumer.ts` (r24 research.md R4/R5/R6): the automatic trigger for a gate's
// own implementation digest, and for a learning — a `Consumer` (durable/src/record/consumer.ts), registered on
// the factory's own backbone exactly where `cli/src/gate-commands.ts` already registers the read-model
// consumer (research.md R5) — no new walk-engine hook, no invented idle-polling. `mode: "effect"` delivers AT
// LEAST ONCE, so `deliver` must be idempotent: it is, because it reuses r23's own `lookupIngestState`/
// `runIngest` unmodified (research.md R4) — a redelivered `gate.settled` or `walk.fix-round` whose own
// `record/...` source is already `"done"` is a silent no-op, never a second ingest.
import type { Event } from "#contracts/events/types.ts";
import type { Factory } from "#durable/factory.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { collect, fromReader, readRun } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { gateHistoryOf } from "#durable/walk/full-brief.ts";
import { currentCommit, DEFAULT_CODE_ROOT, excerptAt, touchedFilesBetween } from "./code.ts";
import { routeLabels } from "./labels.ts";
import { lookupIngestState, runIngest } from "./operations.ts";
import { commitDigestProposed, commitDigestAdded, commitLearningRecorded } from "./store.ts";

export const featureOf = (gateId: string): string | undefined => /^gate:([^:]+):/.exec(gateId)?.[1];
/** The gate's OWN key (e.g. "6-review"), parsed from `gateId` (`gate:<feature>:<key>:<round>`) — never read
 * from `gate.settled`'s own `data.key`, which is the MOVE's key (the submit's own idempotency key, e.g.
 * "m1"), a genuinely different field the catalog (`contracts/src/events/catalog/gates.ts`) names identically
 * by coincidence. `gate.opened` carries a real `gateKey` field, but parsing `gateId` avoids a second event
 * lookup entirely and is exactly as reliable, since every gateId this row ever sees is already in this
 * shape (`walk.ts`'s own `gateId` construction, `durable/src/walk/walk.ts`). */
export const gateKeyOf = (gateId: string): string | undefined => /^gate:[^:]+:([^:]+):/.exec(gateId)?.[1];
/** A gate id already carries ":" (`gate:<feature>:<key>:<round>`) — never valid in a filesystem path. */
const slugOf = (gateId: string) => gateId.replace(/:/g, "-");

interface DigestText {
  featureId: string | undefined;
  text: string;
}

/** T029 (contracts/digests-and-pages.md "Code citations"): the gates whose own digest bakes in short, labelled
 * code excerpts — Architecture, Code review, Verification, Merge — matching data-model.md §3's own page-type
 * schedule (each of these also invites a technical-overview/explainer/how-to page, grounded in the SAME
 * excerpts). At most this many files are cited per gate — a generous but bounded sample, never every file a
 * busy round touched. */
const CODE_CITED_GATES = new Set(["2-architecture", "6-review", "7-verification", "9-pr"]);
const MAX_CITED_FILES = 5;

/** research.md R4: folds a gate's own round into readable digest text — decisions and who made them, prior
 * rounds of the SAME gate key (rejected alternatives), fix rounds and their verdicts (judge findings), unit
 * work in the round's own time window (a restart is visible as two units sharing a label), tool approvals, and
 * steering — the SAME raw event types a gate brief already reads (`gateHistoryOf`), never a second,
 * independently-tracked summary. T029 (research.md R9): for Architecture/Code-review/Verification/Merge, ALSO
 * bakes in short, labelled code excerpts (path, lines, commit) for files touched in the round's own time
 * window — found from the repository's real commit history (`code.ts`'s `touchedFilesBetween`), since no
 * `unit.*` event carries file-level detail. `codeRoot` defaults to the real repository; a test points it at
 * a throwaway fixture instead (T008's `withGitFixture`). The keeper itself never calls `code.ts` — every
 * excerpt is already baked into this text before any keeper conversation starts (keeper.md's own sandboxed-
 * read-file rule). */
export async function assembleDigest(storeDir: string, gateId: string, gateKey: string, move: string, decidedBy: string, codeRoot: string = DEFAULT_CODE_ROOT): Promise<DigestText> {
  const featureId = featureOf(gateId);
  if (!featureId) return { featureId, text: `Gate ${gateId} settled (${move}, decided by ${decidedBy}) — no feature could be parsed from its id.\n` };
  const events = await withReader(storeDir, (reader) => collect(readRun(fromReader(reader), featureId)));
  const opened = events.find((e) => e.type === "gate.opened" && e.subject === gateId);
  const openedAt = opened ? Date.parse(opened.time) : 0;
  const settled = events.find((e) => e.type === "gate.settled" && e.subject === gateId);
  const settledAt = settled ? Date.parse(settled.time) : Date.now();
  const inWindow = (e: Event) => { const t = Date.parse(e.time); return t >= openedAt && t <= settledAt; };

  const priorRounds = gateHistoryOf(events).filter((h) => h.gateKey === gateKey && h.gateId !== gateId && h.decision !== undefined);
  const fixRounds = events.filter((e) => e.type === "walk.fix-round" && inWindow(e));
  const work = events.filter((e) => e.type.startsWith("unit.") && inWindow(e));
  const toolApprovals = events.filter((e) => e.type === "tool-approval.decided" && inWindow(e));
  const steering = events.filter((e) => e.type === "unit.steered" && inWindow(e));

  const unitStatus = (t: string) => t === "unit.queued" ? "queued" : t === "unit.started" ? "started" : t === "unit.settled" ? "settled" : t === "unit.failed" ? "failed" : t === "unit.aborted" ? "aborted" : t;

  const lines: string[] = [`# Gate ${gateKey} (${gateId})`, "", `Decision: ${move}, decided by ${decidedBy}.`];
  if (priorRounds.length > 0) {
    lines.push("", "Earlier rounds of this same gate (rejected alternatives):");
    for (const r of priorRounds) lines.push(`- ${r.gateId}: ${r.decision} (decided by ${r.decidedBy})`);
  }
  if (fixRounds.length > 0) {
    lines.push("", "Fix rounds (judge findings):");
    for (const e of fixRounds) { const d = e.data as { n: number; cap: number; verdict: string }; lines.push(`- round ${d.n}/${d.cap}: ${d.verdict}`); }
  }
  if (work.length > 0) {
    lines.push("", "Work in this round:");
    for (const e of work) { const d = e.data as { unit?: unknown; label?: unknown }; lines.push(`- unit ${String(d.unit ?? "")} (${String(d.label ?? "")}): ${unitStatus(e.type)}`); }
  }
  if (toolApprovals.length > 0) {
    lines.push("", "Tool approvals:");
    for (const e of toolApprovals) { const d = e.data as { tool?: unknown; decision?: unknown; decidedBy?: unknown }; lines.push(`- ${String(d.tool ?? "")}: ${String(d.decision ?? "")} (decided by ${String(d.decidedBy ?? "")})`); }
  }
  if (steering.length > 0) {
    lines.push("", "Steering:");
    for (const e of steering) lines.push(`- ${JSON.stringify(e.data)}`);
  }
  if (CODE_CITED_GATES.has(gateKey)) {
    // `git log --since/--until` compares commit dates at SECOND granularity, and a real commit for this
    // round lands at some point loosely correlated with — never exactly bounded by — this round's own
    // gate.opened/gate.settled timestamps. A few seconds of slack on each side absorbs that skew; citing one
    // extra file at the round's very edge is a far smaller cost than missing the round's own commit outright.
    const touched = await touchedFilesBetween(codeRoot, openedAt - 5000, settledAt + 5000).catch(() => [] as string[]);
    if (touched.length > 0) {
      const commit = await currentCommit(codeRoot).catch(() => null);
      if (commit) {
        const cited: string[] = [];
        for (const path of touched.slice(0, MAX_CITED_FILES)) {
          const excerpt = await excerptAt(codeRoot, commit, path);
          if (!excerpt) continue;
          cited.push(`\`${path}\`@${commit} (lines ${excerpt.firstLine}-${excerpt.lastLine}):\n\`\`\`\n${excerpt.text}\n\`\`\``);
        }
        if (cited.length > 0) lines.push("", "Code citations:", "", cited.join("\n\n"));
      }
    }
  }
  return { featureId, text: lines.join("\n") + "\n" };
}

/** The gate names a digest should write a page about — FR-010-013's own page-type schedule (data-model.md §3):
 * Concept/Specification open or extend the story; Architecture/Code-review/Verification/Merge each also invite
 * their own page type, per `keeper.md`'s own prompt (version 5) — this file never dictates WHICH page the
 * keeper writes, only hands it enough of a hint to know which gate just happened. */
function focusFor(gateKey: string, featureId: string): string {
  return `this is gate "${gateKey}"'s own digest for feature ${featureId} — open or extend that feature's story page; follow your own page-type rules for which other page (overview, explainer, how-to) this gate's digest also calls for, if any.`;
}

/** research.md R5: the ONE new automatic-trigger mechanism this row adds — reacting to `gate.settled` with no
 * new walk-engine hook. `resolveModel` is called fresh on every delivery (never a frozen model string), the
 * SAME lazy-resolution precedent `durable/src/factory.ts`'s own `wikiIngest`/`wikiQuery`/`wikiLint` wiring
 * already uses, so a live `tiers.yaml`/model-roster edit takes effect on the very next gate, with no restart. */
export function makeDigestConsumer(f: Factory, storeDir: string, vaultPath: string, resolveModel: () => string | null, codeRoot: string = DEFAULT_CODE_ROOT): Consumer {
  return {
    name: "knowledge-digests",
    version: 1,
    mode: "effect",
    async deliver(batch) {
      for (const e of batch) {
        if (e.type !== "gate.settled") continue;
        const model = resolveModel();
        if (!model) continue; // no model resolves for "keeper" — never crash the backbone's own delivery loop over a config gap (research.md R5's own idempotency contract: this redelivers next time, same as any other transient gap)
        const gateId = e.subject;
        const d = e.data as { move?: unknown; decidedBy?: unknown };
        const gateKey = gateKeyOf(gateId) ?? "";
        const sourceSlug = `record/${slugOf(gateId)}`;
        const state = await lookupIngestState(f, storeDir, sourceSlug);
        if (state.kind === "done") continue;
        const { featureId, text } = await assembleDigest(storeDir, gateId, gateKey, String(d.move ?? ""), String(d.decidedBy ?? ""), codeRoot);
        if (state.kind === "fresh") await commitDigestProposed(f.commands, gateId, featureId ?? null, sourceSlug);
        const focus = featureId ? focusFor(gateKey, featureId) : undefined;
        const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, text, focus, "factory", { labels: routeLabels(d.move === "approve" ? "approved" : "factory") });
        if ("refused" in result) continue; // FR-011 (already ingested) or no model — both a safe no-op, never thrown
        await commitDigestAdded(f.commands, gateId, featureId ?? null, result.unit, result.pagesWritten, result.commit);
      }
    },
  };
}

/** research.md R6: the SAME mechanism, filtering a different, already-committed event set — a failed fix
 * round, a unit outcome of "failed"/"aborted", or (once one exists) a judge's own structured verdict event.
 * One learning per revealing event, keyed by the event's own id so a redelivery is a no-op (research.md R4's
 * own `lookupIngestState` idempotency, reused unmodified). */
export function makeLearningConsumer(f: Factory, storeDir: string, vaultPath: string, resolveModel: () => string | null): Consumer {
  return {
    name: "knowledge-learnings",
    version: 1,
    mode: "effect",
    async deliver(batch) {
      for (const e of batch) {
        const failedFixRound = e.type === "walk.fix-round" && (e.data as { verdict?: unknown }).verdict === "fail";
        const failedUnit = e.type === "unit.failed" || e.type === "unit.aborted";
        if (!failedFixRound && !failedUnit) continue;
        const model = resolveModel();
        if (!model) continue;
        const sourceSlug = `record/learning-${e.id}`;
        const state = await lookupIngestState(f, storeDir, sourceSlug);
        if (state.kind === "done") continue;
        const text = `# A learning from ${e.type}\n\nSubject: ${e.subject}\nAt: ${e.time}\n\n${JSON.stringify(e.data, null, 2)}\n`;
        const focus = "this event revealed something unexpected — if it is worth remembering, write a learning page from it; if it is not, say so in your summary and write nothing.";
        const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, text, focus, "factory", { labels: routeLabels("factory") });
        if ("refused" in result) continue;
        for (const page of result.pagesWritten) await commitLearningRecorded(f.commands, `learning-${e.id}`, page, e.id);
      }
    },
  };
}
