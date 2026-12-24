// r60 T063 (FR-044, research.md R17): a picture laid out: boxes, lines and text with positions, and nothing else. The browser only draws it. Pure: the same source gives the same scene on every machine, so the width of a
// text is reckoned from its characters and never measured. Every text has a place of its own, the words on an arrow too: that is what keeps them from covering each other.
import type { Flow, FlowNode, Outline, Part, Picture, Sequence, Shape } from "./source.ts";

export type Look = "block" | "quiet" | "note" | "screen" | "field" | "button" | "image" | "card" | "mark";
export type Item =
  | { kind: "box"; x: number; y: number; w: number; h: number; shape: Shape; look: Look }
  | { kind: "line"; points: [number, number][]; line: "solid" | "dashed" | "thick"; /** At the last point. */ arrow: boolean; quiet: boolean }
  /** `x`, `y`, `w` and `h` are the room it has; each line is LINE times its size high. */
  | { kind: "text"; x: number; y: number; w: number; h: number; lines: string[]; size: number; strong: boolean; quiet: boolean; align: "start" | "middle"; on: Look | null };
export interface Scene { width: number; height: number; items: Item[] }
export const LINE = 1.35;
const EDGE = 16;

const wide = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\u{1f000}-\u{1ffff}\u{20000}-\u{3ffff}]/u;
const of = (c: string): number => (wide.test(c) ? 1.1 : /[ilj.,:;'|!]/.test(c) ? 0.32 : /[ftr()\-" ]/.test(c) ? 0.42 : /[mwMW@%—]/.test(c) ? 0.95 : /\p{Lu}/u.test(c) ? 0.74 : 0.6);
/** On the generous side: a font that is a little wider still fits. */
const widthOf = (s: string, size: number, strong = false): number => [...s].reduce((n, c) => n + of(c), 0) * size * (strong ? 1.06 : 1);
function wrap(text: string, most: number, size: number, strong = false): string[] {
  const out: string[] = [];
  let line = "";
  for (let word of text.split(" ")) {
    if (line && widthOf(`${line} ${word}`, size, strong) <= most) { line = `${line} ${word}`; continue; }
    if (line) out.push(line);
    while (widthOf(word, size, strong) > most) { let n = [...word].length; while (n > 1 && widthOf([...word].slice(0, n).join(""), size, strong) > most) n--; out.push([...word].slice(0, n).join("")); word = [...word].slice(n).join(""); }
    line = word;
  }
  return line ? [...out, line] : out;
}
interface Words { lines: string[]; w: number; h: number; size: number; strong: boolean }
const words = (text: string, most: number, size = 14, strong = false): Words => { const lines = wrap(text, most, size, strong); return { lines, w: Math.ceil(Math.max(...lines.map((l) => widthOf(l, size, strong)))), h: Math.ceil(lines.length * size * LINE), size, strong }; };
const put = (t: Words, x: number, y: number, o: { w?: number; align?: "start" | "middle"; quiet?: boolean; on?: Look | null } = {}): Item => ({ kind: "text", x, y, w: o.w ?? t.w, h: t.h, lines: t.lines, size: t.size, strong: t.strong, quiet: o.quiet ?? false, align: o.align ?? "start", on: o.on ?? null });

export const makeScene = (p: Picture): Scene => framed(p.form === "flow" ? flowItems(p) : p.form === "sequence" ? sequenceItems(p) : p.form === "mockup" ? mockupItems(p) : infographicItems(p));
/** Moved so that everything stands inside, with an edge around it. */
function framed(items: Item[]): Scene {
  const xs = items.flatMap((i) => (i.kind === "line" ? i.points.map((p) => p[0]) : [i.x, i.x + i.w])), ys = items.flatMap((i) => (i.kind === "line" ? i.points.map((p) => p[1]) : [i.y, i.y + i.h]));
  const [dx, dy] = [EDGE - Math.min(...xs), EDGE - Math.min(...ys)], r = Math.round;
  return {
    width: r(Math.max(...xs) + dx + EDGE), height: r(Math.max(...ys) + dy + EDGE),
    items: items.map((i) => (i.kind === "line" ? { ...i, points: i.points.map(([x, y]) => [r(x + dx), r(y + dy)] as [number, number]) } : { ...i, x: r(i.x + dx), y: r(i.y + dy), w: r(i.w), h: r(i.h) })),
  };
}

// A flow: boxes in ranks along the direction. An arrow that passes a rank, and the words of an arrow, have a place in that rank like a box.
interface Cell { node?: FlowNode; label?: Words; /** Along the direction, and across it. */ long: number; broad: number; rank: number; at: number; before: Cell[]; after: Cell[] }
function flowItems(f: Flow): Item[] {
  const across = f.dir === "TB" || f.dir === "BT";
  const cell = (w: number, h: number, rank: number, more: Partial<Cell> = {}): Cell => ({ long: across ? h : w, broad: across ? w : h, rank, at: 0, before: [], after: [], ...more });
  // which arrows lead back: those that would close a circle. Without recursion.
  const out = Map.groupBy(f.edges, (e) => e.from), state = new Map<string, "open" | "done">(), back = new Set<Flow["edges"][number]>(), order: string[] = [];
  for (const n of f.nodes) {
    if (state.has(n.id)) continue;
    const stack = [{ id: n.id, next: 0 }]; state.set(n.id, "open");
    while (stack.length > 0) {
      const top = stack.at(-1)!, e = out.get(top.id)?.[top.next++];
      if (!e) { state.set(top.id, "done"); order.unshift(top.id); stack.pop(); }
      else if (state.get(e.to) === "open") back.add(e);
      else if (!state.has(e.to)) { state.set(e.to, "open"); stack.push({ id: e.to, next: 0 }); }
    }
  }
  const forward = f.edges.map((e) => (back.has(e) ? { e, from: e.to, to: e.from } : { e, from: e.from, to: e.to }));
  const step = f.edges.some((e) => e.label) ? 2 : 1, rank = new Map(f.nodes.map((n) => [n.id, 0]));
  for (const id of order) for (const x of forward) if (x.from === id) rank.set(x.to, Math.max(rank.get(x.to)!, rank.get(id)! + step));
  const cells = new Map(f.nodes.map((n) => {
    const t = words(n.label, n.shape === "decision" ? 110 : 150, 14, true);
    const [w, h] = n.shape === "decision" ? [Math.max(96, t.w * 1.7 + 8), t.h * 2.43 + 8] : [Math.max(88, t.w + 32), t.h + (n.shape === "store" ? 36 : 24)];
    return [n.id, cell(w, h, rank.get(n.id)!, { node: n, label: t })];
  }));
  const all = [...cells.values()];
  const chains = forward.map(({ e, from, to }) => {
    const [a, b] = [cells.get(from)!, cells.get(to)!], middle = e.label ? a.rank + Math.floor((b.rank - a.rank) / 2) : -1, chain = [a];
    for (let r = a.rank + 1; r < b.rank; r++) { const t = r === middle ? words(e.label, 130, 12) : undefined; chain.push(t ? cell(t.w + 12, t.h + 4, r, { label: t }) : cell(8, 8, r)); }
    chain.push(b); all.push(...chain.slice(1, -1));
    for (let i = 1; i < chain.length; i++) { chain[i - 1].after.push(chain[i]); chain[i].before.push(chain[i - 1]); }
    return { e, chain, back: back.has(e) };
  });
  const ranks: Cell[][] = Array.from({ length: Math.max(...all.map((c) => c.rank)) + 1 }, () => []);
  for (const c of all) ranks[c.rank].push(c);
  // the order in each rank: where its neighbours are, a few times forth and back
  const mean = (cs: Cell[], own: number): number => (cs.length === 0 ? own : cs.reduce((n, c) => n + c.at, 0) / cs.length);
  for (const r of ranks) r.forEach((c, i) => { c.at = i; });
  for (let pass = 0; pass < 8; pass++) for (const r of pass % 2 ? ranks.toReversed() : ranks) {
    const want = new Map(r.map((c) => [c, mean(pass % 2 ? c.after : c.before, c.at)]));
    r.sort((a, b) => want.get(a)! - want.get(b)!); r.forEach((c, i) => { c.at = i; });
  }
  // the places across: as near to the neighbours as the order and the sizes allow
  const apart = (a: Cell, b: Cell): number => (a.broad + b.broad) / 2 + (a.node && b.node ? 28 : 18);
  const place = (r: Cell[], want: number[]): void => {
    let sum = 0; const offset = r.map((c, i) => (sum += i === 0 ? 0 : apart(r[i - 1], c))), groups: { total: number; n: number }[] = [];
    want.forEach((w, i) => { groups.push({ total: w - offset[i], n: 1 }); while (groups.length > 1 && groups.at(-2)!.total / groups.at(-2)!.n > groups.at(-1)!.total / groups.at(-1)!.n) { const g = groups.pop()!; groups.at(-1)!.total += g.total; groups.at(-1)!.n += g.n; } });
    let i = 0; for (const g of groups) for (let k = 0; k < g.n; k++, i++) r[i].at = g.total / g.n + offset[i];
  };
  for (const r of ranks) place(r, r.map(() => 0));
  for (let pass = 0; pass < 12; pass++) for (const r of pass % 2 ? ranks.toReversed() : ranks) place(r, r.map((c) => mean(pass === 11 ? [...c.before, ...c.after] : pass % 2 ? c.after : c.before, c.at)));
  const starts: number[] = [], sizes = ranks.map((r) => Math.max(0, ...r.map((c) => c.long)));
  let along = 0; for (const s of sizes) { starts.push(along); along += s + (step === 2 ? 26 : 40); }
  const flip = f.dir === "RL" || f.dir === "BT";
  const point = (l: number, b: number): [number, number] => { const m = flip ? -l : l; return across ? [b, m] : [m, b]; };
  const middle = (c: Cell): number => starts[c.rank] + sizes[c.rank] / 2;
  const items: Item[] = [];
  for (const { e, chain, back: turned } of chains) {
    const pieces: [number, number][][] = [[]];
    chain.forEach((c, i) => {
      const [a, z, m] = [starts[c.rank], starts[c.rank] + sizes[c.rank], middle(c)];
      if (i > 0) { pieces.at(-1)!.push(point(a, c.at)); if (c.label) pieces.at(-1)!.push(point(m - c.long / 2, c.at)); }
      if (i < chain.length - 1) { if (c.label && i > 0) pieces.push([]); if (c.label) pieces.at(-1)!.push(point(m + c.long / 2, c.at)); pieces.at(-1)!.push(point(z, c.at)); }
    });
    const drawn = turned ? pieces.toReversed().map((p) => p.toReversed()) : pieces;
    drawn.forEach((points, i) => items.push({ kind: "line", points: points.filter((p, k) => k === 0 || p[0] !== points[k - 1][0] || p[1] !== points[k - 1][1]), line: e.line, arrow: e.arrow && i === drawn.length - 1, quiet: false }));
  }
  for (const c of all) {
    if (!c.label) continue;
    const [x, y] = point(middle(c), c.at), [w, h] = across ? [c.broad, c.long] : [c.long, c.broad];
    if (c.node) items.push({ kind: "box", x: x - w / 2, y: y - h / 2, w, h, shape: c.node.shape, look: c.node.shape === "decision" ? "quiet" : "block" });
    items.push(put(c.label, x - c.label.w / 2, y - c.label.h / 2 + (c.node?.shape === "store" ? 5 : 0), { align: "middle", quiet: !c.node, on: c.node ? (c.node.shape === "decision" ? "quiet" : "block") : null }));
  }
  return items;
}

// A sequence: who takes part side by side, each step in a row of its own.
function sequenceItems(s: Sequence): Item[] {
  const index = new Map(s.who.map((w, i) => [w.id, i])), heads = s.who.map((w) => words(w.label, 130, 14, true)), boxes = heads.map((t) => Math.max(88, t.w + 28));
  const gaps = boxes.map((b, i) => (i === 0 ? 0 : (boxes[i - 1] + b) / 2 + 28));
  const steps = s.steps.map((x) => ({ x, t: words(x.text, x.kind === "note" ? 190 : 200, 13) }));
  const need = (a: number, b: number, n: number): void => { const has = gaps.slice(a + 1, b + 1).reduce((m, g) => m + g, 0); if (b < gaps.length && has < n) gaps[b] += n - has; };
  for (const { x, t } of steps) if (x.kind === "message") { const [a, b] = [index.get(x.from)!, index.get(x.to)!]; if (a === b) need(a, a + 1, t.w + 64); else need(Math.min(a, b), Math.max(a, b), t.w + 36); }
  let sum = 0; const at = gaps.map((g) => (sum += g)), high = Math.max(...heads.map((t) => t.h)) + 24;
  const items: Item[] = [];
  let y = high + 20;
  for (const { x, t } of steps) {
    if (x.kind === "note") {
      const own = x.who.map((w) => at[index.get(w)!]), [from, to] = [Math.min(...own), Math.max(...own)], w = Math.max(t.w + 24, x.side === "over" && to > from ? to - from + 48 : 0);
      const left = x.side === "left" ? from - w - 12 : x.side === "right" ? to + 12 : (from + to) / 2 - w / 2;
      items.push({ kind: "box", x: left, y, w, h: t.h + 16, shape: "box", look: "note" }, put(t, left + 12, y + 8, { w: w - 24, align: "middle", on: "note" }));
      y += t.h + 32; continue;
    }
    const [a, b] = [at[index.get(x.from)!], at[index.get(x.to)!]], line = x.dashed ? "dashed" as const : "solid" as const;
    if (a === b) { const h = Math.max(24, t.h); items.push({ kind: "line", points: [[a, y], [a + 34, y], [a + 34, y + h], [a, y + h]], line, arrow: x.arrow, quiet: false }, put(t, a + 44, y + (h - t.h) / 2)); y += h + 22; continue; }
    items.push(put(t, (a + b) / 2 - t.w / 2, y, { align: "middle" }), { kind: "line", points: [[a, y + t.h + 6], [b, y + t.h + 6]], line, arrow: x.arrow, quiet: false });
    y += t.h + 28;
  }
  const lives: Item[] = at.map((x) => ({ kind: "line", points: [[x, high], [x, y]], line: "dashed", arrow: false, quiet: true }));
  return [...lives, ...items, ...heads.flatMap((t, i): Item[] => [{ kind: "box", x: at[i] - boxes[i] / 2, y: 0, w: boxes[i], h: high, shape: "box", look: "block" }, put(t, at[i] - t.w / 2, (high - t.h) / 2, { align: "middle", on: "block" })])];
}

/** One part of a mock-up, as wide as it is given. Returns how high it is. */
function drawPart(p: Part, x: number, y: number, w: number, items: Item[]): number {
  const box = (h: number, look: Look, shape: Shape = "box"): void => { items.push({ kind: "box", x, y, w, h, shape, look }); };
  if (p.kind === "row") { const each = (w - 10 * (p.parts.length - 1)) / p.parts.length; return Math.max(...p.parts.map((q, i) => drawPart(q, x + i * (each + 10), y, each, items))); }
  if (p.kind === "list") {
    const t = words(p.text, w, 12, true); items.push(put(t, x, y, { quiet: true }));
    let h = t.h + 6;
    for (const q of p.parts) { const i = words(q.text, w - 24); items.push({ kind: "box", x, y: y + h, w, h: i.h + 18, shape: "box", look: "card" }, put(i, x + 12, y + h + 9, { on: "card" })); h += i.h + 24; }
    return h - 6;
  }
  if (p.kind === "field") { const t = words(p.text, w, 12, true); items.push(put(t, x, y)); items.push({ kind: "box", x, y: y + t.h + 4, w, h: 36, shape: "box", look: "field" }); return t.h + 40; }
  if (p.kind === "choice") { const t = words(p.text, w - 26); items.push({ kind: "box", x, y: y + 1, w: 16, h: 16, shape: "box", look: "field" }, put(t, x + 26, y)); return t.h; }
  if (p.kind === "button") { const t = words(p.text, w - 20, 14, true); box(t.h + 20, "button"); items.push(put(t, x + 10, y + 10, { w: w - 20, align: "middle", on: "button" })); return t.h + 20; }
  if (p.kind === "picture") { const t = words(p.text, w - 24, 12); box(t.h + 60, "image"); items.push(put(t, x + 12, y + 30, { w: w - 24, align: "middle", quiet: true, on: "image" })); return t.h + 60; }
  const t = p.kind === "heading" ? words(p.text, w, 18, true) : words(p.text, w); items.push(put(t, x, y)); return t.h;
}
function mockupItems(o: Outline): Item[] {
  const items: Item[] = [], frames: { x: number; h: number }[] = [], W = 280;
  o.parts.forEach((s, i) => {
    const x = i * (W + 28), t = words(s.text, W - 32, 13, true); items.push(put(t, x + 16, 12, { on: "screen" }));
    let y = 12 + t.h + 10; const rule = y; y += 16;
    for (const p of s.parts) y += drawPart(p, x + 16, y, W - 32, items) + 14;
    items.push({ kind: "line", points: [[x, rule], [x + W, rule]], line: "solid", arrow: false, quiet: true });
    frames.push({ x, h: Math.max(y + 2, 200) });
  });
  const h = Math.max(...frames.map((f) => f.h));
  return [...frames.map((f): Item => ({ kind: "box", x: f.x, y: 0, w: W, h, shape: "box", look: "screen" })), ...items];
}

function infographicItems(o: Outline): Item[] {
  const W = 640, items: Item[] = [], title = words(o.parts[0].text, W, 26, true);
  items.push(put(title, 0, 0));
  let y = title.h + 24;
  /** Cards side by side, all as high as the highest. */
  const cards = (ps: Part[], draw: (p: Part, x: number, w: number, i: number, out: Item[]) => number): void => {
    for (let i = 0; i < ps.length;) {
      const left = ps.length - i, n = left === 4 ? 2 : Math.min(3, left), w = (W - 16 * (n - 1)) / n, own: Item[] = [];
      const h = Math.max(...ps.slice(i, i + n).map((p, k) => draw(p, k * (w + 16), w, i + k, own)));
      for (let k = 0; k < n; k++) items.push({ kind: "box", x: k * (w + 16), y, w, h, shape: "box", look: "card" });
      items.push(...own); y += h + 16; i += n;
    }
  };
  const card = (p: Part, x: number, w: number, out: Item[]): number => { let h = 16; for (const [i, t] of [words(p.text, w - 32, p.kind === "number" ? 30 : 16, true), ...p.parts.map((q) => words(q.text, w - 32))].entries()) { out.push(put(t, x + 16, y + h, { on: "card", quiet: i > 0 })); h += t.h + 8; } return h + 8; };
  for (let i = 1; i < o.parts.length;) {
    const p = o.parts[i];
    if (p.kind === "steps") {
      const t = words(p.text, W, 16, true); y += 8; items.push(put(t, 0, y)); y += t.h + 10; i++;
      cards(p.parts, (q, x, w, n, out) => { const s = words(q.text, w - 68); const h = Math.max(28, s.h) + 28; out.push({ kind: "box", x: x + 14, y: y + 14, w: 28, h: 28, shape: "round", look: "mark" }, put(words(String(n + 1), 28, 14, true), x + 14, y + 18, { w: 28, align: "middle", on: "mark" }), put(s, x + 52, y + 18, { on: "card" })); return h; });
      continue;
    }
    let end = i; while (end < o.parts.length && o.parts[end].kind !== "steps") end++;
    cards(o.parts.slice(i, end), (q, x, w, _n, out) => card(q, x, w, out)); i = end;
  }
  return items;
}

/** The picture in words, one line for each thing it shows: for a screen reader, and for the terminal. */
export function sayPicture(p: Picture): string[] {
  if (p.form === "flow") {
    const name = new Map(p.nodes.map((n) => [n.id, n.label])), linked = new Set(p.edges.flatMap((e) => [e.from, e.to]));
    return [...p.edges.map((e) => `${name.get(e.from)} ${e.arrow ? "→" : "—"} ${name.get(e.to)}${e.label ? `: ${e.label}` : ""}`), ...p.nodes.filter((n) => !linked.has(n.id)).map((n) => n.label)];
  }
  if (p.form === "sequence") { const name = new Map(p.who.map((w) => [w.id, w.label])); return p.steps.length === 0 ? p.who.map((w) => w.label) : p.steps.map((s) => (s.kind === "message" ? `${name.get(s.from)} → ${name.get(s.to)}: ${s.text}` : `Note, ${s.who.map((w) => name.get(w)).join(" and ")}: ${s.text}`)); }
  const say = (q: Part, depth: number): string[] => [...(q.text ? [`${"  ".repeat(depth)}${q.kind}: ${q.text}`] : []), ...q.parts.flatMap((r) => say(r, q.text ? depth + 1 : depth))];
  return p.parts.flatMap((q) => say(q, 0));
}
