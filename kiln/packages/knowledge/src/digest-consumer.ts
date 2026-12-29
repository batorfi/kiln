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
import { collect, fromReader, readRecord, readRun } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { gateHistoryOf } from "#durable/walk/full-brief.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { changedBetween, changeIn, contentAt, currentCommit, DEFAULT_CODE_ROOT, excerptAt, touchedFilesBetween } from "./code.ts";
import { KeeperFailed } from "./keeper.ts";
import { routeLabels } from "./labels.ts";
import { saidAt, storyPage } from "./story.ts";
import { listVaultFiles } from "./vault.ts";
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
/** Of one file the keeper gets at most so many lines, and of the documents of a gate so many letters: enough to explain it, and not all of a large one. */
const MOST_LINES = 80, MOST_LETTERS = 40_000;
/** What may not go into the knowledge base: a path that the project's `.kilnignore` names. */
export type LeftOut = (path: string) => Promise<boolean>;
const NOTHING_LEFT_OUT: LeftOut = async () => false;

/** The approved documents of a gate that a page can be made from. A page about how it behaves needs also what was promised: at Verification that is the specification. */
async function documentsOf(events: Event[], gateId: string, gateKey: string, codeRoot: string, leftOut: LeftOut): Promise<string[]> {
  const out: string[] = []; let left = MOST_LETTERS;
  const kept = events.filter((e) => e.type === "document.committed").map((e) => e.data as { gate: string; round: number; commit: string; files: string[] });
  const from = gateKey === "7-verification" ? kept.filter((d) => d.gate === "3-spec").at(-1) : kept.find((d) => gateId.endsWith(`:${d.gate}:${d.round}`));
  for (const file of (from?.files ?? []).filter((f) => /\.md$/.test(f) && !/(^|\/)(pr\.md|checklists\/.*)$/.test(f))) {
    const text = (await leftOut(file)) ? null : await contentAt(codeRoot, from!.commit, file); if (text === null) continue;
    if (findSecretLike(text)) { out.push(`\`${file}\` is not here, because it seems to hold a key.`); continue; }
    const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
    out.push(`\`${file}\`@${from!.commit}${text.length > left ? " (only its beginning)" : ""}:\n${fence}\n${text.slice(0, left).trimEnd()}\n${fence}`); left -= Math.min(left, text.length); if (left <= 0) break;
  }
  return out;
}
/** What the feature changed in the code, from the commits that the record names. Null: it names none, because the feature had no copy of its own. */
async function changesOf(events: Event[], codeRoot: string, settledAt: number, leftOut: LeftOut): Promise<string[] | null> {
  const base = (events.find((e) => e.type === "feature.begun")?.data as { base?: string } | undefined)?.base, commit = (events.filter((e) => e.type === "task.committed" && Date.parse(e.time) <= settledAt).at(-1)?.data as { commit?: string } | undefined)?.commit;
  const files = base && commit ? await changedBetween(codeRoot, base, commit) : null; if (!files) return null;
  const papers = new Set(events.filter((e) => e.type === "document.committed").flatMap((e) => (e.data as { files: string[] }).files).map((f) => f.split("/").slice(0, 2).join("/"))), out: string[] = [];
  for (const file of files.filter((f) => !papers.has(f.split("/").slice(0, 2).join("/")))) {
    if (out.length === MAX_CITED_FILES) break; if (await leftOut(file)) continue;
    const lines = (await changeIn(codeRoot, base!, commit!, file)).trimEnd().split("\n"), text = lines.slice(0, MOST_LINES).join("\n"); if (!text || findSecretLike(text.replace(/^[+ -]/gm, ""))) continue;
    const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
    out.push(`\`${file}\`@${commit}${lines.length > MOST_LINES ? ` (the first ${MOST_LINES} of ${lines.length} lines that changed)` : ""}:\n${fence}diff\n${text}\n${fence}`);
  }
  return out;
}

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
export async function assembleDigest(storeDir: string, gateId: string, gateKey: string, move: string, decidedBy: string, codeRoot: string = DEFAULT_CODE_ROOT, leftOut: LeftOut = NOTHING_LEFT_OUT): Promise<DigestText> {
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
  const said = await saidAt(storeDir, gateId); if (said) lines.push("", "What the person said:", "", ...said.split(/\r?\n/).map((l) => `> ${l}`.trimEnd()));
  const judged = events.filter((e) => e.type === "requirements.judged" && Date.parse(e.time) <= settledAt).at(-1)?.data as { proven: number; failed: number; notProven: number } | undefined;
  if (gateKey === "7-verification" && judged) lines.push("", `Requirements: ${judged.proven} proven, ${judged.failed} failed, ${judged.notProven} not proven.`);
  const papers = await documentsOf(events, gateId, gateKey, codeRoot, leftOut); if (papers.length > 0) lines.push("", gateKey === "7-verification" ? "What was promised:" : "The approved document:", "", papers.join("\n\n"));
  const changes = gateKey === "6-review" || gateKey === "7-verification" ? await changesOf(events, codeRoot, settledAt, leftOut) : null;
  if (changes) { if (changes.length > 0) lines.push("", "What changed in the code:", "", changes.join("\n\n")); }
  else if (CODE_CITED_GATES.has(gateKey) && !events.some((e) => e.type === "feature.begun")) {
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
          if (await leftOut(path)) continue;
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

/** The gates after which there is something to explain, and what. The story of a feature is not the keeper's: KILN writes it (`story.ts`). */
const EXPLAINED: Record<string, (feature: string) => string> = {
  "2-architecture": (f) => `write the overview, pages/${f}-overview.md: how it is meant to be built, and why so`,
  "6-review": (f) => `correct the overview, pages/${f}-overview.md, so that it says how it was really built. Only if a decision in the code needs a reason that the code does not give, write also pages/${f}-explainer-<topic>.md`,
  "7-verification": (f) => `write the guide, pages/${f}-howto.md: how somebody uses it, and what is proven`,
  "8-docs": (f) => `correct the pages about this feature where the approved documentation says it better or otherwise. Write a new page only for something that none of them has`,
};
/** Which gate this event makes ready to be explained. A document is in Git only after its gate was decided, so for those gates it is the commit that counts. */
function readyBy(e: Event): string | null {
  const d = e.data as { move?: unknown; feature?: unknown; gate?: unknown; round?: unknown };
  if (e.type === "document.committed") return d.gate === "2-architecture" || d.gate === "8-docs" ? `gate:${d.feature}:${d.gate}:${d.round}` : null;
  return e.type === "gate.settled" && d.move === "approve" && ["6-review", "7-verification"].includes(gateKeyOf(e.subject) ?? "") ? e.subject : null;
}
/** How often the keeper is asked about one gate, when it fails. */
const MOST_TRIES = 2;

/** r24 (research.md R5): reacts to what was decided, with no hook in the walk. `resolveModel` is called at each delivery, so that an edit of `tiers.yaml` counts at the next gate.
 * A keeper that fails holds up nothing: the gate is tried once more when the next one is ready. Before, the consumer halted there until KILN was started again, and every later gate was missing. */
export function makeDigestConsumer(f: Factory, storeDir: string, vaultPath: string, resolveModel: () => string | null, codeRoot: string = DEFAULT_CODE_ROOT, leftOut: LeftOut = NOTHING_LEFT_OUT): Consumer {
  const explain = async (gateId: string): Promise<void> => {
    const model = resolveModel(), gateKey = gateKeyOf(gateId) ?? "", feature = featureOf(gateId), sourceSlug = `record/${slugOf(gateId)}`;
    if (!model || !feature || !EXPLAINED[gateKey]) return;
    const state = await lookupIngestState(f, storeDir, sourceSlug); if (state.kind === "done") return;
    const settled = (await withReader(storeDir, (r) => collect(readRun(fromReader(r), feature)))).find((e) => e.type === "gate.settled" && e.subject === gateId), d = (settled?.data ?? {}) as { move?: unknown; decidedBy?: unknown };
    const { featureId, text } = await assembleDigest(storeDir, gateId, gateKey, String(d.move ?? ""), String(d.decidedBy ?? ""), codeRoot, leftOut);
    if (state.kind === "fresh") await commitDigestProposed(f.commands, gateId, featureId ?? null, sourceSlug);
    const mine = storyPage(feature), there = (await listVaultFiles(vaultPath)).pages.map((p) => `pages/${p}`).filter((p) => p.startsWith(`pages/${feature}-`) && p !== mine && !p.endsWith("-reference.md"));
    const focus = `this is what was approved at the gate "${gateKey}" of the feature ${feature}. Your task: ${EXPLAINED[gateKey]!(feature)}. ${there.length > 0 ? `These pages about it exist: ${there.join(", ")}. Read each before you change it, and keep what is still true.` : "There is no page about it yet."} KILN writes ${mine} itself: leave it alone.`;
    try {
      const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, text, focus, "factory", { labels: routeLabels("approved"), notHis: [mine] });
      if (!("refused" in result)) await commitDigestAdded(f.commands, gateId, featureId ?? null, result.unit, result.pagesWritten, result.commit);
    } catch (e) { if (!(e instanceof KeeperFailed)) throw e; }
  };
  /** Gates that were begun and led to nothing, and may be tried once more. */
  const missed = async (): Promise<string[]> => {
    const all = await withReader(storeDir, (r) => collect(readRecord(fromReader(r)))), of = (type: string, key: string): string[] => all.filter((e) => e.type === type).map((e) => String((e.data as Record<string, unknown>)[key] ?? ""));
    const added = new Set(all.filter((e) => e.type === "wiki.digest-added" && !String((e.data as { unit?: unknown }).unit).startsWith("story:")).map((e) => String((e.data as { gateId?: unknown }).gateId))), started = of("wiki.ingest-started", "source");
    return of("wiki.digest-proposed", "gateId").filter((g) => !added.has(g) && started.filter((s) => s === `record/${slugOf(g)}`).length < MOST_TRIES);
  };
  return {
    name: "knowledge-digests",
    version: 1,
    mode: "effect",
    async deliver(batch) {
      for (const e of batch) { const gateId = readyBy(e); if (gateId === null) continue; for (const g of new Set([...(await missed()), gateId])) await explain(g); }
    },
  };
}

/** A failure that says nothing about the project or about KILN: no credit, a limit, a slow or absent model. It stays in the factory log. */
export const passes = (reason: string): boolean => /\bcredits?\b|\bhad not finished its reply\b|\breached the limit that was set for the key\b|\bdoes not accept the key\b|\b(402|408|429|5\d\d)\b|time[d]?[ -]?out|rate.?limit|overloaded|ECONN|ENOTFOUND|fetch failed/i.test(reason);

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
        const about = e.data as { reason?: unknown; label?: unknown }; if (failedUnit && (passes(String(about.reason ?? "")) || /^wiki-/.test(String(about.label ?? "")))) continue; // nor what the keeper itself failed at
        const model = resolveModel();
        if (!model) continue;
        const sourceSlug = `record/learning-${e.id}`;
        const state = await lookupIngestState(f, storeDir, sourceSlug);
        if (state.kind === "done") continue;
        const text = `# A learning from ${e.type}\n\nSubject: ${e.subject}\nAt: ${e.time}\n\n${JSON.stringify(e.data, null, 2)}\n`;
        const focus = "this event revealed something unexpected — if it is worth remembering, write a learning page from it; if it is not, say so in your summary and write nothing.";
        const result = await runIngest(f, vaultPath, storeDir, model, sourceSlug, text, focus, "factory", { labels: routeLabels("factory") }).catch((x: unknown) => { if (x instanceof KeeperFailed) return { refused: "failed" as const }; throw x; });
        if ("refused" in result) continue;
        for (const page of result.pagesWritten) await commitLearningRecorded(f.commands, `learning-${e.id}`, page, e.id);
      }
    },
  };
}
