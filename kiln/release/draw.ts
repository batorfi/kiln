// r70 T005 (FR-010, research R5): the diagrams of the documentation, with one look. A file holds its own colours for light and dark. usage: node release/draw.ts [<folder>]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Kind = "box" | "kiln" | "you" | "judge";
const escape = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const STYLE = `text{font:13.5px Inter,system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;fill:#14201F}.m{fill:#56625F;font-size:12.5px}.h{font-weight:650}.c{text-anchor:middle}.back{fill:#FAF8F3}.box{fill:#FFFFFF;stroke:#7F8985}.kiln{fill:#DCEEEA;stroke:#0F766E}.you{fill:#FBEBCB;stroke:#8A4B04}.judge{fill:#ECE5F9;stroke:#5B33B0}.l{stroke:#56625F;fill:none;stroke-width:1.4}.a{fill:#56625F}
@media (prefers-color-scheme:dark){text{fill:#E9EFEC}.m{fill:#9DB1AC}.back{fill:#0B1514}.box{fill:#152624;stroke:#5E7873}.kiln{fill:#16403B;stroke:#2DD4BF}.you{fill:#3A2A0E;stroke:#F2B24A}.judge{fill:#2A1F4A;stroke:#C2A9F5}.l{stroke:#9DB1AC}.a{fill:#9DB1AC}}`;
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
};

export function draw(folder: string): string[] { mkdirSync(folder, { recursive: true }); return Object.entries(DRAWINGS).map(([name, make]) => { const at = join(folder, `${name}.svg`); writeFileSync(at, make()); return at; }); }
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const at of draw(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "../../docs/site/pictures"))) console.log(at);
