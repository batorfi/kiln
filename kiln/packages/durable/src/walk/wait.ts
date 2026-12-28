// r66 (FR-005, FR-006, FR-008, research R4): a person lets a feature wait for another one. It decides nothing: the gate and its decision stay as they are, only "Needs you" leaves the gate out until the other feature is merged, dropped or stopped, is sent
// back, or a person ends the waiting. While something waits, the owner looks at the board now and then; without a wait it does not look.
import { isActor } from "#contracts/events/grammar.ts";
import { over, samePlace, type OnBoard } from "#contracts/meetings.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { roleFor, rosterEntries } from "#record/config/roster.ts";
import { plain } from "../canonical.ts";
import { Refuse, runCommand } from "../commands.ts";
import { featureOfGateId } from "../gate/flow.ts";
import type { MoveDocData } from "../gate/documents.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type CommandOutcome, type FeatureCopy, type FeatureWorkDocData, type GateId, type JSON, type Key, type Refusal, type WaitDocData } from "../types.ts";
import type { WalkDoc } from "./doc.ts";

export const WAITS_AT: readonly string[] = ["4-plan", "9-pr"];
/** `quiet`: a file or a folder of the project that needs no warning, or needs one again. */
export type MeetAct = { do: "wait"; for: { store: string; feature: string } } | { do: "end-wait" } | { do: "again"; other?: { store: string; feature: string } } | { do: "quiet"; path: string; on: boolean };
type Ended = NonNullable<WaitDocData["ended"]>["what"];

export const standsWaiting = (d: WaitDocData | undefined): boolean => Boolean(d?.for && !d.ended);
/** What ended the waiting, from where the other feature is now. Null: nothing did. */
export function endOf(d: WaitDocData, now: OnBoard | undefined): Ended | null {
  if (!now) return "dropped"; // its factory was taken off the list, or it ended long ago
  if (now.state === "merged") return "merged"; if (now.state === "dropped") return "dropped"; if (now.state === "failed") return "stopped";
  if (now.state === "stands-still" && now.since !== d.standing) return "stopped"; // it stood still already when the person let it wait
  return now.place < (d.place ?? 0) ? "sent-back" : null;
}
/** In the commit of whatever ends it. */
export async function waitOver(tx: Tx, gateId: GateId, what: Ended, by: string | null, at: number, cause: string, more: Pick<WaitDocData, "main" | "changed"> = {}): Promise<boolean> {
  const d = await tx.doc<WaitDocData>("kiln.wait", gateId, {}); if (!standsWaiting(d)) return false;
  Object.assign(d, { ended: { what, by, at }, ...plain(more) }); await appendEvent(tx, { type: "gate.wait-ended", subject: gateId, at, actor: by ?? "factory", cause, data: { gate: gateId, feature: featureOfGateId(gateId) ?? "", what, by } }); return true;
}
const mayDecide = (s: Services, by: string): Refusal | null => {
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person says this" });
  const w = readWorkshopConfig(s.configDir); return w && !roleFor(rosterEntries(w), by, "Decider") ? refused("not-authorized", { detail: `"${by}" does not hold the Decider role on this workshop's own roster` }) : null;
};
const inProject = (p: unknown): p is string => typeof p === "string" && p.length > 0 && p.length <= 300 && !/[\p{Cc}\\]/u.test(p) && !/^[/~]/.test(p) && !/^\*+(?:\/|$)/.test(p) && !p.split("/").some((x) => x === ".." || x === "." || x === ".git");

export async function meetAct(s: Services, gateId: GateId | null, key: Key, by: string, act: MeetAct): Promise<CommandOutcome<{ done: string }>> {
  const no = mayDecide(s, by); if (no) return no; const others = s.work?.others; if (!others) return refused("invalid-move", { detail: "this factory knows of no other features" });
  if (act?.do === "quiet") {
    const path = typeof act.path === "string" ? act.path.trim().replace(/^\.\//, "").replace(/\/+$/, "") : act.path; if (!inProject(path) || typeof act.on !== "boolean") return refused("invalid-move", { detail: "say which file or folder of this project, from its top" });
    const out = await runCommand(s, key, "warning.set", { path, on: act.on, by }, async (tx) => { await appendEvent(tx, { type: "warning.set", subject: "factory", at: s.now(), actor: by, cause: key, data: { path, on: act.on, by } }); return { done: "quiet" }; }, by);
    await s.hooks.at("warning.recorded"); if (out.status !== "refused") await others.quiet(path, act.on, by); return out;
  }
  const feature = gateId === null ? undefined : featureOfGateId(gateId); if (!gateId || !feature) return refused("unknown-gate"); const gate = gateId.split(":")[2]!;
  if (act?.do === "end-wait") { const out = await runCommand(s, key, "gate.wait-end", { gateId, by }, async (tx) => { if (!(await waitOver(tx, gateId, "person", by, s.now(), key))) throw new Refuse(refused("stale", { detail: "this gate waits for no other feature" })); return { done: "ended" }; }, by); await s.hooks.at("gate.wait-recorded"); if (out.status === "applied") await others.unwait(feature); s.watch.notify(feature); return out; }
  if (act?.do === "again") return s.pairs ? s.pairs.again(gateId, feature, key, by, act.other) : refused("invalid-move", { detail: "KILN cannot try features together here" });
  if (act?.do !== "wait" || typeof act.for?.store !== "string" || typeof act.for?.feature !== "string") return refused("invalid-move", { detail: "say which feature it waits for" });
  if (!WAITS_AT.includes(gate)) return refused("invalid-move", { detail: "a feature can wait for another one at Work plan and at Merge" });
  const request = { gateId, for: { store: act.for.store, feature: act.for.feature }, by }, repeat = (await s.store.snapshot<{ requestHash?: string }>("kiln.command", key))?.requestHash !== undefined;
  return s.waits!.alone(feature, async () => {
    let to: OnBoard | undefined;
    if (!repeat) {
      if ((await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.openGateId !== gateId || (await s.store.snapshot<MoveDocData>("kiln.move", gateId))?.record) return refused("stale", { detail: "this gate is decided" });
      const was = await s.store.snapshot<WaitDocData>("kiln.wait", gateId); if (standsWaiting(was)) return refused("invalid-move", { detail: `this gate waits already for ${was!.title ? `“${was!.title}”` : "another feature"}` });
      await s.tellBoard?.(feature); const said = await others.wait(feature, act.for); await s.hooks.at("gate.wait-told"); to = (await others.see()).all.find((o) => o.store === act.for.store && o.feature === act.for.feature);
      if (said === "over") return refused("stale", { detail: "that feature is no longer under way" }); if (said === "unknown" || !to) return refused("invalid-move", { detail: "that feature is not under way in this project" });
      if (typeof said === "object") { const name = (o: OnBoard | undefined): string => (o?.title ? `“${o.title}”` : "another feature"); return refused("invalid-move", { detail: said.circle.length === 1 ? "a feature cannot wait for itself" : `${name(to)} cannot be waited for: ${said.circle.slice(0, -1).map((o, i) => `${name(o)} waits for ${i === said.circle.length - 2 ? "this feature" : name(said.circle[i + 1])}`).join(", and ")}. If both waited, neither would go on` }); }
    }
    const out = await runCommand(s, key, "gate.wait", request as unknown as JSON, async (tx) => {
      const m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null }); if (m.record || m.withdrawn || !to) throw new Refuse(refused("stale", { detail: "this gate is decided" }));
      const d = await tx.doc<WaitDocData>("kiln.wait", gateId, {}); for (const k of Object.keys(d)) delete (d as Record<string, unknown>)[k];
      Object.assign(d, plain({ for: { store: to.store, feature: to.feature, factory: to.factory }, title: to.title, by, at: s.now(), standing: to.state === "stands-still" ? to.since : null, place: to.place }));
      await appendEvent(tx, { type: "gate.waits", subject: gateId, at: s.now(), actor: by, cause: key, data: { gate: gateId, feature, other: to.title === null ? null : to.feature, factory: to.factory, by } }); return { done: "waits" };
    }, by);
    if (out.status === "refused" && !repeat) await others.unwait(feature); if (out.status !== "refused") s.waits!.look(); s.watch.notify(feature); return out;
  });
}

/** Ends the waits whose other feature is no longer in the way. */
export class Waits {
  private readonly held = new Map<string, Promise<unknown>>(); private busy: Promise<void> | null = null; private poke: AbortController | null = null; private ended = false; private again = false; private readonly s: Services;
  constructor(s: Services) { this.s = s; }
  /** One after another for one feature, so that what the board says and what the record says are changed together. */
  async alone<T>(feature: string, run: () => Promise<T>): Promise<T> { const before = this.held.get(feature), mine = (async () => { await before?.catch(() => {}); return run(); })(); this.held.set(feature, mine); try { return await mine; } finally { if (this.held.get(feature) === mine) this.held.delete(feature); } }
  /** A new wait, or a change in this factory: look now. */
  look(): void { if (this.ended || !this.s.work?.others) return; this.again = true; this.poke?.abort(); this.busy ??= this.run().catch(() => {}).finally(() => { this.busy = null; }); }
  private async run(): Promise<void> {
    while (!this.ended) {
      this.again = false; const poke = (this.poke = new AbortController()), open = (await this.s.store.docs<WaitDocData>("kiln.wait")).filter((d) => standsWaiting(d.value)); if (open.length === 0) { if (this.again) continue; return; }
      const changed = this.s.work!.others!.changed(poke.signal); // begun before the board is read, so that no change falls in between
      const see = await this.s.work!.others!.see().catch(() => null); if (see) for (const { key, value } of open) { const what = endOf(value, see.all.find((o) => o.store === value.for!.store && o.feature === value.for!.feature)); if (what) await this.over(key, value, what, see.all).catch(() => {}); }
      if (this.again || this.ended) { poke.abort(); await changed; continue; } await changed;
    }
  }
  private async over(gateId: GateId, d: WaitDocData, what: Ended, all: OnBoard[]): Promise<void> {
    const s = this.s, feature = featureOfGateId(gateId)!; let more: Pick<WaitDocData, "main" | "changed"> = {};
    // at Work plan nothing of the code is there, so the newest main can come in at once; at Merge the gate itself looks whether main has moved
    if (what === "merged" && gateId.split(":")[2] === "4-plan") {
      const theirs = all.find((o) => o.store === d.for!.store && o.feature === d.for!.feature)?.changed ?? [], mine = (all.find((o) => o.feature === feature && o.planned.length > 0 && !over(o.state))?.planned ?? []).filter((p) => theirs.some((t) => samePlace(p.path, t))), copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature);
      if (s.work?.host && copy?.place) try { const m = await s.work.host.bring(copy as FeatureCopy, { feature, ask: true }); more = { main: { commit: m.commit, ahead: m.ahead, brought: m.brought, conflicts: m.conflicts } }; } catch (e) { more = { main: { problem: (e as Error).message.slice(0, 300) } }; }
      more.changed = mine.map((p) => ({ path: p.path, task: p.task?.n ?? null })).slice(0, 50);
    }
    await s.store.commit((tx) => waitOver(tx, gateId, what, null, s.now(), "board", more)); await s.hooks.at("gate.wait-recorded"); await s.work!.others!.unwait(feature); s.watch.notify(feature);
  }
  async end(): Promise<void> { this.ended = true; this.poke?.abort(); await this.busy; }
}
