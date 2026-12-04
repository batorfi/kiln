// `packages/director/src/questions.ts` (r18 T038, US5, FR-040-043, contracts/director-question.md): the
// fixed, named set of record-answered question templates. Every answer is a pure read against a fresh,
// offline `Reader` (never an owner — the same convention `record-commands.ts`'s own header states) and names
// a traceable source for every claim (FR-041). No model call, ever; no event committed, ever (FR-043) — there
// is no write path anywhere in this file.
import { openReader } from "#durable/library/open.ts";
import { fromReader, readRecord } from "#durable/record/read.ts";
import type { Event } from "#contracts/events/types.ts";

export const QUESTION_TEMPLATES = ["state", "order", "history", "cause"] as const;
export type QuestionTemplate = (typeof QUESTION_TEMPLATES)[number];

export class UnsupportedTemplateError extends Error {
  override name = "UnsupportedTemplateError";
}

export interface Answer {
  answer: string;
  sources: string[];
}
export interface Refusal {
  refused: string;
  detail: string;
}

export function isSupportedTemplate(name: string): name is QuestionTemplate {
  return (QUESTION_TEMPLATES as readonly string[]).includes(name);
}

/**
 * `kiln director ask <template> [args]` (FR-040). A question outside the fixed set, or missing a required
 * argument for its own template, is refused by name — never approximated, never passed to a model (FR-042).
 */
export async function answerQuestion(storeDir: string, template: string, args: Record<string, string>): Promise<Answer | Refusal> {
  if (!isSupportedTemplate(template)) {
    return { refused: "unsupported-template", detail: `"${template}" is not a supported template (${QUESTION_TEMPLATES.join(", ")}); anything else needs a mechanism this row does not build (the LLM explain-step path, r20)` };
  }
  const reader = await openReader(storeDir);
  try {
    const src = fromReader(reader);
    if (template === "state") {
      const tasks = await reader.tasks();
      const byStatus = new Map<string, number>();
      for (const t of tasks) byStatus.set(t.status, (byStatus.get(t.status) ?? 0) + 1);
      const summary = [...byStatus.entries()].map(([status, n]) => `${n} ${status}`).join(", ");
      return { answer: `${tasks.length} task(s) known to the record${summary ? `: ${summary}` : ""}`, sources: tasks.map((t) => `task:${t.id}`) };
    }
    if (template === "order") {
      if (!args.gate) return { refused: "missing-argument", detail: `"order" needs --gate <gate-id>` };
      let found: Event | undefined;
      for await (const e of readRecord(src)) if (e.type === "gate.opened" && e.subject === args.gate) found = e;
      if (!found) return { refused: "not-found", detail: `no "gate.opened" event found for gate "${args.gate}"` };
      if (found.causation.startsWith("evt:")) {
        const causingSeq = Number(found.causation.slice(4));
        let causing: Event | undefined;
        for await (const e of readRecord(src, { from: causingSeq, to: causingSeq })) causing = e;
        return { answer: `gate "${args.gate}" opened because of event #${causingSeq} (${causing?.type ?? "unknown"})`, sources: [found.id, causing?.id ?? `evt:${causingSeq}`] };
      }
      return { answer: `gate "${args.gate}" opened because of command "${found.causation.slice(4)}"`, sources: [found.id] };
    }
    if (template === "history") {
      if (!args.since) return { refused: "missing-argument", detail: `"history" needs --since <seq>` };
      const since = Number(args.since);
      if (!Number.isInteger(since) || since < 0) return { refused: "missing-argument", detail: `--since must be a non-negative integer` };
      const ids: string[] = [];
      const types: string[] = [];
      for await (const e of readRecord(src, { from: since + 1 })) {
        ids.push(e.id);
        types.push(e.type);
      }
      return { answer: `${ids.length} event(s) committed since seq ${since}: ${types.join(", ") || "none"}`, sources: ids };
    }
    // "cause"
    if (!args.event) return { refused: "missing-argument", detail: `"cause" needs --event <seq>` };
    const seq = Number(args.event);
    if (!Number.isInteger(seq) || seq < 1) return { refused: "missing-argument", detail: `--event must be a positive integer (an event's seq)` };
    let event: Event | undefined;
    for await (const e of readRecord(src, { from: seq, to: seq })) event = e;
    if (!event) return { refused: "not-found", detail: `no event at seq ${seq}` };
    if (event.causation.startsWith("evt:")) {
      const causingSeq = Number(event.causation.slice(4));
      let causing: Event | undefined;
      for await (const e of readRecord(src, { from: causingSeq, to: causingSeq })) causing = e;
      return { answer: `event #${seq} (${event.type}) happened because of event #${causingSeq} (${causing?.type ?? "unknown"})`, sources: [event.id, causing?.id ?? `evt:${causingSeq}`] };
    }
    return { answer: `event #${seq} (${event.type}) happened because of command "${event.causation.slice(4)}"`, sources: [event.id] };
  } finally {
    await reader.close();
  }
}
