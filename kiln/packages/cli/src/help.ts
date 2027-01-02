// r32 T019 (FR-011, FR-012, FR-013, design p6): what a person sees first. All of it is made from KILN's own list of commands, so that nothing can stand here that does not exist.
import { release, releaseInWords } from "#record/release.ts";
import { COMMANDS, type What } from "./command-list.ts";
import { usageOf } from "./usage-lines.ts";

const SCREEN = (version: string): string => `KILN ${version}. A software factory you own.

First     kiln init              set up your workshop, in the browser
          kiln demo              look at a finished feature
Each day  kiln owner             start your factory
          kiln needs             what waits for you
          kiln now               what KILN does just now
          kiln gate read         the document that waits
          kiln watch             see inside the running step
Care      kiln doctor            what this machine has, and what is missing
          kiln update            the newest version from GitHub

kiln help gate shows all about gates. kiln help all shows every command.`;
const NAMES = Object.keys(COMMANDS), FIRST = [...new Set(NAMES.map((n) => n.split(" ")[0]!))], WIDE = 30;
const plainly = (w: What): string => w.does.replace(/\[[^\]]*\]/g, "").replace(/\{\d\}/g, "…").replace(/\{(--[a-z-]+)\}/g, "$1").trim();
const row = (left: string, right: string): string => (left.length < WIDE ? `  ${left.padEnd(WIDE)}${right}` : `  ${left}\n  ${" ".repeat(WIDE)}${right}`);
const lines = (names: string[]): string => names.flatMap((n) => { const c = COMMANDS[n]!; return [row(`kiln ${n}`, plainly(c)), ...Object.entries(c.when ?? {}).map(([k, w]) => row(`kiln ${n} ${k}`, plainly(w)))]; }).join("\n");
/** How many letters are to be changed, added, left out or swapped to make one word of the other. */
export function apart(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1); }
  return d[a.length]![b.length]!;
}
/** The word that was meant, at most two letters away, and never so far that it is another word. */
export function nearest(word: string, all: readonly string[]): string | null { let best: string | null = null, n = Math.min(2, Math.ceil(word.length / 3)) + 1; for (const x of all) { const m = apart(word.toLowerCase(), x); if (m < n) { n = m; best = x; } } return best; }
const show = (s: string): string => JSON.stringify(s.replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, "").slice(0, 40));
/** What is said to words that KILN has no command for. Null: it has one. */
export function notKnown(argv: readonly string[]): string | null {
  const [a, b] = argv; if (a === undefined || a.startsWith("_")) return null; if (!FIRST.includes(a)) { const near = nearest(a, [...FIRST, "help"]); return `There is no ${show(a)}.${near ? ` Did you mean  kiln ${near} ?` : " kiln help shows what there is."}`; }
  if (b === undefined || b.startsWith("-") || Object.hasOwn(COMMANDS, a)) return null; const second = NAMES.filter((n) => n.startsWith(`${a} `)).map((n) => n.split(" ")[1]!); if (second.includes(b)) return null;
  const near = nearest(b, second); return near ? `There is no ${show(`${a} ${b}`)}. Did you mean  kiln ${a} ${near} ?` : null; // without one that is near, the command itself says what it has
}
/** `kiln help [word|all]`. */
export function helpText(word?: string): string | null {
  if (word === undefined) return SCREEN(release().version).split("\n").filter((l) => { const m = /^(?:\w+(?: day)?)? +kiln (.+?) {2,}/.exec(l); return m === null || Object.hasOwn(COMMANDS, m[1]!); }).join("\n"); if (word === "all") return FIRST.map((f) => lines(NAMES.filter((n) => n.split(" ")[0] === f))).join("\n\n");
  const exact = NAMES.filter((n) => n === word || n.startsWith(`${word} `)); if (exact.length > 0) return `${lines(exact)}\n\nkiln ${word.split(" ")[0]} --help says how each one is written.`;
  const about = NAMES.filter((n) => COMMANDS[n]!.skill === word); return about.length > 0 ? lines(about) : null;
}
/** The words that are only about KILN itself. Null: it is a command. */
export function helpFor(argv: readonly string[]): number | null {
  const [a, ...rest] = argv; if (a === "--version" || a === "-v" || a === "version") { console.log(releaseInWords(release())); return 0; } if (a !== undefined && a !== "help" && a !== "--help" && a !== "-h") {
    const end = argv.indexOf("--"), mine = end < 0 ? argv : argv.slice(0, end); if (!["--help", "-h"].includes(mine[1] ?? "") && !["--help", "-h"].includes(mine[2] ?? "")) return null; if (notKnown(argv) !== null) return null; // anywhere else it can be a word of the person's own
    const text = usageOf(mine.filter((x) => !x.startsWith("-"))); if (text === null) return null; console.log(text); return 0;
  }
 
  const word = rest.filter((x) => !x.startsWith("-")).join(" ") || undefined, text = helpText(word); if (text !== null) { console.log(text); return 0; } const near = nearest(word!, FIRST); console.error(`There is no ${show(word!)}.${near ? ` Did you mean  kiln help ${near} ?` : " kiln help all shows every command."}`); return 2;
}
