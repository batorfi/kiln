// `packages/cli/src/framing-common.ts` (r29): the small pieces the brief, framing and decision commands share —
// the `human@` actor spelling (`init-commands.ts`'s own `actorOf` precedent), a text-flag reader that accepts
// `--file`, and the planner drafting path. Drafting opens a real factory exactly as `kiln scan start` does
// (so the planner unit runs on the real lane), never through the owner channel — see plan.md's revision note.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import { runFramingUnit, type FramingSource } from "#director/framing.ts";
import type { ApprovedSet } from "#director/roadmap/first-draft.ts";
import { readPrd } from "#durable/concept/documents.ts";
import { withoutIds } from "#knowledge/concepts/blocks.ts";
import { readConfig } from "#record/config/read.ts";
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
/** r59 T054 (FR-070, R11): what the planner reads before it drafts a roadmap: brief, vision, PRD, then each concept's idea in a paragraph, for as long as there is room. Undefined where nothing is approved. */
export async function setForRoadmap(store: string, vault: string, model: string, configDir: string): Promise<ApprovedSet | undefined> {
  const { set, prd } = await withReader(store, async (r) => { const read = (name: never, key: string) => r.snapshot(name, key); return { set: (await loadSet(vault, read as never)).filter((p) => p.status === "approved"), prd: await readPrd(read as never) }; });
  if (set.length === 0) return undefined;
  const window = readConfig(configDir).models.get(model)?.capabilities?.contextWindow;
  return cutSet(set, prd.requirements.filter((r) => r.state === "active").map((r) => r.id), Math.floor((typeof window === "number" ? window : 8192) * 1.5)); // characters: a bit under half of what the model can hold
}
export function cutSet(set: { part: string; title: string; body: string; oneSentence: string }[], requirements: string[], room: number): ApprovedSet {
  const order = ["brief", "vision", "prd"];
  const rank = (part: string): number => (order.includes(part) ? order.indexOf(part) : order.length);
  const [texts, leftOut]: [string[], string[]] = [[], []];
  let left = room;
  for (const p of [...set].sort((a, b) => rank(a.part) - rank(b.part))) {
    const whole = withoutIds(p.body).trim();
    const paragraphs = whole.split(/\n{2,}/);
    const wanted = order.includes(p.part) ? paragraphs : [p.oneSentence || (paragraphs.find((x) => !x.startsWith("#")) ?? "")];
    const taken: string[] = [];
    for (const x of wanted) { if (x.length > left) break; taken.push(x); left -= x.length; }
    if (taken.length > 0) texts.push(`# ${p.title}\n\n${taken.join("\n\n")}`);
    if (taken.length < wanted.length) { leftOut.push(taken.length === 0 ? p.title : `the end of ${p.title}`); left = 0; } // in this order: nothing later jumps the queue
  }
  return { text: texts.join("\n\n"), leftOut, requirements };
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
