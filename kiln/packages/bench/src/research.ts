// r34 T035 (FR-037…FR-040, research.md R5): one research session — what the model is told, how its conversation is kept small enough, and how its answer becomes a checked draft in the notebook.
import type { ToolCallLogEntry, UnitCheckpoint } from "#durable/types.ts";
import { checkAnswer, citesNothing, MOST_FINDINGS, renderDraft, type Answer } from "./citations.ts";
import type { SessionHandler } from "./session-task.ts";
import { makeSources, type SourceDeps } from "./sources.ts";
import type { BenchStore, Plan, Session, StopCode } from "./store.ts";

export interface ResearchDeps extends SourceDeps {
  /** Where a model runs, by today's configuration. */
  localityOf(model: string): "local" | "private" | "remote";
  /** The model's context, in tokens. */
  contextOf(model: string): number;
}
/** Its name is what makes the session stop with `egress-blocked`. */
class Moved extends Error { override name = "EgressBlockedError"; }

export const CHARS_PER_TOKEN = 4;
export const SHARE = 0.6; // of the context, for what was read; the rest is for the task, the tools and the answer
export const LATE = 14; // reads after which the model is told to finish: the conversation itself ends after 20 rounds

const WHY: Record<StopCode | "cancelled", string> = {
  "cap-time": "today's time for research is used up", "cap-spend": "today's budget for research is used up", "model-unavailable": "the model could not be reached",
  "egress-blocked": "a policy does not allow this to be sent to the model", "round-limit": "the model read as much as one session allows without answering", timeout: "the model took too long to answer", limit: "the next request could cost more than you allowed",
  internal: "something went wrong", cancelled: "you cancelled it",
};
export const whyStopped = (code: StopCode | "cancelled"): string => WHY[code];
/** One session, one draft: the note is named after the session, so making it again finds it. */
export const draftIdOf = (session: Pick<Session, "id">): string => `n-${session.id.slice(2)}`;

/** Older results become a line that says what was read. The newest are kept whole, as many as fit. */
export function shortenTo(chars: number, checkpoint: UnitCheckpoint): UnitCheckpoint {
  const calls = checkpoint.toolCalls ?? [];
  let left = chars;
  const kept: ToolCallLogEntry[] = [];
  for (const c of [...calls].reverse()) {
    const size = c.result.length + JSON.stringify(c.arguments).length;
    if (kept.length === 0 || size <= left) { kept.unshift(c); left -= size; continue; }
    const short = `${c.result.split("\n")[0].slice(0, 200)}\n(shortened: call the tool again if you need the text)`;
    const result = short.length < c.result.length ? short : c.result;
    kept.unshift({ ...c, result });
    left -= result.length;
  }
  return { ...checkpoint, toolCalls: kept };
}

function brief(store: BenchStore, session: Session, plan: Plan, progress: { answers: number; reads: number }): string {
  const parts = [`Question: ${session.question}`];
  const scopes = [
    ...(plan.codePaths.length > 0 ? [`"code": the repository${plan.codePaths.includes("**") ? "" : `, only ${plan.codePaths.join(", ")}`}`] : []),
    ...plan.vaults.map((v) => `"${v}": the ${v}'s knowledge pages`),
    ...(plan.noteIds.length > 0 ? [`"notes": ${plan.noteIds.map((n) => `note:${n}`).join(", ")}`] : []),
  ];
  parts.push(`You can read these scopes, and nothing else:\n${scopes.map((s) => `- ${s}`).join("\n")}\n${webBrief(plan)}`);
  if (session.parentId) {
    const read = store.numberedSources(session.parentId);
    const earlier: string[] = [];
    for (let at = store.session(session.parentId); at; at = at.parentId ? store.session(at.parentId) : undefined) earlier.unshift(`Earlier question: ${at.question}\n${said(answerOf(store, at.id))}`);
    parts.push(`This continues a conversation.\n${earlier.join("\n\n").slice(-4000)}\n\nRead so far:\n${read.map((s, i) => `[S${i + 1}] ${s.ref}`).slice(-40).join("\n")}`);
  }
  if (progress.reads >= LATE) parts.push("You have read enough for one session. Answer now with what you have, and list what is missing under notFound.");
  if (progress.answers > 0) parts.push("Your last answer was not in the agreed form, or cited nothing you had read. Read what you cite with read-source, then answer again: only the JSON object, with nothing before or after it.");
  return parts.join("\n\n");
}
function webBrief({ web }: Plan): string {
  if (!web.allowed) return "The web is not part of this plan.";
  return [
    `You can also read up to ${web.maxPages} web pages with read-web: ${[...(web.addresses.length > 0 ? ["the addresses below"] : []), ...(web.linkDepth > 0 ? ["links in pages you have read, exactly as they stand there"] : []), ...(web.searchHost ? ["results of a search (read-web with a query)"] : [])].join("; ")}.`,
    ...web.addresses.map((a) => `- ${a}`),
  ].join("\n");
}
const findings = (a: Answer | null): string => (a?.findings.length ? a.findings.map((f) => `- ${f.text} ${f.sources.map((n) => `[S${n}]`).join(" ") || "(no source)"}`).join("\n") : "- nothing was found");
const said = (a: Answer | null): string => `${a?.short ? `${a.short}\n` : ""}${findings(a)}`;
/** The checked answer of an ended session, from its saved rounds. */
export function answerOf(store: BenchStore, sessionId: string): Answer | null {
  let answer: Answer | null = null;
  for (let n = 0, r = store.round(sessionId, 0); r; r = store.round(sessionId, ++n)) if (r.turn.kind === "done") answer = checkAnswer(r.turn.result.results.at(-1) ?? "", store.numberedSources(sessionId), MOST_FINDINGS) ?? answer;
  return answer;
}

export function researchHandler(d: ResearchDeps): SessionHandler {
  const planOf = (session: Session): Plan => {
    const plan = session.planId ? d.store.plan(session.planId) : undefined;
    if (!plan?.confirmedAt) throw new Error(`session ${session.id} has no confirmed plan`);
    return plan;
  };
  function keep(session: Session, end: { answer: Answer | null; unread?: string; incomplete?: string }): void {
    const plan = planOf(session);
    const read = d.store.numberedSources(session.id);
    const from = [...new Set(read.filter((s) => s.restricted).map((s) => (/^(factory|workshop):/.exec(s.ref)?.[1] ?? d.store.note(/^note:(n-[0-9a-f]+)/.exec(s.ref)?.[1] ?? "")?.sourceVault ?? "unknown")))];
    d.notebook.add({
      id: draftIdOf(session), source: "research", text: renderDraft({ question: session.question ?? "", read, refused: d.store.refusals(session.id), ...end }),
      lines: ['origins: ["research step"]', "maturity: exploratory", `role: ${plan.role}`, `model: ${JSON.stringify(plan.model)}`, `complete: ${end.incomplete === undefined}`],
      ...(from.length > 0 ? { restricted: true, sourceVault: from.join("+") } : {}), // restricted by two vaults: it can be promoted to neither
    });
  }
  return {
    prepare(session, progress) {
      const plan = planOf(session);
      if (d.localityOf(plan.model) !== plan.locality) throw new Moved(`${plan.model} no longer runs where the confirmed plan says (${plan.locality})`);
      return {
        role: plan.role, model: plan.model, brief: brief(d.store, session, plan, progress), sources: makeSources(d, session.id, plan),
        shorten: (c) => shortenTo(d.contextOf(plan.model) * CHARS_PER_TOKEN * SHARE, c),
      };
    },
    finish(session, text, progress) {
      const answer = checkAnswer(text, d.store.numberedSources(session.id), MOST_FINDINGS);
      if ((!answer || citesNothing(answer)) && progress.answers === 0) return "again";
      keep(session, { answer, ...(answer ? {} : { unread: text }) });
    },
    stopped(session, code) {
      if (!session.planId || !d.store.plan(session.planId)?.confirmedAt || (code === "cancelled" && d.store.sources(session.id).length === 0)) return;
      keep(session, { answer: null, incomplete: whyStopped(code) });
    },
  };
}
