// r36 T027, T028 (designs 3, 3b and 7; FR-030 to FR-035, FR-070, FR-072): the past in the Chrome of this machine and in the terminal, from the same records: the same moment, nothing that decides, and one press back to now.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { WorkshopStore } from "#server/factory-registry.ts";
import { openDoor } from "#server/door/door.ts";
import { factoryAt } from "#server/past.ts";
import { headSeq } from "#server/records.ts";
import { momentSaid } from "../src/past-commands.ts";
import { pageFiles } from "../src/front-door.ts";
import { BEN, big } from "../../server/tests/support/big-story.ts";
import { ME, min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";

const skip = CHROME ? false : "no Chrome on this machine", run = promisify(execFile), MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url)), text = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;");
/** Of the big feature's days: a second one waits at its Specification, a third is worked on when KILN stops. */
function more(): Story[] {
  const s = new Story("setting").gate(3000, 3010, "gate0").admit(3010).step(3011, 3030, "author:1-concept:1").gate(3030, 3060, "1-concept"); s.open(3100, "3-spec");
  const t = new Story("limits").gate(4000, 4010, "gate0", "approve", BEN).admit(4010), u = t.begin(4020, "author:1-concept:1", true); t.lane(4021, u, true).lane(4450, u, false, "owner-restart").lane(4451, u, true); t.again(4451, u, "author:1-concept:1", true); t.lane(4500, u, false).end(4500, u, "author:1-concept:1").open(4500, "1-concept"); return [s, t];
}
async function workshop(use: (w: { dir: string; host: string; list: { id: string; name: string; store: string }[] }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k36-past-page-"))), host = join(dir, "host"), list: { id: string; name: string; store: string }[] = []; mkdirSync(host); const w = new WorkshopStore(host);
  const add = async (id: string, name: string, ...s: Story[]): Promise<void> => { const store = join(dir, id); if (s.length) await write(store, ...s); else mkdirSync(store); w.registerFactory(id, store, name, 1); list.push({ id, name, store }); };
  try { await add("shop", "orders-api", big("retry"), ...more()); const late = new Story("invoice").gate(6000, 6010, "gate0").admit(6010); await add("pay", "billing", late); await add("gone", "inspections"); const early = new Story("cart").gate(5, 10, "gate0").admit(10); early.open(20, "1-concept"); await add("web", "shop-web", early); await use({ dir, host, list }); }
  finally { w.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const local = (at: number): string => { const d = new Date(at), two = (n: number): string => String(n).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

test("a factory after an entry, a feature then, and the workshop at a time: no button decides, one press leads back, by keyboard, wide, dark and narrow; and nothing is written", { skip }, () => workshop(async ({ dir, host, list }) => {
  const shop = list[0]!.store, last = await headSeq(shop), then = (await factoryAt(shop, { time: T0 + 4200 * min }, ME)), n = then.moment!.entry, files = (): string[] => readdirSync(dir, { recursive: true }).map(String).filter((f) => !/front-door|sqlite|-(?:wal|shm)$/.test(f)).sort(), before = files();
  const door = await openDoor({ dir: host, hostDir: host, me: () => ME, alone: false, factories: () => list, files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) });
  try {
    await withChrome(`http://127.0.0.1:${door.port}/f/shop/record?secret=${door.secret}`, async (p) => {
      const sound = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${what} at ${w}${dark ? ", dark" : ""}`); await pictured(p, `${what}${w === 390 ? "" : dark ? "-dark" : "-wide"}`, w); } await p.look(1280, false); };
      const quiet = async (): Promise<void> => { const all = await p.run<string[]>("return [...document.querySelectorAll('main button, main a.button')].map((b) => b.textContent.trim());"); assert.ok(all.includes("Back to now")); assert.deepEqual(all.filter((x) => !/^(Back to now|Go|← One entry back|One entry on →|Next decision|Next stop of KILN|Read on|This entry as KILN keeps it|Is the record whole\?|Check it now|Read entry by entry|Show older ones|Why is it there\?|The factory at that moment)$/.test(x)), [], "nothing that decides"); assert.equal(await p.run("return document.querySelectorAll('[data-feed]').length;"), 0); };
      const to = async (path: string): Promise<void> => { await p.run(`document.querySelector('main').remove(); location.href = ${JSON.stringify(path)};`).catch(() => {}); await p.run("await new Promise((r) => setTimeout(r, 60));").catch(() => {}); };
      const on = async (seq: number): Promise<void> => { await p.until(`location.hash === '#/at/${seq}' && document.querySelector('.past') && document.querySelector('[data-key=number]').value === '${seq}'`); };
      const press = async (key: string): Promise<void> => { await p.run(`const b = document.querySelector('[data-key="${key}"]'); b.focus(); b.click();`); };
      // from now into the past, by a time
      await p.until("document.querySelector('[data-key=time]')"); await sound("now"); await p.run(`const t = document.querySelector('[data-key=time]'); t.value = '${local(T0 + 4200 * min).replace(" ", "T")}'; t.closest('form').requestSubmit();`); await on(n); let t = await text(p);
      assert.match(t, /You are looking at the past\. orders-api on .*, after entry \d+\. Nothing can be decided here\./); assert.match(t, /limits\s+ⓘ\s+Under way\s+Writes: Concept, since/); assert.match(t, /setting\s+●\s+Waits\s+Waits at Specification, since/); assert.match(t, /held by m: writes: Concept, for limits/); assert.match(t, /KILN itself\s+wrote nothing more until it was started again/); assert.match(t, /KILN started\. It had not run since entry \d+/); assert.match(t, /Names of features are today’s/); assert.match(t, /Ben approved Roadmap gate\.\s+Entry \d+\. The next one names no cause: this is the decision before it\s[\s\S]*was planned\.\s+Entry \d+\. Here the step was planned\s[\s\S]*this entry/); assert.doesNotMatch(t, /undefined|NaN|\[object|human@/); await quiet(); await sound("moment");
      // on by keyboard: the page stays, and what is under the hand too
      await p.run("document.querySelector('main').dataset.same = '1';"); await press("on"); await on(n + 1); await press("on"); await on(n + 2); assert.deepEqual(await p.run("return [document.activeElement.getAttribute('data-key'), document.querySelector('main').dataset.same];"), ["on", "1"]); await press("back"); await on(n + 1);
      await press("decision"); const d = (await factoryAt(shop, { entry: n + 1 }, ME)).decision!; await on(d); assert.match(await text(p), /You approved Implementation|You approved|ben approved/); await p.run(`const s = document.querySelector('.scrub'); s.value = '${last}'; s.dispatchEvent(new Event('change'));`); await on(last);
      assert.equal(await p.run("return document.querySelector('[data-key=on]').disabled && document.querySelector('[data-key=decision]').disabled;"), true); await p.run("const i = document.querySelector('[data-key=number]'); i.value = '1'; i.closest('form').requestSubmit();"); await on(1); assert.match(await text(p), /names no cause for it, and there was no decision before it/); await press("stop"); await on(n);
      await p.run(`const i = document.querySelector('[data-key=number]'); i.value = '${last + 5}'; i.closest('form').requestSubmit();`); await p.until(`/has the entries 1 to ${last}/.test(document.querySelector('main').innerText)`); assert.ok(await p.run("return !!document.querySelector('.past');")); await p.run("[...document.querySelectorAll('#trouble button')][0].click();");
      // a cause is an entry that can be opened
      const why = await p.run<string>("return [...document.querySelectorAll('.timeline a')].at(-1).getAttribute('href');"); await p.run("[...document.querySelectorAll('.timeline a')].at(-1).click();"); await on(Number(why.slice(5))); await p.run(`location.hash = '#/at/${n}';`); await p.run("await new Promise((r) => setTimeout(r, 60));").catch(() => {}); await on(n);
      // the feature then, with each of its views, and back
      await p.run("[...document.querySelectorAll('main .plain-list a')].find((a) => a.textContent === 'setting').click();"); await p.until("/setting in orders-api on/.test(document.querySelector('main').innerText)"); t = await text(p); assert.match(t, /waits at Specification/i); assert.match(t, /today’s documents/); assert.doesNotMatch(t, /is not running/); await quiet(); await sound("feature-then");
      await p.run("[...document.querySelectorAll('.tabs a')].find((a) => a.textContent === 'Entries').click();"); await p.until("/The entries themselves/i.test(document.querySelector('main').innerText)"); await p.run("[...document.querySelectorAll('main button')].find((b) => b.textContent === 'Read entry by entry').click();"); await p.until("document.querySelector('main details')"); assert.ok(await p.run(`return [...document.querySelectorAll('main details summary')].every((s) => parseInt(s.textContent, 10) <= ${n});`), "no entry from later"); await quiet();
      await p.run("document.querySelector('.past .button--primary').click();"); await p.until("document.querySelector('main') && !document.querySelector('.past') && /is not running/.test(document.querySelector('main').innerText)");
      // before it began; and the whole workshop
      await to("/records"); await p.until("document.querySelector('.seek')"); await to("/f/shop/feature#/limits/at/2"); await p.until("/had not begun at that moment/.test(document.querySelector('main').innerText)");
      await to("/records"); await p.until("document.querySelector('[data-key=time]')"); await sound("records"); await p.run(`const t = document.querySelector('[data-key=time]'); t.value = '${local(T0 + 4200 * min).replace(" ", "T")}'; t.closest('form').requestSubmit();`); await p.until("/The workshop as it was/.test(document.querySelector('main').innerText)"); t = await text(p);
      assert.match(t, /All factories on/); assert.match(t, /billing\s+It did not exist yet/); assert.match(t, /inspections\s+It has no record yet/); assert.match(t, /shop-web\s+Nothing: it waited\s+cart: waits at Concept, since/); assert.match(t, /limits: writes: Concept, since/); assert.equal(await p.run("return [...document.querySelectorAll('main .plain a')].find((a) => a.textContent === 'orders-api').getAttribute('href');"), `/f/shop/record#/at/${n}`); await quiet(); await sound("workshop-then");
      await p.run("document.querySelector('.past .button--primary').click();"); await p.until("document.querySelector('.seek')"); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 40[04]/.test(e)), []); assert.deepEqual(p.requests.filter((u) => !u.startsWith("http://127.0.0.1:") && !u.startsWith("about:")), []);
    });
    assert.deepEqual(files(), before);
    // the terminal says the same
    const kiln = async (...a: string[]): Promise<{ out: string; err: string; code: number }> => { try { const r = await run(process.execPath, [MAIN, "record", ...a, "--host-dir", host, "--config-dir", join(dir, "config")]); return { out: r.stdout, err: r.stderr, code: 0 }; } catch (e) { const x = e as { stdout: string; stderr: string; code: number }; return { out: x.stdout, err: x.stderr, code: x.code }; } };
    const when = local(T0 + 4200 * min), [one, byEntry, all, why, end, early, odd, nobody, many] = await Promise.all([kiln("at", when, "--in", "orders-api"), kiln("at", String(n), "--in", "shop"), kiln("at", when), kiln("why", String(n), "--in", "orders-api"), kiln("at", String(last), "--in", "orders-api"), kiln("at", "2020-01-01 10:00", "--in", "orders-api"), kiln("at", "soon", "--in", "orders-api"), kiln("why", "99999", "--in", "orders-api"), kiln("at", String(n))]);
    assert.equal(one.code, 0, one.err); assert.equal(one.out, byEntry.out); assert.match(one.out, new RegExp(`^orders-api after entry ${n}, .*\\. This is the past\\.\\nlimits  +writes: Concept, since`)); assert.match(one.out, /setting +waits at Specification, since/); assert.match(one.out, new RegExp(`kiln record why ${n} shows what led to it\\.`)); assert.match(end.out, /This is the last entry/);
    assert.match(all.out, /billing: it did not exist yet/); assert.match(all.out, /inspections: it has no record yet/); assert.match(all.out, new RegExp(`orders-api, entry ${n}\\n  limits: writes: Concept`)); assert.match(why.out, /ben approved Roadmap gate\.  \(the next one names no cause: this is the decision before it\)\n.*was planned\.\n.*← this entry\n$/i); assert.deepEqual([early.code, odd.code, nobody.code, many.code], [1, 2, 1, 2]); assert.match(early.err, /begins later/); assert.match(odd.err, /usage: kiln record at/); assert.match(many.err, /say which factory with --in/);
    assert.deepEqual(files(), before); for (const x of [one, all, why]) assert.doesNotMatch(x.out, /human@|undefined|NaN/);
  } finally { await door.close(); }
}));

test("a moment as a person says it: the last such day, no day that does not exist, and nothing guessed", () => {
  const now = new Date(2026, 11, 26, 12, 0).getTime(), at = (...a: [number, number, number, number, number, number]): number => new Date(...a, 999).getTime();
  assert.deepEqual(momentSaid("17302", now), { entry: 17302 }); for (const x of ["18 Dec 03:12", "18 December 2026, 03:12", "2026-12-18 03:12", "2026-12-18T03:12"]) assert.deepEqual(momentSaid(x, now), { time: at(2026, 11, 18, 3, 12, 59) }, x);
  assert.deepEqual(momentSaid("18 Dec 03:12:41", now), { time: at(2026, 11, 18, 3, 12, 41) }); assert.deepEqual(momentSaid("28 Dec 03:12", now), { time: at(2025, 11, 28, 3, 12, 59) }); assert.deepEqual(momentSaid("26 Dec 12:00", now), { time: at(2026, 11, 26, 12, 0, 59) }); for (const x of ["", "soon", "31 Feb 10:00", "18 Dec", "18 Dec 25:00", "18 Foo 10:00", "-3", "2026-13-01 10:00"]) assert.equal(momentSaid(x, now), null, x);
});
