// r56: a small knowledge base with one restricted page, a keeper that follows a script, and a factory around both.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Base } from "#knowledge/find.ts";
import type { ModelChoice } from "#bench/promote.ts";
import { knowledgeHandler, outcomeOf, type Outcome, type QuestionDeps } from "#bench/knowledge/question.ts";
import type { KnowledgeQuestion, Session } from "#bench/store.ts";
import type { Hooks } from "#durable/hooks.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { until, withBed, type Bed } from "./factory.ts";

export const SECRET = "ZEPPELIN-CONTRACT-PRICE-4711";
export type Step = { tool: string; args: Record<string, unknown> } | string;
export interface Rig {
  bed: Bed; bases: Base[]; model: ModelChoice; d: QuestionDeps;
  /** Everything a model was sent: the brief of each round and what it had read. */
  sent: string[];
  put(base: string, files: Record<string, string>): void;
  ask(text: string, steps: Step[], scopes?: string[]): Promise<{ s: Session; q: KnowledgeQuestion; o: Outcome | null }>;
}
export const reply = (answer: string, citedPages: unknown = [], missing = ""): string => JSON.stringify({ operation: "query", answer, citedPages, missing });
export const withKeeper = (run: (r: Rig) => Promise<void>, o: { context?: number; hooks?: Hooks } = {}): Promise<void> => withBed(async (bed) => {
  const root = join(bed.home, ".."), bases: Base[] = (["factory", "workshop"] as const).map((scope) => ({ scope, path: join(root, scope === "factory" ? "wiki" : "shop") }));
  const put: Rig["put"] = (base, files) => { for (const [p, text] of Object.entries(files)) { const at = join(bases.find((b) => b.scope === base)!.path, p); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); } };
  put("factory", {
    "pages/retry-policy.md": "# Retry policy\n\nA failed charge is tried again after 30 seconds.\n", "pages/leases.md": "# Leases\n\nA lease lasts 30 seconds.\n",
    "pages/supplier.md": `---\nrestricted: true\n---\n# Supplier retry terms\n\nA retry costs ${SECRET}.\n`,
  });
  put("workshop", { "pages/naming.md": "# Naming\n\nNames are plain words.\n" });
  const model: ModelChoice = { model: "m", locality: "local" }, sent: string[] = [];
  let steps: Step[] = [];
  const d: QuestionDeps = { store: bed.bench, bases: () => bases, model: () => model, contextOf: () => o.context ?? 8192 };
  const { f } = await bed.open({ hooks: o.hooks, deps: { handlers: { knowledge: knowledgeHandler(d) } }, script: async (i: TurnInput): Promise<TurnResult> => {
    const log = i.checkpoint.toolCalls ?? [], n = sent.length;
    sent.push(`${i.brief}\n${JSON.stringify(log)}`);
    const step = steps[Math.min(n, steps.length - 1)];
    if (typeof step === "string") return { kind: "done", result: { label: "", results: [step] } };
    const r = await i.sources!.call(step.tool, step.args, i.signal);
    return { kind: "continue", checkpoint: { ...i.checkpoint, round: log.length, toolCalls: [...log, { id: `c${log.length}`, name: step.tool, arguments: step.args, replaySafe: true, executed: true, result: r.content, isError: r.isError, round: log.length }] } };
  } });
  await run({ bed, bases, model, d, sent, put, ask: async (text, all, scopes = ["factory", "workshop"]) => {
    steps = all; sent.length = 0;
    const { sessionId } = bed.bench.askKnowledge({ factoryId: "alpha", text, scopes, model: model.model, place: model.locality }), started = await f.bench.start(sessionId);
    if ("refused" in started) throw new Error(started.detail);
    await until("it ended", () => ["complete", "stopped", "cancelled"].includes(bed.bench.session(sessionId)!.state));
    const q = bed.bench.knowledgeQuestion(sessionId)!;
    return { s: bed.bench.session(sessionId)!, q, o: outcomeOf(q) };
  } });
});
