// r70 T005 (FR-010, research R5): the diagrams of the documentation, with one look. A file holds its own colours for light and dark. usage: node release/draw.ts [<folder>]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Kind = "back" | "box" | "kiln" | "you" | "judge";
const escape = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const STYLE = `text{font:13.5px Inter,system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;fill:#14201F}.m{fill:#56625F;font-size:12.5px}.s{fill:#56625F;font-size:11.5px}.h{font-weight:650}.dash{stroke-dasharray:4 4}.c{text-anchor:middle}.e{text-anchor:end}.frame{fill:none;stroke:#7F8985}.back{fill:#FAF8F3}.box{fill:#FFFFFF;stroke:#7F8985}.kiln{fill:#DCEEEA;stroke:#0F766E}.you{fill:#FBEBCB;stroke:#8A4B04}.judge{fill:#ECE5F9;stroke:#5B33B0}.l{stroke:#56625F;fill:none;stroke-width:1.4}.a{fill:#56625F}
@media (prefers-color-scheme:dark){text{fill:#E9EFEC}.m,.s{fill:#9DB1AC}.back{fill:#0B1514}.box{fill:#152624;stroke:#5E7873}.frame{stroke:#5E7873}.kiln{fill:#16403B;stroke:#2DD4BF}.you{fill:#3A2A0E;stroke:#F2B24A}.judge{fill:#2A1F4A;stroke:#C2A9F5}.l{stroke:#9DB1AC}.a{fill:#9DB1AC}}`;
const words = (x: number, y: number, s: string, c = ""): string => `<text x="${x}" y="${y}"${c ? ` class="${c}"` : ""}>${escape(s)}</text>`;
/** A box with one or two lines of words in its middle. */
const box = (x: number, y: number, w: number, h: number, kind: Kind, a: string, b = ""): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" class="${kind}"/>${words(x + w / 2, y + h / 2 + (b ? -3 : 5), a, "c h")}${b ? words(x + w / 2, y + h / 2 + 15, b, "c m") : ""}`;
const arrow = (d: string): string => `<path d="${d}" class="l" marker-end="url(#a)"/>`;
const drawing = (w: number, h: number, title: string, parts: string[]): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -14 ${w + 32} ${h + 28}" width="${w + 32}" height="${h + 28}" role="img"><title>${escape(title)}</title><style>${STYLE}</style><defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8z" class="a"/></marker></defs><rect x="-16" y="-14" width="${w + 32}" height="${h + 28}" rx="10" class="back"/>\n${parts.join("\n")}\n</svg>\n`;

export const DRAWINGS: Record<string, () => string> = {
  "three-ways-to-work-with-a-model": () => {
    const p = [words(0, 20, "An assistant", "h"), words(0, 38, "You ask, it answers", "m"), box(160, 4, 110, 44, "you", "You ask"), arrow("M270 26H308"), box(310, 4, 130, 44, "box", "A model writes"), arrow("M440 26H478"), box(480, 4, 210, 44, "you", "You check every line"),
      words(0, 106, "An agent alone", "h"), words(0, 124, "You ask once", "m"), box(160, 90, 110, 44, "you", "You ask"), arrow("M270 112H308"), box(310, 90, 190, 44, "box", "It plans, writes, tests", "and judges itself"), arrow("M500 112H538"), box(540, 90, 150, 44, "you", "You see the end"),
      words(0, 206, "A factory", "h"), words(0, 224, "You decide on the way", "m")];
    ["Architecture", "Code", "Proof"].forEach((name, i) => {
      const x = 160 + i * 215; p.push(words(x + 50, 176, name, "c m"), box(x, 184, 100, 38, "box", "Agent"), arrow(`M${x + 50} 222V240`), box(x, 242, 100, 38, "judge", "Judge"), arrow(`M${x + 50} 280V298`), box(x, 300, 100, 38, "you", "You decide"));
      if (i < 2) p.push(arrow(`M${x + 100} 319H${x + 157}V203H${x + 213}`));
    });
    p.push(box(160, 356, 530, 32, "kiln", "The record: who decided what, when, and why"));
    return drawing(692, 390, "Three ways to work with a model", p);
  },
  "the-twelve-gates": () => {
    const gates = ["Roadmap", "Concept", "Architecture", "Experience", "Specification", "Work plan", "Implementation", "Code review", "UI review", "Verification", "Documentation", "Merge"], p: string[] = [];
    for (const [name, from, to] of [["Choose", 0, 1], ["Agree", 1, 6], ["Build and prove", 6, 10], ["Release", 10, 12]] as const) { const x = from * 100, w = (to - from) * 100 - 6; p.push(`<rect x="${x}" y="0" width="${w}" height="120" rx="10" class="kiln" style="fill-opacity:.55"/>`, words(x + w / 2, 24, name, "c h")); }
    p.push('<path d="M14 66H1180" class="l"/>');
    gates.forEach((g, i) => { const x = 47 + i * 100; p.push(`<circle cx="${x}" cy="66" r="11" class="you"/><path d="M${x - 4} 66l3 4l6-8" class="l"/>`, words(x, 100, g, "c s")); });
    return drawing(1194, 120, "The twelve gates in four groups", p);
  },
  "the-gates-one-by-one": () => {
    const rows = [["Choose", "what is built next", ["Roadmap"]], ["Agree", "before code is written", ["Concept", "Architecture", "Experience design", "Specification", "Work plan"]], ["Build and prove", "", ["Implementation", "Code review", "UI review", "Verification"]], ["Release", "", ["Documentation", "Merge"]]] as const, judged = ["Architecture", "Experience design", "Code review", "UI review", "Verification"], p: string[] = []; let y = 0, n = 0;
    for (const [name, , gates] of rows) { const h = gates.length > 3 ? 108 : 58; p.push(`<rect x="0" y="${y}" width="692" height="${h}" rx="10" class="kiln" style="fill-opacity:.4"/>`, words(16, y + 34, name, "h")); gates.forEach((g, i) => p.push(box(140 + (i % 3) * 182, y + 10 + Math.floor(i / 3) * 50, 172, 38, judged.includes(g) ? "judge" : "box", `${++n}  ${g}`))); y += h + 10; }
    p.push('<rect x="140" y="376" width="14" height="14" rx="3" class="judge"/>', words(162, 388, "a judge reads it first. At every gate a person decides", "m"));
    return drawing(692, 394, "The twelve gates, one by one", p);
  },
  "the-agentic-lifecycle": () => {
    const stages = [["Decide", "what to build", "Work that nobody asked for"], ["Agree", "what counts as done", "Everybody understands it differently"], ["Build", "step by step", "Hundreds of decisions nobody saw"], ["Check", "by somebody else", "The model says its own work is fine"], ["Remember", "what and why", "Reasons in a chat that was closed"]] as const, p = [words(100, 12, "The work", "c h"), words(480, 12, "What is lost if nobody manages it", "c h")];
    stages.forEach(([a, b, c], i) => { const y = 28 + i * 66; p.push(box(20, y, 160, 46, i === 0 || i === 1 ? "you" : i === 3 ? "judge" : "box", a, b), `<path d="M180 ${y + 23}H296" class="l dash"/>`, box(300, y, 360, 46, "back", c)); if (i < 4) p.push(arrow(`M100 ${y + 46}V${y + 64}`)); });
    p.push(arrow("M20 315H-2V51H18")); return drawing(670, 342, "The agentic lifecycle, and what is lost without management", p);
  },
  "one-requirement-through-the-work": () => {
    const p = [box(0, 62, 150, 52, "you", "FR-003", "name the holiday"), arrow("M150 88H188"), box(190, 62, 130, 52, "box", "Task 4", "in the work plan"), '<path d="M320 88H340" class="l"/>', box(360, 0, 130, 48, "box", "Code", "does it"), box(360, 128, 130, 48, "box", "Test", "shows it"), arrow("M340 88V24H358"), arrow("M340 88V152H358"), box(540, 62, 150, 52, "judge", "Judge", "compares"), arrow("M490 24H516V80H538"), arrow("M490 152H516V96H538"), arrow("M75 114V214H615V116"), words(345, 206, "measured against the requirement, and not against taste", "c m")];
    return drawing(692, 218, "One requirement through the work", p);
  },
  "kiln-on-one-page": () => {
    const p = [box(0, 0, 330, 44, "box", "Your project, in git"), box(362, 0, 330, 44, "box", "Models, on your Mac or elsewhere"), '<rect x="0" y="66" width="692" height="286" rx="12" class="frame"/>', words(18, 90, "Your workshop", "h"), '<rect x="18" y="104" width="656" height="232" rx="10" class="kiln" style="fill-opacity:.4"/>', words(36, 128, "A factory, with one feature at a time", "h"),
      box(36, 146, 150, 52, "box", "Agent", "writes"), arrow("M186 172H226"), box(228, 146, 150, 52, "judge", "Judge", "checks"), arrow("M378 172H418"), box(420, 146, 150, 52, "you", "You", "decide"), arrow("M570 172H606"), words(634, 168, "next", "c m"), words(634, 184, "gate", "c m"), arrow("M495 198V222H111V200"), words(303, 216, "sent back", "c m"),
      box(36, 244, 302, 44, "box", "Knowledge: what is true about the project"), box(354, 244, 302, 44, "box", "Record: who decided what, and why"), words(187, 308, "agents read it, and each feature adds to it", "c m"), words(505, 308, "written with every step", "c m")];
    return drawing(692, 352, "KILN on one page", p);
  },
  "workshop-factory-feature": () => {
    const factory = (x: number, name: string, now: string): string[] => [`<rect x="${x}" y="122" width="320" height="196" rx="10" class="kiln" style="fill-opacity:.4"/>`, words(x + 16, 146, name, "h"), box(x + 16, 158, 288, 40, "box", "Repository, in a copy of its own"), box(x + 16, 206, 140, 40, "box", "Knowledge"), box(x + 164, 206, 140, 40, "box", "Record"), box(x + 16, 256, 288, 48, "you", "One feature", now)];
    const p = ['<rect x="0" y="0" width="692" height="334" rx="12" class="frame"/>', words(18, 26, "Your workshop: what is common to all", "h"), ...["You", "Models", "Agents", "Bench", "Common knowledge"].map((w, i) => box([18, 120, 222, 324, 426]![i]!, 42, [94, 94, 94, 94, 248]![i]!, 40, "box", w)), words(18, 108, "Factories: one for each product", "h"), ...factory(18, "The shop's page", "“Book a table”"), ...factory(354, "The till", "“Print the daily sum”")];
    return drawing(692, 334, "Workshop, factory and feature", p);
  },
  "agents-and-judges": () => {
    const p = [box(0, 84, 130, 52, "box", "An agent", "writes"), arrow("M130 110H168"), box(170, 84, 150, 52, "box", "The work", "a document or code"), arrow("M320 96H342V56H368"), box(370, 30, 130, 52, "judge", "A judge", "only reads"), words(435, 8, "measures it against what was agreed", "c m"), arrow("M500 56H610V82"), words(560, 48, "objections", "c m"), arrow("M320 118H538"), words(430, 136, "the work itself", "c m"), box(540, 84, 150, 52, "you", "You", "decide"), arrow("M615 136V180H65V138"), words(340, 173, "sent back to the writer", "c m")];
    return drawing(692, 186, "Agents, judges and you", p);
  },
  "the-documents-of-a-feature": () => {
    const docs = [["Concept", "why", 104], ["Design", "which structure", 118], ["Experience", "which screens", 112], ["Specification", "what counts as done", 138], ["Plan, tasks", "which pieces", 112]] as const, p: string[] = []; let x = 0;
    docs.forEach(([a, b, w], i) => { p.push(box(x, 0, w, 54, i === 3 ? "you" : "box", a, b)); x += w; if (i < 4) { p.push(arrow(`M${x} 27H${x + 25}`)); x += 27; } });
    p.push(arrow("M635 54V98"), box(566, 100, 126, 54, "box", "Code and tests", "task by task"), arrow("M566 127H524"), box(382, 100, 140, 54, "judge", "Judges", "compare"), arrow("M484 54V98"), words(476, 82, "measured against it", "e m"), arrow("M382 127H340"), box(188, 100, 150, 54, "box", "Pull request", "goes to your project"));
    return drawing(692, 156, "The documents of a feature", p);
  },
  "models-and-policy": () => {
    const p = [box(0, 90, 130, 52, "box", "An agent", "has a request"), arrow("M130 116H168"), box(170, 76, 180, 80, "kiln", "The policy", "looks at every request"), arrow("M260 76V24H398"), box(400, 0, 290, 48, "box", "Stopped", "looks like a secret, or is restricted"), arrow("M350 116H398"), box(400, 92, 290, 48, "box", "A model elsewhere", "only kinds of text that you allowed"), arrow("M260 156V208H398"), box(400, 184, 290, 48, "box", "A model on your Mac", "everything else"), box(0, 262, 690, 34, "kiln", "The record: what went where, by which rule, and what it cost")];
    return drawing(692, 296, "Where a request may go", p);
  },
};

export function draw(folder: string): string[] { mkdirSync(folder, { recursive: true }); return Object.entries(DRAWINGS).map(([name, make]) => { const at = join(folder, `${name}.svg`); writeFileSync(at, make()); return at; }); }
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const at of draw(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "../../docs/site/pictures"))) console.log(at);
