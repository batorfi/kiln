// `packages/cli/src/framing-common.ts` (r29): the small pieces the brief, framing and decision commands share —
// the `human@` actor spelling (`init-commands.ts`'s own `actorOf` precedent), a text-flag reader that accepts
// `--file`, and the planner drafting path. Drafting opens a real factory exactly as `kiln scan start` does
// (so the planner unit runs on the real lane), never through the owner channel — see plan.md's revision note.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import { runFramingUnit, type FramingSource } from "#director/framing.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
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

/** About six thousand tokens: a small local model still has room for its answer. */
const ROOM = 24_000;
/** r59 T039 (FR-064): what a draft starts from — the approved concept set, or only the brief where there is nothing else. Vision, brief and PRD come whole; when the others do not all fit, some come as their one sentence, and say so. */
export async function approvedSources(store: string, vault: string): Promise<FramingSource[]> {
  const set = (await withReader(store, (r) => loadSet(vault, (name, key) => r.snapshot(name, key)))).filter((p) => p.status === "approved");
  let left = ROOM;
  return set.map((p) => {
    const text = `# ${p.title}\n\n${p.body}`.replace(/ \^i\d+$/gm, "");
    const whole = ["vision", "brief", "prd"].includes(p.part) || text.length <= left || !p.oneSentence;
    left -= whole ? text.length : p.oneSentence.length;
    return whole ? { name: p.title, text } : { name: `${p.title} (only its one-sentence summary; the page is longer)`, text: p.oneSentence };
  });
}
export const fromLine = (sources: FramingSource[]): string => `  written from: ${sources.map((s) => s.name).join(", ") || "nothing yet"}`;

export interface DrafterOptions {
  store: string;
  configDir: string;
  factoryId: string;
  vaultPath?: string;
  model: string;
  workspace: string;
}

/** Runs one planner framing unit on a real lane. Throws `FramingDraftError` on any failure — never a silently accepted draft. */
export async function draftWithPlanner(o: DrafterOptions, kind: FramingKind, sources: FramingSource[] = []): Promise<FramingOutput> {
  const real = createRealWorkers(o.configDir);
  const factory = await openFactory({ store: o.store, tasks: (s) => [...real.lane.kinds(s)], lane: real.lane.api, workers: real.workers, policy: real.policy, configDir: o.configDir, factoryId: o.factoryId, ...(o.vaultPath ? { vaultPath: o.vaultPath } : {}) });
  try {
    await factory.ready;
    return await runFramingUnit(factory, `framing-${kind}-${Date.now()}`, o.model, o.workspace, kind, sources);
  } finally {
    await factory.close().catch(() => {});
  }
}
