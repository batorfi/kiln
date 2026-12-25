// r61 T057 (US6, design 6, FR-050, FR-054, SC-007, SC-009): the page *Setup* in a real browser, from an empty home to a factory. The machine and the try of a model are played; everything that is written is real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";
import { REPORT, setupRoom, type SetupRoom } from "./support/setup-room.ts";

const shown = (s: string): string => `document.querySelector("main")?.innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`, field = (key: string): string => `document.querySelector('[data-key=${JSON.stringify(key)}]')`;
const the = (label: string): string => `[...document.querySelectorAll("main button, main a, main summary")].find((b) => b.textContent.trim() === ${JSON.stringify(label)} && b.getClientRects().length > 0 && !b.disabled)`;
interface At { p: Page; press(label: string, then: string): Promise<void>; into(key: string, text: string): Promise<void>; pick(key: string, then?: string): Promise<void>; look(what: string): Promise<void> }
async function setup(x: SetupRoom, run: (a: At) => Promise<void>, hash = ""): Promise<void> {
  const found: string[] = [];
  await withChrome(`http://127.0.0.1:${x.door.port}/setup?secret=${x.door.secret}${hash}`, async (p) => {
    const a: At = { p, press: async (label, then) => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); }, into: async (key, text) => { await p.until(field(key)); await p.run(`const e = ${field(key)}; e.focus(); e.select();`); await p.type(text); }, pick: async (key, then) => { await p.until(field(key)); await p.run(`${field(key)}.click();`); if (then) await p.until(then); },
      look: async (what) => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${what} ${w} ${dark}: ${f}`)); await pictured(p, `${what}-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false); assert.doesNotMatch(await p.run<string>("return document.querySelector('main').innerText;"), /human@|undefined|\[object|NaN|null|--\w/, what); } };
    await p.until("document.querySelector('main h1')"); await run(a); assert.deepEqual(p.errors.filter((e) => !/favicon|status of 4\d\d/.test(e)), []); assert.deepEqual(p.dialogs, []);
  });
  assert.deepEqual(found, []);
}

test("from an empty home to a factory: six steps, each says first what it would do", { skip: !CHROME }, () => setupRoom(async (x) => {
  x.installed = []; await setup(x, async (a) => {
    const { p } = a; await p.until(the("This is right, go on")); await a.look("setup-1-machine"); assert.equal(await p.run("return document.querySelectorAll('.nav-rail a[href^=\"#\"]').length;"), 1, "a later step cannot be opened");
    await a.press("This is right, go on", shown("Choose the models")); await p.until(shown("Ollama has no model yet")); assert.ok(!await p.run(`return !!${the("Try them and go on")};`)); await a.look("setup-2-nothing"); const get = await p.run<string>(`return [...document.querySelectorAll("main button")].find((b) => b.textContent.startsWith("Download ")).textContent;`); await a.press(get, the("Download it")); await p.until(shown("ollama.com")); await a.look("setup-2-ask"); assert.equal(x.pulls.length, 0); await a.press("Download it", shown("is being downloaded")); x.pulls[0]!.part(35); await p.until(shown("35 percent")); await a.look("setup-2-loads");
    x.installed.push({ id: "gemma4:12b", bytes: 7.6e9 }, { id: "gemma4:31b", bytes: 19.9e9 }, { id: "huge:120b", bytes: 80e9 }); x.pulls[0]!.end(null); await p.until(shown("Too large")); await a.look("setup-2-models");
    await a.pick("place:away", field("remote")); await a.look("setup-2-elsewhere"); assert.ok(await p.run(`return ${shown("OPENROUTER_API_KEY")} && ${shown("is not set")} && !document.querySelector("input[type=password]");`)); await a.pick("place:here", field("judge:gemma4:31b"));
    x.bad["gemma4:31b"] = "it calls no tools"; await a.press("Try them and go on", shown("It did not work.")); assert.ok(await p.run(`return ${shown("it calls no tools")};`)); await a.look("setup-2-failed"); await a.pick("judge:gemma4:12b"); await a.press("Try them and go on", shown("Name your workshop"));
    await a.into("name", "Anna's workshop"); await a.into("owner", "Anna"); x.door.look(); await new Promise((r) => setTimeout(r, 300)); assert.equal(await p.run(`return ${field("name")}.value;`), "Anna's workshop", "what is written stays when the page is built again"); await a.look("setup-3-workshop"); await a.press("Go on", shown("Where is the code?"));
    await a.press("Look at it first", shown("name the folder")); await a.into("where:here", x.repo); await a.press("Look at it first", the("Make this factory")); assert.ok(await p.run(`return ${shown("stays as it is")};`)); assert.equal(x.owner.done.length, 0); await a.look("setup-4-asked"); await a.press("Make this factory", shown("What should KILN read first?"));
    await p.until(field("read:README.md")); await a.look("setup-5-texts"); await p.run(`document.querySelectorAll('input[data-key^="read:"]').forEach((b) => { if (b.checked) b.click(); });`); await a.press("Read what is ticked", shown("On the way to the first roadmap")); await p.until(the("Go to Foundations")); await a.look("setup-6-roadmap");
    await p.run(`location.hash = "#/models";`); await p.until(shown("Change them on Models & policy")); await p.run(`location.hash = "#/team";`); await p.until(shown("On the way to the first roadmap"));
  });
}));
test("it goes on where it stopped, also with a space from Explore in the address; what is missing is said with a way to get it", { skip: !CHROME }, () => setupRoom(async (x) => {
  x.report = { ...REPORT, checks: REPORT.checks.map((c) => (c.name === "specify" || c.name === "git" ? { ...c, status: "fail" as const, detail: "not found" } : c)) };
  await setup(x, async (a) => { await a.p.until(shown("Missing: git")); assert.ok(!await a.p.run(`return !!${the("This is right, go on")};`)); assert.ok(await a.p.run(`return ${shown("uv tool install specify-cli")};`)); await a.look("setup-1-missing"); x.report = REPORT; await a.press("Look again", the("This is right, go on")); }, "#/space/shop");
  await x.to("factory"); await setup(x, async (a) => { await a.p.until(shown("Make the first factory")); await a.pick("from:new", field("fname")); await a.into("fname", "Seed swap"); await a.press("Look at it first", the("Make this factory")); await a.press("Make this factory", shown("What should KILN read first?")); await a.press("Go on", shown("Say what the product is")); await a.look("setup-6-new"); });
}));
