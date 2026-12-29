// r63 T030 (FR-033, FR-034, research R9): the commands that a person allowed for this factory, and their run at the safe point: before a model has written any code, on what was approved so far.
// Exactly the text that a person allowed is run, and nothing else. The one command that fetches packages may use the network. Its yes holds for the list of packages as it was then: another list needs another yes.
// The run is a task of its own. The gate stays open while it goes on, and a run that a crash ended is made again.
import { isActor } from "#contracts/events/grammar.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { plain } from "../canonical.ts";
import { runCommand } from "../commands.ts";
import type { GateDocData, MoveDocData } from "../gate/documents.ts";
import { heldBack, tryAutoApprove } from "../gate/delegation.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind, type Tx } from "../store.ts";
import { refused, type CommandOutcome, type CommandRun, type CommandSet, type CommandsNow, type FeatureCopy, type GateId, type JSON, type Key } from "../types.ts";
import { courseFor, KILN_ITSELF, runTold } from "../tasks/course.ts";
import { walkDoc } from "./doc.ts";
import type { FeatureWorkDocData } from "./walk.ts";

export const MOST_COMMANDS = 10, SAFE_POINT = "5-checkpoint";
/** `kiln.safe-point`, by gate. */
export interface SafePointDocData { feature?: string; state?: "running" | "asks" | "failed" | "done"; /** Why it asks or failed, in words. */ why?: string; /** Which list of commands it ran: that of this digest. */ digest?: string; commit?: string; runs?: CommandRun[]; at?: number }

const HIDDEN = /(?!\n)[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u115F\u1160\u3164\uFFA0\u2800]|(?! )\p{Zs}/u;
/** What is wrong with this list, in words. Null: nothing. */
export function commandsFault(x: unknown): string | null {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return "the commands are a list";
  const { commands, packages, local, variables, minutes, ...more } = x as Record<string, unknown>; if (Object.keys(more).length > 0) return `"${Object.keys(more)[0]!.slice(0, 40)}" is no setting of the commands`;
  if (!Array.isArray(commands) || commands.length > MOST_COMMANDS) return `there are at most ${MOST_COMMANDS} commands`;
  const all = [...commands, ...(packages === null || packages === undefined ? [] : [packages])]; for (const c of all) { if (typeof c !== "string" || c.trim() === "" || c.length > 1000) return "a command is a text of at most 1000 characters"; if (/[\r\n]/.test(c)) return "a command is one line"; if (HIDDEN.test(c)) return "a command has characters that cannot be seen"; }
  if (new Set(all).size !== all.length) return "the same command stands there twice";
  if (local !== undefined && local !== "all" && !(Array.isArray(local) && local.length <= 20 && local.every((p) => Number.isSafeInteger(p) && p >= 1 && p <= 65535))) return "a port is a number from 1 to 65535";
  if (variables !== undefined && !(Array.isArray(variables) && variables.length <= 20 && variables.every((v) => typeof v === "string" && /^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(v)))) return "a variable is named by its name alone";
  if (minutes !== undefined && !(Number.isSafeInteger(minutes) && (minutes as number) >= 1 && (minutes as number) <= 120)) return "a command may take from 1 to 120 minutes";
  return null;
}

/** Null: approving may begin the build. Asked by the server too, so that no page has to be trusted. */
export async function safePointFault(s: Services, gateId: GateId): Promise<string | null> {
  const feature = gateId.split(":")[1] ?? "", copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); if (!s.work?.commands || !copy?.place) return null;
  const now = await s.work.commands(copy as FeatureCopy), d = await s.store.snapshot<SafePointDocData>("kiln.safe-point", gateId);
  if (!now.allowed) return "commands: allow the commands first. KILN runs them after each task";
  if (now.allowed.packages !== null && now.packagesChanged) return "commands: the list of packages has changed, so the command that fetches them needs a new yes";
  if (d?.state === "running") return "commands: KILN still tries the commands at the safe point";
  if (d?.state !== "done" || d.digest !== now.allowed.digest) return `commands: the commands were not tried at the safe point${d?.why ? `: ${d.why}` : ""}. Allow them again to try once more`;
  return null;
}

/** In the commit that opens the gate, and in the one that allows the commands. */
export async function beginSafePoint(tx: Tx, s: Services, feature: string, gateId: GateId): Promise<void> {
  Object.assign(await tx.doc<SafePointDocData>("kiln.safe-point", gateId, {}), { feature, state: "running", runs: [], at: s.now() }); await tx.createTask("kiln.safe-point", { feature, gateId } as never, { kind: "factory" });
}

export interface CommandsView { feature: string; now: CommandsNow; /** What came of the last try at the safe point. */ safe: SafePointDocData | null; /** The Implementation gate that waits. */ gateId: GateId | null }
/** What a person reads before they allow anything. Null: KILN builds no such feature. */
export async function commandsView(s: Services, feature: string): Promise<CommandsView | null> {
  const copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); if (!s.work?.commands || !copy?.place) return null;
  const open = (await s.store.snapshot<{ openGateId?: GateId | null }>("kiln.walk", feature))?.openGateId ?? null, gateId = open?.split(":")[2] === SAFE_POINT ? open : null;
  return { feature, now: await s.work.commands(copy as FeatureCopy), safe: gateId ? (await s.store.snapshot<SafePointDocData>("kiln.safe-point", gateId)) ?? null : null, gateId };
}

export async function allowCommands(s: Services, feature: string, key: Key, by: string, set: CommandSet): Promise<CommandOutcome<{ digest: string; tried: boolean }>> {
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person allows commands" });
  const copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); if (!s.work?.allow || !copy?.place) return refused("invalid-move", { detail: "KILN builds no such feature" });
  const fault = commandsFault(set); if (fault) return refused("invalid-move", { detail: fault });
  const known = (await s.store.snapshot<{ requestHash?: string }>("kiln.command", key))?.requestHash !== undefined, open = (await s.store.snapshot<{ openGateId?: GateId | null }>("kiln.walk", feature))?.openGateId ?? null, at = open?.split(":")[2] === SAFE_POINT ? open : null;
  if (!known && at && (await s.store.snapshot<SafePointDocData>("kiln.safe-point", at))?.state === "running") return refused("invalid-move", { detail: "KILN tries the commands just now. Wait until that is done" });
  // the permission stays on this machine, in a file of the workshop. It is written first: after a crash the same request writes the same again
  let digest = ""; try { if (!known) await s.work.allow(copy as FeatureCopy, set, by); digest = (await s.work.commands!(copy as FeatureCopy)).allowed!.digest; } catch (e) { return refused("invalid-move", { detail: (e as Error).message.slice(0, 300) }); }
  const out = await runCommand(s, key, "commands.allow", { feature, set: plain(set), by }, async (tx) => {
    const tried = at !== null && (await walkDoc(tx, feature)).openGateId === at;
    await appendEvent(tx, { type: "commands.allowed", subject: feature, at: s.now(), actor: by, cause: key, data: { feature, commands: set.commands, ...(set.packages ? { packages: set.packages } : {}), ...(set.local !== undefined ? { local: set.local === "all" ? "all" : set.local.join(",") } : {}), ...(set.variables?.length ? { variables: set.variables } : {}) } });
    if (tried) await beginSafePoint(tx, s, feature, at!); return { digest, tried };
  }, by); s.watch.notify(feature); return out;
}

export const ranEvent = (feature: string, r: CommandRun, cause: string, at: number): Parameters<typeof appendEvent>[1] => ({ type: "commands.ran", subject: feature, at, actor: "factory", cause, data: { feature, kind: r.kind, command: r.text, commit: r.commit, ms: Math.round(r.ms), ...(r.exit === null ? {} : { exit: r.exit }), ...(r.ended ? { ended: r.ended } : {}) } });

interface SafePointInput { feature: string; gateId: GateId }
type SafePointCheckpoint = { phase: "run"; n: number };
export function safePointKind(s: Services): TaskKind<SafePointInput, SafePointCheckpoint, { state: string }> {
  return defineKilnTask<SafePointInput, SafePointCheckpoint, { state: string }>({
    name: "kiln.safe-point", version: 1, initial: () => ({ phase: "run", n: 0 }),
    phases: {
      run: async (task, run) => {
        const { feature, gateId } = task.input, n = task.checkpoint.n, copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature);
        if (!s.work?.run || !s.work.commands) { if (!run.signal.aborted) await new Promise<void>((r) => run.signal.addEventListener("abort", () => r(), { once: true })); return; } // the owner has no hand for it: it waits for one that has
        const end = async (state: "asks" | "failed" | "done", o: { why?: string; digest?: string; last?: CommandRun } = {}): Promise<void> => {
          await run.commit(async (tx) => {
            const d = await tx.doc<SafePointDocData>("kiln.safe-point", gateId, {}); if (o.last) { d.runs = [...plain(d.runs ?? []), o.last]; await appendEvent(tx, ranEvent(feature, o.last, `task:${task.id}`, s.now())); }
            Object.assign(d, { state, at: s.now(), ...(o.digest ? { digest: o.digest } : {}), ...(o.last ? { commit: o.last.commit } : {}) }); if (o.why) d.why = o.why; else delete d.why;
            return { status: "terminal", outcome: { status: "completed", result: { state } } };
          });
          s.watch.notify(feature);
        };
        const m = await s.store.snapshot<MoveDocData>("kiln.move", gateId); if (m?.record || m?.withdrawn) return await end("failed", { why: "the gate was decided first" });
        try {
          const now = await s.work.commands(copy as FeatureCopy); if (!now.allowed) return await end("asks", { why: "nobody has allowed commands for this factory yet" });
          if (now.allowed.packages !== null && now.packagesChanged) return await end("asks", { why: "the list of packages has changed since they were allowed" });
          const all: { kind: CommandRun["kind"]; text: string }[] = [...(now.allowed.packages !== null ? [{ kind: "packages" as const, text: now.allowed.packages }] : []), ...now.allowed.commands.map((text) => ({ kind: "check" as const, text }))], digest = now.allowed.digest, had = (await s.store.snapshot<SafePointDocData>("kiln.safe-point", gateId))?.digest;
          if (n > 0 && had !== digest) return await end("failed", { why: "the commands were changed while KILN tried them" });
          if (all.length === 0) return await end("done", { digest });
          const note = courseFor(s, { feature, unit: task.id, label: "kiln:safe-point", role: KILN_ITSELF }), r = await runTold(s, note, copy as FeatureCopy, { ...all[n]!, signal: run.signal }); if (n + 1 === all.length && !run.signal.aborted) note?.({ k: "end", how: "done" }); if (run.signal.aborted) return; await s.hooks.at("feature.command-ran");
          // a fault of a test is no fault of the safe point: a person sees it and decides. Without its packages nothing can be built
          if (r.kind === "packages" && r.exit !== 0) return await end("failed", { why: "the packages could not be fetched", last: r, digest });
          if (n + 1 === all.length) {
            await end("done", { last: r, digest }); const d = await s.store.snapshot<SafePointDocData>("kiln.safe-point", gateId), g = await s.store.snapshot<GateDocData>("kiln.gate", gateId), flow = (await s.store.snapshot<{ pinnedFlow?: FlowDefinition }>("kiln.walk", feature))?.pinnedFlow;
            const red = d!.runs!.filter((x) => x.exit !== 0); if (!flow || !g?.briefRef) return;
            if (red.length === 0) await tryAutoApprove(s, feature, gateId, SAFE_POINT, g.briefRef, undefined, flow); else await heldBack(s, feature, gateId, SAFE_POINT, `${red.map((x) => `“${x.text}”`).join(", ")} ${red.length === 1 ? "fails" : "fail"} at the safe point`, flow); return;
          }
          await run.commit(async (tx) => { const d = await tx.doc<SafePointDocData>("kiln.safe-point", gateId, {}); d.runs = [...plain(d.runs ?? []), r]; d.digest = digest; await appendEvent(tx, ranEvent(feature, r, `task:${task.id}`, s.now())); return { status: "running", checkpoint: { phase: "run", n: n + 1 } }; }); s.watch.notify(feature);
        } catch (e) { if (run.signal.aborted) return; await end("failed", { why: (e as Error).message.slice(0, 300) }); }
      },
    },
    abort: async (_task, run) => { await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } })); },
  });
}
