// What KILN does with a module page that a model wrote: it looks up the sources that the page names, and takes the terms out for the glossary. No model.
/** How many lines a file has, and up to which line the model saw it: 0 when it was only named. `empty`: the lines on which nothing stands. */
export interface FileLines { shown: number; total: number; empty?: ReadonlySet<number> }
export type Lines = Map<string, FileLines>;

// `src/price.ts:12-18`, and more places in the same file after commas. What stands before the colon is judged below.
const SOURCE = /([^\s`,;:"'|*<>]+):(\d+)(?:\s*[-–—]\s*L?(\d+))?((?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?(?![\w.:/]))*)/g;

/** The file that is meant: by its whole path, or by the end of it when only one file has that. Words: why there is none. `undefined`: it is no source at all, but a time or an address. */
function fileOf(said: string, lines: Lines): { file: string } | string | undefined {
  for (let name = said; ; name = name.slice(1)) {
    if (lines.has(name)) return { file: name };
    const ends = [...lines.keys()].filter((f) => name !== "" && f.endsWith(`/${name}`)); if (ends.length === 1) return { file: ends[0]! }; if (ends.length > 1) return "more than one file has this name";
    if (!/^[([]/.test(name)) return /^\//.test(name) || !/\.[a-z]\w*$/i.test(name) || (!name.includes("/") && name === said) ? undefined : "no such file in this module";
  }
}

const onlyEmpty = (p: { from: number; to: number }, f: FileLines): boolean => { for (let n = p.from; n <= p.to; n++) if (!f.empty?.has(n)) return false; return true; };

/** The page with a mark after each source that does not stand, and how many there were. It says that the lines are there and were shown, never that they support the text. */
export function checkSources(page: string, lines: Lines): { page: string; sources: number; marked: number } {
  let sources = 0, marked = 0, fenced = false;
  const out = page.split("\n").map((line) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return line; }
    if (fenced) return line;
    let done = "", at = 0;
    for (const m of line.matchAll(SOURCE)) {
      const found = fileOf(m[1]!, lines); if (found === undefined) continue;
      sources++;
      const places = [[m[2]!, m[3] ?? m[2]!], ...[...m[4]!.matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)].map((p) => [p[1]!, p[2] ?? p[1]!])].map(([from, to]) => ({ from: Number(from), to: Number(to) })), of = typeof found === "string" ? null : lines.get(found.file)!;
      const why = of === null ? found as string : places.some((p) => p.from < 1 || p.to < p.from || p.to > of.total) ? "no such lines" : places.some((p) => p.to > of.shown) ? "the model was not shown these lines" : places.some((p) => onlyEmpty(p, of)) ? "nothing stands there" : null;
      if (why === null) continue;
      marked++; let end = m.index + m[0].length; if (line[end] === "`") end++;
      done += `${line.slice(at, end)} [${why}]`; at = end;
    }
    return done + line.slice(at);
  });
  return { page: out.join("\n"), sources, marked };
}
/** Said under the page. */
export const sourcesSaid = (c: { sources: number; marked: number }): string =>
  c.sources === 0 ? "It names no source in the code." : `KILN looked up the ${c.sources === 1 ? "one source" : `${c.sources} sources`} that it names: ${c.marked === 0 ? "the model was shown all those lines" : `${c.marked} ${c.marked === 1 ? "does" : "do"} not stand, and ${c.marked === 1 ? "is" : "are"} marked`}. Whether they support the text was not checked.`;

/** A sentence without the sources in brackets, for a place that quotes it. */
export const withoutSources = (text: string): string => text.replace(/\s*\((?:[^()]|\([^()]*\))*:\d+(?:[^()]|\([^()]*\))*\)/g, "").replace(/\s+/g, " ").trim();

export interface Term { term: string; means: string }
const TERMS = 8;
/** The list under "Terms": `- **Loan**: a book that a member has (src/loans.ts:3)`. */
export function termsIn(page: string): Term[] {
  const section = /^#{1,4} Terms[^\n]*\n([\s\S]*?)(?=^#{1,4} |$(?![\s\S]))/im.exec(page)?.[1] ?? "";
  return [...section.matchAll(/^\s*(?:[-*]|\d+\.)\s+(.+)$/gm)].flatMap((m) => {
    const p = /^(\*\*|__|`)?(.{1,60}?)(?::\1|\1\s*(?::|\s[-–—]\s))\s*(\S.*)$/.exec(m[1]!.trim());
    return p ? [{ term: p[2]!.replace(/[*_`]/g, "").trim(), means: p[3]!.trim() }] : [];
  }).filter((t) => t.term !== "").slice(0, TERMS);
}
