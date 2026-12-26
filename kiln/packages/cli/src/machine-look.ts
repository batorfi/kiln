// r61 T057 (FR-050): what `kiln doctor` measures, for a page. It is measured by that very command, in a process of its own, because it waits for other programs; the pages go on answering. Setup shows it first, and Health afterwards.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Check, MachineReport } from "#server/setup/machine.ts";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url)), OLD_MS = 10 * 60_000;
/** One thing about this machine, in words. `run`: a command for a terminal. KILN installs nothing (FR-013 of r28). */
export interface OfMachine { key: string; what: string; kind: "ok" | "danger" | "wait" | "neutral"; word: string; say?: string; run?: string; /** Without it setup cannot go on. */ stops?: true }
const version = (s: string): string => /(\d+(?:\.\d+)+)/.exec(s)?.[1] ?? s.slice(0, 40);
export const inWords = (r: MachineReport): OfMachine[] => r.checks.map((c: Check): OfMachine => {
  const ok = c.status === "pass";
  switch (c.name) {
    case "hardware": { const gb = /^([\d.]+) GB/.exec(c.detail)?.[1] ?? "?"; return { key: c.name, what: "Memory", kind: ok ? "ok" : "wait", word: `${Math.round(Number(gb))} GB`, ...(ok ? {} : { say: "That is little for models on this machine. Small ones run, and slowly. A provider elsewhere is the other way." }) }; }
    case "ollama": return !ok ? { key: c.name, what: "Ollama", kind: "danger", word: "missing", say: "Ollama runs models on this machine. Get it from ollama.com/download. Without it, models can only run elsewhere." } : /could not connect/i.test(c.detail) ? { key: c.name, what: "Ollama", kind: "wait", word: "does not run", say: "Open the program Ollama. KILN finds it then." } : { key: c.name, what: "Ollama", kind: "ok", word: version(c.detail) };
    case "git": return ok ? { key: c.name, what: "git", kind: "ok", word: version(c.detail) } : { key: c.name, what: "git", kind: "danger", word: "missing", stops: true, say: "KILN keeps every version of the work with git. Get it from git-scm.com/downloads." };
    case "node": return { key: c.name, what: "Node", kind: "ok", word: version(c.detail) };
    case "specify": return ok ? { key: c.name, what: "Spec Kit", kind: "ok", word: version(c.detail) } : { key: c.name, what: "Spec Kit", kind: "danger", word: "missing", say: "A factory writes its specifications with it. KILN does not install programs. In a terminal:", run: "uv tool install specify-cli" };
    case "network": return ok ? { key: c.name, what: "Network", kind: "ok", word: "reachable" } : { key: c.name, what: "Network", kind: "neutral", word: "not reachable", say: "Everything that stays on this machine works without it." };
    case "gh": return ok ? { key: c.name, what: "GitHub program", kind: "ok", word: version(c.detail) } : { key: c.name, what: "GitHub program", kind: "neutral", word: "missing", say: "It is only needed to open pull requests. Get it from cli.github.com." };
    case "ollama-cloud-off": return ok ? { key: c.name, what: "Cloud models in Ollama", kind: "ok", word: "none" } : c.status === "info" ? { key: c.name, what: "Cloud models in Ollama", kind: "neutral", word: "unknown" } : { key: c.name, what: "Cloud models in Ollama", kind: "wait", word: "there is one", say: "Its name ends in cloud. KILN refuses it for a factory whose work stays on this machine." };
    default: return { key: c.name, what: c.name, kind: ok ? "ok" : "wait", word: c.detail.slice(0, 60) };
  }
});
export const measured = (): Promise<MachineReport> => new Promise((yes, no) => execFile(process.execPath, [MAIN, "doctor", "--json"], { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 20 }, (e, out) => { try { yes(JSON.parse(out) as MachineReport); } catch { no(e ?? new Error("the machine could not be measured")); } })); // it ends with 1 when something is missing, and has said so
/** What was measured last, and since when somebody measures. */
export class Machine {
  report: MachineReport | null = null; at: number | null = null; busy: Promise<void> | null = null; failed = false;
  private readonly measure: () => Promise<MachineReport>; private readonly changed: () => void;
  constructor(changed: () => void = () => {}, measure: () => Promise<MachineReport> = measured) { this.changed = changed; this.measure = measure; }
  /** Begins to measure, unless it is known already. `again`: in any case. */
  look(again = false): void { if (this.busy || (!again && this.at !== null && Date.now() - this.at < OLD_MS)) return; this.busy = this.measure().then((r) => { this.report = r; this.failed = false; }, () => { this.failed = true; }).then(() => { this.at = Date.now(); this.busy = null; this.changed(); }); }
  words(): OfMachine[] | null { return this.report && inWords(this.report); }
}
