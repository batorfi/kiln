// r64 T021 to T024 (design l1 to l5, l7): related pages, suggestions and a look through a base in the Chrome of this machine: what is said, the keyboard alone, contrast in light and dark, and 390 pixels. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { SECRET } from "./support/knowledge-web.ts";
import { add, playsAdded, until, withLinks, type Links } from "./support/links.ts";
import { shot } from "./support/shot.ts";

const none = CHROME ? false : "there is no Chrome on this machine";
type Open = (at: string, ready?: string) => Promise<void>;
const screen = (run: (p: Page, x: Links, open: Open) => Promise<void>, o: Parameters<typeof withLinks>[1] = {}): Promise<void> => withLinks((x) => onPage(x.origin, SECRET, "f/shop/knowledge", async (p) => {
  await p.until("document.querySelector('h1')"); await p.look(1280, false);
  await run(p, x, async (at, ready = "true") => { await p.run(`document.getElementById("view").replaceChildren(); if (location.hash === ${JSON.stringify(`#${at}`)}) location.reload(); else location.hash = ${JSON.stringify(`#${at}`)};`).catch(() => {}); await p.until(`document.querySelector('h1') && (${ready})`).catch(async (e: Error) => { throw new Error(`${e.message}\n${p.errors.join("\n")}\n${(await text(p)).slice(0, 1200)}`); }); });
}), o);
const has = (s: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(s)})`;
const text = (p: Page): Promise<string> => p.run("return document.querySelector('main').textContent;");
const press = (p: Page, name: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button, main a")].find((e) => (e.getAttribute("aria-label") || e.textContent).trim().startsWith(${JSON.stringify(name)})); if (!b) throw new Error("no " + ${JSON.stringify(name)} + " on: " + document.querySelector("main").textContent.slice(0, 1500)); b.click();`);
/** Contrast and names in light and dark, and no sideways scrolling at 390 pixels. */
async function sound(p: Page, name: string): Promise<void> {
  for (const [width, dark] of [[1280, false], [1280, true], [390, false], [390, true]] as const) { await p.look(width, dark); assert.deepEqual(await p.run(AUDIT), [], `${name} at ${width}${dark ? ", dark" : ""}`); assert.ok(await p.run("return document.documentElement.scrollWidth <= innerWidth + 1;"), `${name} scrolls sideways at ${width}`); }
  await shot(p, name);
  await p.look(1280, false);
}
const file = (x: Links, n: string): string => readFileSync(join(x.wiki, `pages/${n}.md`), "utf8");
const links = async (x: Links) => (await x.get("/knowledge/related?in=factory")).body;

test("a look from beginning to end: its price, its progress, a stop, going on, and deciding on what it found", { skip: none }, () => { let slow = true; return screen(async (p, x, open) => {
  await open("/upkeep", has("Look for new links")); assert.match(await text(p), /Reads40 pages of this factory/); assert.match(await text(p), /It changes no page\. You decide on what it finds\./); await sound(p, "look-offer");
  await press(p, "Look for new links: this factory"); await p.until(has("KILN looks for new links")); await p.until("document.querySelector('progress').value > 2"); await sound(p, "look-running");
  await press(p, "Stop"); await p.until(has("Stopped after")); await sound(p, "look-stopped"); slow = false; await press(p, "Go on"); for (let was = -1, since = Date.now(); !(await p.run<boolean>(`return ${has("new links found.")};`)); await new Promise((r) => setTimeout(r, 200))) { const now = await p.run<number>("return (document.querySelector('progress') || { value: 0 }).value;"); if (now !== was) { was = now; since = Date.now(); } assert.ok(Date.now() - since < 20_000, `it stands still at ${now} pages`); } // on a busy machine 40 pages take longer than one wait: it may be slow, and not stand still
  const n = (await links(x)).waiting.length; assert.match(await text(p), new RegExp(`${n} new links wait for you`)); assert.equal(await p.run("return [...document.querySelectorAll('nav.tabs a, .tabs a')].find((a) => a.textContent.includes('Upkeep')).textContent.replace(/\\D/g, '');"), String(n));
  await press(p, `See the ${n}`); await p.until(has(`${n} to decide`)); await sound(p, "suggestions"); assert.match(await text(p), /If you accept it, it is also a finding under Upkeep/);
  const first = await p.run("return document.querySelector('.pair button').getAttribute('aria-label');"); assert.match(first, /^Accept: “/); await press(p, first); await p.until(has("Both pages show it now.")); await p.until(has(`${n - 1} to decide`)); await press(p, "Undo"); await p.until(has(`${n} to decide`));
  await press(p, "Turn down"); await p.until(has("What was turned down")); await press(p, "See it"); await p.until(has("KILN does not suggest these again.")); await sound(p, "turned-down"); await press(p, "Bring it back"); await p.until(has("Nothing is turned down.")); await press(p, "New links"); await p.until(has(`${n} to decide`));
  await press(p, "Accept the 10 you see"); await p.until(has("10 done.")); await p.until(has(`${n - 10} to decide`)); await p.run("const s = document.getElementById('kind'); s.value = 'see also'; s.dispatchEvent(new Event('change'));"); await p.until(`document.querySelectorAll('.pair').length === ${(await links(x)).waiting.filter((w: { kind: string }) => w.kind === "see also").length}`);
  assert.deepEqual([p.errors.filter((e) => !e.includes("favicon")), p.dialogs], [[], []]);
}, { says: async (told) => { if (slow) await new Promise((r) => setTimeout(r, 150)); return playsAdded(told); } }); });

test("a page shows what it is related to and what is suggested; accepting and removing stand on both pages", { skip: none }, () => screen(async (p, x, open) => {
  const o = (await links(x)).offer; await x.act("look-for-links", { in: "factory", model: o.model, most: String(o.mostUsd) }); await until(() => links(x), (b) => b.look?.state === "done");
  await open("factory/bank-rules", has("Suggested for this page")); assert.doesNotMatch(await text(p), /Related pages/); await sound(p, "page-suggested");
  await press(p, "Accept: “Card payments: what the bank allows” is the ground for"); await p.until("document.querySelector('.related')"); assert.match(await text(p), /RelatedIs the ground forTrying a payment again/); assert.match(file(x, "payment-retries"), /Rests on \[\[bank-rules\]\]/); await sound(p, "page-related");
  await press(p, "Change the related pages"); await p.until("document.querySelector('[data-key^=\"remove-\"]')"); await press(p, "Remove: Trying a payment again"); await p.until(has("goes from “Related”, on both pages.")); assert.equal(await p.run("return document.activeElement.textContent;"), "Remove it"); await sound(p, "page-remove"); await press(p, "Remove it"); await p.until("!document.querySelector('.related')"); assert.match(await text(p), /is not related any more\./); assert.doesNotMatch(file(x, "payment-retries"), /## Related/);
  await press(p, "Undo"); await p.until("document.querySelector('.related')"); assert.match(file(x, "bank-rules"), /payment-retries/); assert.deepEqual([p.errors.filter((e) => !e.includes("favicon")), p.dialogs], [[], []]);
}));

test("Added says where a new page belongs, and what older pages could say too; with the keyboard alone", { skip: none }, () => { let broken = true; return screen(async (p, x, open) => {
  await add(x, "trying"); await open("/added", has("Where it belongs is not known yet.")); await sound(p, "added-failed"); broken = false; await press(p, "Look again: trying"); await p.until(has("2 older pages could say so too")); assert.match(await text(p), /Where it belongsRests onCard payments: what the bank allows/); assert.match(await text(p), /linked by gemma-test/); await sound(p, "added");
  for (let i = 0; ; i++) { assert.ok(i < 80, "“Accept both” cannot be reached with the Tab key"); await p.key("Tab"); if ((await p.run("return document.activeElement.getAttribute('aria-label') || '';")).startsWith("Accept both")) break; }
  await p.key("Enter"); await p.until(has("2 done.")); assert.match(file(x, "bank-rules"), /about-trying/); assert.match(file(x, "safe-repeat"), /about-trying/); assert.deepEqual([p.errors.filter((e) => !e.includes("favicon")), p.dialogs], [[], []]);
}, { says: (told) => (broken ? "no answer" : playsAdded(told)) }); });

test("without a model, and without the right to write, the screen says so and offers nothing that would be refused", { skip: none }, async () => {
  await screen(async (p, _x, open) => { await open("/upkeep", has("Look for new links")); assert.match(await text(p), /No model is set that could look for links/); await sound(p, "no-model"); }, { noModel: true });
  await screen(async (p, _x, open) => { await open("/upkeep", has("Look for new links")); assert.equal(await p.run("return document.querySelectorAll('[data-key^=\"look-factory\"]').length;"), 0); }, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ben\n    roles: [Curator]\n  - person: human@ana\n    roles: [Observer]\n" });
});
