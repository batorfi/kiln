// r69 T005, T006: the lines that a step writes about itself, and that nothing which a model is sent changes by it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { CourseLine } from "#contracts/course.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers, type TurnInput, type TurnResult } from "#workers/conversation.ts";
import { inPieces, replyOf, type Said } from "./support/pieces.ts";

loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), v2.roster);
const lane = { requestThroughLane: <T>(req: { call: () => Promise<T> }) => req.call() } as never;
const place = (): { dir: string; put(p: string, t: string): void; [Symbol.dispose](): void } => { const dir = mkdtempSync(join(tmpdir(), "kiln-course-")); return { dir, put: (p, t) => { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), t); }, [Symbol.dispose]: () => rmSync(dir, { recursive: true, force: true }) }; };
const call = (id: string, name: string, args: Record<string, unknown>): Said => ({ call: { id, name, arguments: args } });
const input = (workspace: string, over: Partial<TurnInput> = {}): TurnInput => ({ unit: 7 as never, role: "worker", model: "fake-model", workspace, inputs: [], checkpoint: { phase: "work", done: 0, results: [] }, signal: new AbortController().signal, ...over }) as TurnInput;
const sent = (requests: unknown[]) => (_m: unknown, c: unknown): void => { requests.push(JSON.parse(JSON.stringify(c, (k, v) => (k === "timestamp" ? 0 : v)))); };
async function walk(script: Said[][], first: TurnInput, requests: unknown[] = [], whole = false): Promise<TurnResult> {
  let n = 0; const save = sent(requests), w = createWorkers(whole ? { kilnProvider: lane, complete: async (m, c) => { save(m, c); return replyOf(script[n++]!); } } : { kilnProvider: lane, stream: ((m: unknown, c: unknown, o: { signal: AbortSignal }) => { save(m, c); return inPieces(script[n++]!, { signal: o.signal }); }) as never });
  for (let t = first; ; ) { const r = await w.runTurn(t); if (r.kind !== "continue") return r; t = { ...t, checkpoint: r.checkpoint }; }
}
const SCRIPT: Said[][] = [[{ think: "I look first." }, call("a", "read-file", { path: "src/a.ts" })], [call("b", "write-file", { path: "src/b.ts", content: "one\ntwo\n" })], [{ text: "All is done." }]];

test("each read, change and reply of a step stands there once, in its order", async () => {
  using p = place(); p.put("src/a.ts", "a\n"); const lines: CourseLine[] = []; await walk(SCRIPT, input(p.dir, { note: (l) => lines.push(l) }));
  const said = lines.filter((l) => !["think", "text", "file", "sign"].includes(l.k)); assert.deepEqual(said.map((l) => l.k), ["ask", "reply", "read", "ask", "reply", "change", "ask", "reply"]);
  assert.deepEqual(said.filter((l) => l.k === "ask").map((l) => [l.n, l.most, l.tokens]), [1, 2, 3].map((n) => [n, (said[0] as { most: number }).most, null]));
  assert.equal((said[1] as { think: string }).think, "I look first."); assert.deepEqual(said[2], { k: "read", path: "src/a.ts", lines: 1 }); assert.equal((said[5] as { more: number }).more, 2); assert.equal((said[7] as { text: string }).text, "All is done.");
});
test("the requests are the same whether the course is written or not, and whether the reply comes in pieces or not", async () => {
  const seen: unknown[][] = []; for (const [note, whole] of [[false, false], [true, false], [true, true]] as const) { using p = place(); p.put("src/a.ts", "a\n"); const requests: unknown[] = []; await walk(SCRIPT, input(p.dir, note ? { note: () => {} } : {}), requests, whole); seen.push(JSON.parse(JSON.stringify(requests).replaceAll(p.dir, "<dir>"))); }
  assert.equal(seen[0]!.length, 3); assert.deepEqual(seen[1], seen[0]); assert.deepEqual(seen[2], seen[0]);
});
test("a line that cannot be written does not stop the step", async () => { using p = place(); p.put("src/a.ts", "a\n"); const r = await walk(SCRIPT, input(p.dir, { note: () => { throw new Error("full"); } })); assert.equal(r.kind, "done"); });
test("after a restricted page no word, search or changed line is written, also after a restart", async () => {
  using p = place(); p.put("wiki/index.md", "# Index\n"); p.put("wiki/pages/pay.md", "---\nrestricted: true\n---\nMarked sentence.\n"); const lines: CourseLine[] = [], note = (l: CourseLine): void => { lines.push(l); };
  const w = (said: Said[]) => createWorkers({ kilnProvider: lane, stream: (() => inPieces(said)) as never }); let r = await w([{ text: "open words" }, call("a", "read-file", { path: "wiki/pages/pay.md" })]).runTurn(input(p.dir, { note })); assert.equal(r.kind, "continue");
  // a new process: only the checkpoint is left
  r = await w([{ think: "Marked thought." }, { text: "Marked words." }, call("b", "write-file", { path: "out.md", content: "Marked sentence.\n" })]).runTurn(input(p.dir, { note, checkpoint: (r as { checkpoint: TurnInput["checkpoint"] }).checkpoint }));
  const all = JSON.stringify(lines); assert.ok(all.includes("open words")); assert.ok(!all.includes("Marked")); assert.ok(!all.includes("pay.md")); assert.ok(lines.some((l) => l.k === "reply" && l.quiet)); assert.ok(lines.some((l) => l.k === "change" && l.path === "out.md" && l.restricted && l.more === 1));
});
test("what a model on this machine was given from restricted pages closes its mouth, too", async () => {
  using p = place(); const lines: CourseLine[] = [], background = async (_n: number, elsewhere: boolean) => ({ text: elsewhere ? "Open part." : "Open part. Marked part.", leftOut: elsewhere ? ["A page"] : [] });
  await walk([[{ text: "Marked words." }]], input(p.dir, { background, note: (l) => lines.push(l) })); assert.ok(!JSON.stringify(lines).includes("Marked"));
});
test("a reply that failed is told as broken off", async () => {
  using p = place(); const lines: CourseLine[] = []; const w = createWorkers({ kilnProvider: lane, complete: async (): Promise<AssistantMessage> => { throw new Error("gone"); } }); await assert.rejects(w.runTurn(input(p.dir, { note: (l) => lines.push(l) }))); assert.deepEqual(lines.map((l) => l.k).slice(0, 2), ["ask", "reply"]); assert.equal((lines[1] as { failed?: true }).failed, true);
});
