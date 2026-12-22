// A standalone worker process for `understanding.test.ts`'s own crash-resume proof (US3 Acceptance Scenario 3,
// SC-002): opens a `kiln.scan`-capable factory with a FAKE lane/workers (never a real model — the SAME
// `queuedFakeLane`/`fakeWorkers` precedent `understanding.test.ts` itself uses in-process), runs the scan to
// completion, and prints its result as one JSON line. Run as a REAL child process (`node <this file>`, exactly
// like `task.test.ts`'s own `startScan` spawns `main.ts`) so a `SIGKILL` from the parent test releases this
// factory's own owner lock the same way a real crash would — an in-process "abandon the factory" cannot do
// this: `Factory.close()` waits for the in-flight tick to settle, which a deliberately-hung fake `runTurn`
// never does, and nothing short of the whole process dying frees the lock without it.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import type { LaneApi, TaskId, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { scanKind } from "#scan/task.ts";

function queuedFakeLane(): LaneApi {
  let holder: TaskId | undefined;
  const queue: { step: TaskId; resolve: () => void }[] = [];
  function pump() {
    if (holder === undefined && queue.length > 0) {
      const next = queue.shift()!;
      holder = next.step;
      next.resolve();
    }
  }
  return {
    acquire(step) {
      return new Promise((resolve) => {
        queue.push({ step, resolve: () => resolve({ holder: step, since: Date.now() }) });
        pump();
      });
    },
    async release(step) {
      if (holder === step) holder = undefined;
      pump();
    },
    holds(step) {
      return holder === step;
    },
  };
}

function moduleOf(input: TurnInput): string {
  return /module: (\S+)/.exec(input.inputs[0]?.ref ?? "")?.[1] ?? "?";
}

async function main(): Promise<void> {
  const [repoPath, vaultPath, storeDir] = process.argv.slice(2);
  const hangOnSecond = process.env.HANG_ON_B === "1";
  const seen = new Set<string>();
  const workers: WorkersApi = {
    async runTurn(input) {
      const module = moduleOf(input);
      const isSecondDistinctModule = !seen.has(module) && seen.size === 1;
      seen.add(module);
      if (isSecondDistinctModule) {
        process.stderr.write("RUNTURN:b\n"); // "b", for "second" — kept for this file's existing callers, whatever the real module names are
        if (hangOnSecond) await new Promise(() => {}); // never resolves — the "crash" lands here
      }
      writeFileSync(join(input.workspace, "module.md"), `# ${module}\n\nWhat this module does.\n`);
      const result: TurnResult = { kind: "done", result: { label: "codebase-understanding", results: [JSON.stringify({ operation: "understand", module, pageWritten: "module.md", label: "measured", openQuestions: [] })] } };
      return result;
    },
  };
  await ensureVault(vaultPath!);
  const f = await openFactory({ store: storeDir!, tasks: (s) => [scanKind(s)], lane: queuedFakeLane(), workers, vaultPath: vaultPath! });
  try {
    await f.ready;
    const created = await f.tasks.create("kiln-scan", "kiln.scan", { repoPath: repoPath!, vaultPath: vaultPath!, model: "fake:1" }, { kind: "factory" });
    if (created.status === "refused") throw new Error(`refused: ${created.reason}`);
    for (;;) {
      const t = (await f.tasks.list()).find((x) => x.id === created.id);
      if (t?.status === "terminal") {
        process.stdout.write(`${JSON.stringify(t.outcome)}\n`);
        break;
      }
      await new Promise((r) => setTimeout(r, 10));
    }
  } finally {
    await f.close().catch(() => {});
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
