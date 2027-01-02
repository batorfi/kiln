// r32 (FR-011): how each command is written, taken from the usage texts beside the commands. `kiln gate --help` and the lists of the plugin are made from it. Nothing is started for it: a command that is only asked about must not run.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMANDS } from "./command-list.ts";

const SRC = import.meta.dirname;
export interface Line { file: string; text: string; /** The commands it is about. */ names: string[] }
export const GENERAL = new Set(["gate-usage.ts", "main.ts"]); // each of these says in short what another file says whole
/** Every line of every usage text. One that goes on in the next line is one. */
export function usage(): Line[] {
  const out: Line[] = [];
  for (const file of readdirSync(SRC).filter((f) => f.endsWith(".ts")).sort()) for (const m of readFileSync(join(SRC, file), "utf8").replace(/"\s*\+\s*"/g, "").matchAll(/([`"])usage: ((?:\\.|(?!\1)[\s\S])*)\1/g)) {
    let w1 = ""; for (const raw of m[2]!.replace(/\\n/g, "\n").replace(/\\(["`\\])/g, "$1").replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, "…").split("\n")) {
      const line = raw.replace(/\(r\d+(?:[^:()]*): /g, "(").trim(); if (line === "" || line === "…") continue;
      if (!/^kiln /.test(line) && out.length > 0 && !/^(all|text and copy|these five|Exit|The same|A part|Commands|Approving|places|…)/.test(line)) { out.at(-1)!.text += `\n    ${line}`; continue; }
      const names = new Set<string>(), starts = /^kiln /.test(line); if (starts) for (const k of line.matchAll(/kiln ([a-z][a-z|-]*)(?: ([a-z][a-z|-]*))?/g)) for (const w of k[1]!.split("|")) { w1 = w; for (const w2 of (k[2] ?? "").split("|")) { const two = `${w1} ${w2}`; if (Object.hasOwn(COMMANDS, two)) names.add(two); else if (Object.hasOwn(COMMANDS, w1) && w2 === "") names.add(w1); } if (k[2] !== undefined && names.size === 0 && Object.hasOwn(COMMANDS, w1)) names.add(w1); }
      if (starts) for (const k of line.matchAll(/ \| ([a-z][a-z-]+)/g)) if (Object.hasOwn(COMMANDS, `${w1} ${k[1]}`)) names.add(`${w1} ${k[1]}`);
      out.push({ file, text: line.replace(/ {3,}/g, "    "), names: [...names] });
    }
  }
  return out.filter((l) => l.names.length === 0 || !GENERAL.has(l.file) || l.names.some((n) => !out.some((o) => !GENERAL.has(o.file) && o.names.includes(n))));
}
/** What `kiln gate read --help` says: the lines of that command, else of its group. Null: there is none. */
export function usageOf(words: readonly string[]): string | null {
  const [a, b] = words, all = usage(), name = [`${a} ${b}`, `${a}`].find((n) => Object.hasOwn(COMMANDS, n)), mine = name === undefined ? Object.keys(COMMANDS).filter((n) => n.startsWith(`${a} `)) : [name], own = all.filter((l) => l.names.some((n) => mine.includes(n)));
  if (own.length === 0) return null; const files = new Set(own.map((l) => l.file)), notes = all.filter((l) => l.names.length === 0 && files.has(l.file) && !GENERAL.has(l.file) && !l.text.startsWith("kiln ")); return [...new Set([...own.map((l) => l.text), ...(notes.length > 0 ? [""] : []), ...notes.map((l) => l.text)])].join("\n");
}
