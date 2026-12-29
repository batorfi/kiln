// r69 T021 to T027 (FR-001 to FR-016, FR-020 to FR-022, SC-006, SC-007, SC-010; designs w1 to w8, w10): a step in a real browser, while it works and afterwards. The feature is real, only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { coursePath } from "#server/insight/course.ts";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { CourseLine, NoteCourse } from "#contracts/course.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import { startWebServer } from "#server/http.ts";
import { pageFiles } from "../src/front-door.ts";
import type { Acts } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { FOUND, gateRoom } from "./support/gate-room.ts";
import { quietEvents } from "./support/door.ts";
import { shot } from "./support/shot.ts";
import { watchRoom, type Watched } from "./support/watch-room.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

const skip = CHROME ? false : "there is no Chrome on this machine", ME = "human@anna";
type On = Page & { door: Door; text(sel?: string): Promise<string>; go(hash: string, ready: string): Promise<void>; press(key: string): Promise<void>; has(t: string): Promise<void>; looks(name: string): Promise<void> };
/** The front door before the factory of that room, and a browser at a page of it. */
async function onStep(w: Pick<Watched, "g" | "store" | "hostDir">, at: string, run: (p: On) => Promise<void>, own = "default"): Promise<void> {
  const web = await startWebServer({ secret: "behind", routes: [...w.g.routes(), quietEvents] }), channel = await startChannel(channelSocketPath(w.store), { ready: () => true, webDoor: () => ({ factoryId: own, port: web.port, secret: "behind" }) } as unknown as ChannelHandlers);
  const door = await openDoor({ dir: join(w.hostDir, "door"), hostDir: w.hostDir, me: () => ME, alone: false, factories: () => [{ id: own, name: "shop", store: w.store }], files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) }), url = (page: string): string => { const [path, hash] = page.split("#"); return `http://127.0.0.1:${door.port}/f/${own}/${path}?secret=${door.secret}${hash === undefined ? "" : `#${hash}`}`; };
  try {
    await withChrome(url(at), async (p) => {
      await p.send("Emulation.setFocusEmulationEnabled", { enabled: true }); const text = (sel = "main"): Promise<string> => p.run(`return document.querySelector(${JSON.stringify(sel)}).innerText;`);
      await run(Object.assign(p, { door, text, has: (t: string) => p.until(`document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`), press: async (key: string) => { await p.until(`document.querySelector('[data-key="${key}"]')`); await p.run(`const b = document.querySelector('[data-key="${key}"]'); b.focus(); b.click();`); },
        go: async (page: string, ready: string) => { await p.run("document.body.dataset.old = '1';"); await p.send("Page.navigate", { url: url(page) }); await p.until(`!document.body.dataset.old && ${ready}`); },
        looks: async (name: string) => { for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${name} ${width}${dark ? ", dark" : ""}`); } await shot(p, name); await p.look(1280, false); } }) as On);
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/ERR_|Failed to load resource/.test(e)), []); assert.ok(p.requests.every((r) => r.startsWith(`http://127.0.0.1:${door.port}/`)), "nobody else is asked");
    });
  } finally { await door.close(); await channel.close(); await web.stop(); }
}
/** A role whose turn the test writes, line by line. */
function played(of: (x: { role: string; n: number }) => boolean): { acts: Acts; note(...l: CourseLine[]): Promise<void>; word(reply: number): Promise<string | undefined>; over(): void } {
  let got!: (x: { note: NoteCourse; word(n: number): Promise<string | undefined> }) => void, over!: () => void, used = false; const begun = new Promise<{ note: NoteCourse; word(n: number): Promise<string | undefined> }>((r) => (got = r)), end = new Promise<void>((r) => (over = r));
  return { acts: async (x) => { if (used || !of(x)) return; used = true; got(x); await Promise.race([end, new Promise((r) => x.signal.addEventListener("abort", r, { once: true }))]); if (x.signal.aborted) throw new Error("aborted"); }, note: async (...l) => { const x = await begun; for (const y of l) x.note(y); }, word: async (n) => (await begun).word(n), over };
}
/** When the test fails, the role does not go on working for ever. */
const ends = (run: (w: Watched) => Promise<void>, ...all: { over(): void }[]) => async (w: Watched): Promise<void> => { try { await run(w); } finally { for (const x of all) x.over(); } };
const ask = (n: number, most = 60): CourseLine => ({ k: "ask", n, most, ms: 120_000, tokens: 32_000, model: "played" }), tops = "return [...document.querySelectorAll('.course > li:not(.course__now)')].map((e) => Math.round(e.getBoundingClientRect().top));";

test("a worker is watched: what it does stands there within a second, what is read stays under the eyes, a word reaches it, and afterwards it is gone through again", { skip, timeout: 120_000 }, async () => {
  const t = played((x) => x.role === "worker" && x.n === 1); await watchRoom({ acts: t.acts }, async () => {}, ends(async (w) => {
    const unit = await w.step(/T001$/); await t.note(ask(1), { k: "reply", n: 1, ms: 5000, thought: 4000, think: "How is it kept?", text: "I look at the bank first.", tokens: 20, usd: 0.01 }, { k: "read", path: "src/bank.ts", lines: 40 }, { k: "read", path: "src/pay.ts", lines: 12 }, { k: "search", words: "retry", found: 3, files: ["src/other.ts"] }, ask(2));
    await onStep(w, `step#/${unit}/retry`, async (p) => {
      await p.has("Used so far"); const all = await p.text(); for (const s of ["Task 1 of 3: A test that it tries again", "For the Code review gate", "Retry a payment", "KILN works", "Was given", "Thought for 0:04", "I look at the bank first.", "Read src/bank.ts 40 lines and src/pay.ts 12 lines", "Searched for “retry” 3 places", "2 of 60", "Say something to the worker", "Stop this step", "Watching costs nothing"]) assert.ok(all.toLowerCase().includes(s.toLowerCase()), `${s}\n${all}`); assert.doesNotMatch(all, /human@|undefined|\[object|NaN/);
      // a second at most, and the last piece grows
      const now = Date.now(); await t.note({ k: "file", n: 2, path: "notes.md", add: "## Why\n\nThe bank " }); await p.until("document.querySelector('.course__now .written') && document.querySelector('.course__now').innerText.includes('The bank')"); assert.ok(Date.now() - now < 2500, "it is there soon"); await t.note({ k: "file", n: 2, path: "notes.md", add: "asks <img src=x onerror=alert(1)> first." }); await p.has("The bank asks <img src=x onerror=alert(1)> first."); assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0, "a text is a text"); await p.looks("step-writes");
      // it follows the newest until the person goes up
      const change = (i: number): CourseLine => ({ k: "change", path: `src/f${i}.ts`, lines: Array.from({ length: 8 }, (_, j) => ({ is: "new" as const, text: `line ${j} of ${i}` })), more: 8, less: 1 }); await p.run("document.querySelector('main textarea').blur();"); await t.note({ k: "reply", n: 2, ms: 900, think: "", text: "", tokens: 1, usd: 0 }, ...Array.from({ length: 9 }, (_, i) => change(i)), ask(3)); await p.has("src/f8.ts"); await p.until("window.scrollY > 200 && document.querySelector('.course__now').getBoundingClientRect().bottom <= innerHeight");
      await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 400, y: 400, deltaX: 0, deltaY: -500 }); await p.until("document.querySelector('[data-key=follow]').getAttribute('aria-pressed') === 'false'"); await new Promise((r) => setTimeout(r, 400)); const then = await p.run<number[]>(tops); await t.note(change(10), change(11)); await p.has("src/f11.ts"); assert.deepEqual((await p.run<number[]>(tops)).slice(0, then.length), then, "nothing moved under the eyes"); await p.press("follow"); await p.until("document.querySelector('.course__now').getBoundingClientRect().bottom <= innerHeight");
      // near its limit, said also to who does not see it
      await t.note({ k: "reply", n: 3, ms: 900, think: "", text: "", tokens: 1, usd: 0 }, ask(48)); await p.has("! Replies"); await p.until("document.querySelector('#status').textContent.includes('48 of 60 replies are used')"); await p.has("It was told how many are left"); await p.looks("step-limit");
      // a word
      await p.run("const t = document.querySelector('main textarea'); t.focus(); t.value = 'use the bank'; t.dispatchEvent(new Event('input', { bubbles: true }));"); await new Promise((r) => setTimeout(r, 1300)); assert.equal(await p.run("return document.activeElement.value;"), "use the bank", "looking again takes nothing from under the hand"); await p.press("send"); await p.has("Waits for its next reply."); assert.equal(await t.word(49), "use the bank"); await p.has("Read before reply 49");
      // stopping is asked first, and the question stands while the page goes on
      await p.press("stop"); await p.has("Let it go on"); await t.note({ k: "read", path: "src/late.ts", lines: 3 }); await p.has("src/late.ts"); await p.has("Let it go on"); assert.match(await p.text(), /Kept: what task 1 has written so far\./); await p.looks("step-stop"); await p.look(390, false); await p.press("beside"); await p.until("document.querySelector('main textarea').getBoundingClientRect().top < innerHeight && document.querySelector('main textarea').getBoundingClientRect().top > 0"); await p.look(1280, false); await p.run("[...document.querySelectorAll('main button')].find((b) => b.textContent === 'Let it go on').click();"); await p.until("!document.querySelector('main').innerText.includes('Let it go on')");
      t.over(); await p.has("Go through it"); await p.has("In numbers"); const end = await p.text(); for (const s of ["Finished", "Kept until", "Not opened", "src/other.ts, though a search found it", "What it did"]) assert.ok(end.toLowerCase().includes(s.toLowerCase()), `${s}\n${end}`); assert.doesNotMatch(end, /Stop this step|Say something to/);
      const shown = "return [...document.querySelectorAll('.course > li:not([hidden]) .course__what')].map((e) => e.innerText);", kind = (k: string): Promise<unknown> => p.run(`const s = document.querySelector('[data-key=kind]'); s.value = '${k}'; s.dispatchEvent(new Event('change'));`); await kind("read"); assert.ok((await p.run<string[]>(shown)).every((x) => /^(Read|Searched)/.test(x))); await kind("changed"); assert.equal((await p.run<string[]>(shown)).length, 11); await kind("");
      await p.run("const s = document.querySelector('[data-key=moment]'); s.value = '0'; s.dispatchEvent(new Event('input'));"); assert.ok((await p.run<string[]>(shown)).length < 9, "only what was until then"); await p.press("play"); await p.until("document.querySelector('[data-key=play]').textContent === '▶ Play' && Number(document.querySelector('[data-key=moment]').value) > 0"); await p.looks("step-again");
      await p.door.close(); await p.until("document.body.dataset.why === 'gone'"); assert.match(await p.text(), /KILN does not answer/); await p.has("src/f11.ts");
    });
  }, t));
});
test("a judge: no word of it before it has decided, all of it after, with what it found; and what is not shown says why", { skip, timeout: 120_000 }, async () => {
  const j = played((x) => x.role === "code-reviewer" && x.n === 1), t = played((x) => x.role === "worker" && x.n === 1); await watchRoom({ acts: async (x) => { await t.acts(x); await j.acts(x); }, turn: (r, n) => (r === "code-reviewer" && n === 1 ? { verdict: "objection", note: "two things", findings: [{ text: "The wait stands in two places.", basis: ["specification"] }] } : undefined) }, async () => {}, ends(async (w) => {
    const one = await w.step(/T001$/); await t.note(ask(1), { k: "sign", n: 1, does: "thinks" }); await onStep(w, `step#/${one}/retry`, async (p) => {
      await p.has("Thinks"); await new Promise((r) => setTimeout(r, 5200)); await p.has("This model does not say about what. It is alive"); await t.note({ k: "read", restricted: true }, { k: "sign", n: 1, does: "writes", path: "concept.md", words: 180 }); await p.has("180 words so far"); const s = await p.text(); assert.match(s, /a restricted page its name and text are not shown here/); assert.match(s, /You read the document at the gate\./); await p.looks("step-not-shown"); t.over(); await p.has("In numbers");
      const unit = await w.step(/^(judge|review):6-review/); await j.note(ask(1, 20), { k: "read", path: "src/bank.ts", lines: 10 }, { k: "think", n: 1, add: "SECRET THOUGHT" }, { k: "text", n: 1, add: "SECRET WORDS" }); await p.go(`step#/${unit}/retry`, "document.querySelector('.course__now')"); await p.has("Its words are shown once it has decided"); await p.has("KILN judges"); assert.equal((await p.run<string>("return document.documentElement.outerHTML;")).includes("SECRET"), false); assert.equal(await p.run("return document.querySelectorAll('main textarea').length;"), 0); await p.looks("step-judge");
      const raw = await p.run<string>(`return JSON.stringify(await window.kiln.get("/record/step", { unit: "${unit}" }));`); assert.equal(raw.includes("SECRET"), false, "nor in what the page is told"); await j.note({ k: "reply", n: 1, ms: 900, think: "SECRET THOUGHT", text: "SECRET WORDS", tokens: 9, usd: 0 }); j.over(); await p.has("SECRET WORDS"); await p.has("Objects, with 1 finding"); await p.has("The wait stands in two places."); await p.looks("step-judged");
    });
  }, t, j));
});
test("the ways to it: Now with the last words, the gate, the record and the trace; and a text that is gone", { skip, timeout: 120_000 }, async () => {
  const t = played((x) => x.role === "worker" && x.n === 1); let unit = 0; await watchRoom({ acts: t.acts }, async (w) => {
    await onStep(w, "feature#/retry/steps", async (p) => { await p.until("document.querySelector('main table')"); assert.ok(await p.run(`return !!document.querySelector('main table a[href$="step#/${unit}/retry"]');`)); await p.go(`feature#/retry/trace/${encodeURIComponent(`step/${unit}`)}`, "document.querySelector('.tl')"); await p.has("What it did, word for word");
      const file = coursePath(w.hostDir, "default", "retry", unit); rmSync(file); await p.go(`step#/${unit}/retry`, "document.querySelector('.standing')"); await p.has("Its times in the trace"); assert.match(await p.text(), /The words of this step were kept until|Nothing was written down/); await p.looks("step-gone"); await p.go("step#/9999", "document.querySelector('main .card')"); await p.has("no such step"); });
  }, ends(async (w) => {
    unit = await w.step(/T001$/); await t.note(ask(50), { k: "text", n: 50, add: "The shop waits longer before each try" }); await onStep(w, "", async (p) => { await p.has("Watch it"); const s = await p.text(); assert.match(s, /It has used 50 of its 60 replies\. At 60 it stops/); assert.match(s, /… The shop waits longer before each try/); await p.looks("now-watch"); await p.run("[...document.querySelectorAll('main a')].find((a) => a.textContent === 'Watch it').click();"); await p.has("Used so far"); }); t.over();
  }, t));
});
test("a gate leads to the steps that made what it shows", { skip, timeout: 60_000 }, () => gateRoom(FOUND, (x) => onStep(x, `gate#/${encodeURIComponent(x.gateId)}`, async (p) => {
  await p.has("How it was made, step by step"); const made = (await x.read()).made as { unit: number; state: string }[]; assert.ok(made.length >= 1, JSON.stringify(made)); await p.run("document.querySelector('[data-key=made] summary').click();"); await p.looks("gate-made"); await p.run(`document.querySelector('[data-key=made] a[href$="step#/${made[0]!.unit}/loans"]').click();`); await p.has("Nothing was written down about what this step did."); await p.has("Open the gate");
}, "shop")));
test("how long the text is kept: chosen on the settings page, and asked twice when text goes", { skip, timeout: 60_000 }, () => workshop((w) => atDoor(w, async (a) => {
  for (const [f, u, days] of [["retry", 7, 3], ["retry", 8, 5], ["limits", 9, 1]] as const) { const at = coursePath(w.hostDir, "billing", f, u); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, `${JSON.stringify({ at: 1, k: "end", how: "done" })}\n`); const s = Date.now() / 1000 - days * 86_400; utimesSync(at, s, s); }
  await withChrome(`http://127.0.0.1:${a.door.port}/policy?secret=${a.door.secret}#/billing`, async (p) => {
    await p.until("document.querySelector('#texts')"); const text = (): Promise<string> => p.run("return document.querySelector('#texts').innerText;"); assert.match(await text(), /3 steps of 2 features/); assert.equal(await p.run("return document.querySelector('#texts input[type=radio]:checked').value;"), "14"); for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], String(width)); } await shot(p, "step-keep"); await p.look(1280, false);
    const pick = (i: number): Promise<unknown> => p.run(`document.querySelectorAll('#texts input[type=radio]')[${i}].click(); document.querySelector('[data-key=keep-texts]').click();`); await pick(0); await p.until("document.querySelector('#texts').innerText.includes('Leave it as it is')"); assert.match(await text(), /The text of 3 steps of 2 features is deleted now\. It cannot be brought back\./); await p.run("[...document.querySelectorAll('#texts button')].find((b) => b.textContent === 'Leave it as it is').click();"); assert.equal((await a.get("/policy?factory=billing")).body.courses.steps, 3);
    await p.run("const d = document.querySelector('[data-key=text-days]'); d.value = '4'; d.dispatchEvent(new Event('input'));"); await p.run("document.querySelector('[data-key=keep-texts]').click();"); await p.until("document.querySelector('#texts').innerText.includes('Yes, keep it for less')"); await p.run("[...document.querySelectorAll('#texts button')].find((b) => b.textContent === 'Yes, keep it for less').click();"); await p.until("document.querySelector('#texts').innerText.includes('2 steps of 2 features')"); const c = (await a.get("/policy?factory=billing")).body.courses; assert.deepEqual([c.days, c.steps], [4, 2]); assert.deepEqual(p.errors.filter((e) => !/Failed to load resource/.test(e)), []);
  });
})));
