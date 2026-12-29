// r68 T025 (FR-002, FR-003): writes `commands.md` for each skill of the plugin, from KILN's own list of commands and from the usage texts beside them. Nobody writes these files by hand, and a test says when they are old.
//   node cli/tests/tools/gen-skills.ts        writes them
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "#record/entry.ts";
import { COMMANDS, SKILLS, type Kind, type Skill, type What } from "../../src/command-list.ts";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url)), OUT = fileURLToPath(new URL("../../../../plugin/skills/", import.meta.url));
interface Line { file: string; text: string; /** The commands it is about. */ names: string[] }
const GENERAL = new Set(["gate-usage.ts", "main.ts"]); // each of these says in short what another file says whole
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
/** The options that a command takes, as its usage text, the lines for all of that file, and the list say. */
export function optionsOf(name: string, lines = usage()): Set<string> {
  const c = COMMANDS[name]!, own = lines.filter((l) => l.names.includes(name)), files = new Set(own.map((l) => l.file)), all = [...own, ...lines.filter((l) => l.names.length === 0 && files.has(l.file))];
  return new Set([...all.flatMap((l) => [...l.text.matchAll(/--([a-z][a-z-]*)/g)].map((m) => m[1]!)), ...(c.with ?? "").split(" ").filter(Boolean), ...Object.keys(c.when ?? {}).filter((k) => k.startsWith("--")).map((k) => k.slice(2))]);
}
export const KINDS: Record<Kind, string> = { reads: "reads", own: "writes the person's own", person: "**prepared**, the person confirms", terminal: "in a terminal of the person" };
const plainly = (w: What): string => w.does.replace(/\[[^\]]*\]/g, "").replace(/\{\d\}/g, "…").replace(/\{(--[a-z-]+)\}/g, "$1").replace(/\|/g, "\\|").trim();
export function commandsOf(skill: Skill, lines = usage()): string {
  const mine = Object.entries(COMMANDS).filter(([, c]) => c.skill === skill), names = mine.map(([n]) => n), its = lines.filter((l) => l.names.some((n) => names.includes(n))), files = new Set(its.map((l) => l.file)), all = lines.filter((l) => l.names.length === 0 && files.has(l.file) && !GENERAL.has(l.file));
  const rows = mine.flatMap(([n, c]) => [`| \`kiln ${n}\` | ${plainly(c)} | ${KINDS[c.kind]} |`, ...(c.bare ? [`| \`kiln ${n}\` without a name | ${plainly(c.bare)} | ${KINDS[c.bare.kind]} |`] : []), ...Object.entries(c.when ?? {}).map(([k, w]) => `| \`kiln ${n} ${k}\` | ${plainly(w)} | ${KINDS[w.kind]} |`)]);
  return [`# All commands of /kiln:${skill}`, "", "Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.", "", "| Command | What it does | Which kind |", "|---|---|---|", ...rows, "", "## How each is written", "", "```text", ...new Set(its.map((l) => l.text)), "```", ...(all.length > 0 ? ["", "For all of a group:", "", "```text", ...new Set(all.map((l) => l.text)), "```"] : []), ""].join("\n");
}
export const fileOf = (skill: Skill): string => join(OUT, skill, "commands.md");
if (isEntryPoint(import.meta.url)) { const lines = usage(); for (const s of SKILLS) { mkdirSync(join(OUT, s), { recursive: true }); writeFileSync(fileOf(s), commandsOf(s, lines)); } console.log(`${SKILLS.length} lists of ${Object.keys(COMMANDS).length} commands written`); }
