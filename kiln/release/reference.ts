// r70 T025 (FR-016, SC-004, research R7): the pages of the command line, and the page of the release notes, made from KILN's own list, its usage texts and RELEASE-NOTES.md. Nobody writes them by hand, and a test says when they are behind. `npm run release -- pages` writes them.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { draw, DRAWINGS } from "./draw.ts";
import { COMMANDS, SKILLS, type Kind, type Skill, type What } from "../packages/cli/src/command-list.ts";
import { GENERAL, usage, type Line } from "../packages/cli/src/usage-lines.ts";

const SITE = fileURLToPath(new URL("../../docs/site/", import.meta.url)), NOTES = new URL("../../RELEASE-NOTES.md", import.meta.url);
/** Each group: its title, its first words, and the page that explains what it is about. */
const GROUPS: Record<Skill, readonly [title: string, says: string, about: string, to: string]> = {
  now: ["Commands for every day", "See what happens, what waits for you, and watch a step while it works.", "Needs you, and watching a step", "use-kiln-every-day/needs-you-and-watching-a-step.md"],
  gate: ["Commands for gates and features", "Read what waits at a gate, comment on it and decide. Lead a feature on when it stands still.", "Gates and decisions", "the-key-concepts/gates-and-decisions.md"],
  roadmap: ["Commands for the roadmap", "Plan what comes next, and keep ideas that could become features.", "From an idea to a roadmap", "build-a-product/from-an-idea-to-a-roadmap.md"],
  concepts: ["Commands for concepts and foundations", "Write concepts, and approve the brief, the constitution, the charter and the design system.", "Concept engineering", "concept-engineering.md"],
  knowledge: ["Commands for knowledge, notes and the Feed", "Ask and extend the knowledge base. Keep notes on your bench, and give KILN something to read.", "Knowledge bases", "knowledge-bases.md"],
  research: ["Commands for research", "Let an agent look into a question, with sources, and approve its plan first.", "The bench and the Feed", "use-kiln-every-day/the-bench-and-the-feed.md"],
  spike: ["Commands for spikes", "Try something out in a copy of the project that is thrown away afterwards.", "The bench and the Feed", "use-kiln-every-day/the-bench-and-the-feed.md"],
  explore: ["Commands for existing code", "Look into code that you don't know, and scan a project before KILN works in it.", "Knowledge about your code", "knowledge-bases/knowledge-about-your-code.md"],
  team: ["Commands for teams", "Found or join a team, share out the work, and ask each other.", "Work as a team", "work-as-a-team.md"],
  health: ["Commands for health, costs and the record", "See whether everything is in order, where time and money went, and what was decided.", "Insights and health", "use-kiln-every-day/insights-and-health.md"],
  setup: ["Commands to set up and run KILN", "Begin, start and update KILN, and say what other programs may do.", "Set up your workshop", "get-started/set-up-your-workshop.md"],
};
const MARK: Record<Kind, string> = { reads: '<span class="k-mark reads">reads</span>', own: '<span class="k-mark">keeps</span>', person: '<span class="k-mark yours">yours</span>', terminal: '<span class="k-mark yours">yours, in a terminal</span>' };
/** Where the sentence of the list begins with a word that somebody types, it is said in other words here. */
const SAID: Record<string, string> = {
  "roadmap row": "changes one row of the roadmap", "roadmap alternative": "the planner makes an alternative to the draft, as you ask for it", "roadmap proposal": "accepts or declines a proposed change", "concept resolve": "decides what happens where code and concept say different things", "team claim": "makes, renews or releases a claim on a piece of work", "team request": "asks a colleague for something, or answers them", "wiki links undo": "takes back what was decided on a link", "explore trace": "follows an entry of the program, or a line, through the code", "team members": "admits somebody to those who decide, or changes who belongs to the team", "decision decide": "decides a technology question that was proposed",
};
const big = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), end = (s: string): string => (/[.!?:]$/.test(s) ? s : `${s}.`);
/** Words of KILN as words of a page: what stands in angle brackets is for the reader to fill in, and not a tag. */
const prose = (s: string): string => s.replace(/^…: /, "all: ").replace(/`[^`]+`|"?<[^<>\n]+>"?|--[a-z][a-z-]*/g, (x) => (x.startsWith("`") ? x : `\`${x}\``)).replace(/` `/g, " ").replace(/`:`/g, ":").replace(/\*/g, "\\*");
interface Written { how: string; says: string; options: [string, string][]; more: string[] }
/** A line of a usage text in its parts: how it is written, what it says to that, its options, and the rest. */
export function partsOf(text: string): Written {
  const [first, ...rest] = text.split("\n").map((l) => l.trim()), m = /^(kiln .*?)(?: {4}| {2}(?=\())(.*)$/.exec(first!), says = (m?.[2] ?? "").trim().replace(/^\((.*)\)$/, "$1"), out: Written = { how: (m?.[1] ?? first!).trim().replace(/ {2,}/g, " "), says, options: [], more: [] };
  for (const l of rest) { const o = /^((?:\[?--|<)[^ ]+(?: [<"][^>"]*[>"]| <[^>]+>)?\]?) {2,}(.+)$/.exec(l); if (o) out.options.push([o[1]!, o[2]!.trim()]); else out.more.push(l); } return out;
}
function sentence(name: string, w: What, lines: readonly Line[], word = ""): string {
  const own = lines.find((l) => l.names.includes(name) && l.names.length === 1) ?? lines.find((l) => l.names.includes(name)), how = own ? partsOf(own.text).how.replace(/ \[?--.*$/, "") : "", asked = [...how.replace(/\[<[^>]+>\]/g, "").matchAll(/<[^>]+>|"[^"]+"/g)].map((x) => x[0]); // what may be left out is not what the sentence is about
  const s = SAID[name + word] !== undefined ? SAID[name + word]! : w.does.replace(/\[[^\]]*\]/g, "").replace(/“?\{(--[a-z-]+)\}”?/g, "`$1`").replace(/“?\{(\d)\}”?/g, (_, n: string) => (asked[Number(n) - 1] ? `\`${asked[Number(n) - 1]}\`` : "…")).replace(/ …(?=[.:,]|$)/g, "");
  return end(big(s.trim()));
}
const same = (a: string, b: string): boolean => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");
function one(name: string, lines: readonly Line[]): string[] {
  const c = COMMANDS[name]!, its = lines.filter((l) => l.names.includes(name)).map((l) => partsOf(l.text)).filter((x, _, all) => !x.how.includes(" · ") || all.every((y) => y.how.includes(" · "))).map((x) => (x.how.includes(" · ") ? { ...x, how: `kiln ${name}`, says: "" } : x)), says = sentence(name, c, lines), out = [`## kiln ${name}`, "", `${MARK[c.kind]} ${says}`, "", "```text", ...new Set(its.map((x) => x.how)), "```"];
  const told = its.filter((x) => x.says && !same(x.says, says)), several = its.length > 1; if (told.length) out.push("", ...(several ? told.map((x) => `- \`${x.how.length > 64 ? `${x.how.slice(0, x.how.indexOf(" [") > 8 ? x.how.indexOf(" [") : 64).trim()} …` : x.how}\`: ${prose(end(x.says))}`) : told.map((x) => prose(end(big(x.says))))));
  const options = its.flatMap((x) => x.options); if (options.length) out.push("", "| Option | What it does |", "|---|---|", ...options.map(([o, s]) => `| \`${o.replaceAll("|", "\\|")}\` | ${prose(end(big(s))).replaceAll("|", "\\|")} |`));
  const more = [...new Set(its.flatMap((x) => x.more))].filter((m) => !/: …$/.test(m)); if (more.length) out.push("", ...more.flatMap((m, i) => [...(i ? [""] : []), prose(end(big(m)))]));
  const also = [...(c.bare ? [["without more words", c.bare] as const] : []), ...Object.entries(c.when ?? {}).map(([k, w]) => [`with \`${k}\``, w] as const)]; if (also.length) out.push("", ...also.map(([k, w]) => `- ${big(k)}: ${MARK[w.kind]} ${end(sentence(name, w, lines, ` ${k}`))}`));
  const price = [...(c.costs ? [`**Costs:** ${end(c.costs)}`] : []), ...(c.sends ? [`**Sends:** ${end(c.sends)}`] : []), ...(c.deletes ? [`**Deletes:** ${end(c.deletes)}`] : [])]; if (price.length) out.push("", price.join(" ")); return [...out, ""];
}
function group(skill: Skill, n: number, lines: readonly Line[]): string {
  const [title, says, about, to] = GROUPS[skill], names = Object.keys(COMMANDS).filter((x) => COMMANDS[x]!.skill === skill), files = new Set(lines.filter((l) => l.names.some((x) => names.includes(x))).map((l) => l.file)), all = [...new Set(lines.filter((l) => l.names.length === 0 && files.has(l.file) && !GENERAL.has(l.file)).map((l) => l.text.replace(/\n\s*/g, " ")))];
  return ["---", "type: Reference", `title: ${title}`, `description: ${says.replaceAll(": ", ", ")}`, "parent: The command line", `nav_order: ${n}`, "tags: [user, commands]", `minutes: ${Math.min(10, Math.ceil(names.length / 5))}`, "status: stable", "---", "", `# ${title}`, "", says, "", `${names.length} commands, made from KILN itself. What they are about: [${about}](../../${to}).`, "",
    `${MARK.reads} changes nothing. ${MARK.own} writes something of yours that you can take back. ${MARK.person} decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.`, "", ...names.flatMap((x) => one(x, lines)), ...(all.length ? ["## For several of them", "", ...all.map((l) => `- ${prose(l.replace(/ {2,}/g, " "))}`), ""] : [])].join("\n");
}
const COUNT = Object.keys(COMMANDS).length;
function first(): string {
  return ["---", "type: Reference", "title: The command line", "description: All commands of KILN in eleven groups, made from KILN itself, and the words that many of them share.", "parent: Look it up", "nav_order: 1", "tags: [user, commands]", "minutes: 3", "status: stable", "---", "", "# The command line", "", `KILN has ${COUNT} commands. You need about ten of them, and they stand in [The terminal](../use-kiln-every-day/the-terminal.md). Everything else you look up here, or in the terminal:`, "", "```sh", "kiln help", "kiln help gate", "kiln gate approve --help", "```", "",
    "| Group | What for | Commands |", "|---|---|---|", ...SKILLS.map((s) => `| [${GROUPS[s][0].replace(/^Commands (for|to) /, "").replace(/^./, (c) => c.toUpperCase())}](./the-command-line/${s}.md) | ${GROUPS[s][1]} | ${Object.values(COMMANDS).filter((c) => c.skill === s).length} |`), "",
    "## How a line is written", "", "| | |", "|---|---|", "| `<name>` | You put your own word here, without the brackets |", "| `[--note <text>]` | You can leave it out |", "| `approve\\|reject` | One of them |", "| `…` or `...` | More of the same |", "",
    "## Words that many commands share", "", "| Option | What it does |", "|---|---|", "| `--in <factory>` | Which factory is meant, by its name. You need it only if you have several |", "| `--store <dir>` | The same by its folder, mostly for scripts |", "| `--yes` | Doesn't ask once more |", "| `--json` | The answer for a program |", "| `--by human@<name>` | Who does it. Commands that are made for scripts want to know |", "| `--host-dir`, `--config-dir` | Another workshop than the usual one |", "",
    "## What a command answers to a script", "", "It ends with **0** if it did what you asked, and with another number if it didn't. Then it says why in the terminal. Commands with `--json` write one object that you can read on.", "", "## When an AI assistant types", "", "KILN knows when Claude Code runs a command. What is marked as *yours* it then only **prepares**, and you [confirm it](../connect-other-services/claude-code.md#prepared-is-not-done) in a terminal of your own.", ""].join("\n");
}
function notes(): string {
  const text = readFileSync(NOTES, "utf8"), body = text.replace(/^# .*\n/, "").replace(/<!--[\s\S]*?-->\n*/g, "").replace(/^## Next\n[\s\S]*?(?=^## |(?![\s\S]))/m, "").trim(); // what is not out yet is no news for a reader
  return ["---", "type: Reference", "title: Release notes", "description: What is new in each version of KILN, and what you have to do when you update.", "parent: Look it up", "nav_order: 6", "tags: [user]", "minutes: 3", "status: stable", "---", "", "# Release notes", "", body.replace(/\]\((?!https:|#)(?:\.\/)?([^)]+)\)/g, "](https://github.com/batorfi/kiln/blob/main/$1)"), ""].join("\n");
}
/** Every page that is made, by its place in the folder of the website. */
export function reference(): Record<string, string> {
  const lines = usage(); return { "look-it-up/the-command-line.md": first(), "look-it-up/release-notes.md": notes(), ...Object.fromEntries(SKILLS.map((s, i) => [`look-it-up/the-command-line/${s}.md`, group(s, i + 1, lines)])) };
}
/** Writes them, and the diagrams. Says what it wrote. */
export function pages(to: string = SITE): string[] { const all = Object.entries(reference()); for (const [at, text] of all) { mkdirSync(dirname(join(to, at)), { recursive: true }); writeFileSync(join(to, at), text); } draw(join(to, "pictures")); return [`${COUNT} commands on ${SKILLS.length} pages, and the release notes`, `${Object.keys(DRAWINGS).length} diagrams`]; }
/** The pages that are behind, in words. */
export const behind = (site: string = SITE): string[] => { const now = (at: string): string => { try { return readFileSync(join(site, at), "utf8"); } catch { return ""; } }; return Object.entries(reference()).filter(([at, text]) => now(at) !== text).map(([at]) => `${at} is behind: npm run release -- pages`); };
