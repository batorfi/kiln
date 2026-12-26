// r44 T030, T031 (FR-010, FR-013, design 4): the tab Zed in the Chrome of this machine, and a question that an editor opens with its place. With KILN_PICTURES=<dir> the pages are kept as pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { agentRoom, type AgentRoom } from "./support/agent-room.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { SECRET, withWeb } from "./support/knowledge-web.ts";
import { atDoor } from "./support/workshop-room.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`, says = (t: string): string => `document.getElementById("status").textContent.includes(${JSON.stringify(t)})`;
const press = (p: Page, text: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button, main a")].find((x) => (x.getAttribute("aria-label") || x.textContent) === ${JSON.stringify(text)} && x.getClientRects().length); if (!b) throw new Error("nothing to press: " + ${JSON.stringify(text)}); b.focus(); b.click();`);
async function sound(p: Page, at: string): Promise<void> { for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); await pictured(p, `r44-${at}-${width}${dark ? "-dark" : ""}`, width); } await p.look(1280, false); }
const open = (r: AgentRoom, path: string, run: (p: Page) => Promise<void>): Promise<void> => atDoor(r.w, (a) => { const [at, hash] = path.split("#"); return withChrome(`http://127.0.0.1:${a.door.port}${at}?secret=${a.door.secret}${hash === undefined ? "" : `#${hash}`}`, async (p) => { await run(p); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d/.test(e)), []); }); });

test("the tab Zed: texts to copy, no Zed found, and a copy that is named by hand", { skip }, () => agentRoom(async (r) => {
  const clone = join(r.w.dir, "clone"); execFileSync("git", ["clone", "-q", r.repo, clone]);
  await open(r, "/policy/zed", async (p) => {
    await p.until(has("KILN changes nothing in Zed")); assert.equal(await p.run("return document.querySelector('main .tabs [aria-current=page]').textContent;"), "Zed"); assert.ok(await p.run(`return ${has("not found")} && ${has("Allow it first")} && ${has("KILN: ask about this place")};`)); await sound(p, "zed");
    await p.run("window.took = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.took.push(t); return Promise.resolve(); } } });"); await press(p, "Copy the six tasks"); await p.until(says("Six tasks are copied")); await press(p, "Copy the three keys"); const took = await p.run<string[]>("return window.took;"); assert.equal(JSON.parse(took[0]!).length, 6); assert.ok(took[0]!.includes(r.w.hostDir)); assert.ok(took[1]!.includes("alt-n"));
    await press(p, "Change"); await p.until("document.activeElement.tagName === 'SELECT'"); await p.run("const i = document.querySelector('main input[type=text]'); i.focus(); i.select();"); await p.type("/nowhere at all"); await press(p, "Use this folder"); await p.until(has("there is no such folder")); assert.equal(await p.run("return document.activeElement.tagName;"), "INPUT"); await sound(p, "zed-copy");
    await p.run("document.activeElement.select();"); await p.type(clone); await press(p, "Use this folder"); await p.until(`${says("open in")} && ${has("/clone")}`); await press(p, "Allow Zed’s agent"); await p.until("location.pathname === '/policy/agents' && document.querySelector('main input[type=text]')"); assert.equal(await p.run("return document.querySelector('main input[type=text]').value;"), "Zed"); await p.run("location.hash = '#/';"); await p.until("[...document.querySelectorAll('main .tabs a')].some((a) => a.textContent === 'Zed')");
  });
}));
const typed = "(() => { const q = document.querySelector('main [data-key=\"question\"]'); return q && document.activeElement === q && q.selectionStart === q.value.length ? q.value : null; })()";
test("a question from an editor: the place stands there, the cursor behind it, nothing is asked, and what is typed stays", { skip }, () => agentRoom(async (r) => {
  await open(r, `/explore#/${r.space.name}/ask-about/${encodeURIComponent("packages/orders/index.js:3 <b>")}`, async (p) => { await p.until(typed); assert.equal(await p.run(`return ${typed};`), "About packages/orders/index.js:3 <b>: "); assert.equal(await p.run("return location.hash;"), `#/${r.space.name}/ask`); assert.equal(await p.run("return document.querySelectorAll('main b').length;"), 0); await p.type("why?"); assert.match(await p.run<string>(`return ${typed};`), /: why\?$/); await sound(p, "ask-about-explore"); });
}));
test("the same for a factory, on the page of its knowledge", { skip }, () => withWeb((x) => onPage(x.origin, SECRET, `f/shop/knowledge#/questions/about/${encodeURIComponent("src/a b.ts:12")}`, async (p) => {
  await p.until(typed); assert.equal(await p.run(`return ${typed};`), "About src/a b.ts:12: "); assert.equal(await p.run("return location.hash;"), "#/questions"); assert.ok(await p.run(`return ${has("You have asked nothing yet")};`)); await p.type("who calls it?"); await sound(p, "ask-about-factory");
})));
