// r67 (R1, R2): one step of a deep research as a session of the Bench. KILN drives: it searches, reads and checks, and the model gets one small request after another and has no tools.
// A step is a list of stages. Each asks for one block of JSON; what was taken from it is kept in the private store before the next is asked, so a kill repeats at most one request.
import type { WebPolicy, ResearchPolicy } from "#record/config/research-policy.ts";
import type { Notebook } from "../notebook.ts";
import type { SessionHandler } from "../session-task.ts";
import type { BenchStore, Session, StopCode } from "../store.ts";
import type { WebDeps } from "../web-access.ts";
import { visible } from "../web.ts";
import type { Brief } from "./brief.ts";
import { readPlan, type DeepPlan, type PlanDeps } from "./plan.ts";
import type { Deep, DeepRecords, WhyStopped } from "./records.ts";

export const RESEARCHER = "deep-researcher";
/** A page of the factory at the version in force. */
export interface FactoryPage { id: string; title: string; version: number; text: string; restricted: boolean }
export interface DeepDeps {
  store: BenchStore; notebook: Notebook; web: WebDeps; research(): ResearchPolicy; policy(): WebPolicy;
  /** The model that the configuration names now. Throws when there is none. */
  model(): PlanDeps["model"];
  localityOf(model: string): "local" | "private" | "remote"; /** In tokens. */ contextOf(model: string): number;
  /** The pages of a brief that can be read now. */
  pages(ids: string[]): Promise<FactoryPage[]>;
  now(): number;
}
export const planDeps = (d: DeepDeps): PlanDeps => { const research = d.research(), key = research.search?.credentialEnv; return { records: d.store.deep, model: d.model(), web: d.policy(), research, hasKey: !key || Boolean((d.web.env ?? process.env)[key]?.trim()) }; };

/** The research stops, for this reason, and says so to its author. */
export class DeepStop extends Error { override name = "DeepStop"; readonly why: WhyStopped; constructor(why: WhyStopped, says: string) { super(says); this.why = why; } }
export interface Stage {
  name: string; brief: string; longest?: number;
  /** Keeps what the answer says. Words: what is wrong with it, and it is asked once more. `last`: it was asked twice, so take what can be taken. */
  take(answer: Record<string, unknown>, last: boolean): string | void;
  /** Two answers could not be used. Without this the research stops. */
  giveUp?(): void;
}
export interface StepContext {
  d: DeepDeps; records: DeepRecords; id: string; research: Deep; brief: Brief; /** `section/3`. */ step: string; /** 3. */ n: number; session: Session; signal: AbortSignal; elsewhere: boolean; plan(): DeepPlan;
}
export interface DeepStep {
  /** A person waits for it. */ waitedFor?: true;
  /** What to ask next. Null: the step is done. */
  stage(c: StepContext): Stage | null | Promise<Stage | null>;
  /** The next request could cost too much. True: the step ended with what it has, and the research goes on. */
  limit?(c: StepContext): boolean;
}

/** What somebody else wrote, between marks that it cannot contain. */
export const material = (what: string, text: string): string => `<material: ${what.replace(/[<>\n]/g, " ").slice(0, 200)}>\n${visible(text).replace(/<(?=\/?material)/gi, "<\\")}\n</material>`;
export const str = (v: unknown, most = 2_000): string => (typeof v === "string" || typeof v === "number" ? visible(String(v)).replace(/\s+/g, " ").trim().slice(0, most) : "");
export const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)) : []);
export const numbers = (v: unknown): number[] => [...new Set((Array.isArray(v) ? v : []).map((x) => Number(typeof x === "string" ? x.replace(/^\D+/, "") : x)).filter((n) => Number.isInteger(n) && n > 0))];
/** The one block of JSON in an answer. Of one that was cut off nothing is taken: what is whole inside it would pass for the answer. */
export function blockOf(text: string): Record<string, unknown> | null {
  for (let from = text.indexOf("{"); from >= 0; from = text.indexOf("{", from + 1)) {
    try { const v = JSON.parse(text.slice(from, text.lastIndexOf("}") + 1)) as unknown; if (typeof v === "object" && v !== null && !Array.isArray(v)) return v as Record<string, unknown>; } catch { if (/^\{\s*"/.test(text.slice(from, from + 40))) return null; /* else a bracket in the words before it */ }
    if (from > 4_000) return null;
  }
  return null;
}
const KIND: Record<string, string> = { industrial: "industrial (makers, documentation, reports from practice)", academic: "academic (papers of journals, conferences and universities)" };
/** The brief as every step reads it. */
export function briefText(c: Pick<StepContext, "brief" | "records" | "id">): string {
  const b = c.brief, settled = c.records.questions(c.id).filter((q) => q.answer !== null);
  return material("the brief", [`About: ${b.scope}`, "Questions:", ...b.questions.map((q, i) => `${i + 1}. ${q}`), `For: ${b.audience}`, `Sources: ${b.sources.map((s) => KIND[s]).join("; ")}`, `Length: ${b.length}`, ...(settled.length > 0 ? ["Settled with the person who asked:", ...settled.map((q) => `- ${q.question} ${q.answer}`)] : [])].join("\n"));
}
/** The factory's pages that the person left in, for the few steps that may read them. `open`: what this step says can come into search words, so nothing restricted is read, by no model (FR-029). */
export async function pagesText(c: StepContext, ids: string[], o: { most?: number; open?: true } = {}): Promise<string> {
  const pages = (await c.d.pages(ids)).filter((p) => !p.restricted || !(c.elsewhere || o.open)), most = o.most ?? 12_000;
  if (pages.some((p) => p.restricted)) c.records.set(c.id, { restricted: true });
  return pages.map((p) => material(`${p.title}, version ${p.version}, a page of ${c.brief.factory ?? "the factory"}`, p.text.slice(0, most))).join("\n\n");
}

const SAYS: Record<StopCode, [WhyStopped, string]> = {
  "cap-time": ["cap", "today's time for research is used up"], "cap-spend": ["cap", "today's budget for research is used up"], limit: ["cap", "the next request could cost more than you allowed"],
  "model-unavailable": ["model", "the model does not answer"], timeout: ["model", "the model took too long to answer"], "round-limit": ["model", "the model gave no answer"],
  "egress-blocked": ["policy", "a policy does not allow this to be sent to the model"], internal: ["internal", "something went wrong"],
};
class Moved extends Error { override name = "EgressBlockedError"; }

export function deepHandler(d: DeepDeps, steps: Record<string, DeepStep>): SessionHandler {
  const records = d.store.deep;
  function context(session: Session, signal: AbortSignal): StepContext & { does: DeepStep } {
    const at = records.ofSession(session.id);
    if (!at) throw new Error(`session ${session.id} belongs to no research`);
    const [word, n] = at.step.split("/"), does = steps[word!];
    if (!does) throw new Error(`there is no step "${word}"`);
    const { id } = at.research;
    return { d, records, id, research: at.research, brief: records.brief(id), step: at.step, n: Number(n ?? 0), session, signal, does, elsewhere: d.localityOf(session.model!) !== "local", plan: () => { const p = records.approved(id); if (!p) throw new Error(`${id} has no approved plan`); return readPlan(p); } };
  }
  /** A stop that a step asks for is written down before the session ends with it. */
  async function guarded<T>(c: StepContext, run: () => T | Promise<T>): Promise<T> {
    try { return await run(); } catch (e) {
      if (e instanceof DeepStop && !["stopped", "completed"].includes(records.must(c.id).state)) records.move(c.id, "stopped", { why: e.why, says: e.message });
      throw e;
    }
  }
  const wrongAt = (stage: string): string => `wrong/${stage}`;
  return {
    prepare: async (session, progress, _round, signal = new AbortController().signal) => {
      const c = context(session, signal);
      return guarded(c, async () => {
        const approved = records.approved(c.id);
        if (approved && d.localityOf(session.model!) !== readPlan(approved).locality) throw new Moved(`${session.model} no longer runs where the approved plan says`);
        const stage = await c.does.stage(c);
        if (!stage) { records.endStep(c.id, c.step); return null; }
        records.put(c.id, c.step, `asked/${session.id}/${progress.answers}`, stage.name);
        const wrong = records.note<{ session: string; says: string }>(c.id, c.step, wrongAt(stage.name));
        return {
          role: RESEARCHER, model: session.model!, purse: records.purse(c.id, c.step), longestReply: stage.longest ?? 8_000, thinksLittle: true, /* every step is one bounded job whose answer KILN checks. Left to itself a model thought until its answer was cut off, and that was paid for twice */ ...(c.does.waitedFor ? { waitedFor: true } : {}),
          brief: `Step: ${stage.name.split("/")[0]}\n\n${stage.brief}${wrong?.session === session.id ? `\n\nYour last answer could not be used: ${wrong.says}. Answer again, with the one block of JSON and nothing after it.` : ""}`,
        };
      });
    },
    finish: async (session, answer, progress, signal = new AbortController().signal) => {
      const c = context(session, signal), at = `${session.id}/${progress.answers}`;
      return guarded(c, async () => {
        if (!records.note(c.id, c.step, `taken/${at}`)) {
          const stage = await c.does.stage(c);
          if (stage && stage.name === records.note(c.id, c.step, `asked/${at}`)) {
            const before = records.note<{ session: string; at: string; says: string }>(c.id, c.step, wrongAt(stage.name)), last = before?.session === session.id && before.at !== at, block = blockOf(answer);
            records.together(() => {
              const wrong = block ? stage.take(block, last) : "it is not one whole block of JSON in the form that the message shows. If it was cut off, say less";
              if (typeof wrong === "string") {
                if (!last) records.put(c.id, c.step, wrongAt(stage.name), { session: session.id, at, says: wrong });
                else if (stage.giveUp) stage.giveUp();
                else throw new DeepStop("model", `the model's answer could not be used twice: ${wrong}`);
              }
              records.put(c.id, c.step, `taken/${at}`, true);
            });
          }
        }
        if (await c.does.stage(c)) return "again" as const;
        records.endStep(c.id, c.step);
      });
    },
    stopped(session, code) {
      const at = records.ofSession(session.id);
      if (!at || code === "cancelled" || ["stopped", "completed", "brief"].includes(at.research.state)) return; // whoever cancelled it has said why
      const c = context(session, new AbortController().signal);
      if (code === "limit" && c.does.limit?.(c)) return;
      const [why, says] = SAYS[code];
      records.move(at.research.id, "stopped", { why, says });
    },
  };
}
