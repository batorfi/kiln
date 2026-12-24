// Writes scenes.js: every picture of these designs, laid out by KILN's own reader. Run with `node scenes.mjs`.
import { writeFileSync } from "node:fs";
import { readPicture } from "../../../kiln/packages/knowledge/src/concepts/picture/source.ts";
import { makeScene } from "../../../kiln/packages/knowledge/src/concepts/picture/scene.ts";
const sources = {
  map: ["mermaid", 'flowchart LR\n v["Vision"] --> b["Product brief"] --> p["PRD"]\n p --> o["Offline capture"]\n p --> d["Defect reports"]\n o --> d\n o --> w["Vocabulary"]\n d --> w\n o --> x["Open decisions"]\n o -.-> s["Offline capture, as it is"]'],
  team: ["mermaid", 'flowchart LR\n v["Vision"] --> p["PRD"]\n p --> o["Offline capture"]\n p --> d["Defect reports"]\n o --> d\n o --> w["Vocabulary"]\n d --> w'],
  own: ["mermaid", 'flowchart LR\n v["Vision"] --> o["Offline capture"] --> s["Site photos"]'],
  system: ["mermaid", 'flowchart TB\n  capture["Capture"] --> store[("Kept on the phone")]\n  store -->|when online| sync["Sync"]\n  sync --> ask{"Two versions?"}\n  ask -->|no| office["Defect reports"]\n  ask -->|yes| both["Keep both"]\n  both -->|a person chooses| office'],
  flow: ["mermaid", 'sequenceDiagram\n  participant I as Inspector\n  participant P as Phone\n  participant O as Office\n  I->>P: Record a defect\n  P-->>I: Kept\n  Note over P,O: No signal\n  P->>O: Send what was kept\n  O-->>P: Received'],
  mockup: ["kiln-mockup", "screen: Record a defect\n  field: What is wrong?\n  picture: Photo, with the place marked\n  choice: Somebody can be hurt\n  row:\n    button: Save\n    button: Add a photo\nscreen: Kept on this phone\n  heading: 2 notes wait for a signal\n  list: They are sent by themselves\n    item: Cracked pipe, plant room\n    item: Loose cable, stairs\n  text: You can leave the site."],
  infographic: ["kiln-infographic", "title: An inspection never waits for a signal\npoint: Record anywhere\n  text: Basements and plant rooms have no signal.\npoint: Never lost\n  text: When two versions disagree, both are kept.\npoint: One place to look\n  text: The office sees every note once it arrives.\nsteps: How a note travels\n  step: The inspector records it\n  step: The phone keeps it\n  step: The office confirms it"],
};
const LOOKS = { "Open decisions": "draft", "Offline capture": "chosen" };
const scenes = Object.fromEntries(Object.entries(sources).map(([name, [fence, source]]) => {
  const r = readPicture(fence, source);
  if ("fault" in r) throw new Error(`${name}, line ${r.fault.line}: ${r.fault.text}`);
  const s = makeScene(r.picture);
  if (name === "map") for (const t of s.items) if (t.kind === "text" && LOOKS[t.lines.join(" ")]) for (const b of s.items) if (b.kind === "box" && b.x <= t.x && b.x + b.w >= t.x + t.w && b.y <= t.y && b.y + b.h >= t.y + t.h) b.look = LOOKS[t.lines.join(" ")];
  return [name, s];
}));
writeFileSync(new URL("scenes.js", import.meta.url), `// Written by scenes.mjs.\nwindow.SCENES = ${JSON.stringify(scenes)};\n`);
