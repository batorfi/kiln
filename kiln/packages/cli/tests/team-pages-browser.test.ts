// r61 T048 to T051, T053: Team space and People in the Chrome of this machine, with two workshops: founding, joining, trusting, signing, asking, a conflict and the roles, and nothing on the pages that trips anybody.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { both, does, page, sure, teamRoom, type Side } from "./support/team-room.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `(document.querySelector("main") ?? { innerText: "" }).innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`;
const press = (p: Page, text: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button")].find((x) => x.textContent === ${JSON.stringify(text)} && x.getClientRects().length); if (!b) throw new Error("no button " + ${JSON.stringify(text)}); b.focus(); b.click();`);
async function sound(p: Page, at: string): Promise<void> { for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); } await p.look(1280, false); }
const fill = (p: Page, label: string, value: string): Promise<void> => p.run(`const l = [...document.querySelectorAll("main label")].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.getClientRects().length); if (!l) throw new Error("no field " + ${JSON.stringify(label)}); const i = l.querySelector("input,select,textarea"); if (/checkbox|radio/.test(i.type)) i.click(); else { i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }`);
const open = (s: Side, path: string, run: (p: Page, go: (path: string, until: string) => Promise<void>) => Promise<void>): Promise<void> => { const { door } = s.web, [at, hash] = path.split("#"); return withChrome(`http://127.0.0.1:${door.port}${at}?secret=${door.secret}${hash ? `#${hash}` : ""}`, async (p) => {
  await run(p, async (to, until) => { await p.run(`location.assign(${JSON.stringify(to)});`); await p.until(`location.pathname + location.hash === ${JSON.stringify(to)} && document.querySelector("main") && ${until}`); }); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d/.test(e)), []);
}); };

test("a team is founded, joined and trusted on the page", { skip }, () => teamRoom(async (t) => {
  await open(t.ann, "/team", async (p) => { await p.until(has("Work with a team")); await sound(p, "begin"); await fill(p, "Found one", ""); await fill(p, "Folder for the shared", t.remote); await press(p, "Show me what happens"); await p.until(has("Found a team here?")); await press(p, "Yes, found it"); await p.until(has("Your team: 1 member")); await sound(p, "alone"); });
  await open(t.ben, "/team", async (p) => {
    await p.until(has("Work with a team")); await fill(p, "Address of the repository", t.remote); await press(p, "Look at it first"); await p.until(has("What leaves now")); await sound(p, "looked at"); await press(p, "Yes, join"); await p.until(has("Do you trust this team?")); await sound(p, "trust"); await press(p, "They do not"); await p.until(has("Then leave it like this")); assert.equal((await page(t.ben)).state, "not trusted");
    await press(p, "They see the same"); await p.until(has("Your team: 2 members")); assert.ok(await p.run(`return ${has("Those who decide in this team propose changes: anna")};`));
  });
}));
test("one proposes and publishes, the other reads and signs; they claim, ask and answer", { skip }, () => teamRoom(async (t) => {
  await both(t); await open(t.ann, "/team", async (p, go) => {
    await p.until(has("Propose a change")); await go("/team#/propose", has("The feature")); await fill(p, "Name", "Refunds <b>fast</b>"); await fill(p, "Who looks after it", "ben"); await sound(p, "propose"); await press(p, "Show me what changes"); await p.until(has("2 of 2 have signed")); await sound(p, "proposed"); await press(p, "Yes, propose it"); await p.until(has("Waits for others")); assert.ok(await p.run(`return ${has("Refunds <b>fast</b>")} && !document.querySelector("main b");`));
    await go("/team#/rules", has("There are none")); await sound(p, "rules"); await fill(p, "What it is about", "protected-path"); await fill(p, "Paths", "src/pay/**"); await press(p, "Show me what changes"); await p.until(has("src/pay/** is protected")); await press(p, "Yes, propose it"); await p.until(`document.getElementById("status").textContent.startsWith("Proposed")`); await go("/team", has("not published yet"));
    await press(p, "Publish…"); await p.until(has("Every member gets it")); await sound(p, "publish"); await press(p, "Yes, publish"); await p.until(has("Everything of yours is published"));
  });
  await does(t.ben, { act: "fetch" }); await open(t.ben, "/needs", async (p) => { const link = `[...document.querySelectorAll('main a')].find((a) => a.getAttribute("href").startsWith("/team#/proposal/"))`; await p.until(link); await sound(p, "needs you"); await p.run(`${link}.click();`).catch(() => {}); await p.until(has("Sign this text")); });
  await open(t.ben, "/team", async (p, go) => {
    await p.until(has("Anna proposes") ); await sound(p, "waits"); const first = await p.run<string>(`return [...document.querySelectorAll('main a[href^="#/proposal/"]')].find((a) => /Refunds/.test(a.getAttribute("aria-label"))).getAttribute("href");`); await go(`/team${first}`, has("Sign this text")); assert.ok(await p.run(`return ${has('"short": "Refunds <b>fast</b>"')} && ${has("exactly this text")};`)); await sound(p, "proposal");
    await press(p, "Sign this text"); await p.until(has("I take it")); await press(p, "I take it"); await p.until(has("No paths are named yet")); await p.run("document.querySelector('[data-key^=\"narrow:\"]').open = true;"); await fill(p, "Paths you work in", "src/bank/**"); await press(p, "Narrow it to these"); await p.until(has("src/bank/**")); await sound(p, "claims");
    await go("/team#/ask", has("What do you ask for?")); await fill(p, "To decide in your place", ""); await fill(p, "Feature", "refunds"); await fill(p, "Until", "2099-01-01"); await sound(p, "ask"); await press(p, "Ask"); await p.until(has("Let anna decide")); await press(p, "Yes, ask them"); await p.until(has("no answer yet"));
  });
  await sure(t.ben, { act: "publish" }); await does(t.ann, { act: "fetch" }); await open(t.ann, "/team", async (p, go) => { await p.until(has("asks you to decide in their place")); const to = await p.run<string>(`return document.querySelector('main a[href^="#/request/"]').getAttribute("href");`); await go(`/team${to}`, has("Your answer")); await sound(p, "request"); await press(p, "Yes"); await p.until(has("Your team: 2 members")); await press(p, "Check all"); await p.until(has("Every page can reach the team")); });
  await sure(t.ann, { act: "publish" }); await does(t.ben, { act: "fetch" }); await open(t.ben, "/team", async (p) => { await p.until(has("Anna can decide your gates of refunds")); });
}));
test("a conflict and another state are shown, and a person chooses", { skip }, () => teamRoom(async (t) => {
  await both(t); const write = (s: Side, text: string): void => { mkdirSync(join(s.repo, "knowledge"), { recursive: true }); writeFileSync(join(s.repo, "knowledge", "money.md"), text); }; write(t.ann, "# Money\n\nThirty days.\n"); await sure(t.ann, { act: "publish" }); write(t.ben, "# Money\n\nSixty days.\n");
  await open(t.ben, "/team", async (p) => { await p.until(has("In step with the team")); await press(p, "Fetch"); await p.until(has("changed the same thing")); await sound(p, "conflict"); await press(p, "Take theirs"); await p.until(`!document.querySelector("#conflict").childElementCount && ${has("Everything of yours is published")}`); assert.match(readFileSync(join(t.ben.repo, "knowledge", "money.md"), "utf8"), /Thirty/); });
  const file = join(t.ann.repo, "roadmap.md"); writeFileSync(file, readFileSync(file, "utf8").replace(/"items":\s*\[\]/, '"items": [{"id":"gift","short":"Give it all away","deps":[]}]')); await open(t.ann, "/team", async (p) => { await p.until(has("says something else than you accepted")); await press(p, "Show the difference"); await p.until(has("Accept the new state")); await sound(p, "another state"); await press(p, "Put back the old one"); await p.until(`!${has("says something else")}`); });
}));
test("a role is given after it was said what it means, and the only Decider stays", { skip }, () => teamRoom(async (t) => {
  await both(t); await open(t.ann, "/people", async (p) => {
    await p.until(has("Who may do what")); await sound(p, "people"); await fill(p, "Decider", ""); await p.until(has("Give the role to someone else first")); await p.until(`[...document.querySelectorAll("main .check")].find((l) => l.textContent.startsWith("Decider")).querySelector("input").checked`);
    await p.run("document.querySelector('[data-key=add]').open = true;"); await fill(p, "Name", "mara"); await fill(p, "Their first role", "Operator"); await press(p, "Show me what changes"); await p.until(has("mara becomes Operator")); await sound(p, "a role"); await press(p, "Yes, give mara this role"); await p.until(`[...document.querySelectorAll("main td")].some((x) => x.textContent === "Operator")`);
    await p.run(`[...document.querySelectorAll("main td a")].find((a) => a.textContent === "ben").click();`); await p.until(has("Propose to remove them")); await sound(p, "a member"); await press(p, "Propose to remove them"); await p.until(has("Nothing that ben signs")); await press(p, "Yes, propose it"); await p.until(`document.getElementById("status").textContent.startsWith("Proposed")`); assert.equal((await page(t.ann)).signed.length, 1);
  });
}));
