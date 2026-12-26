// r36 T032 (designs 4 and 4b; FR-040, FR-041, FR-043, FR-070, FR-071, FR-072): the trace of a feature in the Chrome of this machine and in the terminal, from the same record. Whole, stopped in the middle, older than traces, and with its tools aged out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { WorkshopStore } from "#server/factory-registry.ts";
import { openDoor } from "#server/door/door.ts";
import { pageFiles } from "../src/front-door.ts";
import { exactly } from "../src/trace-commands.ts";
import { BEN } from "../../server/tests/support/big-story.ts";
import { ME, min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { ask, use } from "../../server/tests/support/traced.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";

const skip = CHROME ? false : "no Chrome on this machine", run = promisify(execFile), MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url)), text = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;"), NOW = Date.now(), ago = (days: number): number => Math.round((NOW - T0) / min) - days * 1440;
interface Made { host: string; list: { id: string; name: string; store: string }[]; build: number; done: number }
async function workshop(go: (w: Made) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k36-trace-page-"))), host = join(dir, "host"), store = join(dir, "shop"); mkdirSync(host); const w = new WorkshopStore(host);
  try {
    // five hours of work and a wait of two days
    const a = ago(6), s = new Story("retry").gate(a, a + 10, "gate0").admit(a + 10).step(a + 10, a + 30, "author:3-spec:1").gate(a + 30, a + 2900, "3-spec"), build = s.begin(a + 2900, "build:1"); s.end(a + 2946, build, "build:1"); const judge = s.begin(a + 2946, "judge:6-review:1"); s.end(a + 2970, judge, "judge:6-review:1").gate(a + 2970, a + 3001, "6-review", "revise").back(a + 3001, "6-review", "@build", ["6-review"], "revise");
    const done = s.begin(a + 3001, "build:2"); s.end(a + 3002, done, "build:2").gate(a + 3002, a + 3010, "6-review", "approve", BEN).gate(a + 3010, a + 3020, "9-pr").put(a + 3020, "walk.completed", { approved: [] });
    const b = ago(3), t = new Story("limits").gate(b, b + 1, "gate0").admit(b + 1), v = t.begin(b + 1, "verify:7-verification:1", true); t.lane(b + 1, v, true).start(b + 308).lane(b + 308, v, false, "owner-restart").again(b + 308, v, "verify:7-verification:1", true); t.lane(b + 308, v, true).lane(b + 322, v, false).end(b + 322, v, "verify:7-verification:1"); t.open(b + 322, "7-verification");
    const c = ago(120), o = new Story("cart").gate(c, c + 1, "gate0").admit(c + 1).step(c + 1, c + 48, "author:2-architecture:1").gate(c + 48, c + 60, "2-architecture").put(c + 60, "walk.completed", { approved: [] }), e = new Story("invoice").gate(c, c + 1, "gate0").admit(c + 1), x = e.begin(c + 1, "author:2-architecture:1"); e.end(c + 49, x, "author:2-architecture:1").gate(c + 49, c + 60, "2-architecture").put(c + 60, "walk.completed", { approved: [] });
    // the numbers of steps are the test's own, and a record has each once: the other stories are given their own
    const shift = (story: Story, by: number): void => { for (const m of story.all) { const d = m.data as { unit?: number; holder?: number }; if (d.unit) d.unit += by; if (d.holder) d.holder += by; if (/^unit:/.test(m.subject)) m.subject = `unit:${d.unit}`; } }; shift(t, 100); shift(o, 200); shift(e, 300);
    await write(store, s, t, o, e); w.registerFactory("shop", store, "orders-api", 1); const list = [{ id: "shop", name: "orders-api", store }];
    for (let i = 0; i < 40; i++) ask(host, "shop", "retry", { at: a + 2901 + i, unit: build, took: i === 22 ? 6.2 : 0.8, tokens: [18_400 + i, 5120], model: "gemma4:12b" }); for (let i = 0; i < 38; i++) use(host, "shop", "retry", { at: a + 2901 + i, unit: build, tool: i % 4 === 0 ? "write-file" : "read-file", ms: 100 * i, failed: i === 4 });
    ask(host, "shop", "retry", { at: a + 2960, unit: judge, took: 12, role: "code-reviewer", model: "claude-opus-5-6", place: "remote", usd: 0.42 }); ask(host, "shop", "limits", { at: b + 4, unit: v + 100, took: 2 }); ask(host, "shop", "limits", { at: b + 315, unit: v + 100, took: 3 });
    for (let i = 0; i < 88; i++) ask(host, "shop", "cart", { at: c + 2 + i / 2, unit: null }); ask(host, "shop", "invoice", { at: c + 40, unit: x + 300, took: 30 }); use(host, "shop", "invoice", { at: c + 41, unit: x + 300, tool: "read-file" });
    await go({ host, list, build, done });
  } finally { w.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}

test("the trace of a feature: opened part by part, by keyboard, from an entry and back to it, wide, dark and narrow; and nothing is written", { skip }, () => workshop(async ({ host, list, build, done }) => {
  const files = (): string[] => readdirSync(join(host, ".."), { recursive: true }).map(String).filter((f) => !/front-door|sqlite|-(?:wal|shm)$/.test(f)).sort(), before = files(), log = readFileSync(join(host, "events.jsonl"), "utf8");
  const door = await openDoor({ dir: host, hostDir: host, me: () => ME, alone: false, factories: () => list, files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) });
  try {
    await withChrome(`http://127.0.0.1:${door.port}/f/shop/feature?secret=${door.secret}#/retry/trace`, async (p) => {
      const sound = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${what} at ${w}${dark ? ", dark" : ""}`); await pictured(p, `${what}${w === 390 ? "" : dark ? "-dark" : "-wide"}`, w); } await p.look(1280, false); };
      const to = async (hash: string, until: string): Promise<void> => { await p.run(`document.querySelector('main').remove(); location.hash = ${JSON.stringify(hash)}; location.reload();`).catch(() => {}); await p.run("await new Promise((r) => setTimeout(r, 60));").catch(() => {}); await p.until(until); };
      const press = async (place: string): Promise<void> => { await p.run(`const b = document.querySelector('[data-key="${place}"]'); b.focus(); b.click();`); };
      await p.until("document.querySelector('.tl')"); assert.match(await text(p), /Tabs|Journey\s+Trace\s+Steps and models\s+Entries/); await press(`gate/6-review/2`); await press("gate/6-review/1"); let t = await text(p);
      assert.match(t, /Long waits are cut short, and say so\./); assert.match(t, /Code review, round 1\s+1 h 10/); assert.match(t, /builds the code\s+46 min/); assert.match(t, /judges: Code review\s+24 min/); assert.match(t, /waited for a person\s+31 min/); assert.match(t, /Code review, round 1\s+THE WAY TO IT|The way to it/i);
      await press(`step/${build}`); t = await text(p); assert.match(t, /40 requests, worker on gemma4:12b\s+37 min 24 s/); assert.match(t, /38 tools: read-file 28, write-file 10\s+1 min 10 s/); assert.match(t, /longest request, no\. 23\s+6 min 12 s/); assert.equal(await p.run("return document.activeElement.getAttribute('data-key');"), `step/${build}`, "what was pressed stays under the hand");
      await press(`step/${build}/request/23`); t = await text(p); assert.match(t, /REQUEST NO\. 23\s+Step\s+builds the code\s+Role\s+worker\s+Model\s+gemma4:12b, on this machine\s+Began\s+\S+\s*\S*\s+Took\s+6 min 12 s\s+Tokens\s+18[,.]422 in, 5[,.]120 out\s+Cost\s+\$0\.00/i); assert.match(t, /The tools of each step are kept for 90 days\. Change it/); await sound("trace");
      // every single one is there, and one is found again by its address
      await press(`step/${build}/tools`); assert.equal(await p.run(`return document.querySelectorAll('[data-key^="step/${build}/tool/"]').length;`), 38); await press(`step/${build}/tool/5`); assert.match(await text(p), /write-file, no\. 5\s+failed/); assert.match(await text(p), /Took\s+0\.4 s\s+It\s+failed/); assert.match(await p.run<string>("return location.hash;"), /trace\/step%2F\d+%2Ftool%2F5$/);
      const address = await p.run<string>("return location.hash;"); await to(address, "document.querySelector('.tl [aria-current=true]')"); assert.match(await text(p), /WRITE-FILE, NO\. 5/i);
      // only the longer steps; one gate alone
      await p.run("document.querySelector('[data-key=\"gate/6-review/2\"]').click();"); assert.match(await text(p), /builds the code\s+1 min/); await p.run("document.querySelector('[data-key=only]').click();"); t = await text(p); assert.match(t, /1 shorter step left out/); assert.ok(!(await p.run(`return !!document.querySelector('[data-key="step/${done}"]');`)));
      await p.run("const s = document.querySelector('[data-key=scope]'); s.value = 'gate/6-review/1'; s.dispatchEvent(new Event('change'));"); t = await text(p); assert.doesNotMatch(t, /Specification\s+20 min/); assert.equal(await p.run("return document.querySelectorAll('.tl .d0').length;"), 1);
      // to its entry, and from the entry back to the part
      await press(`step/${build}`); const href = await p.run<string>("return [...document.querySelectorAll('main a')].find((a) => /Its entry in the record/.test(a.textContent)).getAttribute('href');"); assert.match(href, /\/f\/shop\/record#\/entry\/\d+$/);
      await p.run("[...document.querySelectorAll('main a')].find((a) => /Its entry in the record/.test(a.textContent)).click();"); await p.until("document.querySelector('main details[open] pre')"); assert.match(await text(p), /unit\.started/); await p.run("[...document.querySelectorAll('main details[open] a')].find((a) => a.textContent === 'See it in the trace').click();"); await p.until("document.querySelector('.tl [aria-current=true]')"); assert.equal(await p.run("return document.querySelector('.tl [aria-current=true]').getAttribute('data-key');"), `step/${build}`);
      // what is not complete says so
      await to("#/limits/trace", "/did not run/.test(document.querySelector('main').innerText)"); t = await text(p); assert.match(t, /verifies: Verification\s+3 min\s+KILN did not run\s+5 h 04\s+verifies: Verification, taken up again\s+14 min/); assert.match(t, /A request that had not ended when KILN stopped is not in the trace\./); assert.match(t, /It grows while you look/); assert.match(t, /waits for a person now\s+(cut short in the picture\s+)?\d d/); await sound("stopped");
      await to("#/cart/trace", "document.querySelector('.standing--info')"); t = await text(p); assert.match(t, /This feature is older than traces\.\s+Gates and steps have their times\. KILN did not note then which step made a request, so its 88 requests stand below the feature\./); assert.match(t, /88 requests, worker on small/); await sound("older");
      await to("#/invoice/trace", "/were kept until/.test(document.querySelector('main').innerText)"); t = await text(p); assert.match(t, /The tools of each step were kept until \S+ \S+( \d{4})?\. Gates, steps and requests are here for good\./); await sound("aged-out");
      await to("#/invoice/trace/step%2F999", "/has aged out, or the trace never had it/.test(document.querySelector('main').innerText)"); const first = await p.run<string>("return document.querySelector('main').innerHTML;"); assert.doesNotMatch(first, /undefined|NaN|human@/);
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon\.ico/.test(e)), []); assert.deepEqual(p.requests.filter((u) => !u.startsWith("http://127.0.0.1:") && !u.startsWith("about:")), []);
    });
    // the terminal says the same
    const kiln = async (...a: string[]): Promise<{ out: string; err: string; code: number }> => { try { const r = await run(process.execPath, [MAIN, "feature", "trace", ...a, "--host-dir", host, "--config-dir", join(host, "config")]); return { out: r.stdout, err: r.stderr, code: 0 }; } catch (e) { const x = e as { stdout: string; stderr: string; code: number }; return { out: x.stdout, err: x.stderr, code: x.code }; } };
    const [one, step, stopped, old, gone, none, noStep, odd] = await Promise.all([kiln("retry"), kiln("retry", "--step", String(build)), kiln("limits"), kiln("cart"), kiln("invoice"), kiln("nothing"), kiln("retry", "--step", "9"), kiln("retry", "--step", "x")]);
    assert.equal(one.code, 0, one.err); assert.match(one.out, /^retry: merged\n/); assert.match(one.out, /Code review, round 1 .*KILN worked 1 h 10\n  builds the code   46 min   \(step \d+\)\n    40 requests, worker on gemma4:12b   37 min 24 s, the longest no\. 23 with 6 min 12 s\n    38 tools: read-file 28, write-file 10   1 min 10 s\n  judges: Code review   24 min .*\n    1 request, code reviewer on claude-opus-5-6   12 min 0 s\n  waited for a person   31 min/); assert.match(one.out, /Tools for 90 days/);
    assert.equal(step.out.match(/request no\. \d+/g)!.length, 40); assert.equal(step.out.match(/(read|write)-file, no\. \d+/g)!.length, 38); assert.match(step.out, /failed/); assert.match(stopped.out, /KILN did not run for 5 h 04\. Then it was taken up again/); assert.match(old.out, /88 requests from before KILN noted which step asked/); assert.match(gone.out, /were kept until/); assert.deepEqual([none.code, noStep.code, odd.code], [1, 1, 2]);
    for (const x of [one, step, stopped, old, gone]) assert.doesNotMatch(x.out, /human@|undefined|NaN/); assert.deepEqual(files(), before); assert.equal(readFileSync(join(host, "events.jsonl"), "utf8"), log);
  } finally { await door.close(); }
}));
test("a short time is told as what it is", () => { assert.deepEqual([0, 49, 400, 9_960, 12_300, 59_700, 372_000, 3_600_000].map(exactly), ["under 0.1 s", "under 0.1 s", "0.4 s", "10.0 s", "12 s", "60 s", "6 min 12 s", "1 h 00"]); });
