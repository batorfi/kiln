// r63 T033 (FR-032, FR-043): a feature that cannot go on by itself stands still and says why. Nothing is lost, it costs nothing, and a person chooses how it goes on. Until then the task behind it waits, also over a restart.
import { isActor } from "#contracts/events/grammar.ts";
import { Refuse, runCommand } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type CommandOutcome, type CommandRun, type JSON, type Key } from "../types.ts";
import { OVER, type WalkDoc } from "./doc.ts";
import { toldToEnd } from "./watch.ts";

/** `tests`: they failed after two repairs. `nothing`: the worker changed nothing. `packages`: the command for them needs a new yes, or failed. `document`: it still has faults. `step`: the step itself could not be made or ended. */
export type StopKind = "tests" | "nothing" | "packages" | "document" | "step" | /** r63 T039: something in it must not leave this machine; the push was not possible; the pull request was not opened. */ "private" | "push" | "request";
/** `again` with the person's words, or without; `model`: with another one; `self`: the person has repaired it in the copy, and KILN looks at it. Sending the feature back is a move of its own. */
export type Way = { kind: "again"; hint?: string } | { kind: "model"; model: string; hint?: string } | { kind: "self" } | /** The feature ends here. Its branch stays. */ { kind: "end" };
export interface StopDocData { feature?: string; /** Counted, so that an answer to an earlier stop never counts for this one. */ n?: number; standing?: boolean; gate?: string; kind?: StopKind; /** The task or the step, as a person reads it. */ what?: string; why?: string; run?: CommandRun; ways?: Way["kind"][]; /** Whose step it is. */ role?: string; at?: number; way?: (Way & { by: string; at: number }) | null }

export async function stopHere(tx: Tx, s: Services, feature: string, cause: string, x: { gate: string; kind: StopKind; what: string; why: string; run?: CommandRun; ways: Way["kind"][]; role: string; tries?: number }): Promise<void> {
  const d = await tx.doc<StopDocData>("kiln.stop", feature, {}), { run, tries, ...rest } = x; Object.assign(d, { feature, n: (d.n ?? 0) + 1, standing: true, ...rest, why: x.why.slice(0, 1000), at: s.now(), way: null }); if (run) d.run = run; else delete d.run;
  await appendEvent(tx, { type: "task.stopped", subject: feature, at: s.now(), actor: "factory", cause, data: { feature, gate: x.gate, kind: x.kind, what: x.what.slice(0, 200), ...(tries !== undefined ? { tries } : {}) } });
}
/** Waits, without a clock, until a person said how it goes on, or sent the feature elsewhere. `ready`: what else ends the stop. Null: the owner closes. */
export async function wayOn(s: Services, feature: string, signal: AbortSignal, ready?: () => Promise<boolean>): Promise<Way | "moved" | "ready" | null> {
  while (!signal.aborted) {
    const armed = s.watch.arm(feature); let gone = (): void => {};
    try {
      if ((await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.pending) return "moved";
      const d = await s.store.snapshot<StopDocData>("kiln.stop", feature); if (d?.standing && d.way) { const { by: _b, at: _a, ...way } = d.way; return way as Way; } if (await ready?.()) return "ready";
      await Promise.race([armed.promise.catch(() => {}), new Promise<void>((r) => { gone = () => r(); signal.addEventListener("abort", gone, { once: true }); })]); if (s.watch.over) { await toldToEnd(signal); return null; }
    } finally { armed.disarm(); signal.removeEventListener("abort", gone); }
  } return null;
}
/** The stop that stands, with the models that could be tried instead. Null: nothing stands still. */
export type StopView = StopDocData & { models: { id: string; tier: string; where: string }[] };
export async function stopOf(s: Services, feature: string): Promise<StopView | null> {
  const d = await s.store.snapshot<StopDocData>("kiln.stop", feature), w = await s.store.snapshot<WalkDoc>("kiln.walk", feature); if (!d?.standing || d.way || w?.pending || (OVER as readonly string[]).includes(w?.status ?? "")) return null;
  return { ...d, models: d.ways?.includes("model") ? ((await s.work?.modelsFor?.(d.role ?? "").catch(() => [])) ?? []) : [] };
}
export async function stopEnded(tx: Tx, feature: string): Promise<void> { const d = await tx.doc<StopDocData>("kiln.stop", feature, {}); d.standing = false; }

export async function goOn(s: Services, feature: string, key: Key, by: string, n: number, way: Way): Promise<CommandOutcome<{ kind: string }>> {
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person says how it goes on" });
  if (typeof way !== "object" || way === null || !["again", "model", "self", "end"].includes(way.kind) || !Number.isSafeInteger(n)) return refused("invalid-move", { detail: "say how it goes on" });
  const hint = way.kind === "self" || way.kind === "end" ? undefined : way.hint; if (hint !== undefined && (typeof hint !== "string" || hint.length > 10_000)) return refused("invalid-move", { detail: "a hint has at most 10000 letters" });
  if (way.kind === "model") { const can = await s.work?.modelsFor?.((await s.store.snapshot<StopDocData>("kiln.stop", feature))?.role ?? "") ?? []; if (!can.some((m) => m.id === way.model)) return refused("invalid-move", { detail: "this model cannot be used here" }); }
  const clean: Way = way.kind === "self" || way.kind === "end" ? { kind: way.kind } : way.kind === "model" ? { kind: "model", model: way.model, ...(hint?.trim() ? { hint: hint.trim() } : {}) } : { kind: "again", ...(hint?.trim() ? { hint: hint.trim() } : {}) };
  const out = await runCommand(s, key, "feature.go-on", { feature, n, way: clean as unknown as JSON, by }, async (tx) => {
    const w = await tx.doc<WalkDoc>("kiln.walk", feature, {}), d = await tx.doc<StopDocData>("kiln.stop", feature, {});
    if (!d.standing || (OVER as readonly string[]).includes(w.status ?? "")) throw new Refuse(refused("stale", { detail: "this feature does not stand still" })); if (d.n !== n || d.way) throw new Refuse(refused("stale", { detail: "it was already said how this goes on" }));
    if (w.pending) throw new Refuse(refused("stale", { detail: "this feature was sent back" })); if (!d.ways?.includes(clean.kind)) throw new Refuse(refused("invalid-move", { detail: "this does not help here" }));
    d.way = { ...clean, by, at: s.now() }; await appendEvent(tx, { type: "task.resumed", subject: feature, at: s.now(), actor: by, cause: key, data: { feature, gate: d.gate!, how: clean.kind, ...(clean.kind === "model" ? { model: clean.model } : {}), ...("hint" in clean && clean.hint ? { hint: true } : {}) } }); return { kind: clean.kind };
  }, by); s.watch.notify(feature); return out;
}
