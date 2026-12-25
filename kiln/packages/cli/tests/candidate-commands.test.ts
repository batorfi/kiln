// r35 T029, T030 (FR-040 to FR-046, SC-005): `kiln candidate` against a real factory with real pages: what others see is shown first, private work stays private, and evidence is judged as it is now.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { readCandidates } from "#director/roadmap/candidates.ts";
import type { BenchStore } from "#bench/store.ts";
import { until } from "../../bench/tests/support/factory.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { candidateCommand } from "../src/candidate-commands.ts";
import { noteCommand } from "../src/note-commands.ts";
import { spikeCommand, type Asker } from "../src/spike-commands.ts";
import { realWikiPort } from "../src/wiki-port.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

interface Out { code: number; text: string; data: any; asked: string[] }
interface Room { w: World; x: Awaited<ReturnType<typeof openResearch>>; store: BenchStore; run(command: "candidate" | "note" | "spike", args: string[], answers?: (string | null)[]): Promise<Out>; cand(...args: string[]): Promise<Out>; json(...args: string[]): Promise<any>; propose(...args: string[]): Promise<string>; page(name: string, text: string, vault?: string): void; stop(): Promise<void> }
const PAGE = (labels: string, body = "Three products use a cursor and one stream.") => `---\n${labels}\n---\n# How others stream\n\n${body}\n`;
const READ = 'origins: ["research step"]\nmaturity: exploratory';
async function room(go: (r: Room) => Promise<void>): Promise<void> {
  const w = makeWorld();
  try {
    const x = await openResearch(w, (i) => reply(i, ["no form"]), undefined, realWikiPort), where = ["--host-dir", w.host, "--config-dir", w.config, "--store", w.storeDir], ACTS = { candidate: candidateCommand, spike: spikeCommand, note: (a: string[]) => noteCommand(a) };
    let open = true; const stop = async () => { if (open) { open = false; await x.close(); } };
    const run: Room["run"] = async (command, args, answers = []) => {
      const lines: string[] = [], asked: string[] = [], { log, error } = console, cut = args.indexOf("--"), all = cut < 0 ? [...args, ...where] : [...args.slice(0, cut), ...where, ...args.slice(cut)];
      const asker: Asker = { ask: async (q) => { asked.push(q); return answers.length > 0 ? answers.shift()! : null; } };
      console.log = (...a: unknown[]) => void lines.push(a.join(" ")); console.error = console.log;
      let code: number; try { code = await ACTS[command](all, asker); } finally { console.log = log; console.error = error; }
      let data: any; try { data = JSON.parse(lines.at(-1)!); } catch { /* words */ }
      return { code, text: [...asked, ...lines].join("\n"), data, asked };
    };
    const cand = (...args: string[]) => run("candidate", args), json = async (...args: string[]) => { const r = await cand(...args, "--json"); assert.equal(r.code, 0, r.text); return r.data; };
    const page = (name: string, text: string, vault = "wiki") => { const at = join(w.root, vault); mkdirSync(join(at, "pages"), { recursive: true }); writeFileSync(join(at, "pages", `${name}.md`), text); };
    try { await go({ w, x, store: x.store, run, cand, json, page, stop, propose: async (...args) => (await json("propose", "--name", "Fast exports", "--sentence", "Customers export their orders in seconds.", ...args, "--yes")).id }); } finally { await stop(); }
  } finally { w.remove(); }
}

test("propose: exactly what others will see is shown, and nothing exists before the yes", () => room(async (r) => {
  const words = ["propose", "--name", "Fast exports", "--sentence", "Customers export their orders in seconds.", "--assumes", "100,000 orders fit"];
  const no = await r.run("candidate", words, ["n"]);
  assert.equal(no.code, 1); assert.match(no.asked[0]!, /What others will see:\n\nFast exports\nCustomers export[\s\S]*Unknown, because there is no evidence yet[\s\S]*1 {2}100,000 orders fit {2}\(unproven\)[\s\S]*Proposed by/);
  assert.match((await r.cand(...words)).text, /To agree: --yes/); assert.equal((await r.cand(...words, "--json")).data.needs, "yes");
  assert.deepEqual(await readCandidates(r.w.storeDir), []);
  const yes = await r.run("candidate", words, ["y"]);
  assert.equal(yes.code, 0, yes.text); assert.match(yes.text, /is a candidate now\. Everybody in this factory sees it/);
  assert.match((await r.cand("list")).text, /Fast exports[\s\S]*no order and decides nothing/);
  assert.equal((await r.cand("propose", "--name", "x")).code, 2); assert.equal((await r.cand("toString")).code, 2); assert.equal((await r.cand("propose", "--name", "x", "--sentence", "y".repeat(301), "--yes")).code, 1);
}));

test("evidence: a page with its labels counts, a drifted, contradicted or missing one does not, and the reason is said", () => room(async (r) => {
  const id = await r.propose("--assumes", "It fits", "--assumes", "It is wanted");
  r.page("streams", PAGE(READ)); r.page("load", PAGE('origins: ["research step"]\nmaturity: validated\nchecked-against: "measurement:x"', "It **takes** 6 seconds [M1], see [[streams|the others]]."), "shop");
  const one = await r.run("candidate", ["evidence", id, "--page", "streams"], ["y"]);
  assert.match(one.asked[0]!, /How others stream {2}\(factory\/streams\)\n {4}research step · exploratory\n {4}Three products use a cursor[\s\S]*Before {2}Unknown[\s\S]*After {3}Thin/);
  assert.match((await r.cand("evidence", id, "--page", "workshop/load", "--proves", "1", "--yes")).text, /It takes 6 seconds, see the others\.[\s\S]*one assumption is unproven/);
  const show = async () => (await r.json("show", id));
  await r.cand("edit", id, "--drop", "2", "--yes");
  assert.equal((await show()).readiness.word, "ready");
  await r.cand("edit", id, "--assumes", "No new service", "--yes"); assert.equal((await show()).readiness.word, "thin");
  assert.match((await r.cand("evidence", id, "--page", "workshop/load", "--proves", "2", "--yes")).text, /Ready, because it was validated/); assert.equal((await show()).evidence.length, 2);
  const head = runGit(r.w.repo, "rev-parse", "HEAD");
  r.page("load", PAGE(`origins: ["research step"]\nmaturity: validated\nchecked-against: "x"\ncode: ["src/lease.ts@${head}"]`), "shop");
  assert.equal((await show()).readiness.word, "ready");
  writeFileSync(join(r.w.repo, "src", "lease.ts"), "export const LEASE_SECONDS = 60;\n"); runGit(r.w.repo, "commit", "-qam", "change");
  assert.deepEqual([(await show()).readiness.word, (await show()).readiness.discounted], ["thin", [{ ref: "workshop/load", why: "the code it describes has changed" }]]);
  assert.match((await r.cand("show", id)).text, /Drifted \(src\/lease\.ts has changed[\s\S]*does not count towards "ready"[\s\S]*It fits {2}\(unproven: workshop\/load no longer counts\)/);
  r.page("load", "# Something else\n", "shop"); assert.equal((await show()).readiness.word, "thin", "without labels it is only read about");
  assert.match((await r.cand("evidence", id, "--page", "factory/none", "--yes")).text, /there is no page "factory\/none"/); assert.equal((await r.cand("evidence", id, "--page", "streams", "--proves", "7", "--yes")).code, 2);
  assert.match((await r.cand("evidence", id, "--page", "streams", "--yes")).text, /already/);
  await r.stop();
  assert.match((await r.cand("list", "--vault-path", join(r.w.root, "wiki"))).text, /Fast exports/, "read without the factory"); assert.match((await r.cand("close", id, "--because", "x")).text, /not running/);
}));

test("a spike for a candidate: its report is no evidence until it is promoted, a no makes it thin, code that changes makes it drift, and its time counts without a name", () => room(async (r) => {
  const id = await r.propose(), sp = async (...a: string[]) => { const o = await r.run("spike", ["--json", ...a]); assert.equal(o.code, 0, o.text); return o.data; };
  const s = (await sp("start", "Is a private-question-zebra fast?", "--judged-by", "a second", "--for", id)).id, folder = r.store.spikes.must(s).folder!;
  writeFileSync(join(folder, "src", "lease.ts"), "export const LEASE_SECONDS = 1;\n");
  const c = (await sp("run", s, "--", "echo took 41 ms")).id; await sp("measure", s, "Export", "41", "--unit", "ms", "--from", c);
  assert.match((await r.cand("evidence", id, "--page", s, "--yes")).text, /no report yet/);
  await sp("conclude", s, "--answer", "no", "--no-model");
  const note = r.store.spikes.must(s).reportNote!;
  assert.match((await r.cand("evidence", id, "--page", note, "--yes")).text, new RegExp(`${note} is private, so it is no evidence yet.*kiln note promote ${note}`));
  r.x.bench.startTending();
  await until("the running factory has the total", async () => Object.keys((await readCandidates(r.w.storeDir))[0]!.work).length === 1);
  assert.deepEqual((await r.json("show", id)).work.spikes, 1); assert.match((await r.cand("show", id)).text, new RegExp(`Work so far: 1 spike: \\d+ min, \\$0\\.00[\\s\\S]*Only you see this: it is linked to ${s}`));
  assert.doesNotMatch((await r.cand("show", id, "--by", "ben")).text, /Only you see this/);
  assert.deepEqual(filesContaining("private-question-zebra", [r.w.storeDir]), [], "nothing of it is in the factory"); assert.ok(!JSON.stringify(await readCandidates(r.w.storeDir)).includes(s));
  const p = (await r.run("note", ["promote", note, "--to", "factory", "--json"])).data.id; assert.equal((await r.run("note", ["promote", "--confirm", p])).code, 0);
  const added = await r.cand("evidence", id, "--page", s, "--yes");
  assert.equal(added.code, 0, added.text); assert.match(added.text, new RegExp(`factory/spike-report-${p}[\\s\\S]*spike-measured · exploratory[\\s\\S]*Thin, because a spike answered no`));
  assert.match((await r.cand("show", id)).text, /close the candidate and say why/);
  assert.equal((await r.json("show", id)).evidence[0].why, undefined);
  writeFileSync(join(r.w.repo, "src", "lease.ts"), "export const LEASE_SECONDS = 2;\n"); runGit(r.w.repo, "commit", "-qam", "change");
  assert.match((await r.json("show", id)).evidence[0].why, /the code it describes has changed/);
}));

test("from a note: others see that there is one, never which or what; the note may go", () => room(async (r) => {
  const n = (await r.run("note", ["add", "--text", "people keep asking for the-planted-giraffe", "--json"])).data.id;
  const shown = await r.run("candidate", ["propose", "--name", "Fast exports", "--sentence", "In seconds.", "--from", n], ["y"]);
  assert.match(shown.asked[0]!, new RegExp(`Proposed by .*, from a note[\\s\\S]*${n} stays private`)); assert.doesNotMatch(shown.text, /giraffe/);
  const [c] = await readCandidates(r.w.storeDir);
  assert.equal(c!.from, "note"); assert.ok(!JSON.stringify([c, await showRecord(r.w.storeDir)]).includes(n));
  assert.deepEqual(filesContaining("the-planted-giraffe", [r.w.storeDir]), []);
  assert.match((await r.run("note", ["link", n, "--candidate", c!.id])).text, /A note has no time or cost/); assert.equal((await r.run("note", ["link", n, "--candidate", "cd-0000000000"])).code, 1);
  const secret = (await r.run("note", ["add", "--text", "password: hunter2hunter2", "--json"])).data.id;
  assert.match((await r.cand("propose", "--name", "Other", "--sentence", "Another.", "--from", secret, "--yes")).text, /may contain a secret/);
  assert.match((await r.cand("propose", "--name", "Other", "--sentence", "Another.", "--from", "n-0000000000", "--yes")).text, /is no note, research or spike of yours/);
}));

test("close, propose again, open again, merge: the reason is shown to who proposes the same", () => room(async (r) => {
  const a = await r.propose();
  assert.equal((await r.cand("close", a)).code, 2);
  assert.equal((await r.cand("close", a, "--because", "Too large for what it gives.")).code, 0);
  assert.match((await r.cand("list")).text, /no candidate is open/); assert.match((await r.cand("list", "--all")).text, /Closed by .*: "Too large for what it gives\."/);
  const again = await r.run("candidate", ["propose", "--name", "Export as a service", "--sentence", "Somebody runs it."], ["y"]);
  assert.match(again.asked[0]!, new RegExp(`Something like it was closed before: ${a} {2}Fast exports\\nClosed by .*"Too large`));
  const b = (await r.json("list"))[0].id;
  assert.equal((await r.cand("reopen", a, "--because", "Asked for again.")).code, 0);
  assert.match((await r.cand("show", a)).text, /Opened again by .*"Asked for again\."/);
  const merged = await r.run("candidate", ["merge", a, "--into", b], ["y"]);
  assert.match(merged.asked[0]!, /cannot be undone/); assert.equal(merged.code, 0, merged.text);
  assert.match((await r.cand("show", a)).text, new RegExp(`Merged into ${b}`));
  assert.match((await r.cand("edit", a, "--name", "X", "--yes")).text, /was merged into/);
  assert.deepEqual((await showRecord(r.w.storeDir)).filter((e) => /^roadmap\./.test(e.type)), [], "the roadmap knows of none of it");
}));
