// `packages/cli/src/amendment-guard.ts` (r29, research.md R6, spec FR-008): when may the charter, the design
// system or the constitution be AMENDED (re-approved at a higher version)? The constitution's own "Experience
// Charter" section puts amendments at the Roadmap gate (a design-system ADDITION may instead be made at that
// feature's own Experience design gate). Not a new gate (Principle III) — a guard over gates that already
// exist, read from the record: an amendment is allowed only while a `gate0` is open, or (a design-system
// addition only) while the named feature's `2a-experience` gate is open. A first approval is never an
// amendment and is never guarded here.
import { showRecord } from "#durable/record/tools.ts";

export type AmendKind = "constitution" | "charter" | "design-system";
export type AmendCheck = { ok: true } | { ok: false; detail: string };

/** Subjects of every `gate.opened` of `gateKey` with no `gate.settled`/`gate.withdrawn` after it, from `events` alone. */
export function openGateSubjects(events: { type: string; subject: string; data: unknown }[], gateKey: string): string[] {
  const open = new Set<string>();
  for (const e of events) {
    if (e.type === "gate.opened" && (e.data as { gateKey?: string }).gateKey === gateKey) open.add(e.subject);
    else if (e.type === "gate.settled" || e.type === "gate.withdrawn") open.delete(e.subject);
  }
  return [...open];
}

export async function amendmentAllowed(store: string, kind: AmendKind, opts: { addition?: boolean; feature?: string } = {}): Promise<AmendCheck> {
  const events = await showRecord(store);
  if (openGateSubjects(events, "gate0").length > 0) return { ok: true };
  if (kind === "design-system" && opts.addition && opts.feature) {
    if (openGateSubjects(events, "2a-experience").some((s) => s.startsWith(`gate:${opts.feature}:`))) return { ok: true };
  }
  const where = kind === "design-system" ? "the Roadmap gate (or, for an addition, that feature's Experience design gate)" : "the Roadmap gate";
  return { ok: false, detail: `a ${kind} amendment is made at ${where}, and none is open — open the Roadmap gate first` };
}
