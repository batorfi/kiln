// r63 T034 (US5, research R7): what KILN itself saw at the commit that a judge reads. Before a judge of the code begins, KILN runs the commands that a person allowed, at exactly this commit, and gives the judge their output.
// It is kept by commit and list of commands: a gate that comes later without a new commit reads the same proof, and a run that a crash ended is made again. What a run leaves behind in the copy is taken away.
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { plain, sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import type { CommandRun, FeatureCopy } from "../types.ts";
import { courseFor, KILN_ITSELF, runTold } from "../tasks/course.ts";
import { ranEvent } from "./commands.ts";
import type { WalkState } from "./state.ts";
import type { FeatureWorkDocData } from "./walk.ts";
import { leftToPerson } from "./criteria.ts";
import type { RequirementStateDocData } from "./requirements.ts";

/** `kiln.proof`, by feature and commit. */
export interface ProofDocData { feature?: string; commit?: string; /** Which list of commands was run. Null: none is allowed. */ digest?: string | null; state?: "running" | "done"; runs?: CommandRun[]; /** Failed before anything of this feature was built, too. */ red?: string[]; /** Files that were changed in the copy and are in no commit. */ loose?: string[]; at?: number }
export const proofKey = (feature: string, commit: string): string => `${feature}:${commit}`;
/** Whether the gate where the walk stands judges code that was built. */
export const judgesCode = (flow: FlowDefinition, w: WalkState): boolean => w.build?.done === true && !w.build.aside && flow.gates.findIndex((g) => g.key === w.cursor) > flow.gates.findIndex((g) => g.restorePoint);

/** The proof for the commit where the copy stands. Null: it has still to be made. */
export async function proofNow(s: Services, feature: string, copy: FeatureCopy): Promise<{ commit: string; proof: ProofDocData | null }> {
  const { head } = await s.work!.since!(copy, null), digest = (await s.work!.commands!(copy)).allowed?.digest ?? null, d = await s.store.snapshot<ProofDocData>("kiln.proof", proofKey(feature, head));
  return { commit: head, proof: d?.state === "done" && d.digest === digest ? d : null };
}

const MOST_ONE = 20_000, MOST_ALL = 60_000;
/** For the judge: each command with how it ended and what it said at the end. */
export function proofTold(p: ProofDocData): { head: string; runs: { says: string; output: string }[]; digest: string } {
  const runs = p.runs ?? [], room = Math.min(MOST_ONE, Math.floor(MOST_ALL / Math.max(1, runs.length)));
  const how = (r: CommandRun): string => (r.exit === 0 ? "passed" : r.ended === "time" ? "was ended, because it took too long" : r.exit === null ? "did not run to its end" : `failed, with exit code ${r.exit}`);
  const all = runs.map((r) => ({ says: `\`${r.text}\` ${how(r)}.${r.exit !== 0 && p.red?.includes(r.text) ? " It failed before anything of this feature was built, too." : ""}${r.cut || r.output.length > room ? " Only the end of its output is here." : ""}`, output: r.output.length > room ? r.output.slice(-room) : r.output }));
  const head = `KILN ran these itself at the commit ${p.commit!.slice(0, 12)}, which is the one you judge. They had no network and no keys.${p.loose?.length ? ` ${p.loose.length} file${p.loose.length === 1 ? " is" : "s are"} changed in the copy and in no commit: ${p.loose.slice(0, 10).join(", ")}. The output can depend on ${p.loose.length === 1 ? "it" : "them"}.` : ""}`;
  return { head: runs.length > 0 ? head : `Nobody has allowed commands that check this project, so there is no output at the commit ${p.commit!.slice(0, 12)}. Nothing was shown to work by running it.`, runs: all, digest: sha256Hex(JSON.stringify([p.commit, all])) };
}

/** r63 T048: for whoever writes after Verification (the documents, the text of the pull request): what was run and proven, so that they need not say that nobody knows. Null: nothing was judged. */
export async function checkedNow(s: Services, feature: string, copy: FeatureCopy): Promise<{ text: string; digest: string } | null> {
  const d = (await s.store.docs<RequirementStateDocData>("kiln.requirement-state")).map((x) => x.value).filter((x) => x.feature === feature && x.commit).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]; if (!d) return null;
  const p = await s.store.snapshot<ProofDocData>("kiln.proof", proofKey(feature, d.commit!)), all = d.list ?? [], n = (x: string): number => all.filter((y) => y.state === x).length, own = (f: string): boolean => !f.startsWith(`${copy.documents}/`);
  const whole = (await s.work!.since!(copy, copy.base)).files.filter(own), later = (await s.work!.since!(copy, d.commit!, true)).files.filter(own), some = (l: string[]): string => `${l.slice(0, 60).join(", ")}${l.length > 60 ? ` and ${l.length - 60} more` : ""}`;
  const runs = p?.state === "done" ? proofTold(p).runs.map((r) => `${r.says}${r.output.trim() ? ` It ended with:\n${r.output.trim().slice(-1500)}` : ""}`) : [];
  const left = new Map((await leftToPerson(s, feature)).map((x) => [x.id, x.look])), one = (t: string): string => t.replace(/\s+/g, " ").slice(0, 400), says = (x: { id: string; state: string; shows: string }): string => { const l = left.get(x.id); return x.state !== "for-person" ? `${x.state === "not-proven" ? "not proven" : x.state}: ${one(x.shows)}` : l ? `${l.met ? "met" : "not met"}, as a person says who looked${l.text ? `: ${one(l.text)}` : "."}` : `only a person can judge it, and nobody has looked: ${one(x.shows)}`; };
  const text = [`At the commit ${d.commit!.slice(0, 12)}, which Verification judged, KILN itself ran, without network and keys:`, ...(runs.length > 0 ? runs : ["Nothing: no command that checks this project is allowed."]), "", `The verifier about each requirement and success criterion: ${n("proven")} proven, ${n("failed")} failed, ${n("not-proven")} not proven${left.size > 0 ? `, ${left.size} left to a person` : ""}.`, ...all.map((x) => `- ${x.id} ${says(x)}`), "", `Files that the feature changed, besides its own documents: ${whole.length > 0 ? some(whole) : "none"}.`, later.length > 0 ? `Changed after that commit, and so not judged: ${some(later)}.` : "None of them was changed after that commit."].join("\n");
  return { text, digest: sha256Hex(text) };
}

export interface ProofInput { feature: string; commit: string; red: string[] }
type ProofCheckpoint = { phase: "run"; n: number };
export function proofKind(s: Services): TaskKind<ProofInput, ProofCheckpoint, { state: string }> {
  return defineKilnTask<ProofInput, ProofCheckpoint, { state: string }>({
    name: "kiln.proof", version: 1, initial: () => ({ phase: "run", n: 0 }),
    phases: {
      run: async (task, run) => {
        const { feature, commit, red } = task.input, n = task.checkpoint.n, key = proofKey(feature, commit), copy = (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy, work = s.work;
        if (!work?.run || !work.commands || !work.since) { if (!run.signal.aborted) await new Promise<void>((r) => run.signal.addEventListener("abort", () => r(), { once: true })); return; } // the owner has no hand for it: it waits for one that has
        try {
          const allowed = (await work.commands(copy)).allowed, digest = allowed?.digest ?? null, texts = allowed?.commands ?? [], had = await s.store.snapshot<ProofDocData>("kiln.proof", key);
          // the list was changed while they ran: begin again with the new one
          if (n > 0 && had?.digest !== digest) { await run.commit(() => ({ status: "running", checkpoint: { phase: "run", n: 0 } })); return; }
          const note = texts.length > 0 ? courseFor(s, { feature, unit: task.id, label: "kiln:proof", role: KILN_ITSELF }) : undefined, before = (await work.loose?.(copy)) ?? [], r = n < texts.length ? await runTold(s, note, copy, { kind: "check", text: texts[n]!, signal: run.signal }) : null; if (run.signal.aborted) return;
          if (r) await s.hooks.at("feature.command-ran"); if (r && r.commit !== commit) throw new Error("the copy was moved to another commit while KILN ran the commands");
          const left = ((await work.loose?.(copy)) ?? []).filter((f) => !before.includes(f)); if (left.length > 0) await work.putBack?.(copy, left); if (run.signal.aborted) return;
          const last = n + 1 >= texts.length;
          await run.commit(async (tx) => {
            const d = await tx.doc<ProofDocData>("kiln.proof", key, {}); Object.assign(d, { feature, commit, digest, red, state: last ? "done" : "running", runs: [...(n === 0 ? [] : plain(d.runs ?? [])), ...(r ? [r] : [])], at: s.now() }); if (n === 0) { if (before.length > 0) d.loose = before.slice(0, 100); else delete d.loose; }
            if (r) await appendEvent(tx, ranEvent(feature, r, `task:${task.id}`, s.now()));
            return last ? { status: "terminal", outcome: { status: "completed", result: { state: "proven" } } } : { status: "running", checkpoint: { phase: "run", n: n + 1 } };
          }); if (last) note?.({ k: "end", how: "done" }); s.watch.notify(feature);
        } catch (e) { if (run.signal.aborted) return; await run.commit(() => ({ status: "terminal", outcome: { status: "failed", message: `the commands could not be run at the commit ${commit.slice(0, 12)}: ${(e as Error).message}`.slice(0, 500) } })); }
      },
    },
    abort: async (_task, run) => { await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } })); },
  });
}
