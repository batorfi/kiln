// r54 T029 (FR-004 to FR-006, FR-011, FR-012, SC-003, SC-011): the Feed screen in the Chrome of this machine: contrast, names, focus, 390 px, dark, the keyboard alone, and what markup in an item can do. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { captureItem, WorkshopStore, writeRawContent, type FeedProposalDestination } from "#server/feed-store.ts";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { feedWeb, SECRET, type FeedWeb } from "./support/feed-web.ts";

const none = CHROME ? false : "there is no Chrome on this machine", BAD = `<img src=x onerror="document.title='owned'"><script>document.title='owned'</script>`;
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
type Open = (at: string, ready?: string) => Promise<void>;
const screen = (go: (p: Page, x: FeedWeb, open: Open) => Promise<void>, o: { at?: string; before?: (x: FeedWeb) => Promise<void> } = {}): Promise<void> => feedWeb(async (x) => { await o.before?.(x); await onPage(x.origin, SECRET, o.at ?? "feed", async (p) => {
  await p.until("document.querySelector('h1')");
  await go(p, x, async (at, ready = "true") => { await p.run(`document.getElementById("view").replaceChildren(); if (location.hash === ${JSON.stringify(`#${at}`)}) location.reload(); else location.hash = ${JSON.stringify(`#${at}`)};`).catch(() => {}); await p.until(`document.querySelector('h1') && (${ready})`); });
}); });
const has = (s: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(s)})`;
const text = (p: Page): Promise<string> => p.run("return document.body.textContent;");
const NAME = `const e = document.activeElement, s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join(" ") || e.textContent).trim(), shown: e === document.body || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };`;
/** Goes on with the Tab key until the control with this name has the focus, and notes a focus that cannot be seen. */
const walker = (p: Page, unseen: string[]) => async (name: string): Promise<void> => {
  for (let i = 0; i < 160; i++) { await p.key("Tab"); const f = await p.run<{ name: string; shown: boolean }>(NAME); if (!f.shown) unseen.push(f.name.slice(0, 40)); if (f.name.startsWith(name)) return; }
  throw new Error(`"${name}" cannot be reached with the Tab key\n${(await text(p)).slice(0, 1500)}`);
};
const clean = (p: Page, x: FeedWeb, but = /favicon|\/api\/factories\/meetings/ /* this front door has no list of factories, and the page stands without it */): void => { assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !but.test(e)), []); assert.ok(p.requests.every((u) => u.startsWith(p.place!) || u === "about:blank"), "nothing is asked of another machine"); };
const drafted = (x: FeedWeb, id: string, gist: string, to: FeedProposalDestination[]): void => { const s = new WorkshopStore(x.w.host); try { s.writeProposal(id, gist, { findings: ["“more than 50,000”"] }, to, "gemma4:12b", Date.now(), "local"); } finally { s.close(); } };
const DRAFTS: FeedProposalDestination[] = [{ destination: "candidate", target: null, wording: "Exports are complete", name: "Complete exports", sentence: "Every row, however many." }, { destination: "note", target: null, wording: "Keep the mail" }];

test("every place of the screen can be read and used at 1280 and at 390 px, light and dark, and markup in an item is text", { skip: none }, () => screen(async (p, x, open) => {
  await open("/", has("Nothing fed yet")); const found: string[] = [], audit = async (at: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false], [390, true]] as const) { await p.look(w, dark); for (const f of await p.run<string[]>(AUDIT)) found.push(`${at} ${w} ${dark ? "dark" : "light"}: ${f}`); } };
  await audit("empty");
  await x.gate(); const id = await x.feedText(`Exports lose the last row ${BAD}\n\nmore than 50,000`, `Plan gate ${BAD}`), plain = await x.feedText("https://example.org/an-article"), secret = await x.feedText(`one\npassword: hunter2Zxhunter2Zx\n${BAD}`), dealt = await x.feedText("dealt with");
  const png = (await x.post("/feed/upload", { name: `shot${BAD.replaceAll("/", "")}.png`, file: PNG })).body.id, svg = (await x.post("/feed/upload", { name: "a.svg", file: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' onload=\"document.title='owned'\"/>").toString("base64") })).body.id;
  drafted(x, id, `Exports lose the last row ${BAD}`, DRAFTS); await x.did("route", { id: dealt, place: "note" }); await x.did("route", { id: dealt, place: "suggestion" });
  const s = new WorkshopStore(x.w.host); try { s.rejectProposal(plain, "no-such-gate"); } finally { s.close(); }
  const places: [string, string][] = [["/", has("Decide")], [`/item/${id}`, has("KILN’s draft")], [`/item/${plain}`, has("Could not be sorted")], [`/item/${secret}`, has("Show line 2")], [`/item/${dealt}`, has("Kept as a note.")], [`/item/${png}`, "document.querySelector('img.picture')?.naturalWidth === 1"], [`/item/${svg}`, has("What you fed")], [`/item/${id}/candidate`, has("What others will see")], [`/item/${id}/gate-evidence`, has("Which gate?")], [`/item/${id}/step-question`, has("Which step")], [`/item/${id}/knowledge-page`, has("What they will read")], ["/settings", has("Who sorts what you feed?")], ["/item/none", has("It is not there")]];
  for (const [at, ready] of places) { await open(at, ready); await audit(at); assert.equal(await p.run("return document.querySelectorAll('main img:not(.picture), main script').length;"), 0, at); }
  assert.deepEqual([...new Set(found)], []); assert.doesNotMatch(await p.run("return document.title;"), /^owned/);
  await open(`/item/${id}`, has("KILN’s draft")); const names = await p.run<string[]>("return [...document.querySelectorAll('.place strong')].map((e) => e.textContent);"); assert.deepEqual(names.slice(0, 2), ["Feature candidate", "Keep as a note"], "drafts first"); assert.equal(names.length, 8);
  assert.equal(await p.run("return new Set([...document.querySelectorAll('.place .button')].map((e) => e.className)).size;"), 1, "every place has the same button"); await open(`/item/${id}/gate-evidence`, has("Which gate?")); assert.equal(await p.run("return document.querySelectorAll('main input:checked').length;"), 0, "nothing is chosen beforehand");
  clean(p, x, /favicon|404/);
}));

test("with the keyboard alone: feed, keep as a note, take it back, propose a candidate, put it on a gate, ask a step, put it aside, and say who sorts", { skip: none }, () => screen(async (p, x, open) => {
  const unseen: string[] = [], to = walker(p, unseen), press = async (name: string): Promise<void> => { await to(name); await p.key("Enter"); }, at = (s: string): Promise<void> => p.until(has(s)); await p.look(1280, false);
  await to("A thought, a link"); await p.type("Exports lose the last row"); await press("Feed it"); await at("Not sorted 1"); assert.equal(await p.run("return document.querySelector('textarea').value;"), "");
  const id = (await x.get("/feed")).body.items[0].id; await press("Decide: Exports lose"); await at("Where it could go");
  await press("Choose: Keep as a note"); await at("Kept as a note."); assert.equal(await p.run("return document.activeElement.tagName;"), "H1", "the page begins with what came of it"); await press("Take it back"); await p.until(`!${has("Kept as a note.")}`);
  await press("Choose…: Feature candidate"); await at("Give it a name and one sentence."); await to("Name"); await p.type("Complete exports"); await to("In one sentence"); await p.type("Every row."); await at("What others will see"); await p.until("document.querySelector('.doc-title')?.textContent === 'Complete exports'"); await press("Propose it"); await at("It is a candidate."); await press("Take it back"); await p.until(`!${has("It is a candidate.")}`);
  await press("Choose…: Evidence for a gate"); await at("Which gate?"); await press("Put it on the gate"); await p.until("document.activeElement.type === 'radio'"); assert.deepEqual((await x.get(`/feed/item?id=${id}`)).body.trail.filter((t: any) => t.place === "gate-evidence"), []); await p.key(" "); await at("What they will read"); await press("Put it on the gate"); await at("It stands at");
  await press("Choose…: Question for a step"); await at("Which step"); await to("The next specification"); await p.key(" "); await at("What they will read"); await press("Ask it"); await at("The next specification reads it.");
  const other = await x.feedText("Another thought"); await open(`/item/${other}`, has("Where it could go")); await press("Put aside: Not now"); await at("Put aside.");
  await open("/settings", has("Who sorts what")); await to("A model on this machine"); await p.key(" "); await p.run("document.querySelector('input[value=off]').focus();"); await p.key(" "); await press("Save"); await at("Last changed by you"); assert.equal((await x.get("/feed")).body.sorting.sorting, "off");
  const dir = realpathSync(mkdtempSync(join(x.w.root, "drop-"))); await to("Folder"); await p.type("drop"); await press("Look at it first"); await at("Not this folder."); await p.run("const i = document.querySelector('[data-key=folder]'); i.value = ''; i.focus();"); await p.type(dir); await press("Look at it first"); await at("No file is there now."); assert.equal(await p.run("return document.activeElement.tagName;"), "H2"); await press("Turn it on"); await at("Turned on by you"); assert.equal((await x.get("/feed")).body.folder.state, "on"); await press("Turn it off"); await at("Look at it first");
  assert.deepEqual([...new Set(unseen)], []); clean(p, x, /favicon|status of 422/); // a folder that is refused
}, { before: async (x) => { await x.gate(); } }));

test("Feed KILN from another screen: it says where the person was, or not; Escape leaves it, and the focus is back on its button", { skip: none }, () => screen(async (p, x) => {
  const unseen: string[] = [], to = walker(p, unseen); await p.look(390, true); const page = await p.run<string>("return document.title.replace('KILN — ', '');");
  await to("Feed KILN"); await p.key("Enter"); await p.until("document.querySelector('dialog[open]')"); assert.equal(await p.run("return document.activeElement.tagName;"), "TEXTAREA"); await p.key("Escape"); await p.until("!document.querySelector('dialog[open]')"); assert.equal(await p.run("return document.activeElement.textContent;"), "Feed KILN");
  await p.key("Enter"); await p.until("document.querySelector('dialog[open]')"); await p.type(`A thought ${BAD}`); await to("Feed it"); await p.key("Enter"); await p.until("document.body.textContent.includes('It is in your Feed.')"); const [i] = (await x.get("/feed")).body.items; assert.ok(i.origin.page.startsWith(page), i.origin.page); assert.equal(i.way, "screen"); assert.doesNotMatch(JSON.stringify(i), new RegExp(SECRET));
  await p.key("Enter"); await p.until("!document.querySelector('dialog[open]')"); assert.equal(await p.run("return document.activeElement.textContent;"), "Feed KILN"); await p.key("Enter"); await p.until("document.querySelector('dialog[open]')"); await p.type("Without a place"); await to("Say where I was"); await p.key(" "); await to("Cancel"); await p.key("Tab"); await to("Feed it"); await p.key("Enter"); await p.until("document.body.textContent.includes('It is in your Feed.')");
  assert.equal((await x.get("/feed")).body.items.find((v: any) => v.title === "Without a place").origin, null);
  assert.deepEqual(await p.run("const d = document.querySelector('dialog'), b = document.querySelector('[data-feed]'), t = d.querySelector('textarea'); d.close(); b.click(); const at = document.activeElement === t; t.value = 'typed at once'; return new Promise((r) => setTimeout(() => r([at, d.open, document.activeElement === t, t.value, t.offsetParent !== null]), 200));"), [true, true, true, "typed at once", true], "closed and opened again at once, it is ready to type into");
  assert.equal(await p.run("return document.documentElement.scrollWidth <= innerWidth || document.querySelector('dialog').getBoundingClientRect().right <= innerWidth;"), true); assert.deepEqual([...new Set(unseen)], []); assert.doesNotMatch(await p.run("return document.title;"), /^owned/); clean(p, x);
}, { at: "" }));

test("with 1,000 items the list is there in under a second, and shows them a hundred at a time", { skip: none }, () => screen(async (p, x, open) => {
  const took: number[] = [];
  for (let n = 0; n < 3; n++) { const at = Date.now(); await open("/", "document.querySelectorAll('.feed-item').length === 100"); took.push(Date.now() - at); }
  assert.ok(Math.min(...took) < 1000, `it took ${took.join(", ")} ms`); await p.run("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Show 100 more').click();"); await p.until("document.querySelectorAll('.feed-item').length === 200"); assert.match(await p.run("return document.activeElement.textContent;"), /^Thought/); clean(p, x);
}, { before: async (x) => {
  const s = new WorkshopStore(x.w.host);
  try { for (let n = 0; n < 1000; n++) { const b = Buffer.from(`Thought ${n}\n${"more ".repeat(100)}`), i = captureItem(x.w.host, s, { kind: "text", contentHash: createHash("sha256").update(b).digest("hex"), source: "cli-text", secretFlagged: false, way: "terminal", by: "human@ana" }, 1000 + n); writeRawContent(x.w.host, i.id, b); } } finally { s.close(); }
} }));
