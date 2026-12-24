// r60 T062 (FR-044, research.md R17): the source of a picture, read. A named part of Mermaid (flowcharts, sequence diagrams) and two short outlines of KILN's own. Pure: text in, a picture or a fault out. What is not in the
// named part is refused with its line, so that an approved page holds nothing that KILN, or an ordinary editor, might run or fetch.
export const FENCES = ["mermaid", "kiln-mockup", "kiln-infographic"] as const;
export type Fence = (typeof FENCES)[number];
export type Shape = "box" | "round" | "decision" | "store";
export interface FlowNode { id: string; label: string; shape: Shape }
export interface FlowEdge { from: string; to: string; label: string; line: "solid" | "dashed" | "thick"; arrow: boolean }
export interface Flow { form: "flow"; dir: "LR" | "RL" | "TB" | "BT"; nodes: FlowNode[]; edges: FlowEdge[] }
export type Step = { kind: "message"; from: string; to: string; text: string; dashed: boolean; arrow: boolean } | { kind: "note"; side: "over" | "left" | "right"; who: string[]; text: string };
export interface Sequence { form: "sequence"; who: { id: string; label: string }[]; steps: Step[] }
export interface Part { kind: string; text: string; parts: Part[] }
export interface Outline { form: "mockup" | "infographic"; parts: Part[] }
export type Picture = Flow | Sequence | Outline;
/** `line` counts from 1, in the source. */
export interface Fault { line: number; text: string }
export type Read = { picture: Picture } | { fault: Fault };

class Refused extends Error { readonly at: number; constructor(at: number, text: string) { super(text); this.at = at; } }
const no = (at: number, text: string): never => { throw new Refused(at, text); };
const MOST = { characters: 8000, boxes: 40, arrows: 60, people: 12, steps: 60, parts: 80, label: 120 };

const HARMFUL: [RegExp, string][] = [
  [/%%\{/, "a directive changes how a picture is drawn, and is not allowed"],
  [/<\s*[/!?a-z]/i, "HTML is not allowed in a picture"],
  [/\b[a-z][a-z0-9+.-]*:\/\/|\bwww\.|\b(?:javascript|vbscript|mailto):|\bdata:[a-z]+\//i, "an address is not allowed in a picture: name it in the text beside it"],
  [/\]\(|\[\[[^\]]*\]\]/, "a link is not allowed in a picture: put it in the text beside it"],
  [/&#?\w+;|#\w+;/, "a character code is not allowed: write the character itself"],
  [/`/, "a backtick is not allowed in a picture"],
  // eslint-disable-next-line no-control-regex
  [/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/, "it holds an invisible character"],
];
const label = (raw: string, at: number): string => { const s = raw.replace(/\s+/g, " ").trim(); return s === "" ? no(at, "a text is empty") : s.length > MOST.label ? no(at, `a text has ${s.length} characters; ${MOST.label} is the most in a picture`) : s; };

export function readPicture(fence: string, source: string): Read {
  try {
    if (source.length > MOST.characters) no(1, `the source has ${source.length} characters; ${MOST.characters} is the most`);
    const lines = source.replace(/\r\n/g, "\n").split("\n");
    lines.forEach((l, i) => { for (const [what, why] of HARMFUL) if (what.test(l)) no(i + 1, why); });
    if (fence === "kiln-mockup" || fence === "kiln-infographic") return { picture: readOutline(fence === "kiln-mockup" ? "mockup" : "infographic", lines) };
    if (fence !== "mermaid") no(1, `KILN draws no "${fence}"`);
    const rest = lines.map((l, i) => ({ at: i + 1, text: l.replace(/^\s*%%.*$/, "").trim().replace(/\s*;$/, "") })).filter((l) => l.text !== "");
    const head = rest.shift();
    if (!head) return no(1, "there is nothing in it yet");
    const flow = /^(?:flowchart|graph)\s+(LR|RL|TB|TD|BT)$/.exec(head.text);
    if (flow) return { picture: readFlow(flow[1] === "TD" ? "TB" : (flow[1] as Flow["dir"]), rest, head.at) };
    if (head.text === "sequenceDiagram") return { picture: readSequence(rest, head.at) };
    return no(head.at, `it must begin with "flowchart LR", "flowchart TB" or "sequenceDiagram", and begins with "${head.text.slice(0, 40)}"`);
  } catch (e) {
    if (e instanceof Refused) return { fault: { line: e.at, text: e.message } };
    throw e;
  }
}

type Line = { at: number; text: string };
const ID = /^[A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*/;
const QUOTED = '"([^"]*)"', BARE = '([^"\\[\\](){}|<>/\\\\][^"\\[\\](){}|<>]*)';
const SHAPES: [RegExp, Shape][] = ([["\\[\\(", "\\)\\]", "store"], ["\\(\\[", "\\]\\)", "round"], ["\\(\\(", "\\)\\)", "round"], ["\\[", "\\]", "box"], ["\\(", "\\)", "round"], ["\\{", "\\}", "decision"]] as const)
  .map(([open, close, shape]) => [new RegExp(`^${open}\\s*(?:${QUOTED}|${BARE})\\s*${close}`), shape]);
const ARROWS: [RegExp, FlowEdge["line"], boolean][] = [[/^-->/, "solid", true], [/^---(?![-ox>])/, "solid", false], [/^-\.->/, "dashed", true], [/^-\.-(?![->])/, "dashed", false], [/^==>/, "thick", true], [/^===(?![=>])/, "thick", false]];
const WORDED: [RegExp, FlowEdge["line"], boolean][] = [[/^--\s+([^-|<>"]+?)\s+-->/, "solid", true], [/^-\.\s+([^-|<>".]+?)\s+\.->/, "dashed", true], [/^==\s+([^=|<>"]+?)\s+==>/, "thick", true]];
const FLOW_ONLY = "KILN draws boxes and arrows only";
const NOT_FLOW: Record<string, string> = { subgraph: "a group of boxes is not drawn: make one picture for each group", end: '"end" cannot stand alone here', click: "a box cannot be clicked", style: "a style is not allowed: the design system decides how it looks", linkStyle: "a style is not allowed: the design system decides how it looks", classDef: "a style is not allowed: the design system decides how it looks", class: "a style is not allowed: the design system decides how it looks", direction: "the direction stands in the first line" };

function readFlow(dir: Flow["dir"], lines: Line[], first: number): Flow {
  const nodes = new Map<string, FlowNode & { named: boolean }>(), edges: FlowEdge[] = [];
  for (const { at, text } of lines) {
    const word = /^\w+/.exec(text)?.[0] ?? "";
    if (Object.hasOwn(NOT_FLOW, word) && !/^\w+\s*(?:[[({]|-->|---|-\.|==)/.test(text)) no(at, `${NOT_FLOW[word]}. ${FLOW_ONLY}`);
    let s = text;
    const node = (): string => {
      const id = ID.exec(s)?.[0] ?? no(at, `a box was expected at "${s.slice(0, 30)}"`);
      if (id.toLowerCase() === "end") no(at, '"end" has a meaning of its own in Mermaid: give the box another name');
      s = s.slice(id.length);
      let found: { label: string; shape: Shape } | undefined;
      for (const [r, shape] of SHAPES) { const m = r.exec(s); if (m) { found = { label: label(m[1] ?? m[2], at), shape }; s = s.slice(m[0].length); break; } }
      if (!found && /^[[({>]/.test(s)) no(at, `the text of "${id}" cannot be read. Write ${id}["the text"]; round, decision and store are ${id}("…"), ${id}{"…"} and ${id}[("…")]`);
      if (/^(?::::|@)/.test(s)) no(at, `a style is not allowed: the design system decides how it looks. ${FLOW_ONLY}`);
      const old = nodes.get(id);
      if (found && old?.named && (old.label !== found.label || old.shape !== found.shape)) no(at, `"${id}" is already "${old.label}"`);
      if (!old || (found && !old.named)) nodes.set(id, { id, label: found?.label ?? id, shape: found?.shape ?? "box", named: found !== undefined });
      if (nodes.size > MOST.boxes) no(at, `there are more than ${MOST.boxes} boxes: make two pictures`);
      s = s.trimStart();
      return id;
    };
    let from = node();
    while (s !== "") {
      let edge: Omit<FlowEdge, "from" | "to"> | undefined;
      for (const [r, line, arrow] of WORDED) { const m = r.exec(s); if (m) { edge = { label: label(m[1], at), line, arrow }; s = s.slice(m[0].length); break; } }
      if (!edge) for (const [r, line, arrow] of ARROWS) { const m = r.exec(s); if (m) { edge = { label: "", line, arrow }; s = s.slice(m[0].length); break; } }
      if (!edge) return no(at, `an arrow was expected at "${s.slice(0, 30)}": -->, -.-> or ==>, and ---, -.- or === without a point`);
      s = s.trimStart();
      const said = edge.label === "" ? /^\|\s*(?:"([^"|]*)"|([^"|]*))\s*\|/.exec(s) : null;
      if (said) { edge.label = label(said[1] ?? said[2], at); s = s.slice(said[0].length).trimStart(); }
      if (s === "") no(at, "an arrow leads nowhere");
      const to = node();
      if (from === to) no(at, `an arrow leads from "${from}" to itself: say it in the text`);
      edges.push({ from, to, ...edge });
      if (edges.length > MOST.arrows) no(at, `there are more than ${MOST.arrows} arrows: make two pictures`);
      from = to;
    }
  }
  if (nodes.size === 0) no(first, "there is no box in it yet");
  return { form: "flow", dir, nodes: [...nodes.values()].map(({ named: _, ...n }) => n), edges };
}

const NAME = "[A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*";
const MESSAGE = new RegExp(`^(${NAME})\\s*(-->>|->>|-->|->)\\s*(${NAME})\\s*:\\s*(.+)$`);
const NOTE = new RegExp(`^note\\s+(?:(over)\\s+(${NAME})(?:\\s*,\\s*(${NAME}))?|(left|right)\\s+of\\s+(${NAME}))\\s*:\\s*(.+)$`, "i");
const PERSON = new RegExp(`^(?:participant|actor)\\s+(${NAME})(?:\\s+as\\s+(.+))?$`, "i"); // as Mermaid reads it: in any case
function readSequence(lines: Line[], first: number): Sequence {
  const who = new Map<string, string>(), steps: Step[] = [];
  const person = (id: string, at: number): string => { if (!who.has(id)) who.set(id, id); if (who.size > MOST.people) no(at, `there are more than ${MOST.people} who take part: make two pictures`); return id; };
  for (const { at, text } of lines) {
    const p = PERSON.exec(text), m = MESSAGE.exec(text), n = NOTE.exec(text);
    if (p) { if (who.has(p[1])) no(at, `"${p[1]}" is there already: name everyone before the first message`); person(p[1], at); who.set(p[1], label((p[2] ?? p[1]).replace(/^"(.*)"$/, "$1"), at)); }
    else if (m) steps.push({ kind: "message", from: person(m[1], at), to: person(m[3], at), text: label(m[4], at), dashed: m[2].startsWith("--"), arrow: m[2].endsWith(">>") });
    else if (n) steps.push({ kind: "note", side: n[1] ? "over" : (n[4].toLowerCase() as "left" | "right"), who: [...new Set([n[2] ?? n[5], ...(n[3] ? [n[3]] : [])])].map((x) => person(x, at)), text: label(n[6], at) });
    else no(at, `this is not a message, a note or a participant: "${text.slice(0, 40)}". Write A->>B: text, Note over A: text, or participant A as Name`);
    if (steps.length > MOST.steps) no(at, `there are more than ${MOST.steps} steps: make two pictures`);
  }
  if (who.size === 0) no(first, "nobody takes part in it yet");
  return { form: "sequence", who: [...who].map(([id, l]) => ({ id, label: l })), steps };
}

/** What each word of an outline may hold. "" is the outline itself. */
const HOLDS: Record<Outline["form"], Record<string, string[]>> = {
  mockup: { "": ["screen"], screen: ["heading", "text", "field", "choice", "button", "picture", "list", "row"], row: ["field", "button", "picture", "text"], list: ["item"] },
  infographic: { "": ["title", "point", "number", "steps"], point: ["text"], number: ["text"], steps: ["step"] },
};
function readOutline(form: Outline["form"], lines: string[]): Outline {
  const holds = HOLDS[form], root: Part = { kind: "", text: "", parts: [] }, open: Part[] = [root];
  let count = 0, last = 1;
  lines.forEach((l, i) => {
    if (l.trim() === "") return;
    const at = (last = i + 1), m = /^( *)([a-z]+):(?:\s+(.*))?$/.exec(l.trimEnd());
    if (!m) return no(at, l.includes("\t") ? "it is indented with a tab: use two spaces" : `each line is a word, a colon and a text, as in "${holds[""][0]}: …"`);
    const depth = m[1].length / 2;
    if (!Number.isInteger(depth) || depth > open.length - 1) no(at, "it is indented too far: two spaces for each step inwards");
    open.length = depth + 1;
    const above = open[depth], may = holds[above.kind] ?? [], before = above.parts.at(-1);
    const parent = !may.includes(m[2]) && before && holds[before.kind]?.includes(m[2]) ? before : above; // not moved inwards, and it can only belong to the line before it
    if (!may.includes(m[2]) && parent === above) no(at, may.length === 0 ? `"${parent.kind}" holds nothing further` : `"${m[2]}" cannot stand ${parent.kind ? `in a "${parent.kind}"` : "here"}: ${may.join(", ")}`);
    const part: Part = { kind: m[2], text: m[2] === "row" && !m[3] ? "" : label(m[3] ?? "", at), parts: [] };
    if (++count > MOST.parts) no(at, `there are more than ${MOST.parts} lines: make two pictures`);
    if (parent.kind === "row" && parent.parts.length === 4) no(at, "a row holds four at most");
    parent.parts.push(part); open.push(part);
  });
  if (count === 0) no(1, "there is nothing in it yet");
  if (form === "mockup" && root.parts.length > 4) no(last, "there are more than four screens: make two pictures");
  if (form === "infographic" && (root.parts[0].kind !== "title" || root.parts.filter((p) => p.kind === "title").length > 1)) no(1, 'it begins with one "title: …"');
  const empty = (p: Part): boolean => (["list", "steps", "row"].includes(p.kind) && p.parts.length === 0) || p.parts.some(empty);
  if (empty(root)) no(last, "a list, a row or steps has nothing in it");
  return { form, parts: root.parts };
}

/** What a person calls it (FR-040). */
export const kindOf = (fence: Fence, source: string): "system" | "flow" | "mockup" | "infographic" => (fence === "kiln-mockup" ? "mockup" : fence === "kiln-infographic" ? "infographic" : /^\s*sequenceDiagram\b/m.test(source) ? "flow" : "system");
/** The building blocks it names, as a person reads them. An outline names none. */
export const namesIn = (p: Picture): string[] => [...new Set(p.form === "flow" ? p.nodes.filter((n) => n.shape !== "decision").map((n) => n.label) : p.form === "sequence" ? p.who.map((w) => w.label) : [])];
