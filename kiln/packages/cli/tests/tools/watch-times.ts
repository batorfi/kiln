// r69 T033 (SC-002, SC-004): how long a word needs from the model to the screen while three steps work, and whether a step takes longer when somebody watches it. The words are played, all else is real: the listening, the file, the front door and a browser without a window. About 50 seconds.
//   node cli/tests/tools/watch-times.ts
import { makeCourses } from "#server/insight/course.ts";
import { stepView } from "#server/insight/step-view.ts";
import { listened } from "#workers/listening.ts";
import type { NoteCourse } from "#contracts/course.ts";
import { onStep } from "../support/on-step.ts";
import { watchRoom } from "../support/watch-room.ts";

const EVERY = 10, WORDS = 450, ROUNDS = 8, wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)), at = (all: number[], q: number): number => all.toSorted((a, b) => a - b)[Math.min(all.length - 1, Math.floor(all.length * q))]!;
/** A reply that comes word by word. Each word has its number, and the time at which it came is kept. */
function reply(round: number, came: Map<string, number>): never {
  const message = (text: string) => ({ role: "assistant", content: [{ type: "text", text }] }); let done!: (m: object) => void; const result = new Promise<object>((r) => (done = r));
  return { result: () => result, async *[Symbol.asyncIterator]() { let text = ""; for (let i = 0; i < WORDS; i++) { await wait(EVERY); const word = `r${round}w${i}; `; text += word; came.set(`${round} ${i}`, Date.now()); yield { type: "text_delta", contentIndex: 0, delta: word, partial: message(text) }; } done(message(text)); } } as never;
}
let got!: (n: NoteCourse) => void, over!: () => void, used = false; const begun = new Promise<NoteCourse>((r) => (got = r)), end = new Promise<void>((r) => (over = r));
await watchRoom({ acts: async (x) => { if (used || x.role !== "worker") return; used = true; got(x.note); await end; } }, async () => {}, async (w) => {
  try {
    const unit = await w.step(/T001$/), note = await begun, came = new Map<string, number>(), late: number[] = [], took: { open: number[]; closed: number[] } = { open: [], closed: [] }, others = makeCourses(w.hostDir), q = { store: w.store, hostDir: w.hostDir, factory: "default", feature: "retry", unit, running: true };
    await onStep(w, `step#/${unit}/retry`, async (p) => {
      for (let round = 0; round < ROUNDS; round++) {
        const open = round % 2 === 0; let watching = open;
        if (open) { await p.go(`step#/${unit}/retry`, "document.querySelector('main h1')"); await p.run(`window.seen = {}; const look = () => { const now = Date.now(); for (const m of document.querySelector("main").textContent.matchAll(/r${round}w(\\d+);/g)) window.seen[m[1]] ??= now; }; new MutationObserver(look).observe(document.querySelector("main"), { childList: true, subtree: true, characterData: true });`); }
        else await p.send("Page.navigate", { url: "about:blank" });
        // two more who read, as a second browser and a terminal would
        const readers = [0, 1].map(async () => { while (watching) { await stepView(q); await wait(1000); } });
        note({ k: "ask", n: round + 1, most: 60, ms: 120_000, tokens: 32_000, model: "played" });
        const more = [1, 2].map((i) => listened(reply(900 + round * 10 + i, new Map()), { n: 1, note: (l) => others.note({ factory: "default", feature: `other-${i}`, unit: i }, l), quiet: false, workspace: w.hostDir }));
        const from = performance.now(); await listened(reply(round, came), { n: round + 1, note, quiet: false, workspace: w.hostDir }); took[open ? "open" : "closed"].push(performance.now() - from); await Promise.all(more);
        if (open) { await wait(2500); const seen = await p.run<Record<string, number>>("return window.seen;"); for (let i = 0; i < WORDS; i++) late.push(seen[i] === undefined ? Infinity : seen[i]! - came.get(`${round} ${i}`)!); }
        watching = false; await Promise.all(readers);
      }
    });
    const half = (x: number[]): number => at(x, 0.5), more = (half(took.open) / half(took.closed) - 1) * 100;
    console.log(`From the model to the screen, ${late.length} words, three steps at work: half within ${half(late)} ms, 95 of 100 within ${at(late, 0.95)} ms, the slowest ${Math.max(...late)} ms. Never seen: ${late.filter((x) => x === Infinity).length}. Asked for: 95 of 100 within 2000 ms.`);
    console.log(`A step of ${WORDS} words: ${Math.round(half(took.closed))} ms when nobody watches (${took.closed.map(Math.round).join(", ")}), ${Math.round(half(took.open))} ms when three watch (${took.open.map(Math.round).join(", ")}): ${more.toFixed(1)} in 100 longer. Asked for: at most 2.`);
  } finally { over(); }
});
