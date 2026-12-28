// r34 T024 (FR-010, FR-011, FR-070, data-model.md §7): what the bench tells others — that something was done, by whom and at what cost. Never what it was about.
// Two records: the workshop's (`events.jsonl`), for acts at the bench itself, and the factory's, for what a factory did for it.
import { appendEvent as appendWorkshopEvent } from "#durable/record/simple-log.ts";
import { appendEvent } from "#durable/record/append.ts";
import type { CommandApi, PromotionInfo } from "#durable/types.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import type { TurnUsage } from "#durable/types.ts";
import type { SessionEvent } from "./session-task.ts";
import type { Answer } from "./spike/records.ts";
import type { BenchStore, Note, Promotion, Session } from "./store.ts";

/** The type is named here so the record check can see that each is really committed. */
type FactoryEvent =
  | { type: "bench.research-confirmed"; data: { sessionId: string; role: string; model: string; locality: string; web: boolean } }
  | { type: "bench.research-completed"; data: { sessionId: string; minutes: number; usd: number; sources: number; searches?: number } }
  | { type: "bench.research-stopped"; data: { sessionId: string; stopCode: string } };

/** What the factory's record says about one session. Only research is an event of its own; every session's cost is recorded (`modelUsed`). */
export function sessionEvents(store: BenchStore, session: Session, what: SessionEvent): FactoryEvent[] {
  if (session.kind !== "research") return [];
  const sessionId = session.id;
  if (what.at === "started") {
    const plan = store.plan(session.planId!)!;
    return [{ type: "bench.research-confirmed", data: { sessionId, role: plan.role, model: plan.model, locality: plan.locality, web: plan.web.allowed } }];
  }
  if (what.at === "stopped") return [{ type: "bench.research-stopped", data: { sessionId, stopCode: what.code } }];
  const { ms, usd } = store.spentBy(sessionId);
  const searches = store.searched(sessionId).length;
  return [{ type: "bench.research-completed", data: { sessionId, minutes: Math.round(ms / 600) / 100, usd, sources: store.sources(sessionId).length, ...(searches > 0 ? { searches } : {}) } }];
}
export function researchRequested(workshopLog: string, session: Session, by: string, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: "bench.research-requested", subject: `bench:${session.id}`, actor: actorFor(by), data: { sessionId: session.id, factory: session.factoryId } }, now);
}
/** Before each request to the web: which host, and what allowed it. Never the address: it can say what someone is looking for. */
export function webContacted(workshopLog: string, by: { sessionId: string } | { noteId: string }, host: string, policy: string, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: "bench.web-read", subject: "sessionId" in by ? `bench:${by.sessionId}` : `note:${by.noteId}`, actor: "system", data: { ...by, host, policy } }, now);
}
/** FR-011, FR-041: every model reply at the bench, in the record the factory's budgets are already counted from. */
export function modelUsed(workshopLog: string, session: Session, role: string, u: TurnUsage, now?: () => number): void {
  appendWorkshopEvent(workshopLog, {
    type: "model.request-settled", subject: `factory:${session.factoryId}`, actor: "system",
    data: { role, requestedModel: u.requestedModel, servedModel: u.servedModel, provider: u.provider, locality: u.locality, factory: session.factoryId, row: "bench", tokens: u.tokens, costUsd: u.costUsd, mismatch: u.requestedModel !== u.servedModel },
  }, now);
}

/** r67: what became of a deep research, in the workshop's record. Numbers and names, never the brief, a search word or a text. The type is named here so the record check can see that each is really written. */
export type ResearchEvent =
  | { type: "research.started"; data: { length: string } }
  | { type: "research.plan-approved"; data: { sections: number; searches: number; sources: number; mostUsd: number; model: string; locality: string } }
  | { type: "research.stopped"; data: { why: string } }
  | { type: "research.went-on"; data: { mostUsd: number } }
  | { type: "research.revised"; data: { version: number; parts: number } }
  | { type: "research.completed"; data: { page: string; industrial: number; academic: number; findings: number; dropped: number; searches: number; minutes: number; usd: number } }
  | { type: "research.dropped"; data: object };
/** `by`: "system" where nobody asked for it. */
export function researchEvent(workshopLog: string, research: { id: string; factoryId: string }, by: string, e: ResearchEvent, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: e.type, subject: `research:${research.id}`, actor: by === "system" ? by : actorFor(by), data: { researchId: research.id, factory: research.factoryId, ...e.data } }, now);
}

export function noteCaptured(workshopLog: string, note: Note, by: string, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: "bench.note-captured", subject: `note:${note.id}`, actor: actorFor(by), data: { noteId: note.id, source: note.source } }, now);
}

/** r35: acts at a person's own spike, in the workshop's record. */
export function spikeEvent(workshopLog: string, spikeId: string, by: string, e: { type: "bench.spike-started"; factory: string; minutes: number } | { type: "bench.spike-extended"; minutes: number } | { type: "bench.spike-concluded"; found: Answer; minutes: number } | { type: "bench.spike-handed-on"; minutes: number } | { type: "bench.spike-abandoned"; minutes: number } | { type: "bench.command-decided"; commandId: string; decision: "allowed" | "refused" }, now?: () => number): void {
  const { type, ...data } = e;
  appendWorkshopEvent(workshopLog, { type, subject: `bench:${spikeId}`, actor: actorFor(by), data: { spikeId, ...data } }, now);
}

/** r35 (FR-080): told to the team. */
export function toldTeam(workshopLog: string, kind: "claim" | "note" | "research" | "report" | "candidate", id: string, by: string, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: "bench.shared", subject: `bench:${id}`, actor: actorFor(by), data: { kind, id } }, now);
}

/** A promotion into the factory's or workshop's knowledge, in the factory that wrote it. Once, however often it is asked for. */
export async function notePromoted(commands: CommandApi, promotion: PromotionInfo, tier: "factory" | "workshop", pages: string[], by: string): Promise<void> {
  const key = `bench-note-promoted:${promotion.id}`;
  const data = { promotionId: promotion.id, tier, pages, origins: promotion.origins };
  const out = await commands.run(key, "bench.note-promoted", data, async (tx) => {
    await appendEvent(tx, { type: "bench.note-promoted", subject: `promotion:${promotion.id}`, at: Date.now(), actor: actorFor(by), cause: key, data });
    return null;
  });
  if (out.status === "refused") throw new Error(`the promotion could not be recorded: ${out.detail ?? out.reason}`);
}
/** A promotion to the team's knowledge: no factory is part of it. */
export function notePromotedToTeam(workshopLog: string, promotion: Promotion, pages: string[], by: string, now?: () => number): void {
  appendWorkshopEvent(workshopLog, { type: "bench.note-promoted", subject: `promotion:${promotion.id}`, actor: actorFor(by), data: { promotionId: promotion.id, tier: "team", pages, origins: promotion.origins } }, now);
}
