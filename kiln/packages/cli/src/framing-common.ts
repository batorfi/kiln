// `packages/cli/src/framing-common.ts` (r29): the small pieces the brief, framing and decision commands share —
// the `human@` actor spelling (`init-commands.ts`'s own `actorOf` precedent), a text-flag reader that accepts
// `--file`, and the planner drafting path. Drafting opens a real factory exactly as `kiln scan start` does
// (so the planner unit runs on the real lane), never through the owner channel — see plan.md's revision note.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { runFramingUnit } from "#director/framing.ts";
import type { FramingKind, FramingOutput } from "#director/framing-checks.ts";
import { createRealWorkers } from "./real-workers.ts";

export const actorOf = (by: string): string => (by.includes("@") || by.includes(":") ? by : `human@${by}`);

export function readTextFile(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

export function writeDraftFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

export const draftPath = (workspace: string, name: string): string => join(workspace, ".specify", "drafts", name);

export interface DrafterOptions {
  store: string;
  configDir: string;
  factoryId: string;
  vaultPath?: string;
  model: string;
  workspace: string;
}

/** Runs one planner framing unit on a real lane. Throws `FramingDraftError` on any failure — never a silently accepted draft. */
export async function draftWithPlanner(o: DrafterOptions, kind: FramingKind, inputs: string[] = []): Promise<FramingOutput> {
  const real = createRealWorkers(o.configDir);
  const factory = await openFactory({ store: o.store, tasks: (s) => [...real.lane.kinds(s)], lane: real.lane.api, workers: real.workers, policy: real.policy, configDir: o.configDir, factoryId: o.factoryId, ...(o.vaultPath ? { vaultPath: o.vaultPath } : {}) });
  try {
    await factory.ready;
    return await runFramingUnit(factory, `framing-${kind}-${Date.now()}`, o.model, o.workspace, kind, inputs);
  } finally {
    await factory.close().catch(() => {});
  }
}
