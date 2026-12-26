// What a person (or the CLI) sees of a walk: read from the STORE, never from memory (constitution IX). `feature state` returns it; `feature next --after` returns it once something changed.
import type { Services } from "../services.ts";
import type { GateDocData, BriefDocData, MoveDocData } from "../gate/documents.ts";
import { spendOf } from "../spend.ts";
import type { JSON, MoveKind, SpendState } from "../types.ts";
import type { MergeDocData } from "./merge.ts";
import type { StopDocData } from "./stop.ts";
import { OVER, walkExists, type WalkDoc, type WalkStatus } from "./doc.ts";
import { collect, fromReader, interimView, readRun } from "../record/read.ts";

export interface OpenGateView {
  gateId: string;
  gateKey: string;
  round: number;
  briefRef: string;
  vocabulary: MoveKind[];
  returnsTo: string[];
  noteRequired: MoveKind[];
  brief: JSON;
}
export interface HistoryEntry {
  type: string;
  at: number;
  actor: string;
  cause: string;
  subject: string;
  data: JSON;
}
export interface WalkView {
  feature: string;
  /** `starting` until the walk's first gate has been opened (the walk document does not exist yet). */
  status: WalkStatus | "starting";
  openGate: OpenGateView | null;
  history: HistoryEntry[];
  /** r63 (FR-050): only of a feature with a limit of its own. With `stopped` a step waits for a person. */
  spend?: SpendState;
  /** r63 (FR-043): it stands still until a person says how it goes on. */
  stop?: StopDocData;
  /** r63 (FR-037): it was approved at Merge and waits to be merged: as a pull request, or without a number on this machine. */
  merge?: { commit: string; number?: number };
}


export async function readWalk(s: Services, feature: string): Promise<WalkView> {
  const wd = await s.store.snapshot<WalkDoc>("kiln.walk", feature);
  const status: WalkView["status"] = walkExists(wd) ? wd.status : "starting";
  let openGate: OpenGateView | null = null;
  if (walkExists(wd) && wd.openGateId) {
    const g = await s.store.snapshot<GateDocData>("kiln.gate", wd.openGateId);
    const b = await s.store.snapshot<BriefDocData>("kiln.brief", wd.openGateId);
    const settled = (await s.store.snapshot<MoveDocData>("kiln.move", wd.openGateId))?.record;
    // a gate whose move is already committed is no longer "open": the row has not yet consumed it (a short window), and the person has nothing to decide there
    // …and a gate whose decision step has not (re-)registered cannot take a move yet (r13: `not-ready`): it is shown once it can — `registerSlot` tells the watcher when that happens
    if (g?.gateId !== undefined && !settled && s.slots.get(wd.openGateId)?.registered) {
      openGate = {
        gateId: g.gateId, gateKey: g.gateKey as string, round: Number(g.gateId.split(":").pop()), briefRef: g.briefRef!, vocabulary: [...(g.vocabulary ?? [])] as MoveKind[],
        returnsTo: [...(g.returnsTo ?? [])], noteRequired: [...(g.noteRequired ?? [])] as MoveKind[], brief: (b?.content ?? null) as JSON,
      };
    }
  }
  // the run's events through its index (r15), flattened to the shape the walk's views always had
  const history = (await collect(readRun(fromReader(s.store), feature))).map(interimView).map((e) => ({ type: e.type, at: e.at, actor: e.actor, cause: e.cause, subject: e.subject, data: e.data as JSON }));
  const spend = await spendOf(s, feature);
  const stop = await s.store.snapshot<StopDocData>("kiln.stop", feature);
  const m = await s.store.snapshot<MergeDocData>("kiln.merge", feature), merge = m?.standing && !wd?.pending && !m.merged ? { commit: m.commit!, ...(m.number !== undefined ? { number: m.number } : {}) } : null;
  return { feature, status, openGate, history, ...(spend ? { spend } : {}), ...(stop?.standing && !stop.way ? { stop } : {}), ...(merge ? { merge } : {}) };
}

/** True when `v` is something the caller waiting `after` a gate should be told: a different open gate, or the end of the walk. */
export const changed = (v: WalkView, after: string | undefined): boolean => (v.openGate ? v.openGate.gateId !== after : v.stop ? `stop:${v.stop.n}` !== after : v.merge ? `merge:${v.merge.commit}` !== after : (OVER as readonly string[]).includes(v.status));

/**
 * `feature next`: re-reads the store until something changed. The waiter is armed BEFORE each read (no change is lost) and holds no timer (constitution IX). `signal` ends the wait when the caller
 * went away (its connection closed): the waiter is released at once and the call rejects, so an abandoned `next` never lingers re-reading the store at every change.
 */
export async function nextWalk(s: Services, feature: string, after?: string, signal?: AbortSignal): Promise<WalkView> {
  for (;;) {
    if (signal?.aborted) throw new Error("the caller went away");
    const armed = s.watch.arm(feature);
    let v: WalkView;
    try {
      v = await readWalk(s, feature);
    } catch (e) {
      armed.disarm();
      throw e;
    }
    if (changed(v, after)) {
      armed.disarm();
      return v;
    }
    let onAbort: (() => void) | undefined;
    try {
      await Promise.race([
        armed.promise,
        new Promise<never>((_, reject) => {
          onAbort = () => reject(new Error("the caller went away"));
          signal?.addEventListener("abort", onAbort, { once: true });
        }),
      ]);
    } finally {
      armed.disarm();
      if (onAbort) signal?.removeEventListener("abort", onAbort);
    }
  }
}
