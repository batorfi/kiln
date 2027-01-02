// r32 T023, T024 (FR-016 to FR-019, design p3): the demo: one finished feature of an invented shop, to read. Its record is a real one, made by `release/demo.ts`; what stood at each gate is told in `demo.json`, taken down while it stood there.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface DemoRow { id: string | null; title: string; level: number; kind: string; blocks: unknown[] }
export interface DemoRound {
  round: number; question: string; files: { name: string; rows: DemoRow[] }[]; drawings: { name: string; title: string }[];
  judge: { who: string; says: string } | null; objections: { title: string; text: string; answer: string | null }[];
  answers: { asks: string; answer: string }[]; comments: { on: string; text: string }[]; note: string | null; move: "approved" | "sent back"; at: number; facts: string[];
}
export interface DemoGate { key: string; name: string; says: string; at: number; rounds: DemoRound[] }
export interface Story {
  form: 1; factory: string; feature: string; name: string; person: string; gates: DemoGate[];
  numbers: { from: number; to: number; person: number; usd: number; tokens: number; limit: number; files: number; tests: number };
}
export const STORY = "demo.json", DRAWINGS = "drawings", DEMO_FACTORY = "factories/tea-shop/store", DEMO_HOST = "host";
export const DRAWING_NAME = /^[a-z0-9][a-z0-9-]{0,80}\.html$/;
/** Null: there is no demo at this place, or none that this KILN can read. */
export function storyAt(dir: string): Story | null {
  try { const s = JSON.parse(readFileSync(join(dir, STORY), "utf8")) as Story; return s.form === 1 && Array.isArray(s.gates) && existsSync(join(dir, DEMO_FACTORY, "factory.sqlite")) ? s : null; } catch { return null; }
}
/** Read once, by the names that the story tells: no path of a request is ever looked up in a folder. */
export const drawingsAt = (dir: string, s: Story): Map<string, string> => new Map([...new Set(s.gates.flatMap((g) => g.rounds.flatMap((r) => r.drawings.map((d) => d.name))))].filter((n) => DRAWING_NAME.test(n)).flatMap((n) => { try { return [[n, readFileSync(join(dir, DRAWINGS, n), "utf8")] as [string, string]]; } catch { return []; } }));
