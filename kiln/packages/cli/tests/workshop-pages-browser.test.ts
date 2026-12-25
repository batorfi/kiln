// r61 T040 to T044: Health, Models & policy, the roles and the list of factories in the Chrome of this machine, before the real front door: a person changes, confirms, is refused, and trips over nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { WorkshopStore } from "#server/health/store.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { atDoor, workshop, type Workshop } from "./support/workshop-room.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`;
const press = (p: Page, text: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button")].find((x) => x.textContent === ${JSON.stringify(text)} && x.getClientRects().length); if (!b) throw new Error("no button " + ${JSON.stringify(text)}); b.focus(); b.click();`);
const fill = (p: Page, label: string, value: string): Promise<void> => p.run(`const l = [...document.querySelectorAll("main label")].find((x) => x.textContent.startsWith(${JSON.stringify(label)})), i = l.querySelector("input,select"); if (i.type === "checkbox") i.click(); else { i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("change", { bubbles: true })); }`);
async function sound(p: Page, at: string): Promise<void> { for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); } await p.look(1280, false); }
const open = (w: Workshop, path: string, run: (p: Page, go: (path: string, until: string) => Promise<void>) => Promise<void>): Promise<void> => atDoor(w, (a) => withChrome(`http://127.0.0.1:${a.door.port}${path}?secret=${a.door.secret}`, async (p) => {
  await run(p, async (to, until) => { await p.run(`location.assign(${JSON.stringify(to)});`); await p.until(`location.pathname + location.hash === ${JSON.stringify(to)} && document.querySelector("main") && ${until}`); }); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d/.test(e)), []); assert.deepEqual(p.requests.filter((r) => !r.startsWith(`http://127.0.0.1:${a.door.port}/`) && !r.startsWith("blob:") && !r.startsWith("data:")), [], "nothing is asked of anybody else");
}));

test("Health says what is wrong and what nobody knows, and a person says that they are on it", { skip }, () => workshop((w) => {
  const s = new WorkshopStore(w.hostDir), entry = { domain: "x", severity: "warning" as const, headline: "h", whyItMatters: "y", likelyCause: "g", suggestedAction: "do", clearsWhen: "c", brokenGuarantee: false }; s.raiseSignal({ ...entry, conditionKey: "factory-budget-reached", subject: "factory:billing", evidence: { factory: "billing<b>", spentUsd: 10.2, factoryBudgetUsd: 10 } }, Date.now()); s.raiseSignal({ ...entry, conditionKey: "slow-model-load", subject: "m", evidence: { model: "m", waitedMs: 90000, baselineMeanMs: 9000 } }, Date.now()); s.close();
  return open(w, "/health", async (p) => {
    await p.until(has("2 entries need a look")); assert.ok(await p.run(`return ${has("billing<b>")} && !document.querySelector("main b");`)); assert.equal(await p.run(`return document.querySelector('.nav-rail a[href="/health"] .nav-rail__badge').textContent;`), "2"); assert.ok(await p.run(`return ${has("unknown")} && ${has("KILN has never looked by itself here")};`)); await sound(p, "health");
    await press(p, "I know, I am on it"); await p.until(has("one entry needs a look")); await press(p, "Remind me in 1 hour"); await p.until(has("left for later")); assert.ok(await p.run(`return /^Nothing is reported, but/.test(document.querySelector("h1").textContent);`), "unknown is never called well"); await p.until(`!document.querySelector('.nav-rail a[href="/health"] .nav-rail__badge')`);
    await press(p, "Show what is in it"); await p.until(has("Save it on this machine")); assert.ok(await p.run(`return ${has('"formatVersion": 1')};`)); await sound(p, "health, bundle");
  });
}));
test("a person changes what a factory may do, sees it before and after, is refused, and reads what was changed", { skip }, () => workshop((w) => open(w, "/policy", async (p, go) => {
  await p.until(has("What may leave this machine")); await sound(p, "policy"); await press(p, "Change"); await p.until(has("Change what billing may do")); await fill(p, "Budget of the factory", "20"); await fill(p, "Changes to the code", ""); await press(p, "Show me what changes"); await p.until(has("$10.00 → $20.00")); assert.equal(await p.run("return document.activeElement.getAttribute('role');"), "group", "the question has the focus"); await sound(p, "policy, asked");
  await press(p, "Yes, change it"); await p.until(has("$20.00 in all")); assert.match(w.read("factories/billing.yaml"), /factory_usd: 20/); await press(p, "Change"); await fill(p, "Budget of the factory", "99"); await press(p, "Show me what changes"); await p.until(has("above the limit of the workshop, which is $25.00")); await press(p, "Close");
  w.edit("tiers.yaml", "worker: standard", "worker: worker-private"); await go("/policy#/billing", "true"); await p.run("location.reload();"); await p.until(has("not in use by a factory that runs")); await press(p, "Use them"); await p.until(has("Use the settings on disk")); assert.ok(await p.run(`return ${has("worker: worker-private")};`), "what is in them is shown with the question"); await press(p, "Yes, use them"); await p.until(has("in use, all of them"));
  await go("/policy#/billing/changes", has("The settings of billing")); await press(p, "What was changed"); await p.until("document.querySelector('main .source .new')"); await sound(p, "changes"); await go("/policy#/billing/models", has("Never tried")); await press(p, "Try it now"); await p.until(`${has("What it reads leaves this machine")} || ${has("did not answer")}`); await sound(p, "models");
  await go("/policy#/billing", has("For concepts")); await p.run("[...document.querySelectorAll('main summary')].find((s) => s.textContent === 'Change it').parentElement.open = true;"); await fill(p, "Research may read", "search"); await press(p, "Show me what it means"); await p.until(has("Sent: the search words")); await sound(p, "concepts, asked"); await press(p, "Yes, from now on"); await p.until(has("the public web, by search"));
})));
test("the roles are for reading, a worker may get another model, and a judge may not", { skip }, () => workshop((w) => open(w, "/policy/roles", async (p, go) => {
  await p.until(has("Choose a role")); await go("/policy/roles#/billing/code-reviewer", has("Its instructions, version 1")); assert.ok(await p.run(`return ${has("You are the code reviewer")} && ${has("A judge always uses the strongest model")};`)); await sound(p, "a judge");
  await go("/policy/roles#/billing/worker", has("In billing, it uses")); await fill(p, "In billing, it uses", "-"); await press(p, "Show me what changes"); await p.until(has("the usual one")); await press(p, "Yes, change it"); await p.until("document.querySelector('main .facts').innerText.includes('gemma4:4b')"); assert.doesNotMatch(w.read("factories/billing.yaml"), /tier_overrides/); await sound(p, "a worker");
})));
test("a factory is put on the list and taken off, and the menu shows it at once", { skip }, () => workshop(async (w) => {
  const store = join(w.dir, "orders"); mkdirSync(store); await (await openAdminWriter(store)).close();
  await open(w, "/", async (p) => {
    await p.until(has("Add a factory")); await press(p, "Add a factory"); await fill(p, "Its folder", store); await fill(p, "Its name", "orders"); await sound(p, "adding"); await press(p, "Put it on the list"); await p.until("document.querySelectorAll('.nav-rail__factory').length === 2 && document.querySelectorAll('main .thirds .card').length === 2");
    await p.run("document.querySelector('[data-key=\"more:orders\"]').open = true; document.querySelector('[data-key=\"off:orders\"]').click();"); await p.until(has("Its files stay where they are")); await sound(p, "taking off"); await press(p, "Yes, take it off"); await p.until("document.querySelectorAll('.nav-rail__factory').length === 1 && document.querySelectorAll('main .thirds .card').length === 1"); await press(p, "Add a factory"); await p.until(has("Taken off before"));
  });
}));
test("nobody is told that nothing waits while a factory is not heard", { skip }, () => workshop((w) => open(w, "/needs", async (p, go) => {
  await p.until(has("Nothing waits in the factories that answer")); assert.ok(await p.run(`return ${has("is not running: what waits there is not on this list")};`)); await sound(p, "needs, silent");
  await go("/coming-back", has("What needs you now")); assert.ok(await p.run(`return ${has("is not running: what waits there is not on this list")} && !${has("Nothing waits for you")};`)); await sound(p, "coming back, silent");
})));
