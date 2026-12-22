// The `kiln.clean-clone-verify` task (r29, GREEN-5, research.md R9): created in the SAME commit that opens a
// `7-verification` gate whose pinned flow has `verifyFromCleanClone` (`walk/walk.ts`'s `open()` — the SAME "a
// task created alongside the decision that needs it" pattern `kiln.rebase`/`kiln.baseline-refresh` follow).
// Never in `CREATABLE` (`tasks/index.ts`). It runs the injected `CleanCloneApi` (durable cannot import
// workshop), writes the `kiln.clean-clone` document and commits `skeleton.verified-from-clean-clone` on EVERY
// run, pass or fail — a failing check is a recorded fact, not a silence. The gate itself stays a person's call:
// `gate/move.ts` refuses an `approve` while the latest result is not a pass for the current head.
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind, type Tx } from "../store.ts";
import type { CleanCloneDocData, CleanCloneStep } from "../types.ts";

export interface CleanCloneVerifyInput {
  feature: string;
}
type Checkpoint = { phase: "run" };

const NO_PORT: CleanCloneStep[] = [{ name: "build", command: "(none)", ok: false, exitCode: 1, tail: "no clean-clone port wired" }];

type Ran = { commit: string; steps: CleanCloneStep[] };
const resultOf = (ran: Ran): "pass" | "fail" => (ran.steps.length > 0 && ran.steps.every((x) => x.ok) ? "pass" : "fail");

/** Runs the check (no commit): what the task and `kiln skeleton verify` both run. */
export async function runCleanClone(s: Services, feature: string): Promise<Ran> {
  return s.cleanClone ? s.cleanClone.run(feature) : { commit: "none", steps: NO_PORT };
}

/** Records one run inside a transaction the CALLER owns, so the document and the event are ONE commit (and, in the task, the same commit that ends it). */
export async function commitCleanClone(tx: Tx, s: Services, feature: string, ran: Ran): Promise<"pass" | "fail"> {
  const result = resultOf(ran);
  const doc = await tx.doc<CleanCloneDocData>("kiln.clean-clone", feature, {});
  Object.assign(doc, { feature, commit: ran.commit, result, steps: ran.steps, verifiedAt: s.now() });
  await appendEvent(tx, { type: "skeleton.verified-from-clean-clone", subject: feature, at: s.now(), actor: "system", cause: `clean-clone:${feature}`, data: { feature, commit: ran.commit, result } });
  return result;
}

/** `kiln skeleton verify`'s own path: run and record in one go (a diagnostic re-run; never settles a gate). */
export async function recordCleanClone(s: Services, feature: string): Promise<{ commit: string; result: "pass" | "fail"; steps: CleanCloneStep[] }> {
  const ran = await runCleanClone(s, feature);
  const result = await s.store.commit(async (tx) => commitCleanClone(tx, s, feature, ran) as never).then(() => resultOf(ran));
  return { ...ran, result };
}

export function cleanCloneVerifyKind(s: Services): TaskKind<CleanCloneVerifyInput, Checkpoint, { result: string }> {
  return defineKilnTask<CleanCloneVerifyInput, Checkpoint, { result: string }>({
    name: "kiln.clean-clone-verify",
    version: 1,
    initial: () => ({ phase: "run" }),
    phases: {
      run: async (task, run) => {
        try {
          const ran = await runCleanClone(s, task.input.feature);
          await run.commit(async (tx) => {
            const result = await commitCleanClone(tx, s, task.input.feature, ran);
            return { status: "terminal", outcome: { status: "completed", result: { result } } };
          });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          await run.commit(() => ({ status: "terminal", outcome: { status: "failed", message } }));
        }
      },
    },
    abort: async (_task, run) => {
      await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }));
    },
  });
}
