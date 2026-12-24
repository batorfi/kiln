// r60 T063 (FR-044, research.md R17): the same source gives the same scene, everything stands inside it, and no text covers another.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeScene, sayPicture, type Item, type Scene } from "#knowledge/concepts/picture/scene.ts";
import { readPicture, type Fence } from "#knowledge/concepts/picture/source.ts";

const picture = (fence: Fence, source: string) => { const r = readPicture(fence, source); assert.ok("picture" in r, JSON.stringify(r)); return r.picture; };
type Box = { x: number; y: number; w: number; h: number };
const meet = (a: Box, b: Box): boolean => a.x + 1 < b.x + b.w && b.x + 1 < a.x + a.w && a.y + 1 < b.y + b.h && b.y + 1 < a.y + a.h;
const crosses = (b: Box, [x1, y1]: [number, number], [x2, y2]: [number, number]): boolean => Array.from({ length: 101 }, (_, i) => i / 100).some((t) => { const [x, y] = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]; return x > b.x + 2 && x < b.x + b.w - 2 && y > b.y + 2 && y < b.y + b.h - 2; });
/** `lines`: in a flow no line may go through a box or a text. */
function sound(s: Scene, why: string, lines = false): Scene {
  const texts = s.items.filter((i) => i.kind === "text"), boxes = s.items.filter((i) => i.kind === "box");
  for (const i of s.items) for (const [x, y] of i.kind === "line" ? i.points : [[i.x, i.y], [i.x + i.w, i.y + i.h]] as [number, number][]) assert.ok(Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= s.width && y <= s.height, `${why}: outside, ${x},${y} of ${s.width}×${s.height}`);
  texts.forEach((a, i) => { for (const b of texts.slice(i + 1)) assert.ok(!meet(a, b), `${why}: "${a.lines.join(" ")}" covers "${b.lines.join(" ")}"`); });
  if (lines) {
    boxes.forEach((a, i) => { for (const b of boxes.slice(i + 1)) assert.ok(!meet(a, b), `${why}: two boxes overlap`); });
    for (const l of s.items) if (l.kind === "line") for (let i = 1; i < l.points.length; i++) for (const b of [...boxes, ...texts]) assert.ok(!crosses(b, l.points[i - 1], l.points[i]), `${why}: a line goes through a ${b.kind}`);
  }
  return s;
}
const FLOW = 'flowchart LR\n capture["Capture"] --> queue[("Kept on the phone")] -->|when online| sync["Sync"]\n sync --> ask{Same note?}\n ask -- yes --> both["Keep both"]\n ask -- no --> office["Office"]\n both --> office\n office -.-> capture';
const SEQUENCE = "sequenceDiagram\n participant I as Inspector\n participant P as Phone\n participant O as Office\n I->>P: Record a defect\n P->>P: Keep the note until the office has confirmed that it has it\n Note over P,O: No signal for hours\n P->>O: Send all notes that were kept\n O-->>I: Received\n Note left of I: Can leave the site";
const MOCKUP = "screen: Record a defect\n  field: What is wrong?\n  picture: The photo just taken, with the place marked on it\n  choice: Somebody can be hurt\n  list: Kept on this phone\n    item: Cracked pipe, plant room\n    item: Loose cable\n  row:\n    button: Save\n    button: Take another photo\nscreen: Sent\n  heading: The office has everything\n  text: You can leave the site.";
const INFO = "title: An inspection never waits for a signal\npoint: Record anywhere\n  text: Basements and plant rooms have no signal.\npoint: Never lost\n  text: When two versions disagree, both are kept.\nnumber: 0\n  text: notes lost\nsteps: How a note travels\n  step: The inspector records it\n  step: The phone keeps it\n  step: The office confirms it\n  step: The phone lets it go";

test("each kind has a sound scene, the same every time", () => {
  for (const [fence, source] of [["mermaid", FLOW], ["mermaid", FLOW.replace("LR", "TB")], ["mermaid", FLOW.replace("LR", "RL")], ["mermaid", FLOW.replace("LR", "BT")], ["mermaid", SEQUENCE], ["kiln-mockup", MOCKUP], ["kiln-infographic", INFO]] as const) {
    const s = sound(makeScene(picture(fence, source)), source.slice(0, 20), source.startsWith("flow"));
    assert.deepEqual(makeScene(picture(fence, source)), s);
  }
});
test("every word of the source is in the scene, and an arrow points where it was said to", () => {
  const texts = (s: Scene): string => s.items.flatMap((i) => (i.kind === "text" ? [i.lines.join(" ")] : [])).join("|");
  assert.match(texts(makeScene(picture("mermaid", FLOW))), /Kept on the phone/);
  for (const w of ["What is wrong?", "Take another photo", "You can leave the site."]) assert.ok(texts(makeScene(picture("kiln-mockup", MOCKUP))).includes(w), w);
  for (const dir of ["LR", "RL", "TB", "BT"]) {
    const s = makeScene(picture("mermaid", `flowchart ${dir}\n a --> b\n b --> c\n c --> a`)), box = (name: string): Box => { const t = s.items.find((i) => i.kind === "text" && i.lines[0] === name) as Box; return s.items.find((i) => i.kind === "box" && i.x <= t.x && i.x + i.w >= t.x + t.w && i.y <= t.y && i.y + i.h >= t.y + t.h) as Box; };
    const ends = s.items.filter((i): i is Extract<Item, { kind: "line" }> => i.kind === "line" && i.arrow).map((l) => l.points.at(-1)!);
    const touches = (b: Box, [x, y]: [number, number]): boolean => x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.y + b.h + 1;
    assert.deepEqual(["a", "b", "c"].map((n) => ends.filter((e) => touches(box(n), e)).length), [1, 1, 1], dir);
  }
});
test("two hundred flows made by chance, with long names, circles and words on arrows, stay sound", () => {
  let seed = 7; const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const names = ["A", "Kept on the phone until the office confirms", "Donaudampfschifffahrtsgesellschaftskapitänsmütze", "検査官が欠陥を記録する", "W".repeat(60), "Sync"];
  for (let i = 0; i < 200; i++) {
    const n = 2 + next(12), out = [`flowchart ${["LR", "TB", "RL", "BT"][next(4)]}`];
    for (let k = 0; k < n; k++) out.push(` n${k}${["[\"%\"]", "(\"%\")", "{\"%\"}", "[(\"%\")]"][next(4)].replace("%", names[next(names.length)])}`);
    for (let k = 0; k < next(18); k++) { const [a, b] = [next(n), next(n)]; if (a !== b) out.push(` n${a} -->${next(2) ? `|"${names[next(names.length)]}"|` : ""} n${b}`); }
    sound(makeScene(picture("mermaid", out.join("\n"))), out.join("\n"), true);
  }
});
test("the largest picture that is allowed is laid out quickly", () => {
  const began = performance.now();
  makeScene(picture("mermaid", `flowchart LR\n${Array.from({ length: 60 }, (_, i) => ` n${(i * 7) % 40} -->|word ${i}| n${(i * 13 + 1) % 40 === (i * 7) % 40 ? (i * 7 + 1) % 40 : (i * 13 + 1) % 40}`).join("\n")}`));
  assert.ok(performance.now() - began < 1000, `${performance.now() - began} ms`);
});
test("a picture can be said in words", () => {
  assert.deepEqual(sayPicture(picture("mermaid", 'flowchart LR\n a["Capture"] -->|later| b["Sync"]\n c["Alone"]')), ["Capture → Sync: later", "Alone"]);
  assert.deepEqual(sayPicture(picture("mermaid", "sequenceDiagram\n A->>B: Hello\n Note over A,B: Both")), ["A → B: Hello", "Note, A and B: Both"]);
  assert.deepEqual(sayPicture(picture("kiln-mockup", "screen: Save\n  row:\n    button: Go")), ["screen: Save", "  button: Go"]);
});
