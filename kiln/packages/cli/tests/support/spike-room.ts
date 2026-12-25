// r35: a real factory with real folders and commands of ours, and a played model that works in a spike.
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";
import type { Factory } from "#durable/factory.ts";
import { NOTEBOOK_KEEPER_ROLE_TEMPLATE, RESEARCHER_ROLE_TEMPLATE, SPIKE_ENGINEER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import type { BenchStore } from "#bench/store.ts";
import { until } from "../../../bench/tests/support/factory.ts";
import { spikeCommand, type Asker } from "../../src/spike-commands.ts";
import { realWikiPort } from "../../src/wiki-port.ts";
import { kiln, type Ran } from "./kiln.ts";
import { makeWorld, openResearch, type World } from "./research.ts";

export type Step = string | { tool: string; args: Record<string, unknown> };
export const run = (command: string, purpose = "to see"): Step => ({ tool: "run-command", args: { command, purpose } });
export const file = (path: string, content: string): Step => ({ tool: "change-file", args: { path, content } });
export interface Out { code: number; text: string; data: any }
export interface Room { w: World; f: Factory; store: BenchStore; S: string[]; seen: string[]; spike(...args: string[]): Promise<Out>; answering(answers: (string | null)[], ...args: string[]): Promise<Out & { asked: string[] }>; json(...args: string[]): Promise<any>; begin(...args: string[]): Promise<string>; close(): Promise<void>; real(...args: string[]): Promise<Ran> }

/** `steps`: what the agent does; `report`: what the keeper answers. */
export async function room(go: (r: Room) => Promise<void>, o: { steps?: Step[]; report?: (brief: string) => string; role?: boolean; remote?: boolean } = {}): Promise<void> {
  const w = makeWorld();
  try {
    if (o.role !== false) writeFileSync(join(w.config, "agents", "spike-engineer.md"), SPIKE_ENGINEER_ROLE_TEMPLATE);
    if (o.remote) writeFileSync(join(w.config, "providers", "local.yaml"), readFileSync(join(w.config, "providers", "local.yaml"), "utf8").replace("locality: local", "locality: private"));
    const roster = join(w.root, "roster"); // what the workers read; the bench reads the small one
    cpSync(fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url)), roster, { recursive: true });
    writeFileSync(join(roster, "agents", "spike-engineer.md"), SPIKE_ENGINEER_ROLE_TEMPLATE); writeFileSync(join(roster, "agents", "notebook-keeper.md"), NOTEBOOK_KEEPER_ROLE_TEMPLATE); writeFileSync(join(roster, "agents", "researcher.md"), RESEARCHER_ROLE_TEMPLATE);
    loadConfigRoster(roster, v2.roster);
    const seen: string[] = [], workers = createWorkers({ kilnProvider: { requestThroughLane: (r: { call(): unknown }) => r.call() } as never, complete: async (_m, c) => {
      const text = c.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => ("text" in p ? p.text : JSON.stringify(p))).join(""))).join("\n---\n"), at = c.messages.filter((m) => m.role === "assistant").length, steps = o.steps ?? ["Done."];
      seen.push(text);
      const step: Step = text.includes("Draft the report of a spike") ? (o.report?.(text) ?? "no form") : steps[Math.min(at, steps.length - 1)]!;
      return { role: "assistant", content: typeof step === "string" ? [{ type: "text", text: step }] : [{ type: "toolCall", id: `c${at}`, name: step.tool, arguments: step.args }], api: "openai-completions", provider: "p", model: "m", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: typeof step === "string" ? "stop" : "toolUse", timestamp: 0 } as never;
    } });
    const x = await openResearch(w, (i) => workers.runTurn(i), undefined, realWikiPort), S = ["--store", w.storeDir], where = ["--host-dir", w.host, "--config-dir", w.config];
    let open = true;
    const close = async (): Promise<void> => { if (open) { open = false; await x.close(); } };
    const answering = async (answers: (string | null)[], ...args: string[]) => {
      const lines: string[] = [], asked: string[] = [], { log, error } = console, cut = args.indexOf("--");
      const asker: Asker = { ask: async (q) => { asked.push(q); return answers.length > 0 ? answers.shift()! : null; } };
      console.log = (...a: unknown[]) => void lines.push(a.join(" ")); console.error = console.log;
      let code: number;
      try { code = await spikeCommand(cut < 0 ? [...args, ...where] : [...args.slice(0, cut), ...where, ...args.slice(cut)], asker); } finally { console.log = log; console.error = error; }
      let data: any; try { data = JSON.parse(lines.at(-1)!); } catch { /* words */ }
      return { code, text: lines.join("\n"), data, asked };
    };
    const spike = (...args: string[]) => answering([], ...args), json = async (...args: string[]) => { const cut = args.indexOf("--"), r = await spike(...(cut < 0 ? [...args, "--json"] : [...args.slice(0, cut), "--json", ...args.slice(cut)])); assert.equal(r.code, 0, r.text); return r.data; };
    try {
      await go({ w, f: x.f, store: x.store, S, seen, spike, answering, json, close, real: (...args) => kiln(["spike", ...args, ...where]), begin: async (...args) => (await json("start", "Can the export be faster?", "--judged-by", "under a second", ...S, ...args)).id });
    } finally { await close(); }
  } finally { w.remove(); }
}
export const waiting = async (r: Room, id: string): Promise<string> => { await until("a command waits", () => r.store.spikes.waiting().some((c) => c.spikeId === id)); return r.store.spikes.waiting().find((c) => c.spikeId === id)!.id; };
