// r44 T024 (designs 3, 3b, 3c): Other agents in the Chrome of this machine, before the real front door. With KILN_PICTURES=<dir> the pages are kept as pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { agentRoom, type AgentRoom } from "./support/agent-room.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { atDoor } from "./support/workshop-room.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`;
const find = (text: string): string => `[...document.querySelectorAll("main button, main a, main summary")].find((x) => (x.getAttribute("aria-label") || x.textContent) === ${JSON.stringify(text)} && x.getClientRects().length)`;
const press = (p: Page, text: string): Promise<void> => p.run(`const b = ${find(text)}; if (!b) throw new Error("nothing to press: " + ${JSON.stringify(text)}); b.focus(); b.click();`);
async function sound(p: Page, at: string): Promise<void> {
  for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); if (process.env.KILN_PICTURES) { mkdirSync(process.env.KILN_PICTURES, { recursive: true }); writeFileSync(join(process.env.KILN_PICTURES, `${at}-${width}${dark ? "-dark" : ""}.png`), Buffer.from((await p.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); } } await p.look(1280, false);
}
const open = (r: AgentRoom, path: string, run: (p: Page) => Promise<void>): Promise<void> => atDoor(r.w, (a) => withChrome(`http://127.0.0.1:${a.door.port}${path.replace("#", `?secret=${a.door.secret}#`)}${path.includes("#") ? "" : `?secret=${a.door.secret}`}`, async (p) => { await run(p); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d/.test(e)), []); assert.deepEqual(p.requests.filter((x) => !x.startsWith(`http://127.0.0.1:${a.door.port}/`)), []); }));

test("a person sees who asked, allows it with the keyboard alone, reads what it was given, changes it and ends it", { skip }, () => agentRoom(async (r) => {
  await r.ask("kiln_status", {}, { client: "codex <b>" }); await r.ask("kiln_status", {}, { client: "codex" });
  await open(r, "/policy/agents", async (p) => {
    await p.until(has("No agent is allowed to ask KILN")); assert.ok(await p.run(`return ${has("tried 1 time")} && ${has("nobody has allowed it")} && !document.querySelector("main b");`)); assert.equal(await p.run("return document.querySelector('main .tabs [aria-current=page]').textContent;"), "Other agents"); await sound(p, "list");
    await press(p, "Look at codex"); await p.until("document.querySelector('main input[type=radio]:checked')"); assert.deepEqual(await p.run("return [document.querySelector('main input[type=text]').value, document.querySelector('main input[type=radio]:checked').value, document.querySelectorAll('main input[type=checkbox]:checked').length];"), ["codex", "elsewhere", 0], "elsewhere beforehand, and nothing to ask about");
    await press(p, "Look at it once more"); await p.until(has("Choose what it may ask about")); assert.equal(await p.run("return document.activeElement.type;"), "checkbox");
    await p.key(" "); assert.equal(await p.run("return document.querySelectorAll('main input[type=checkbox]:checked').length;"), 1); await p.key("Tab"); await p.key("Tab"); assert.equal(await p.run("return document.activeElement.textContent;"), "Look at it once more"); await p.key("Enter");
    await p.until(has("codex may read what KILN knows about")); assert.ok(await p.run(`return ${has("pages that are marked as restricted")} && ${has("by name and not by text")};`)); await sound(p, "allow");
    await p.run("document.querySelector('main input[value=here]').click();"); assert.ok(await p.run(`return !${has("codex may read what KILN knows about")};`), "another choice takes the question away"); await p.run("document.querySelector('main input[value=elsewhere]').click();"); await press(p, "Look at it once more"); await p.until(has("codex may read what KILN knows about")); assert.equal(r.events().filter((e) => e.type === "client.allowed").length, 0);
    await p.key("Tab"); assert.equal(await p.run("return document.activeElement.textContent;"), "Yes, allow it"); await p.key("Enter"); await p.until(`location.hash === "#/agent/codex" && ${has("Put this into its settings")}`); assert.ok(await p.run("return document.querySelector('main pre').textContent.includes('context_servers') && document.querySelector('main pre').textContent.includes('codex');"));
    await r.ask("kiln_module", { file: "packages/orders/index.js", about: "billing" }, { client: "codex" }); await r.ask("kiln_search", { words: "PLANTED late", about: "billing" }, { client: "codex" }); await r.ask("kiln_status", { about: "shop" }, { client: "codex" }); await p.run("location.reload();"); await p.until(has("the module of a file")); assert.ok(await p.run(`return !${has("PLANTED")} && ${has("still the same")};`)); await sound(p, "agent");
    await press(p, "Change"); await p.until(has("Change what codex may ask")); await p.run("document.querySelector('main input[value=here]').click();"); await press(p, "Look at it once more"); await p.until(has("You say that its model runs on this machine")); await press(p, "Yes, change it"); await p.until(`location.hash === "#/agent/codex" && ${has("Its model runs on this machine")}`);
    await press(p, "Do not allow it any more"); await p.until(has("It may not ask any more")); assert.equal((await r.ask("kiln_status", {}, { client: "codex" })).data, undefined); await sound(p, "ended"); await p.run("location.hash = '#/';"); await p.until(has("Not allowed any more"));
    if (await p.run(`return Boolean(${find("Leave codex")});`)) { await press(p, "Leave codex"); await p.until(`!${find("Leave codex")}`); }
  });
}));
test("a name that is no name, one that is taken, and an agent that is not there are told in words", { skip }, () => agentRoom(async (r) => {
  r.allow("claude", "elsewhere", ["factory:billing"]); await open(r, "/policy/agents#/allow", async (p) => {
    await p.until(has("Which agent")); const type = async (t: string): Promise<void> => { await p.run("const i = document.querySelector('main input[type=text]'); i.focus(); i.select();"); await p.type(t); await press(p, "Look at it once more"); }; await p.run("document.querySelector('main input[type=checkbox]').click();");
    await type("../x"); await p.until(has("at most 40 letters")); assert.equal(await p.run("return document.activeElement.type;"), "text"); await type("Claude"); await p.until(has("is allowed already")); await p.run("location.hash = '#/agent/nobody';"); await p.until(has("no agent of this name was allowed")); await sound(p, "nobody");
  });
}));
