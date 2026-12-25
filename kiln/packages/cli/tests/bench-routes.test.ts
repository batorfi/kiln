// r35 T038 (contracts/bench.md, FR-060, FR-061, FR-063): the Bench screen's routes, as a browser asks them, around a real factory, real folders and real commands of ours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { showRecord } from "#durable/record/tools.ts";
import { readCandidates } from "#director/roadmap/candidates.ts";
import { captureItem, WorkshopStore, writeRawContent } from "#server/feed-store.ts";
import { faultIn, mayAsk } from "../src/bench-fields.ts";
import { inPage } from "../src/bench-routes.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { benchWeb, type BenchWeb } from "./support/bench-web.ts";
import { kiln } from "./support/kiln.ts";
import { file, run } from "./support/spike-room.ts";

const READS = ["", "/search?q=a", "/branches"].map((p) => `/bench${p}`), NOTE = "Customers export to load the data elsewhere", START = { question: "Can the export be faster?", judgedBy: "under a second" };
const PAGE = (labels: string, body = "Three products use a cursor and one stream.") => `---\n${labels}\n---\n# How others stream\n\n${body}\n`;
const waits = (x: BenchWeb, id: string, n = 0) => x.until(`/bench/spike?id=${id}`, (b) => b.waiting.length > 0 && b.commands.length > n).then((b) => b.waiting[0]);

test("everything needs the page's secret, a change needs it in its header, and what is not in the list is refused", () => benchWeb(async (x) => {
  for (const p of READS) { assert.equal((await x.get(p, "")).status, 403, p); const ok = await x.get(p); assert.equal(ok.status, 200, `${p}: ${JSON.stringify(ok.body)}`); assert.equal(ok.headers.get("cache-control"), "no-store"); }
  assert.equal((await x.act("note add", { text: "x" }, {})).status, 403); assert.equal((await x.act("note add", { text: "x" }, { cookie: "kiln_secret=test-secret" })).status, 403);
  for (const [c, f] of [["spike", {}], ["constructor", {}], ["note add", {}], ["note add", { text: "a", web: "b" }], ["note add", { text: 3 }], ["note add", { text: "a", by: "human@ben" }], ["note promote", { notes: [], to: "factory" }], ["spike conclude", { id: "sp-0123456789", answer: "maybe" }], ["spike extend", { id: "sp-0123456789", minutes: 1.5 }], ["candidate propose", { id: "../x", name: "a", sentence: "b" }]] as const) assert.equal((await x.act(c, f)).status, 400, `${c} ${JSON.stringify(f)}`);
  for (const at of ["note?id=n-0123456789", "note?id=../../etc/passwd", "research?id=s-0123456789", "spike?id=sp-0123456789", "command?id=c-0123456789", "candidate?id=cd-0123456789", "promotion?id=p-0123456789", "asked?id=s-0123456789"]) assert.equal((await x.get(`/bench/${at}`)).status, 404, at);
  assert.equal(faultIn(mayAsk["spike run"], { id: "a", text: "b", env: ["A"] }), null); assert.equal(x.seen.length, 0);
}));

test("what a sentence says to a person at a terminal is left out of a page", () => {
  assert.equal(inPage('the time of sp-1 is up. Nothing new starts until you decide: give it more time with "kiln spike extend sp-1 --minutes 30", or end it'), "the time of sp-1 is up. Nothing new starts until you decide.");
  assert.equal(inPage('note n-1 may contain a secret (aws): it cannot be promoted until you run "kiln note clear n-1"'), "note n-1 may contain a secret (aws): it cannot be promoted.");
  assert.equal(inPage('there is no page "a". Find it with "kiln wiki search"'), 'there is no page "a".'); assert.equal(inPage("a plain sentence"), "a plain sentence");
});

test("the screen offers what the terminal offers, but for voice", () => {
  const said = ["note", "research", "spike", "candidate"].flatMap((c) => { const usage = /const USAGE = `([\s\S]*?)`;/.exec(readFileSync(new URL(`../src/${c}-commands.ts`, import.meta.url), "utf8"))![1]!; return [...usage.matchAll(new RegExp(`kiln ${c} ([a-z][a-z-]*)`, "g"))].map((m) => `${c} ${m[1]}`).concat([...usage.matchAll(/\| ([a-z][a-z-]*) </g)].map((m) => `${c} ${m[1]}`)); });
  /** These only read: a page shows them. */
  const shown = new Set(["note list", "note show", "research status", "research show", "spike list", "spike show", "spike commands", "spike report", "spike branches", "candidate list", "candidate show"]), acts = Object.keys(mayAsk);
  assert.ok(said.length > 30); for (const s of new Set(said)) assert.ok(shown.has(s) || acts.some((a) => a === s || a.startsWith(`${s} --`)), s);
});

test("a note: kept, read as text, edited, found, cleared, deleted; and nobody else learns a word of it", () => benchWeb(async (x) => {
  const { id } = await x.did("note add", { text: `# ${NOTE}\n\n<img src=x onerror=alert(1)> ZEPPELIN-WORDS [[limits]]` }), v = (await x.get(`/bench/note?id=${id}`)).body;
  assert.equal(v.title, NOTE); assert.equal(v.from, "typed here"); assert.equal(v.parts.at(-1).text, "<img src=x onerror=alert(1)> ZEPPELIN-WORDS [[limits]]"); assert.ok(existsSync(v.file)); assert.equal(v.checked, "none found");
  const all = (await x.get("/bench")).body; assert.equal(all.notes[0].id, id); assert.deepEqual((await x.get("/bench/search?q=zeppelin")).body.ids, [id]); assert.deepEqual((await x.get("/bench/search?q=balloon")).body.ids, []);
  await x.did("note edit", { id, digest: v.digest, text: "Changed.\npassword: hunter2Zxhunter2Zx\n" }); assert.match(readFileSync(v.file, "utf8"), /^---\ncaptured: [\s\S]*from: cli-text\n---\nChanged\./);
  const late = await x.act("note edit", { id, digest: v.digest, text: "late" }); assert.equal(late.status, 409); assert.match(late.body.error, /changed in another place/);
  const now = (await x.get(`/bench/note?id=${id}`)).body; assert.ok(now.secret); const no = await x.act("note promote", { notes: [id], to: "factory" }); assert.equal(no.status, 422); assert.match(no.body.error, /may contain a secret/); assert.doesNotMatch(no.body.error, /kiln note/);
  await x.did("note clear", { id }); assert.equal((await x.get(`/bench/note?id=${id}`)).body.secret, null);
  assert.deepEqual(await x.did("note delete", { id, digest: now.digest }), { inHistory: true }); assert.ok(!existsSync(v.file)); assert.equal((await x.get(`/bench/note?id=${id}`)).status, 422);
  writeFileSync(join(all.settings.notebook, "own.md"), "Mine alone.\n"); const mine = (await x.get("/bench")).body.notes.find((n: any) => n.from === "a file of your own"), m = (await x.get(`/bench/note?id=${mine.id}`)).body; assert.equal(m.mayEdit, false); assert.equal((await x.act("note edit", { id: mine.id, digest: m.digest, text: "x" })).status, 422); assert.equal((await x.act("note delete", { id: mine.id, digest: m.digest })).status, 422);
  assert.deepEqual(filesContaining("ZEPPELIN-WORDS", [x.w.storeDir]), []);
}));

test("a file, lines of the code and a page are kept; no file outside the repository can be named", () => benchWeb(async (x) => {
  const f = await x.did("note add", { name: "../../a b.txt", file: Buffer.from("From a file.\n").toString("base64") }); assert.match((await x.get(`/bench/note?id=${f.id}`)).body.from, /from the file a b\.txt/);
  const bin = await x.did("note add", { name: "p.png", file: Buffer.from([1, 0, 2]).toString("base64") }); assert.match((await x.get(`/bench/note?id=${bin.id}`)).body.beside, /^attachments\/n-/);
  const c = await x.did("note add", { code: "src/lease.ts:1" }); assert.match((await x.get(`/bench/note?id=${c.id}`)).body.from, /src\/lease\.ts, lines 1 to 1/);
  for (const code of ["../host/events.jsonl:1", "/etc/hosts:1", "src/lease.ts", "src/none.ts:1"]) assert.equal((await x.act("note add", { code })).status, 422, code);
  x.page("streams", PAGE('origins: ["research step"]\nmaturity: exploratory')); const p = await x.did("note add", { item: "page:factory/streams" }), v = (await x.get(`/bench/note?id=${p.id}`)).body; assert.match(v.from, /page factory\/streams/);
}));

test("Note this: a Feed item is kept whole, and one that is not there is said to be missing", () => benchWeb(async (x) => {
  const store = new WorkshopStore(x.w.host), words = "The vacuum takes 50 minutes. ".repeat(40).trim(), item = captureItem(x.w.host, store, { kind: "text", contentHash: "h", source: "web-text", secretFlagged: false }, Date.now()); writeRawContent(x.w.host, item.id, Buffer.from(words)); store.close();
  const { id } = await x.did("note add", { item: `feed:${item.id}` }), v = (await x.get(`/bench/note?id=${id}`)).body; assert.equal(v.text.trim(), words); assert.equal(v.from, `from your Feed, item ${item.id}`); assert.equal((await x.did("note add", { item: `feed:${item.id}` })).id, id, "asked twice, it is one note");
  for (const none of ["feed:nothing", "feed:../../x", "finding:none", "brief:none", "page:factory/none", "secret:x"]) assert.equal((await x.act("note add", { item: none })).status, 422, none);
}));

test("a note becomes knowledge: the keeper drafts, exactly what others will see is shown, and only its digest shares it", () => benchWeb(async (x) => {
  const { id } = await x.did("note add", { text: `${NOTE}. PRIVATE-WORD.` }), { promotion } = await x.did("note promote", { notes: [id], to: "factory" });
  const p = await x.until(`/bench/promotion?id=${promotion}`, (b) => b.state === "awaiting-confirmation"); assert.ok(p.parts.length > 0); assert.match(p.says, /exploratory$/);
  const e = await x.did("note promote --edit", { id: promotion, digest: p.digest, text: `# Why they export\n\n- They load it elsewhere [${id}]\n\n## Sources\n\n- [${id}] private note\n` }); assert.notEqual(e.digest, p.digest);
  const late = await x.act("note promote --confirm", { id: promotion, digest: p.digest }); assert.equal(late.status, 409); assert.equal(late.body.now.digest, e.digest); assert.deepEqual(filesContaining("load it elsewhere", [x.w.storeDir, join(x.w.root, "wiki")].filter(existsSync)), []);
  await x.did("note promote --cancel", { id: promotion }); assert.equal((await x.get(`/bench/promotion?id=${promotion}`)).body.state, "cancelled"); assert.equal((await x.act("note promote --confirm", { id: promotion, digest: e.digest })).status, 422);
}));

test("research: the plan first, then exactly that plan, and the draft is a note", () => benchWeb(async (x) => {
  const n = await x.did("note add", { text: NOTE }), a = await x.did("research", { text: "How long is a lease?", notes: [n.id], noWeb: true }); assert.deepEqual(a.plan.notes, [n.id]); assert.ok(a.plan.lines.some(([k]: string[]) => k === "Leaves")); assert.equal(x.seen.length, 0);
  const b = await x.did("research plan", { id: a.id, paths: ["src"], noWeb: true }); assert.notEqual(b.plan.digest, a.plan.digest);
  const old = await x.act("research confirm", { id: a.id, digest: a.plan.digest }); assert.equal(old.status, 409); assert.equal(old.body.plan.digest, b.plan.digest); assert.equal(x.seen.length, 0);
  assert.equal((await x.get(`/bench/research?id=${a.id}`)).body.plan.digest, b.plan.digest); await x.did("research confirm", { id: a.id, digest: b.plan.digest });
  const v = await x.until(`/bench/research?id=${a.id}`, (r) => r.ended); assert.equal(v.question, "How long is a lease?"); assert.ok(x.seen.length > 0);
  const c = await x.did("research", { text: "Another?", noWeb: true }); await x.did("research cancel", { id: c.id }); assert.equal((await x.get(`/bench/research?id=${c.id}`)).body.state, "cancelled");
}));

test("a spike: an agent's command is shown whole, allowed by the digest of its words, refused with a reason, asked again and stopped", () => benchWeb(async (x) => {
  const { id } = await x.did("spike start", START); await x.did("spike ask", { id, text: "Measure it" });
  const c = await waits(x, id), hidden = `npm​ test && printf '<script>alert(1)</script>\\n'`; assert.equal(c.text, hidden.replace("​", "<U+200B>")); assert.equal(c.hidden, 1); assert.equal(c.purpose, "to see"); assert.deepEqual(c.files, []);
  const needs = (await x.get("/needs")).body, line = needs.find((i: any) => i.bench); assert.deepEqual([line.section, line.bench.spike, line.bench.command, line.bench.about], ["waiting-on-you", id, c.text, START.question]); assert.ok(!(await x.f.needs()).some((i) => i.bench), "the factory does not know of it");
  const typed = await kiln(["needs", "--store", x.w.storeDir]); assert.match(typed.stdout, /"bench":\{"spike":"sp-/, `${typed.stderr}`);
  const unread = await x.act("spike allow", { id: c.id, digest: c.digest }); assert.equal(unread.status, 409); assert.equal(unread.body.needs, "read");
  const other = await x.act("spike allow", { id: c.id, digest: "0".repeat(16), read: true }); assert.equal(other.status, 409); assert.equal((await x.get(`/bench/command?id=${c.id}`)).body.state, "asked"); assert.equal((await x.get(`/bench/spike?id=${id}`)).body.warned, false);
  await x.did("spike refuse", { id: c.id, because: "not with a hidden character" }); const d = await waits(x, id, 1); assert.equal(d.text, "echo one"); await x.did("spike allow", { id: d.id, digest: d.digest, read: true, again: true });
  const e = await waits(x, id, 2); assert.equal(e.text, "sleep 60"); assert.equal(e.since.length, 7); await x.did("spike allow", { id: e.id, digest: e.digest }); await x.until(`/bench/command?id=${e.id}`, (b) => b.state === "running");
  await x.did("spike steer", { id, text: "Use a cursor, not pages." }); await x.did("spike stop", { id });
  const v = (await x.get(`/bench/spike?id=${id}`)).body; assert.deepEqual(v.commands.map((k: any) => k.state), ["refused", "done", "stopped"]); assert.equal(v.commands[0].because, "not with a hidden character"); assert.equal(v.said[0].text, "Use a cursor, not pages."); assert.equal(v.agent, null); assert.equal(v.live, true); assert.match(v.noSandbox, /cannot prevent/); assert.equal(v.ungated, "ungated");
  assert.equal((await x.act("spike allow", { id: d.id, digest: d.digest })).status, 422); assert.deepEqual(filesContaining("Use a cursor, not", [x.w.storeDir]), []); assert.doesNotMatch(readFileSync(join(x.w.host, "events.jsonl"), "utf8"), /cursor|npm|hidden character/);
}, { steps: [run("npm​ test && printf '<script>alert(1)</script>\\n'"), run("echo one"), run("sleep 60"), "Done."] }));

test("a person's own command: measured, a secret in it held back, repeated, given more time, paused and concluded with a report", () => benchWeb(async (x) => {
  const cd = await x.did("candidate propose", { name: "Fast exports", sentence: "In seconds." }), made = await x.did("candidate propose", { id: cd.seen.candidate.id, name: "Fast exports", sentence: "In seconds.", confirmed: cd.digest });
  const { id } = await x.did("spike start", { ...START, minutes: 30, for: made.id }), ran = async (text: string, more = {}) => { const { id: c } = await x.did("spike run", { id, text, ...more }); return x.until(`/bench/command?id=${c}`, (b) => !["allowed", "running"].includes(b.state)); };
  const a = await ran("echo '<b>rows</b> 1000 in 412 ms'; echo changed > new.txt"); assert.equal(a.output, "<b>rows</b> 1000 in 412 ms\n"); assert.match(a.outcome, /exit code 0/);
  await x.did("spike measure", { id, name: "1,000 rows", value: "412", unit: "ms", from: a.id }); assert.equal((await x.act("spike measure", { id, name: "x", value: "999", from: a.id })).status, 422);
  const s = await ran("printf 'password: hunter2Zx%s\\n' hunter2Zx"); assert.ok(s.secret); assert.equal((await x.act("spike measure", { id, name: "x", value: "hunter2Zxhunter2Zx", from: s.id })).status, 422); await x.did("spike clear", { id: s.id }); assert.equal((await x.get(`/bench/command?id=${s.id}`)).body.secret, null);
  const r = await ran("true", { times: 3 }); await x.until(`/bench/spike?id=${id}`, (b) => b.commands.filter((c: any) => c.series === r.series && c.state === "done").length === 3); await x.did("spike measure", { id, name: "Nothing", value: "time", from: r.id });
  assert.equal((await x.act("spike run", { id, text: "true", env: ["K35_NONE"] })).status, 422); await x.did("spike pause", { id }); assert.equal((await x.get(`/bench/spike?id=${id}`)).body.paused, true); await x.did("spike resume", { id }); assert.equal((await x.did("spike extend", { id, minutes: 15 })).minutes, 45);
  const { note } = await x.did("spike conclude", { id, answer: "partly", noModel: true }), n = (await x.get(`/bench/note?id=${note}`)).body; assert.equal(n.spike.answer, "partly"); assert.equal(n.measured, 2); assert.equal(n.notMeasured, 0); assert.match(n.from, /spike report/);
  await x.did("note edit", { id: note, digest: n.digest, text: n.text.replace("412 ms", "300 ms") }); const edited = (await x.get(`/bench/note?id=${note}`)).body; assert.equal(edited.measured, 1); assert.ok(edited.notMeasured > 0, "a figure that a person changed has lost its label");
  const kept = (await x.get("/bench/branches")).body.branches; assert.deepEqual(kept.map((b: any) => b.spike.id), [id]); const ask = await x.did("spike forget", { id }); assert.equal(ask.seen.branch, kept[0].branch); assert.match(runGit(x.w.repo, "branch"), /spike\//); await x.did("spike forget", { id, confirmed: ask.digest }); assert.doesNotMatch(runGit(x.w.repo, "branch"), /spike\//);
  assert.ok(readEvents(join(x.w.host, "events.jsonl")).some((e) => e.type === "bench.spike-concluded"));
}));

test("KILN's own keys are given to no command, and the keeper drafts a report behind the answer", () => benchWeb(async (x) => {
  const at = join(x.w.config, "providers", "local.yaml"); writeFileSync(at, `${readFileSync(at, "utf8")}credentials: env:K35_KEY\n`); process.env.K35_KEY = "not-a-key";
  try {
    const { id } = await x.did("spike start", START), no = await x.act("spike run", { id, text: "true", env: ["K35_KEY"] }); assert.equal(no.status, 422); assert.match(no.body.error, /KILN's own key/); assert.equal((await x.spike("run", id, "--env", "K35_KEY", "--", "true")).code, 2);
    const c = await x.did("spike conclude", { id, answer: "no" }); assert.equal(c.note, null); const v = await x.until(`/bench/spike?id=${id}`, (b) => b.note !== null); assert.equal(v.state, "concluded"); assert.equal(v.live, false); assert.equal((await x.act("spike run", { id, text: "true" })).status, 422);
    const b = await x.did("spike start", START); assert.equal((await x.act("spike abandon", { id: b.id, because: " " })).status, 422); assert.equal((await x.did("spike abandon", { id: b.id, because: "the library needs a licence" })).because, "the library needs a licence");
  } finally { delete process.env.K35_KEY; }
}));

test("candidates: what others will see first, then exactly that; somebody else's change is not written over", () => benchWeb(async (x) => {
  x.page("streams", PAGE('origins: ["research step"]\nmaturity: exploratory')); const n = await x.did("note add", { text: `${NOTE} PRIVATE-WORD` }), words = { name: "Fast exports", sentence: "In <b>seconds</b>.", assumes: ["It fits", "No new service"], from: n.id };
  const p = await x.did("candidate propose", words); assert.equal(p.seen.private, "note"); assert.equal(p.seen.candidate.readiness.word, "unknown"); assert.deepEqual(await readCandidates(x.w.storeDir), []);
  const id = p.seen.candidate.id; assert.equal((await x.act("candidate propose", { ...words, id, sentence: "Other.", confirmed: p.digest })).status, 409); assert.deepEqual(await readCandidates(x.w.storeDir), []); await x.did("candidate propose", { ...words, id, confirmed: p.digest });
  const e = await x.did("candidate evidence", { id, page: "factory/streams", proves: ["It fits"] }); assert.deepEqual([e.seen.before.readiness.word, e.seen.after.readiness.word, e.seen.page.title], ["unknown", "thin", "How others stream"]); await x.did("candidate evidence", { id, page: "factory/streams", proves: ["It fits"], confirmed: e.digest });
  const c = (await x.get(`/bench/candidate?id=${id}`)).body; assert.deepEqual(c.mine, [{ id: n.id, what: "note" }]); assert.deepEqual(c.assumptions.map((s: any) => s.proven), [true, false]);
  const ch = { id, seen: c.digest, assumes: ["It fits"], name: "Faster exports" }, g = await x.did("candidate edit", ch); assert.equal(g.seen.after.assumptions.length, 1); await x.did("candidate edit", { ...ch, confirmed: g.digest }); const late = await x.act("candidate edit", { ...ch, name: "Mine" }); assert.equal(late.status, 409); assert.equal(late.body.now.name, "Faster exports");
  const q = await x.did("candidate propose", { name: "Faster export", sentence: "The same." }); assert.equal(q.seen.like[0].id, id); await x.did("candidate propose", { name: "Faster export", sentence: "The same.", id: q.seen.candidate.id, confirmed: q.digest });
  const m = await x.did("candidate merge", { id: q.seen.candidate.id, into: id }); await x.did("candidate merge", { id: q.seen.candidate.id, into: id, confirmed: m.digest });
  const seen = async () => (await x.get(`/bench/candidate?id=${id}`)).body.digest; await x.did("candidate close", { id, seen: await seen(), because: "Too large." }); assert.equal((await x.act("candidate to-roadmap", { id })).status, 409); await x.did("candidate reopen", { id, seen: await seen(), because: "Smaller now." });
  const t = await x.did("candidate to-roadmap", { id }), done = await x.act("candidate to-roadmap", { id, confirmed: t.digest }); assert.equal(done.status, 200, JSON.stringify(done.body)); assert.ok(done.body.done.row);
  await x.did("note link", { id: n.id, candidate: id }); assert.deepEqual(filesContaining("PRIVATE-WORD", [x.w.storeDir]), []); await x.close(); assert.doesNotMatch(JSON.stringify(await showRecord(x.w.storeDir)), /PRIVATE-WORD|In <b>/);
}));

test("a bench has one owner: when the workshop names somebody else, nothing of the first is shown to a person who asks by name", () => benchWeb(async (x) => {
  await x.did("note add", { text: "ONLY-FOR-ZSOLT" }); assert.equal((await x.get("/bench")).body.you, "zsolt");
  const r = await x.spike("list", "--by", "ben"); assert.equal(r.code, 1); assert.match(r.text, /private to them/); assert.doesNotMatch(r.text, /ONLY-FOR-ZSOLT/);
  assert.equal((await x.act("note add", { text: "x", by: "ben" })).status, 400, "nobody can say in a page who they are"); assert.deepEqual(filesContaining("ONLY-FOR-ZSOLT", [x.w.storeDir]), []);
}));

test("an ended time box waits, and leaving it and a command alone changes nothing", () => benchWeb(async (x) => {
  const { id } = await x.did("spike start", { ...START, minutes: 1 }); await x.did("spike ask", { id, text: "Go" }); const c = await waits(x, id), before = (await x.get("/bench/spike?id=" + id)).body.commands;
  const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(join(x.store.dir, "bench.db")); // a minute is over sooner than a test can wait
  db.exec(`UPDATE spike SET usedSeconds = 59, createdAt = createdAt - 600000; INSERT OR REPLACE INTO setting (key, value) VALUES ('spikeClock', '${Date.now() - 5000}')`); db.close(); x.store.spikes.tick();
  const items = (await x.get("/needs")).body.filter((i: any) => i.bench); assert.deepEqual(items.map((i: any) => [i.headline, Boolean(i.bench.command)]), [["A command in your spike waits", true], ["The time of your spike is up", false]]); assert.ok(Date.now() - items[1].waitingSince < 60_000);
  const no = await x.act("spike allow", { id: c.id, digest: c.digest, read: true }); assert.equal(no.status, 422); assert.match(no.body.error, /time .* is up/); assert.deepEqual((await x.get("/bench/spike?id=" + id)).body.commands, before);
}, { steps: [file("a.txt", "a"), run("echo one"), "Done."] }));
