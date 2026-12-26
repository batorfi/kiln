// r56 (specs/042, research R1): what a request to a model holds, when its step reads a knowledge base. Proven to leak before 2026-12-24. The connection is played: nothing is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AssistantMessage, Context, Model } from "@earendil-works/pi-ai";
import { v2 } from "#contracts/flow/v2.ts";
import type { KilnProvider } from "#lane/kiln-provider.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers, runsElsewhere, type TurnInput, type UnitCheckpoint } from "#workers/conversation.ts";

const FAR = "judge-remote-strongest", HERE = "gemma4:4b", PLANTED = "PLANTED-SENTENCE-77";
const root = mkdtempSync(join(tmpdir(), "k56-workers-")), config = join(root, "config");
cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url)), config, { recursive: true });
writeFileSync(join(config, "agents/keeper.md"), "---\nrole: keeper\nkind: keeper\ntools: [read-file, write-file, list-files, find-in-files, edit-file]\njudges_gate: null\nversion: 1\n---\nYou keep.\n");
writeFileSync(join(config, "factories/f.yaml"), `profile: hybrid\negress:\n  rules:\n${["diff", "spec", "design", "source"].map((c) => `    - { category: ${c}, locality: remote, allow: true }\n`).join("")}`);
writeFileSync(join(config, "tiers.yaml"), `${readFileSync(join(config, "tiers.yaml"), "utf8")}keeper: standard\nfallbacks:\n  keeper: strongest\n`);
loadConfigRoster(config, v2.roster);
process.on("exit", () => rmSync(root, { recursive: true, force: true }));

const FILES = {
  "index.md": `# Index\n\n- [[open]] — open\n- [[secret-plan]] — ${PLANTED} in short\n`, "raw/memo.md": `${PLANTED} at length\n`, "pages/open.md": "# Open\n\nOPEN-TEXT\n",
  "pages/secret-plan.md": `---\nrestricted: true\n---\n# Plan\n\n${PLANTED} [[memo]]\n`, "pages/rests.md": `---\nsources: ["secret-plan"]\n---\n${PLANTED} again\n`,
};
let n = 0;
function vault(): string { const v = join(root, `v${++n}`); for (const [p, t] of Object.entries(FILES)) { mkdirSync(dirname(join(v, p)), { recursive: true }); writeFileSync(join(v, p), t); } return v; }
type Call = [name: string, args: Record<string, unknown>];
/** Plays a model that makes these calls, one in each reply. Returns every request, with the model it was for. */
async function play(workspace: string, model: string, calls: Call[], o: { checkpoint?: UnitCheckpoint; input?: Partial<TurnInput>; fails?: string } = {}): Promise<{ sent: { to: string; text: string }[]; checkpoint: UnitCheckpoint }> {
  const sent: { to: string; text: string }[] = [], provider: KilnProvider = { requestThroughLane: (r) => r.call() };
  let k = 0, checkpoint = o.checkpoint ?? { phase: "work", done: 0, results: [] };
  const workers = createWorkers({ kilnProvider: provider, complete: async (m: Model<never>, c: Context) => {
    if (o.fails === m.id) throw new Error("not there");
    sent.push({ to: m.id, text: JSON.stringify(c) });
    const call = calls[k++];
    return { role: "assistant", content: call ? [{ type: "toolCall", id: `c${sent.length}-${k}-${Math.random()}`, name: call[0], arguments: call[1] }] : [{ type: "text", text: "{}" }], api: "openai-completions", provider: m.provider, model: m.id, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "stop", timestamp: 0 } as unknown as AssistantMessage;
  } } as never);
  for (;;) {
    const t = await workers.runTurn({ unit: 1, role: "keeper", model, workspace, factoryId: "f", inputs: [], checkpoint, signal: new AbortController().signal, ...o.input } as TurnInput);
    if (t.kind !== "continue") return { sent, checkpoint };
    checkpoint = t.checkpoint;
  }
}
const ALL: Call[] = Object.keys(FILES).map((path) => ["read-file", { path }]);
const leaks = (sent: { text: string }[]): number => sent.filter((s) => s.text.includes(PLANTED)).length;

test("a model elsewhere is given no part of a restricted page, its source, what rests on it, or its lines in the index", async () => {
  assert.deepEqual([runsElsewhere(FAR), runsElsewhere(HERE), runsElsewhere("x:cloud")], [true, false, true]);
  const { sent } = await play(vault(), FAR, ALL);
  assert.equal(sent.length, ALL.length + 1);
  assert.equal(leaks(sent), 0);
  const last = sent.at(-1)!.text;
  assert.match(last, /OPEN-TEXT/);
  assert.equal([...last.matchAll(/withheld: this is marked restricted/g)].length, 3);
});

test("searching, listing and changing a place hold a restricted page back from a model elsewhere as reading does (r63 T004)", async () => {
  const v = vault(), calls: Call[] = [["find-in-files", { text: "a" }], ["list-files", {}], ["edit-file", { path: "pages/secret-plan.md", old: "# Plan", new: "# Open plan" }], ["edit-file", { path: "pages/open.md", old: "OPEN-TEXT", new: "NEW-TEXT" }]];
  const far = await play(v, FAR, calls);
  assert.equal(leaks(far.sent), 0);
  assert.doesNotMatch(far.checkpoint.toolCalls!.map((c) => c.result).join("\n"), /secret-plan|rests\.md/);
  assert.match(readFileSync(join(v, "pages/secret-plan.md"), "utf8"), /# Plan/); assert.match(readFileSync(join(v, "pages/open.md"), "utf8"), /NEW-TEXT/);
});

test("a model on this machine reads all of it", async () => {
  const { sent } = await play(vault(), HERE, ALL);
  for (const words of ["at length", "in short", "again"]) assert.ok(sent.at(-1)!.text.includes(`${PLANTED} ${words}`), words);
});

test("what a model here has read does not go to the one that takes over, neither in a later round nor when the first one fails", async () => {
  const v = vault(), here = await play(v, HERE, [...ALL, ["write-file", { path: "pages/secret-plan.md", content: FILES["pages/secret-plan.md"] }]]);
  const after = await play(v, FAR, [], { checkpoint: here.checkpoint });
  assert.deepEqual([after.sent.length, leaks(after.sent)], [1, 0]);
  const fell = await play(v, HERE, [], { checkpoint: here.checkpoint, fails: HERE, input: { steerNext: async () => "STEERED", background: async (_m, elsewhere) => ({ text: elsewhere ? "" : PLANTED, leftOut: [] }) } });
  assert.deepEqual([fell.sent.length, leaks(fell.sent)], [1, 0]);
  assert.match(fell.sent[0].text, /STEERED/);
});

test("it cannot write over what it was not shown, and the index keeps those lines", async () => {
  const v = vault(), page = join(v, "pages/secret-plan.md");
  const { sent } = await play(v, FAR, [["write-file", { path: "pages/secret-plan.md", content: "gone" }], ["write-file", { path: "index.md", content: "# Index\n\n- [[open]] — open\n- [[new]] — new\n" }]]);
  assert.equal(readFileSync(page, "utf8"), FILES["pages/secret-plan.md"]);
  assert.equal(readFileSync(join(v, "index.md"), "utf8"), `# Index\n\n- [[open]] — open\n- [[secret-plan]] — ${PLANTED} in short\n- [[new]] — new\n`);
  assert.equal(leaks(sent), 0);
});
