// r36 T010 (designs 1 and 1b): the journey of a feature in the Chrome of this machine, before the real front door, from records whose times were worked out by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDoor } from "#server/door/door.ts";
import { pageFiles } from "../src/front-door.ts";
import { big } from "../../server/tests/support/big-story.ts";
import { ME, min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";

const skip = CHROME ? false : "no Chrome on this machine", D = "a".repeat(64);
const text = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;");
/** The last hours of a feature that is under way. */
function now(): Story { const n = Math.floor((Date.now() - T0) / min), s = new Story("under-way").gate(n - 200, n - 190, "gate0").admit(n - 190, { "2a-experience": false }).put(n - 190, "gate.not-applicable", { gate: "2a-experience", reason: { rule: {}, evaluated: {}, verdict: false } }).step(n - 190, n - 150, "author:1-concept:1").gate(n - 150, n - 130, "1-concept").gate(n - 130, n - 120, "2-architecture").gate(n - 118, n - 100, "3-spec", "reject").back(n - 100, "3-spec", "1-concept", ["1-concept", "2-architecture", "3-spec"]).step(n - 100, n - 80, "author:1-concept:2"); s.open(n - 80, "1-concept"); return s; }
const given = new Story("given-up").gate(0, 30, "gate0").admit(30).step(30, 60, "author:1-concept:1").gate(60, 60, "1-concept").gate(70, 100, "2-architecture", "reject").put(100, "walk.left-lane", { from: "2-architecture", round: 1, noteRef: "move:gate:given-up:2-architecture:1#note", noteDigest: D }), before = new Story("not-yet"); before.open(5, "gate0");

test("the journey, its tabs and its states: the numbers of the record, wide, narrow and dark, and nothing in it is read as markup", { skip }, async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k36-page-"))), store = join(dir, "s"), host = join(dir, "host"); mkdirSync(host); await write(store, big(), now(), given, before);
  const door = await openDoor({ dir: host, hostDir: host, me: () => ME, alone: false, factories: () => [{ id: "shop", name: "orders-api", store }], files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) }), at = "/f/shop/feature#/";
  try {
    await withChrome(`http://127.0.0.1:${door.port}/f/shop/feature?secret=${door.secret}#/retry`, async (p) => {
      const go = async (to: string, until: string): Promise<void> => { await p.run(`document.body.dataset.old = "1"; location.href = ${JSON.stringify(at + to)};`).catch(() => {}); await p.until(`!document.body.dataset.old && ${until}`); }, sound = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${what} at ${w}${dark ? ", dark" : ""}`); await pictured(p, `${what}${dark ? "-dark" : ""}`, w); } await p.look(1280, false); };
      await p.until("document.querySelector('.gates')"); let t = await text(p);
      assert.match(t, /From its admission to the merge: 5 d 0 h\. Most of it is 2 waits: Code review; Verification\./); assert.match(t, /KILN worked 3 h 20/); assert.match(t, /waited for a person 4 d 8 h/); assert.match(t, /neither 12 h 40/); assert.match(t, /Neither is 12 h 00 in which KILN did not run, until \d+ \w+|until \w+ \d+/); assert.match(t, /Code review → Building the code/);
      const rows = await p.run<string[][]>("return [...document.querySelectorAll('.gates tbody tr')].map((r) => [...r.children].map((c) => c.innerText.trim()));"), of = (n: string): string[] => rows.find((r) => r[0] === n)!; assert.deepEqual(of("Code review").slice(3), ["2 h 00", "2 d 8 h", "10 min"]); assert.deepEqual(of("Verification").slice(3), ["–", "1 d 20 h", "12 h 30"]); assert.deepEqual(of("Experience design").slice(3), ["", "", ""]);
      const bar = await p.run<number[]>("return [...document.querySelector('.split--big').children].map((i) => i.getBoundingClientRect().width);"), all = bar.reduce((a, b) => a + b, 0); assert.ok(Math.abs(bar[0]! / all - 200 / 7200) < 0.01 && Math.abs(bar[1]! / all - 6240 / 7200) < 0.01, bar.join()); assert.match(await p.run<string>("return document.querySelector('.split--big').getAttribute('aria-label');"), /^KILN worked 3 h 20, waited for a person 4 d 8 h, neither 12 h 40$/);
      await sound("journey"); await p.run("[...document.querySelectorAll('.tabs a')].find((a) => a.textContent === 'Steps and models').focus();"); await p.run("document.body.dataset.old = '1'; document.activeElement.click();"); await p.until("!document.body.dataset.old && /What left this machine/i.test(document.querySelector('main').innerText)"); assert.equal(await p.run("return document.querySelector('.tabs a[aria-current]').textContent;"), "Steps and models"); await sound("steps");
      await go("retry/entries", "[...document.querySelectorAll('main button')].some((b) => b.textContent === 'Check it now')"); await sound("entries");
      await go("under-way", "document.querySelector('.gates')"); t = await text(p); assert.match(t, /Since its admission/); assert.match(t, /● waits since/); assert.match(t, /ahead, if it applies/); assert.match(t, /It must be passed again/); assert.match(t, /Passed before, and to be passed again: Concept, Architecture\./); assert.match(t, /KILN does not guess/); await sound("under-way");
      await go("given-up", "document.querySelector('.gates')"); t = await text(p); assert.match(t, /until it was given up: 1 h 10/); assert.match(t, /How long it waited is not known/); assert.match(t, /that wait is not in these numbers/); assert.match(t, /the feature ended before it/); assert.match(t, /as a whole went back to the roadmap/); await sound("given-up");
      await go("not-yet", "/Its journey has not begun/i.test(document.querySelector('main').innerText)"); await sound("not-yet"); assert.doesNotMatch(await text(p), /undefined|NaN|\[object|human@/); await go("nobody", "/no such feature/.test(document.querySelector('main').innerText)");
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 404/.test(e)), []); assert.ok(p.requests.every((u) => u.startsWith("http://127.0.0.1:") || u.startsWith("about:")));
    });
  } finally { await door.close(); rmSync(dir, { recursive: true, force: true }); }
});
