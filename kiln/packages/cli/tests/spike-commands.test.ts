// r35 T020, T024, T025, T055 (FR-001 to FR-034, SC-003, SC-005, SC-007): `kiln spike` against a real factory, with real folders and commands of ours, and a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";
import { showRecord } from "#durable/record/tools.ts";
import { NOTEBOOK_KEEPER_ROLE_TEMPLATE, SPIKE_ENGINEER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import type { BenchStore } from "#bench/store.ts";
import { until } from "../../bench/tests/support/factory.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { spikeCommand, type Asker } from "../src/spike-commands.ts";
import { realWikiPort } from "../src/wiki-port.ts";
import { kiln, type Ran } from "./support/kiln.ts";
import { makeWorld, openResearch, type World } from "./support/research.ts";

type Step = string | { tool: string; args: Record<string, unknown> };
const run = (command: string, purpose = "to see"): Step => ({ tool: "run-command", args: { command, purpose } });
const file = (path: string, content: string): Step => ({ tool: "change-file", args: { path, content } });
interface Out { code: number; text: string; data: any }
interface Room { w: World; store: BenchStore; S: string[]; seen: string[]; spike(...args: string[]): Promise<Out>; answering(answers: (string | null)[], ...args: string[]): Promise<Out & { asked: string[] }>; json(...args: string[]): Promise<any>; begin(...args: string[]): Promise<string>; close(): Promise<void>; real(...args: string[]): Promise<Ran> }

/** `steps`: what the agent does; `report`: what the keeper answers. */
async function room(go: (r: Room) => Promise<void>, o: { steps?: Step[]; report?: (brief: string) => string; role?: boolean; remote?: boolean } = {}): Promise<void> {
  const w = makeWorld();
  try {
    if (o.role !== false) writeFileSync(join(w.config, "agents", "spike-engineer.md"), SPIKE_ENGINEER_ROLE_TEMPLATE);
    if (o.remote) writeFileSync(join(w.config, "providers", "local.yaml"), readFileSync(join(w.config, "providers", "local.yaml"), "utf8").replace("locality: local", "locality: private"));
    const roster = join(w.root, "roster"); // what the workers read; the bench reads the small one
    cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), roster, { recursive: true });
    writeFileSync(join(roster, "agents", "spike-engineer.md"), SPIKE_ENGINEER_ROLE_TEMPLATE); writeFileSync(join(roster, "agents", "notebook-keeper.md"), NOTEBOOK_KEEPER_ROLE_TEMPLATE);
    loadConfigRoster(roster, v2.roster);
    const seen: string[] = [], workers = createWorkers({ kilnProvider: { requestThroughLane: (r: { call(): unknown }) => r.call() } as never, complete: async (_m, c) => {
      const text = c.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => ("text" in p ? p.text : JSON.stringify(p))).join(""))).join("\n---\n"), at = c.messages.filter((m) => m.role === "assistant").length, steps = o.steps ?? ["Done."];
      seen.push(text);
      const step: Step = text.includes("Draft the report of a spike") ? (o.report?.(text) ?? "no form") : steps[Math.min(at, steps.length - 1)]!;
      return { role: "assistant", content: typeof step === "string" ? [{ type: "text", text: step }] : [{ type: "toolCall", id: `c${at}`, name: step.tool, arguments: step.args }], api: "openai-completions", provider: "p", model: "m", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: typeof step === "string" ? "stop" : "toolUse", timestamp: 0 } as never;
    } });
    const x = await openResearch(w, (i) => workers.runTurn(i), undefined, realWikiPort), S = ["--store", w.storeDir], where = ["--host-dir", w.host, "--config-dir", w.config];
    let open = true;
    const close = async (): Promise<void> => { if (open) { open = false; await x.close(); } };
    const answering = async (answers: (string | null)[], ...args: string[]) => {
      const lines: string[] = [], asked: string[] = [], { log, error } = console, cut = args.indexOf("--");
      const asker: Asker = { ask: async (q) => { asked.push(q); return answers.length > 0 ? answers.shift()! : null; } };
      console.log = (...a: unknown[]) => void lines.push(a.join(" ")); console.error = console.log;
      let code: number;
      try { code = await spikeCommand(cut < 0 ? [...args, ...where] : [...args.slice(0, cut), ...where, ...args.slice(cut)], asker); } finally { console.log = log; console.error = error; }
      let data: any; try { data = JSON.parse(lines.at(-1)!); } catch { /* words */ }
      return { code, text: lines.join("\n"), data, asked };
    };
    const spike = (...args: string[]) => answering([], ...args), json = async (...args: string[]) => { const cut = args.indexOf("--"), r = await spike(...(cut < 0 ? [...args, "--json"] : [...args.slice(0, cut), "--json", ...args.slice(cut)])); assert.equal(r.code, 0, r.text); return r.data; };
    try {
      await go({ w, store: x.store, S, seen, spike, answering, json, close, real: (...args) => kiln(["spike", ...args, ...where]), begin: async (...args) => (await json("start", "Can the export be faster?", "--judged-by", "under a second", ...S, ...args)).id });
    } finally { await close(); }
  } finally { w.remove(); }
}
const waiting = async (r: Room, id: string): Promise<string> => { await until("a command waits", () => r.store.spikes.waiting().some((c) => c.spikeId === id)); return r.store.spikes.waiting().find((c) => c.spikeId === id)!.id; };

test("start, let an agent work, allow its command at the terminal, and read what came out; the clone stays as it was", () => room(async (r) => {
  const before = runGit(r.w.repo, "status", "--porcelain"), head = runGit(r.w.repo, "rev-parse", "HEAD");
  const started = await r.spike("start", "Can the export be faster?", "--judged-by", "under a second", "--minutes", "30", ...r.S);
  assert.equal(started.code, 0, started.text);
  assert.match(started.text, /open, for 30 minutes/); assert.match(started.text, /Branch .*\(ungated\)/); assert.match(started.text, /never opens a pull request/); assert.match(started.text, /1 uncommitted change in your own folder is not part of it/);
  const id = /sp-[0-9a-f]{10}/.exec(started.text)![0], asked = await r.spike("ask", id, "try a stream", ...r.S, "--wait");
  assert.match(asked.text, /gemma-test works on it, on this machine/);
  assert.match(asked.text, /The agent wants to run a command[\s\S]*node new\.mjs[\s\S]*Changed {2}1 file: new\.mjs[\s\S]*It runs as you/);
  const c = await waiting(r, id);
  assert.match((await r.spike("list")).text, new RegExp(`\\(ungated\\)[\\s\\S]*kiln spike allow ${c}`));
  const nobody = await r.real("allow", c);
  assert.equal(nobody.code, 1); assert.match(nobody.stderr, /by a person at a terminal/);
  assert.equal((await r.real("allow", c, "--yes")).code, 1, "--yes changes nothing"); assert.equal((await r.spike("allow", c, "--json")).code, 1);
  assert.equal((await r.answering(["y"], "allow", c)).code, 1, "the first time the whole word is needed");
  assert.equal((await r.answering(["yes", "n"], "allow", c)).code, 1);
  assert.equal(r.store.spikes.command(c)!.state, "asked");
  const yes = await r.answering(["y"], "allow", c);
  assert.equal(yes.code, 0, yes.text); assert.equal(yes.asked.length, 1, "warned once");
  await until("the agent ended", () => r.store.spikes.sessions(id)[0]!.state === "complete");
  const shown = await r.spike("show", id);
  assert.match(shown.text, /It answered \(its words, not checked\):\s+It printed 42/); assert.match(shown.text, /\(ungated\)/);
  assert.match((await r.spike("show", c)).text, /exit code 0[\s\S]*42/);
  assert.equal((await r.spike("allow", c)).code, 1, "a yes is given once");
  assert.deepEqual([runGit(r.w.repo, "status", "--porcelain"), runGit(r.w.repo, "rev-parse", "HEAD"), existsSync(join(r.w.repo, "new.mjs"))], [before, head, false]);
}, { steps: [file("new.mjs", "console.log(6 * 7)\n"), run("node new.mjs", "to see the number"), "It printed 42."] }));

test("refuse with a reason, tell it something, stop it; nobody else sees or decides", () => room(async (r) => {
  const id = await r.begin();
  assert.equal((await r.spike("ask", id, "try", ...r.S)).code, 0);
  const c = await waiting(r, id);
  assert.match((await r.spike("ask", id, "more", ...r.S)).text, /already works/);
  assert.equal((await r.spike("steer", id, "keep it small")).code, 0);
  assert.equal((await r.spike("refuse", c, "--because", "it is not needed")).code, 0);
  await until("it asks again", () => r.store.spikes.waiting().some((x) => x.id !== c));
  assert.ok(r.seen.at(-1)!.includes("it is not needed") && r.seen.at(-1)!.includes("keep it small"));
  assert.match((await r.spike("show", await waiting(r, id))).text, /Earlier {2}you did not allow the same command: "it is not needed"/);
  assert.match((await r.spike("stop", id)).text, /Stopped/);
  assert.equal(r.store.spikes.waiting().length, 0); assert.equal((await r.json("show", id)).state, "open");
  for (const act of [["show", id], ["list"], ["abandon", id, "--because", "x"]]) { const other = await r.spike(...act, "--by", "mallory"); assert.equal(other.code, 1, `${act[0]}: ${other.text}`); assert.doesNotMatch(other.text, /export be faster/); }
  assert.equal((await r.json("show", id)).state, "open");
}, { steps: [run("node a.mjs"), run("node a.mjs"), "x"] }));

test("a model elsewhere gets nothing before the person agrees; without the role only asking is refused", async () => {
  await room(async (r) => {
    const id = await r.begin(), no = await r.answering(["n"], "ask", id, "try", ...r.S);
    assert.equal(no.code, 1); assert.match(no.text, /on a server of your organisation/); assert.match(no.asked[0]!, /Sent to it: the question/);
    assert.equal(r.store.spikes.sessions(id).length, 0); assert.equal(r.seen.length, 0);
    assert.equal((await r.spike("ask", id, "try", ...r.S, "--yes", "--wait")).code, 0);
  }, { remote: true });
  await room(async (r) => {
    const id = await r.begin();
    assert.match((await r.spike("ask", id, "try", ...r.S)).text, /no role "spike-engineer"/);
    assert.equal((await r.spike("run", id, "--", "echo hi")).code, 0);
  }, { role: false });
});

test("the person's own runs: several times, a variable by name, its limit; the clock, a pause and more time", () => room(async (r) => {
  const id = await r.begin("--name", "spike/stream"), three = await r.json("run", id, "--times", "3", "--", "node", "-e", "console.log('a b')");
  assert.equal(three.length, 3); assert.equal(new Set(three.map((c: any) => c.series)).size, 1); assert.equal(three[0].output.trim(), "a b", "words stay the words they were");
  assert.match((await r.spike("run", id, "--times", "2", "--", "true")).text, /2 runs: .* in the middle[\s\S]*could not tell/);
  assert.equal((await r.json("run", id, ...r.S, "--", "true")).busy, false);
  assert.equal((await r.spike("run", id, "--", "exit 3")).code, 1);
  process.env.K35_SHOWN = "shown"; process.env.OPENAI_API_KEY = "never-shown-here";
  try { assert.equal((await r.json("run", id, "--env", "K35_SHOWN", "--", "echo $K35_SHOWN $OPENAI_API_KEY")).output.trim(), "shown"); } finally { delete process.env.K35_SHOWN; delete process.env.OPENAI_API_KEY; }
  for (const bad of [["--times", "0"], ["--env", "A=b"], ["--env", "K35_NONE"]]) assert.equal((await r.spike("run", id, ...bad, "--", "true")).code, 2);
  assert.match((await r.spike("pause", id)).text, /paused/); assert.match((await r.spike("list")).text, /paused .*[\s\S]*spike\/stream \(ungated\)/);
  assert.equal((await r.spike("resume", id)).code, 0);
  assert.match((await r.spike("extend", id, "--minutes", "15")).text, /105 minutes left|10[45] minutes left/);
  assert.equal((await r.spike("extend", id, "--minutes", "-3")).code, 1); assert.equal((await r.spike("extend", id)).code, 2);
}));

test("conclude: the keeper's draft is looked up, the folder goes, the branch stays; then it becomes a page as it is", () => room(async (r) => {
  const id = await r.begin(), folder = r.store.spikes.must(id).folder!;
  writeFileSync(join(folder, "stream.mjs"), "export const a = 1;\nconsole.log('took 41 ms');\n");
  const c = (await r.json("run", id, "--", "node stream.mjs")).id;
  assert.match((await r.spike("measure", id, "Export", "41", "--unit", "ms", "--from", c)).text, /spike-measured, found in the output/);
  assert.match((await r.spike("measure", id, "Export", "40", "--unit", "ms", "--from", c)).text, /does not stand in the output/);
  writeFileSync(join(folder, "last.txt"), "not committed\n");
  assert.equal((await r.spike("conclude", id, "--answer", "maybe", ...r.S)).code, 2);
  assert.equal((await r.spike("conclude", id, "--answer", "partly")).code, 2, "a drafted report needs the running factory");
  const done = await r.spike("conclude", id, "--answer", "partly", ...r.S);
  assert.equal(done.code, 0, done.text);
  assert.match(done.text, /\*\*Partly\.\*\* It takes 41 ms \[M1\], and 9 ms \(not measured\) later\./);
  assert.match(done.text, /console\.log\('took 41 ms'\);\n```\n\n`stream\.mjs:2-2 at /); assert.match(done.text, /\| – \| Memory \| 12 MB \| \*not measured\*/); assert.match(done.text, /ungated/);
  const s = r.store.spikes.must(id);
  assert.deepEqual([s.state, s.answer, s.folder, existsSync(folder)], ["concluded", "partly", null, false]);
  assert.equal(runGit(r.w.repo, "show", `${s.branch}:last.txt`), "not committed");
  assert.equal((await r.json("conclude", id, "--answer", "partly")).note, s.reportNote, "asked again, it is the same report");
  assert.match((await r.spike("conclude", id, "--answer", "yes")).text, /concluded already/);
  assert.match((await r.spike("show", id)).text, new RegExp(`Report +${s.reportNote}`));
  const note = (...args: string[]) => kiln(["note", ...args, "--host-dir", r.w.host, "--config-dir", r.w.config]), drafted = await note("promote", s.reportNote!, "--to", "factory", ...r.S), p = /--confirm (p-[0-9a-f]{10})/.exec(drafted.stdout)?.[1];
  assert.ok(p, drafted.stdout + drafted.stderr);
  const sent = r.seen.length, shared = await note("promote", "--confirm", p, ...r.S);
  assert.equal(shared.code, 0, shared.stdout + shared.stderr); assert.equal(r.seen.length, sent, "no model worded it anew");
  const page = readFileSync(join(r.w.root, "wiki", "pages", `spike-report-${p}.md`), "utf8");
  assert.match(page, /spike-measured/); assert.match(page.split("\n---\n")[0]!, /maturity: "?exploratory/); assert.match(page, /\| M1 \| Export \| 41 ms \| \*\*spike-measured\*\*/);
  assert.match(readFileSync(join(r.w.root, "wiki", "index.md"), "utf8"), new RegExp(`\\[\\[spike-report-${p}\\]\\]`));
  assert.equal(runGit(join(r.w.root, "wiki"), "status", "--porcelain"), "");
}, { report: (brief) => JSON.stringify({ summary: "It takes 41 ms, and 9 ms later.", measured: [{ name: "Memory", value: "12", unit: "MB", command: /Run (c-[0-9a-f]+)/.exec(brief)![1] }], tried: [{ text: "A stream.", file: "stream.mjs", from: 2, to: 2 }], failed: [], open: ["Two at once"] }) }));

test("a report without a model, without a factory; and when the model gives nothing usable", () => room(async (r) => {
  const one = await r.begin(), two = await r.begin();
  assert.match((await r.spike("conclude", two, "--answer", "yes", ...r.S)).text, /draft could not be read/);
  assert.equal(r.seen.length, 2, "it was asked twice");
  await r.close();
  const done = await r.spike("conclude", one, "--answer", "no", "--no-model");
  assert.equal(done.code, 0, done.text); assert.match(done.text, /No model drafted it/); assert.equal(r.seen.length, 2);
}));

test("a conclusion that was interrupted goes on: the folder goes, the report is written, and it is told to others once", () => room(async (r) => {
  const id = await r.begin(), { folder, branch } = r.store.spikes.must(id);
  writeFileSync(join(folder!, "last.txt"), "kept\n"); runGit(folder!, "add", "-A"); runGit(folder!, "commit", "-q", "-m", "mine");
  r.store.spikes.end(id, "concluded", { answer: "yes" }); // and here KILN was closed
  assert.match((await r.spike("report", id)).text, /has no report yet: kiln spike conclude/);
  assert.match((await r.spike("list")).text, /no spike is open/); assert.match((await r.spike("show", id)).text, /Report +none yet/);
  assert.equal(existsSync(folder!), false, "a look is enough for the folder");
  const done = await r.json("conclude", id, "--answer", "yes", "--no-model"); assert.match(done.text, /\*\*Yes\.\*\*/);
  assert.equal((await r.json("conclude", id, "--answer", "yes", "--no-model")).note, done.note);
  assert.equal(readFileSync(join(r.w.host, "events.jsonl"), "utf8").split("bench.spike-concluded").length, 2);
  assert.equal(runGit(r.w.repo, "show", `${branch}:last.txt`), "kept");
}));

test("abandon says what is too large for the branch; the kept branches are listed, and one is deleted only after a yes", () => room(async (r) => {
  const id = await r.begin(), { folder, branch } = r.store.spikes.must(id);
  writeFileSync(join(folder!, "big.bin"), Buffer.alloc(21 * 1024 * 1024)); writeFileSync(join(folder!, "small.txt"), "kept\n");
  assert.equal((await r.spike("abandon", id)).code, 2);
  const no = await r.answering(["n"], "abandon", id, "--because", "too slow");
  assert.equal(no.code, 1); assert.match(no.asked[0]!, /big\.bin/); assert.ok(existsSync(join(folder!, "big.bin")));
  assert.equal((await r.spike("forget", id, "--yes")).code, 1, "not while it is open");
  assert.equal((await r.spike("abandon", id, "--because", "too slow", "--yes")).code, 0);
  assert.equal(existsSync(folder!), false); assert.equal(runGit(r.w.repo, "show", `${branch}:small.txt`), "kept");
  assert.match((await r.spike("show", id)).text, /Why +too slow/);
  assert.match((await r.spike("branches")).text, new RegExp(`${branch} \\(ungated\\) .*commit.*${id}, abandoned`));
  assert.equal((await r.answering(["n"], "forget", id)).code, 1); assert.notEqual(runGit(r.w.repo, "branch", "--list", branch), "");
  assert.equal((await r.answering(["y"], "forget", id)).code, 0); assert.equal(runGit(r.w.repo, "branch", "--list", branch), "");
}));

test("in a team it says what the server adds to the guard, and that it cannot tell when it cannot", () => room(async (r) => {
  assert.equal((await r.json("start", "q", "--judged-by", "j", ...r.S)).guard, null);
  mkdirSync(join(r.w.host, "team-space"));
  assert.match((await r.json("start", "q", "--judged-by", "j", ...r.S)).guard, /cannot tell whether/);
  const bin = join(r.w.root, "bin"), path = process.env.PATH; mkdirSync(bin);
  runGit(r.w.repo, "remote", "add", "origin", "https://github.com/example/shop.git");
  const gh = (says: string): void => { writeFileSync(join(bin, "gh"), `#!/bin/sh\necho ${says}\n`); chmodSync(join(bin, "gh"), 0o755); };
  process.env.PATH = `${bin}:${path}`;
  try {
    gh("true"); assert.match((await r.json("start", "q", "--judged-by", "j", ...r.S)).guard, /is protected on the server too, but KILN cannot see/);
    gh("false"); assert.match((await r.json("start", "q", "--judged-by", "j", ...r.S)).guard, /is not protected on the server/);
  } finally { process.env.PATH = path; }
}));

test("what is private stays private: no event, record, configuration or log holds a word of it", () => {
  const P = { question: "the walrus question of the spike", judged: "the pelican way to judge it", task: "the ocelot task for the agent", command: "the-badger-command-text", purpose: "the marmot purpose of it", output: "THE-HERON-OUTPUT-LINE", draft: "the lemur sentence of the draft", because: "the wombat reason to refuse", name: "the gecko measurement name" };
  return room(async (r) => {
    const id = (await r.json("start", P.question, "--judged-by", P.judged, ...r.S)).id;
    assert.equal((await r.spike("ask", id, P.task, ...r.S)).code, 0);
    await r.spike("refuse", await waiting(r, id), "--because", P.because);
    await until("the agent ended", () => r.store.spikes.sessions(id)[0]!.state === "complete");
    const c = (await r.json("run", id, "--", `echo ${P.output} 41 ms`)).id;
    assert.equal((await r.spike("measure", id, P.name, "41", "--unit", "ms", "--from", c)).code, 0);
    assert.equal((await r.spike("conclude", id, "--answer", "yes", ...r.S)).code, 0);
    assert.equal((await r.spike("abandon", (await r.begin()), "--because", P.because)).code, 0);
    await r.close();
    const shared = join(r.w.root, "shared"); mkdirSync(shared);
    writeFileSync(join(shared, "events.jsonl"), readFileSync(join(r.w.host, "events.jsonl"))); writeFileSync(join(shared, "record.json"), JSON.stringify(await showRecord(r.w.storeDir)));
    const types = readFileSync(join(shared, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).type);
    for (const t of ["bench.spike-started", "bench.command-decided", "bench.spike-concluded", "bench.spike-abandoned"]) assert.ok(types.includes(t), t);
    for (const [what, phrase] of Object.entries(P)) {
      assert.deepEqual(filesContaining(phrase, [r.w.storeDir, r.w.config, shared]), [], what);
      assert.notDeepEqual(filesContaining(phrase, [r.w.host]), [], `${what}: it is found where it does belong`);
      assert.ok(!runGit(r.w.repo, "log", "--all", "--format=%B%an%ae").includes(phrase), `${what}: in no commit message`);
    }
  }, { steps: [run(P.command, P.purpose), "Done."], report: () => JSON.stringify({ summary: P.draft, measured: [], tried: [], failed: [], open: [] }) });
});

test("the role given to new factories is the one in this repository", () => {
  assert.equal(SPIKE_ENGINEER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/spike-engineer.md", import.meta.url), "utf8"));
});
