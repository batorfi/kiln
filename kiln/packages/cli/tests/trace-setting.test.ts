// r36 T035 (design 6; FR-043, FR-050 to FR-052, FR-070, SC-008): traces are off until a person turns them on after being shown what is sent and where. The page and the terminal do the same, Health says when nothing arrives, and turning it off is one step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { collector } from "../../server/tests/support/collector.ts";
import { min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { ask, use } from "../../server/tests/support/traced.ts";
import { toolsOf } from "#server/insight/tools-file.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";
import { kiln } from "./support/kiln.ts";
import { atDoor, ME, workshop as shop, type Workshop } from "./support/workshop-room.ts";

const ACT = "/policy/act", B = { act: "traces", factory: "billing" }, story = (name: string, days: number): Story => { const a = Math.round((Date.now() - T0) / min) - days * 1440, s = new Story(name).gate(a, a + 1, "gate0").admit(a + 1), u = s.begin(a + 1, "build:1"); s.end(a + 47, u, "build:1").gate(a + 47, a + 60, "6-review").gate(a + 60, a + 61, "9-pr").put(a + 61, "walk.completed", { approved: [] }); return s; };
const noted = (w: Workshop): any[] => (existsSync(join(w.hostDir, "events.jsonl")) ? readFileSync(join(w.hostDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []).filter((e) => e.type === "trace.settings-changed").map((e) => [e.actor, e.data]);
async function fill(w: Workshop): Promise<void> { const s = story("retry", 3), unit = (s.all.find((m) => m.type === "unit.started")!.data as { unit: number }).unit; await write(w.store, s); const a = Math.round((Date.now() - T0) / min) - 3 * 1440; ask(w.hostDir, "billing", "retry", { at: a + 9, unit, took: 6.2, tokens: [18_422, 5120], model: "gemma4:12b" }); use(w.hostDir, "billing", "retry", { at: a + 12, unit, tool: "read-file", ms: 130 }); }
/** Its record is empty: a record that has entries of today moves what is older to today. */
const workshop = (go: (w: Workshop) => Promise<void>): Promise<void> => shop(go, { noted: false });
const until = async (is: () => boolean | Promise<boolean>): Promise<void> => { for (let i = 0; !(await is()); i++) { assert.ok(i < 400, "in time"); await new Promise((y) => setTimeout(y, 25)); } };

test("on only after a second look, elsewhere never, from now on, and off in one step; all of it is noted", () => workshop(async (w) => {
  const c = await collector(); try {
    await fill(w); await atDoor(w, async (a) => {
      const t = async (): Promise<any> => (await a.get("/policy?factory=billing")).body.traces; assert.deepEqual(await t(), { on: false, address: "127.0.0.1:4318", by: null, at: null, keepDays: 90, sending: null });
      for (const address of ["traces.example.com:4318", "10.0.0.7:4318", "127.0.0.1", ""]) { const r = await a.post(ACT, { ...B, address }); assert.equal(r.status, 400, address); assert.match(r.body.error, /only to a program on this machine\. Use 127\.0\.0\.1 and its port/); }
      const x = await a.post(ACT, { ...B, address: `localhost:${c.port}` }); assert.equal(x.body.seen.title, `From now on, KILN sends this to 127.0.0.1:${c.port}:`); const lines = x.body.seen.example.join("\n"); for (const s of [/^feature\s+billing \/ retry$/m, /^gate\s+Code review, round 1\s+46 min$/m, /^step\s+builds the code\s+46 min$/m, /^request\s+worker, gemma4:12b\s+6 min\s+18422 in, 5120 out$/m, /^tool\s+read-file\s+0\.1 s$/m]) assert.match(lines, s); assert.match(x.body.seen.says.join(" "), /No questions, answers, files, notes, or names of people.*It may send it on/); assert.equal((await t()).on, false); assert.deepEqual(noted(w), []);
      assert.equal((await a.post(ACT, { ...B, address: `127.0.0.1:${c.port + 1}`, confirmed: x.body.digest })).status, 409, "a yes to another address is no yes"); await a.sure(ACT, { ...B, address: `127.0.0.1:${c.port}` }); const now = await t(); assert.deepEqual([now.on, now.by, now.sending.failing, now.sending.last], [true, "you", null, null]); assert.deepEqual(noted(w), [[ME, { factory: "billing", export: "on", port: c.port, keepDays: 90 }]]);
      await a.post(ACT, { act: "traces-again", factory: "billing" }); assert.equal(c.got.length, 0, "what was before stays here"); await write(w.store, story("limits", 1)); const r = await a.post(ACT, { act: "traces-again", factory: "billing" }); assert.equal(r.status, 200); assert.ok(r.body.traces.sending.last); assert.deepEqual(c.spans().map((s) => s.name).sort(), ["Code review, round 1", "Merge, round 1", "Roadmap gate, round 1", "builds the code", "limits"]);
      const h = async (): Promise<any> => (await a.get("/health")).body.checks.find((k: any) => /^Traces of/.test(k.what)); assert.deepEqual([(await h()).kind, (await h()).word], ["ok", "arrive"]);
      const port = c.port; await c.close(); await write(w.store, story("third", 1)); await a.post(ACT, { act: "traces-again", factory: "billing" }); assert.deepEqual([(await h()).kind, (await h()).word], ["wait", "do not arrive"]); assert.match((await h()).what, new RegExp(`billing to the program at 127\\.0\\.0\\.1:${port}`)); const told = await kiln(["health", "--host-dir", w.hostDir]); assert.match(told.stdout, /do not arrive \(since /);
      const off = await a.post(ACT, { ...B, off: true }); assert.equal(off.body.done, "off"); assert.equal(await h(), undefined); assert.equal(noted(w).at(-1)![1].export, "off"); assert.equal((await a.post(ACT, { ...B, off: true })).status, 422); assert.equal((await a.post(ACT, { act: "traces-again", factory: "billing" })).status, 422);
    });
  } finally { await c.close().catch(() => {}); }
}));
test("the front door sends by itself, and stops with it", () => workshop(async (w) => {
  const c = await collector(); try { await atDoor(w, async (a) => { await a.sure(ACT, { ...B, address: String(c.port) }); await write(w.store, story("retry", 1)); await until(() => c.got.length > 0); assert.equal(c.spans().length, 5); }); await write(w.store, story("limits", 1)); await new Promise((y) => setTimeout(y, 6000)); assert.equal(c.got.length, 1); } finally { await c.close(); }
}));
test("the terminal shows and asks the same, and does nothing without a yes", () => workshop(async (w) => {
  await fill(w); const at = ["--host-dir", w.hostDir, "--config-dir", w.configDir], go = (...x: string[]) => kiln(["trace", ...x, ...at]); let r = await go("export"); assert.match(r.stdout, /Traces of billing go nowhere: it is off/); r = await go("export", "--to", "10.0.0.7:4318"); assert.equal(r.code, 1); assert.match(r.stderr, /only to a program on this machine/);
  r = await go("export", "--to", "127.0.0.1:4319"); assert.equal(r.code, 1); assert.match(r.stdout, /From now on, KILN sends this to 127\.0\.0\.1:4319:[\s\S]*builds the code[\s\S]*Nothing was changed\. To agree: --yes/); assert.deepEqual(noted(w), []); r = await go("export", "--to", "127.0.0.1:4319", "--yes"); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /go to the program at 127\.0\.0\.1:4319, since .*, turned on by you/); assert.deepEqual(noted(w), [[ME, { factory: "billing", export: "on", port: 4319, keepDays: 90 }]]); r = await go("export", "--off"); assert.equal(r.code, 0); assert.match(r.stdout, /it is off/);
  assert.equal((await go("export", "--off", "--again")).code, 2); assert.equal((await go("export", "--days", "3")).code, 2); assert.equal((await go("keep", "--days", "0")).code, 1); assert.equal((await go("else")).code, 2); assert.match((await go("keep")).stdout, /for 90 days/);
  assert.equal(toolsOf(w.hostDir, "billing", "retry").uses.length, 1); r = await go("keep", "--days", "2"); assert.equal(r.code, 1); assert.match(r.stdout, /for 2 days, not 90\?[\s\S]*cannot be brought back/); assert.equal(toolsOf(w.hostDir, "billing", "retry").uses.length, 1); r = await go("keep", "--days", "120"); assert.equal(r.code, 0, "more days take nothing away"); r = await go("keep", "--days", "2", "--yes"); assert.equal(r.code, 0); assert.equal(toolsOf(w.hostDir, "billing", "retry").uses.length, 0); assert.ok(toolsOf(w.hostDir, "billing", "retry").goneAt !== null); assert.match((await kiln(["feature", "trace", "retry", ...at])).stdout, /were kept until/);
}));
const press = async (p: Page, words: string): Promise<void> => { await p.until(`[...document.querySelectorAll("main button")].some((b) => b.textContent === ${JSON.stringify(words)} && !b.disabled)`); await p.run(`[...document.querySelectorAll("main button")].find((b) => b.textContent === ${JSON.stringify(words)}).click();`); }, has = (t: string): string => `document.querySelector("main").innerText.includes(${JSON.stringify(t)})`;
const seen = async (p: Page, name: string, width: number): Promise<void> => { await p.look(width, false); assert.deepEqual(await p.run<string[]>(AUDIT), [], name); await pictured(p, name, width); };
test("in the browser: off, shown, on, not answering, answering again, off", { skip: CHROME ? false : "no Chrome on this machine" }, () => workshop(async (w) => {
  await fill(w); const c = await collector(), port = c.port; await c.close(); let back: Awaited<ReturnType<typeof collector>> | undefined;
  await atDoor(w, async (a) => withChrome(`http://127.0.0.1:${a.door.port}/policy?secret=${a.door.secret}`, async (p) => {
    try {
      await p.until(has("Where it listens")); const put = async (label: string, v: string): Promise<void> => { await p.run(`const i = [...document.querySelectorAll("main label")].find((l) => l.textContent.includes(${JSON.stringify(label)})), f = i.control || i.querySelector("input"); f.value = ${JSON.stringify(v)}; f.dispatchEvent(new Event("input", { bubbles: true }));`); };
      await seen(p, "export-off", 1280); await put("Where it listens", "traces.example.com:4318"); await press(p, "Turn on…"); await p.until(`document.body.innerText.includes("only to a program on this machine")`); await put("Where it listens", `127.0.0.1:${port}`); await press(p, "Turn on…"); await p.until(has("From now on, KILN sends this to")); await seen(p, "export-asked", 1280); await seen(p, "export-asked-narrow", 390); await press(p, "Leave it off"); assert.deepEqual(noted(w), []);
      await press(p, "Turn on…"); await press(p, "Yes, send traces"); await p.until(has("turned on by you")); await write(w.store, story("limits", 1)); await p.until(has("Your features go on"), 20_000); await seen(p, "export-failing", 1280); back = await collector(port); await press(p, "Try again now"); await p.until(has("Last arrived")); assert.equal(back.spans().length, 5); await press(p, "Turn off"); await p.until(has("Turn on…")); assert.deepEqual(noted(w).map((n) => n[1].export), ["on", "off"]);
      await put("Keep them for, in days", "2"); await press(p, "Change it"); await p.until(has("cannot be brought back")); await seen(p, "export-keep", 1280); await press(p, "Yes, keep them for less"); await p.until(has("2 days.")); assert.deepEqual(p.dialogs, []);
    } finally { await back?.close(); }
  }));
}));
