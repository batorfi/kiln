// r43 T046 (FR-030 to FR-033, research.md R10): one request, job, event or command, followed from where it enters. KILN follows the calls itself, as far as the code says without doubt where each one leads. The model reads the same code and says
// what each step does. A step then stands on its quotation like any claim, and what leads to it is a call that KILN found (*measured*), the model's reason, or a gap.
import type { SourceRow } from "#bench/store.ts";
import type { Correction } from "#scan/corrections.ts";
import { findEntries, type Entry } from "#scan/entries.ts";
import { readerFor } from "#scan/lang/index.ts";
import { readManifests } from "#scan/lang/manifests.ts";
import { blockEnd, lineFinder } from "#scan/lang/reader.ts";
import { drawing } from "#scan/map.ts";
import { passageOf } from "#scan/pages.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { outOfMap, type DefinitionFact } from "#scan/structure.ts";
import { checkReply, type Claim, type Reply } from "./claims.ts";
import { ExploreError } from "./clone.ts";
import { definitionOf } from "./facts.ts";
import { give, whatIs, type Keeping, type Material } from "./sources.ts";

export const DOES = ["handles", "applies", "reads", "writes", "sends", "fails"] as const;
/** A stretch of code that runs as one: a function, or the place where something enters. */
export interface Span { file: string; from: number; to: number; name: string }
export interface Start { kind: Entry["kind"] | "place"; name: string; file: string; line: number; endLine: number; handler: string | null; handlerFile?: string }
export interface Trace {
  start: { kind: Start["kind"]; name: string; file: string; line: number };
  /** Why it goes no further. The first lines are KILN's own, the last can be the model's. */
  stopped: string[];
  /** The calls found, for the drawing: numbers of `boxes`. */
  boxes: { name: string; file: string; line: number }[];
  links: { from: number; to: number; measured: boolean }[];
}

const keyOf = (s: Span): string => `${s.file}:${s.from}-${s.to}`;
const at = (s: Span): string => `${s.file}:${s.from}`;
const RUNS = new Set(["function", "method", "macro"]);
const within = (s: Span, file: string, from: number, to = from): boolean => s.file === file && from >= s.from && to <= s.to;
const spanOf = (d: DefinitionFact): Span => ({ file: d.file, from: d.line, to: d.endLine, name: d.name });

// ── where it starts ──────────────────────────────────────────────────────────────────────────────────────────

/** The entry points of a commit. Those of a scan that did not look for them yet are found now. */
export async function entriesOf(m: Material): Promise<Entry[]> {
  if (m.entries !== null) return m.entries;
  const files = [...m.files].filter((f) => outOfMap(f) === null), facts = new Map(await Promise.all(files.map(async (f) => { const r = readerFor(f), t = r ? await m.exact(f) : null; return [f, r && t !== null ? r.read(f, t) : null] as const; })));
  return findEntries({ files: new Set(files), facts: new Map([...facts].filter((x): x is [string, NonNullable<(typeof x)[1]>] => x[1] !== null)), packages: (await readManifests(files, m.exact)).packages, text: m.exact });
}
/** A function without a name of its own that begins on this line, such as `structure: async (task) => {` or `createServer((req, res) => {`: the line that a person names in a long function. */
async function blockAt(m: Material, file: string, n: number): Promise<{ name: string; to: number } | null> {
  const reader = readerFor(file), text = reader && !/\.pyi?$/.test(file) ? await m.exact(file) : null;
  if (!reader || text === null || m.definitions.some((d) => d.file === file && d.line === n && RUNS.has(d.kind))) return null;
  const code = reader.blank(text), begin = code.split("\n").slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0), line = code.slice(begin).split("\n")[0], opens = /(?:=>|\bfunction\b[^{]*|\bfunc\b[^{]*|\|)\s*\{\s*$/.exec(line);
  if (!opens) return null;
  const to = lineFinder(code)(blockEnd(code, begin + line.lastIndexOf("{"))), own = /^\s*(?:const|let|var)?\s*["']?([\w$]+)["']?\s*[:=]/.exec(line)?.[1];
  return { name: own ?? `line ${n}`, to };
}
const shownEntry = (e: Start): string => `${e.kind === "place" ? "" : `${e.kind} `}${e.name} (${e.file}:${e.line})`;
/** What a person means by `text`: an entry point by its name, or any line of code. More than one: they choose. */
export async function startOf(m: Material, text: string): Promise<Start> {
  const all = await entriesOf(m), wanted = text.trim(), place = /^(?:.*\()?([^()]+):(\d+)\)?$/.exec(wanted);
  if (place) {
    const n = Number(place[2]), files = m.files.has(place[1]) ? [place[1]] : [...m.files].filter((f) => f.endsWith(`/${place[1]}`));
    if (files.length > 1) throw new ExploreError(`"${place[1]}" could be ${files.slice(0, 10).join(" or ")}`);
    if (files.length === 1) {
      const [file] = files, lines = ((await m.exact(file)) ?? "").split("\n").length;
      if (n < 1 || n > lines) throw new ExploreError(`${file} has ${lines} lines`);
      const here = all.filter((e) => e.file === file && e.line === n), title = wanted.replace(/\s*\([^()]*\)$/, ""), entry = here.find((e) => `${e.kind} ${e.name}` === title) ?? (here.length === 1 ? here[0] : undefined);
      if (entry) return entry;
      if (here.length > 1) throw new ExploreError(`${here.length} things start there:\n${here.map((e) => `  ${shownEntry(e)}`).join("\n")}\nName one as it is written here`);
      const block = await blockAt(m, file, n);
      if (block) return { kind: "place", name: block.name, file, line: n, endLine: block.to, handler: null };
      const d = m.definitions.filter((x) => RUNS.has(x.kind) && within(spanOf(x), file, n)).sort((a, b) => a.endLine - a.line - (b.endLine - b.line))[0];
      return d ? { kind: "place", name: d.name, file, line: d.line, endLine: d.endLine, handler: null } : { kind: "place", name: `line ${n}`, file, line: n, endLine: n, handler: null };
    }
  }
  const low = wanted.toLowerCase().replace(/^(http|job|event|command)\s+/, ""), bare = (e: Entry): string => e.name.toLowerCase().replace(/^[a-z, ]+ (?=\/)/, "");
  const same = [(e: Entry): boolean => e.name.toLowerCase() === low, (e: Entry): boolean => bare(e) === low, (e: Entry): boolean => (e.handler ?? "").toLowerCase() === low, (e: Entry): boolean => `${e.name} ${e.handler ?? ""}`.toLowerCase().includes(low)];
  for (const f of same) {
    const found = low === "" ? [] : all.filter(f);
    if (found.length === 1) return found[0];
    if (found.length > 1) throw new ExploreError(`"${wanted}" could be ${found.length} entry points:\n${found.slice(0, 20).map((e) => `  ${shownEntry(e)}`).join("\n")}${found.length > 20 ? `\n  and ${found.length - 20} more` : ""}\nChoose one by its place, such as ${found[0].file}:${found[0].line}`);
  }
  throw new ExploreError(`KILN knows no entry point "${wanted}". Those it knows: kiln explore entries. Any line of code works too: <file>:<line>`);
}
/** The text of a trace: enough to find the start again. */
export const titleOf = (s: Start): string => shownEntry(s);

// ── following the calls ──────────────────────────────────────────────────────────────────────────────────────

export interface Step { from: Span; to: Span; line: number }
export interface Walk {
  /** Where it enters, then every function that calls lead to without doubt, the nearest first. */
  spans: Span[];
  steps: Step[];
  /** Calls that something in this repository could answer, but the code does not say what. */
  lost: { name: string; file: string; line: number }[];
  /** The code of the entry itself. */
  start: Span;
  /** Its handler, or null when nobody can tell which it is. */
  handler: Span | null;
}
/** What belongs to a language and not to this repository, and names that nearly every list and map has: those are told last. */
const OF_THE_LANGUAGE = /^(JSON|Promise|Object|Array|Math|Number|String|Date|Reflect|Symbol|Buffer|console|process|os|sys|json|re|time|datetime|logging|fmt|strings|strconv|errors|sort|std|Vec|Option|Some|Ok|Err|Console|Convert|Enumerable|Task|Guid)(\.|::)/;
const EVERYWHERE = new Set("map filter find some every forEach reduce push pop shift slice splice join split trim replace includes indexOf keys values entries get set has add delete clear all any sort at then catch finally toString append extend items update remove insert len iter collect unwrap clone into from new of resolve reject next end once on off emit listen write close open send status json text log error warn info abort".split(" "));
const FARTHEST = 6, MOST_SPANS = 60;

export async function walkFrom(m: Material, s: Start): Promise<Walk> {
  const start: Span = { file: s.file, from: s.line, to: s.endLine, name: s.name };
  const own = async (): Promise<Span | null> => {
    if (s.handler === null) {
      if (s.handlerFile === undefined) return start;
      return { file: s.handlerFile, from: 1, to: ((await m.exact(s.handlerFile)) ?? "").replace(/\n$/, "").split("\n").length, name: s.handlerFile }; // a script: the whole file runs
    }
    if (s.handlerFile !== undefined) { const all = m.definitions.filter((d) => d.file === s.handlerFile && d.name === s.handler!.split(/\.|::/).at(-1) && d.kind !== "method"); return all.length === 1 ? spanOf(all[0]) : null; }
    // An attribute or a decorator stands before what it names.
    const under = m.definitions.filter((d) => d.file === s.file && d.name === s.handler && RUNS.has(d.kind) && d.line >= s.line && d.line - s.line < 40).sort((a, b) => a.line - b.line)[0];
    if (under) return spanOf(under);
    const d = await definitionOf(m, s.file, s.handler);
    return d ? spanOf(d) : null;
  };
  const handler = await own(), spans: Span[] = [], steps: Step[] = [], lost: Walk["lost"] = [], names = new Set(m.definitions.filter((d) => RUNS.has(d.kind)).map((d) => d.name));
  const calls = new Map<string, { name: string; line: number }[]>();
  const callsIn = async (file: string): Promise<{ name: string; line: number }[]> => { let c = calls.get(file); if (!c) { const r = readerFor(file), t = r ? await m.exact(file) : null; calls.set(file, (c = r && t !== null ? r.read(file, t).calls : [])); } return c; };
  let round = handler ? [handler] : [];
  const seen = new Set(round.map(keyOf));
  for (let far = 0; round.length > 0 && far <= FARTHEST; far++) {
    const next: Span[] = [];
    for (const span of round) {
      if (spans.length >= MOST_SPANS) break;
      spans.push(span);
      const whole = span.from === 1 && !m.definitions.some((d) => d.file === span.file && d.line === 1 && d.endLine === span.to), inner = whole ? m.definitions.filter((d) => d.file === span.file && RUNS.has(d.kind)) : [];
      for (const c of (await callsIn(span.file)).filter((x) => within(span, span.file, x.line) && !inner.some((d) => x.line > d.line && x.line <= d.endLine))) {
        const d = await definitionOf(m, span.file, c.name), last = c.name.split(/\.|::/).at(-1)!;
        if (!d) { if (names.has(last) && !OF_THE_LANGUAGE.test(c.name) && !lost.some((l) => l.name === c.name && l.file === span.file)) lost.push({ name: c.name, file: span.file, line: c.line }); continue; }
        if (!RUNS.has(d.kind)) continue; // a class that is made, mostly an error: no step of its own
        const to = spanOf(d);
        if (keyOf(to) === keyOf(span)) continue;
        if (!steps.some((x) => keyOf(x.from) === keyOf(span) && keyOf(x.to) === keyOf(to))) steps.push({ from: span, to, line: c.line });
        if (!seen.has(keyOf(to))) { seen.add(keyOf(to)); next.push(to); }
      }
    }
    round = next;
  }
  const common = (l: Walk["lost"][number]): number => Number(EVERYWHERE.has(l.name.split(/\.|::/).at(-1)!));
  return { spans, steps, lost: lost.sort((a, b) => common(a) - common(b)), start, handler };
}

/** The code along the way, nearest first, in at most `chars` characters; and what KILN found about the calls. */
export async function firstSteps(m: Material, k: Keeping, s: Start, w: Walk, chars: number): Promise<string> {
  const out: string[] = [];
  let left = chars;
  for (const span of [...(w.handler && keyOf(w.handler) === keyOf(w.start) ? [] : [w.start]), ...w.spans]) {
    const lines = ((await m.text(span.file)) ?? "").split("\n").slice(span.from - 1, span.to), most = Math.max(1200, chars / 3);
    let text = lines.join("\n");
    if (text.length > most) text = text.slice(0, Math.max(text.lastIndexOf("\n", most), 0));
    if (text === "" || text.length > left) continue;
    left -= text.length + 80;
    out.push(give(k, { type: "code", name: `code:${span.file}`, text, first: span.from, commit: m.commit, about: span.name }));
  }
  const calls = w.steps.slice(0, 20).map((x) => `- ${x.from.name} calls ${x.to.name} (${at(x.to)})`), lost = w.lost.slice(0, 15).map((l) => `- ${l.name} in ${l.file}`);
  return [
    `Follow this from where it enters to where it ends: ${withholdSecrets(titleOf(s)).text}`,
    `The code that KILN found on the way:\n\n${out.join("\n\n") || "none"}`,
    calls.length > 0 ? `Calls that KILN could follow:\n${calls.join("\n")}` : "KILN could follow no call from here.",
    lost.length > 0 ? `Calls where KILN could not tell what they lead to. Search for them if the path goes on there:\n${lost.join("\n")}` : "",
    `This is a trace, so your JSON object has \`steps\` instead of \`claims\`, in the order in which they happen:

{"answer": "two or three plain sentences: what happens, and how it ends",
 "steps": [
   {"does": "handles", "target": "what is handled, read, written or sent to", "text": "one plain sentence", "source": 1, "quote": "exact words from that text"},
   {"does": "reads", "target": "…", "text": "…", "source": 2, "quote": "…", "why": "only if no call leads here: why you think that this comes next"}],
 "unknown": ["where the trail is lost, and why it ends"]}

\`does\` is one of: ${DOES.join(", ")}. "applies" is a rule or a calculation, "sends" anything that is set off elsewhere, "fails" what happens when something goes wrong. Give at most six steps, those that matter most, and only steps in program code.`,
  ].filter(Boolean).join("\n\n");
}

// ── the model's steps, checked ───────────────────────────────────────────────────────────────────────────────

const NO_CALL = "KILN found no call that leads here from the steps before it";
export interface Traced { claims: Claim[]; trace: Trace }
export async function checkTrace(reply: Reply | null, s: Start, w: Walk, c: { material: Material; read: SourceRow[]; corrections: Correction[] }): Promise<Traced> {
  const m = c.material, claims: Claim[] = [], boxes: Span[] = [], links: Trace["links"] = [];
  const box = (x: Span): number => { const i = boxes.findIndex((b) => keyOf(b) === keyOf(x)); return i >= 0 ? i : boxes.push(x) - 1; };
  const link = (from: Span, to: Span, measured: boolean): void => { const a = box(from), b = box(to); if (a !== b && !links.some((l) => l.from === a && l.to === b)) links.push({ from: a, to: b, measured }); };
  const measured = async (text: string, file: string, line: number): Promise<void> => { claims.push({ text: withholdSecrets(text).text, label: "measured", state: "confirmed", citations: [{ file, from: line, to: line, commit: m.commit, digest: passageOf(file, (await m.exact(file)) ?? "", line, line).digest }], leads: true }); };

  box(w.start);
  const reached = new Map<string, Span>([[keyOf(w.start), w.start]]);
  if (w.handler && keyOf(w.handler) !== keyOf(w.start)) {
    await measured(s.handler === null ? `${s.name} runs ${w.handler.file}.` : `${s.name} is handled by ${w.handler.name}, defined at ${at(w.handler)}.`, s.file, s.line);
    link(w.start, w.handler, true);
    reached.set(keyOf(w.handler), w.handler);
  }
  /** The shortest way over calls that KILN found, from anything already reached. */
  const way = (to: Span): Step[] | null => {
    const from = new Map<string, Step | null>([...reached.keys()].map((k) => [k, null])), queue = [...reached.values()];
    for (const x of queue) {
      if (keyOf(x) === keyOf(to)) { const out: Step[] = []; for (let s1 = from.get(keyOf(x)); s1; s1 = from.get(keyOf(s1.from))) out.unshift(s1); return out; }
      for (const n of w.steps) if (keyOf(n.from) === keyOf(x) && !from.has(keyOf(n.to))) { from.set(keyOf(n.to), n); queue.push(n.to); }
    }
    return null;
  };
  const holding = (file: string, a: number, b: number): Span => {
    const narrow = (all: Span[]): Span | undefined => all.filter((x) => within(x, file, a, b)).sort((x, y) => x.to - x.from - (y.to - y.from))[0];
    return narrow([...w.spans, w.start]) ?? narrow(m.definitions.filter((d) => RUNS.has(d.kind)).map(spanOf)) ?? { file, from: a, to: b, name: `${file}:${a}` };
  };
  let before: Span = w.handler ?? w.start;
  const unhandled = w.handler === null ? `KILN could not tell which code "${s.handler}" is` : undefined;
  for (const raw of reply?.claims ?? []) {
    const { fact: _fact, ...rest } = raw, [claim] = await checkReply({ answer: "", claims: [rest], unknown: [] }, { ...c, always: [] });
    if (!claim) continue;
    const does = DOES.find((d) => d === raw.does), target = typeof raw.target === "string" ? withholdSecrets(raw.target.replace(/\s+/g, " ").trim()).text.slice(0, 120) : "", step = { ...(does ? { does } : {}), ...(target ? { target } : {}) };
    if (claim.state !== "confirmed" || claim.label === "from a person") { claims.push({ ...claim, ...(claim.label === "from a person" ? {} : { step }) }); continue; }
    const place = claim.citations.find((x) => "file" in x);
    if (!place || !("file" in place)) { claims.push({ ...claim, state: "not confirmed", citations: [], why: "a step needs a place in the code, and this one has none", step }); continue; }
    const here = holding(place.file, place.from, place.to), steps = way(here), reason = typeof raw.why === "string" ? withholdSecrets(raw.why.replace(/\s+/g, " ").trim()).text.slice(0, 300) : "";
    let gap: string | undefined;
    if (steps === null) {
      gap = `${unhandled && reached.size === 1 ? unhandled : NO_CALL}${reason ? `. The model's reason: ${reason}` : ""}`;
      link(before, here, false);
    } else for (const x of steps) {
      await measured(`${x.from.name} calls ${x.to.name}, defined at ${at(x.to)}.`, x.from.file, x.line);
      link(x.from, x.to, true);
      reached.set(keyOf(x.to), x.to);
    }
    // After a gap the calls that lead on from here count again, but only from here.
    if (!reached.has(keyOf(here))) { reached.set(keyOf(here), here); if (!w.spans.some((x) => keyOf(x) === keyOf(here))) { const more = await walkFrom(m, { kind: "place", name: here.name, file: here.file, line: here.from, endLine: here.to, handler: null }); w.steps.push(...more.steps); w.spans.push(...more.spans); } }
    box(here);
    before = here;
    claims.push({ ...claim, step, ...(gap ? { gap } : {}) });
    // The step is the call itself: then what it calls has been reached too.
    for (const x of w.steps.filter((y) => keyOf(y.from) === keyOf(here) && y.line >= place.from && y.line <= place.to && !reached.has(keyOf(y.to)) && new RegExp(`(?<![\\w$])${y.to.name.replace(/[$]/g, "\\$&")}(?![\\w$])`).test(`${claim.text} ${target}`))) {
      await measured(`${x.from.name} calls ${x.to.name}, defined at ${at(x.to)}.`, x.from.file, x.line);
      link(x.from, x.to, true);
      reached.set(keyOf(x.to), x.to);
    }
  }
  const passed = (x: { file: string; line: number }): boolean => [...reached.values()].some((r) => within(r, x.file, x.line));
  const stopped: string[] = [];
  if (unhandled) stopped.push(unhandled);
  const lost = w.lost.filter(passed);
  if (lost.length > 0) stopped.push(`the code does not say which code these calls lead to: ${lost.slice(0, 5).map((l) => `${l.name} (${l.file}:${l.line})`).join(", ")}${lost.length > 5 ? " and others" : ""}`);
  const on = w.steps.filter((x) => reached.has(keyOf(x.from)) && !reached.has(keyOf(x.to)));
  if (on.length > 0) stopped.push(`not followed: ${[...new Set(on.map((x) => `${x.to.name} (${at(x.to)})`))].slice(0, 5).join(", ")}${on.length > 5 ? " and others" : ""}`);
  if (stopped.length === 0) stopped.push("no other call leads from these steps to code of this repository");
  return { claims, trace: { start: { kind: s.kind, name: withholdSecrets(s.name).text, file: s.file, line: s.line }, stopped, boxes: boxes.map((b) => ({ name: withholdSecrets(b.name).text, file: b.file, line: b.from })), links } };
}

/** What KILN found by itself, down to the third call: for when there is no model, or it gave no answer. */
export function outlineOf(s: Start, w: Walk): Trace {
  const boxes = [w.start], links: Trace["links"] = [], far = new Map([[keyOf(w.start), 0]]);
  const add = (from: Span, to: Span): void => { const a = boxes.findIndex((b) => keyOf(b) === keyOf(from)); let b = boxes.findIndex((x) => keyOf(x) === keyOf(to)); if (b < 0) { b = boxes.push(to) - 1; far.set(keyOf(to), far.get(keyOf(from))! + 1); links.push({ from: a, to: b, measured: true }); } };
  if (w.handler && keyOf(w.handler) !== keyOf(w.start)) add(w.start, w.handler);
  for (const x of w.steps) if ((far.get(keyOf(x.from)) ?? 9) < 4 && boxes.length < 40) add(x.from, x.to);
  return { start: { kind: s.kind, name: withholdSecrets(s.name).text, file: s.file, line: s.line }, stopped: w.handler === null ? [`KILN could not tell which code "${s.handler}" is`] : [], boxes: boxes.map((b) => ({ name: withholdSecrets(b.name).text, file: b.file, line: b.from })), links };
}

// ── the drawing ──────────────────────────────────────────────────────────────────────────────────────────────

/** For a page. A dotted line is a gap. */
export const drawn = (t: Trace): string => drawing(t.boxes.map((b, i) => ({ key: String(i), text: i === 0 ? t.start.name : b.name, shape: i === 0 ? "group" : "step" })), t.links.map((l) => ({ from: String(l.from), to: String(l.to), ...(l.measured ? {} : { dotted: true, text: "not found in the code" }) })));
/** For a terminal: the same as a tree. */
export function treeOf(t: Trace): string[] {
  const out: string[] = [], done = new Set<number>();
  const put = (i: number, indent: string, head: string, gap: boolean): void => {
    const b = t.boxes[i], again = done.has(i);
    out.push(`${head}${gap ? "? " : ""}${i === 0 ? t.start.name : b.name}  ${b.file}:${b.line}${again ? "  (above)" : ""}`);
    if (again) return;
    done.add(i);
    const next = t.links.filter((l) => l.from === i);
    next.forEach((l, n) => { const last = n === next.length - 1; put(l.to, `${indent}${last ? "   " : "│  "}`, `${indent}${last ? "└─ " : "├─ "}`, !l.measured); });
  };
  put(0, "", "", false);
  return out;
}
