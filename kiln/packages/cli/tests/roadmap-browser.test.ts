// r61 T036 (US3, SC-004, SC-007, SC-009): every act of `kiln roadmap` and `kiln director`, once in the terminal and once in a real browser, and both records say the same. On the page nobody types an id, a model or a folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { startWebServer } from "#server/http.ts";
import { PLAIN } from "../../durable/tests/walk/support.ts";
import { AUDIT, CHROME, pictured, type Page } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";
import { json, kiln, MAIN } from "./support/kiln.ts";
import { drafts, ME, room, type Room } from "./support/roadmap-room.ts";

const BAD = `<img src=x onerror="document.title='owned'">`, QUESTION = "Which comes first?", SECRET = "test-secret";
/** What the planner answers, in the order in which both ways ask it. */
const said = (a: string, b: string): string[] => [JSON.stringify({ question: QUESTION }), JSON.stringify({ rows: [{ op: "add", title: `Refunds ${BAD}`, reason: "Customers ask for them.", serves: [] }, { op: "edit", row: b, title: "Reminders by mail", reason: "It is one way.", serves: [] }] }), JSON.stringify({ rows: [{ op: "add", title: "Invoices", reason: "They bring money sooner.", serves: [] }, { op: "edit", row: a, title: "Cards later", reason: "It can wait.", serves: [] }] }), "It would be about a week later."];
const PAGE = '---\norigins: ["research step"]\nmaturity: exploratory\n---\n# Export limits\n\nTen calls a minute.\n';
/** What is left in the record: who did what, without times and with the names of this room for its ids. */
const shape = async (x: Room, ids: Record<string, string>): Promise<string[]> => (await showRecord(x.store)).filter((e) => /^(?:roadmap|director)\./.test(e.type)).map((e) => {
  let t = JSON.stringify([e.type, e.subject, e.actor, e.data]); for (const [id, as] of Object.entries(ids)) t = t.replaceAll(id, as);
  return t.replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{12,}/g, "h").replace(/"(?:unit|task|seq|sessionId|session|versionId|at)":(?:\d+|"[^"]*")/g, '"n":0').replace(/rp-[\w-]+|rc-[\w-]+|rv-[\w-]+/g, "p").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "t");
}).sort();
async function inTerminal(x: Room): Promise<string[]> {
  const run = async (...a: string[]): Promise<any> => { const r = await kiln([...a, "--store", x.store]); assert.equal(r.code, 0, `${a.join(" ")}: ${r.stdout}${r.stderr}`); const out = json(r); assert.notEqual(out.status, "refused", r.stdout); return out; }, by = ["--by", ME], ask = ["--session", "roadmap", "--model", "gemma4:4b", "--workspace", "/the/repo"];
  await new Promise<void>((done, no) => { const p = spawn(process.execPath, [MAIN, "roadmap", "brief", "edit", "--config-dir", x.configDir], { env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); p.once("exit", (c) => (c === 0 ? done() : no(new Error(`brief edit: ${c}`)))); p.stdin.end("goals:\n  - customers can pay\n"); });
  assert.match((await kiln(["roadmap", "brief", "show", "--config-dir", x.configDir])).stdout, /customers can pay/);
  await run("roadmap", "row", "add", "card-row", "--short", "Card payments", ...by); await run("roadmap", "row", "add", "mail-row", "--short", "Reminders", "--deps", "card-row", ...by); await run("roadmap", "row", "pin", "mail-row", ...by); await run("roadmap", "row", "unpin", "mail-row", ...by); const [d1, d2] = await drafts(x, "card-row", 2); let n = 0; x.answer = () => said("card-row", "mail-row")[n++]!;
  const plan = (key: string): Promise<any> => run("roadmap", "shape", "--key", key, "--tier", "standard", ...ask); await plan("k-1"); await plan("k-2");
  const open = async (): Promise<any[]> => run("roadmap", "proposals"); let p = await open(); assert.equal(p.length, 2); const id = (q: any): string => q.proposalId ?? q.id; await run("roadmap", "proposal", "accept", id(p.find((q) => q.op === "add")), ...by); await run("roadmap", "proposal", "decline", id(p.find((q) => q.op === "edit")), ...by);
  await run("roadmap", "alternative", "Invoices first", "--tier", "standard", ...ask, ...by); p = await open(); assert.equal(p.length, 2); for (const q of p) await run("roadmap", "proposal", "decline", id(q), ...by); await run("roadmap", "ask", "What if cards came last?", ...ask, ...by);
  await run("roadmap", "correction", "flag", "card-row", "--page", "factory/limits", "--because", "Only ten calls a minute.", "--vault-path", x.wiki, ...by); const e = JSON.parse((await kiln(["roadmap", "evidence", "--store", x.store, "--vault-path", x.wiki, "--json"])).stdout); assert.equal(e.corrections.length, 1); await run("roadmap", "correction", "settle", e.corrections[0].id, "--because", "It was raised.", ...by);
  await run("roadmap", "proposal", "accept", `${d1}:0`, "--draft", d1!, "--key", "d-1", ...by); assert.match((await run("director", "ask-draft", d2!)).status, /passed/); await run("director", "reject", `${d2}:0`, "--draft", d2!, "--key", "d-2", ...by);
  const v = await run("roadmap", "version", "list"); assert.ok(v.length >= 5); await run("roadmap", "version", "diff", v[0].versionId, v.at(-1).versionId); assert.equal((await run("roadmap", "rows")).length, 3); await run("director", "ask", "state");
  const refunds = (await run("roadmap", "rows")).find((r: any) => r.short.startsWith("Refunds")).id; return shape(x, { [refunds]: "R3", "card-row": "R1", "mail-row": "R2", [d1!]: "D1", [d2!]: "D2" });
}
const shown = (s: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`; // a label is shown in capitals
const the = (label: string, within = "main"): string => `[...document.querySelectorAll(${JSON.stringify(`${within} button, ${within} a, ${within} summary`)})].find((b) => ((b.getAttribute("aria-label") || b.textContent).trim() === ${JSON.stringify(label)}) && b.getClientRects().length > 0 && !b.disabled)`;
async function inBrowser(x: Room, p: Page): Promise<string[]> {
  const press = async (label: string, then: string, within?: string): Promise<void> => { await p.until(the(label, within)); await p.run(`${the(label, within)}.click();`); await p.until(then); }, found: string[] = [], at = (hash: string): Promise<void> => p.run(`location.hash = ${JSON.stringify(hash)};`);
  const look = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${what} ${w} ${dark}: ${f}`)); } await p.look(1280, false); const t = await p.run<string>("return document.querySelector('main').innerText;"); assert.doesNotMatch(t, /human@|undefined|\[object|\/the\/repo|[0-9a-f]{8}-[0-9a-f]{4}|kiln (?:roadmap|director|note)/, what); assert.equal(await p.run("return document.querySelectorAll('main img, main script').length;"), 0); };
  const into = async (label: string, text: string): Promise<void> => { const f = `[...document.querySelectorAll("main label")].find((l) => l.firstElementChild && l.firstElementChild.textContent === ${JSON.stringify(label)} && l.getClientRects().length).querySelector("input, textarea")`; await p.until(f); await p.run(`const f = ${f}; f.focus(); f.select && f.select();`); await p.type(text); }, tick = (name: string): Promise<void> => p.run(`[...document.querySelectorAll("main label.check")].find((l) => l.textContent.trim() === ${JSON.stringify(name)}).click();`);
  const ready = shown("Ask the director"), page = async (): Promise<any> => x.page();
  await p.until(shown("Nothing is planned yet")); await look("empty");
  await press("Change what you gave the planner", "document.querySelector('main form')"); await into("Goals", "customers can pay"); await look("inputs"); await press("Save", `${ready} && ${shown("Goal: customers can pay")}`);
  await press("Add a feature", "document.querySelector('main form')"); await press("Add it", "document.querySelector('.wrong')"); assert.equal(await p.run("return document.activeElement.getAttribute('aria-invalid');"), "true", "the focus is where something is missing"); await into("What it is", "Card payments"); await press("Add it", `${ready} && ${shown("1. Card payments")}`);
  await press("Add a feature", "document.querySelector('main form')"); await into("What it is", "Reminders"); await tick("1. Card payments"); await look("add"); await press("Add it", `${ready} && ${shown("2. Reminders")}`); assert.ok(await p.run(`return ${shown("needs 1, Card payments")};`));
  for (const _ of [1, 2]) { await press("Change Reminders", "document.querySelector('main form')"); await tick("Pin it"); await press("Save", `${ready} && ${shown("2. Reminders")}`); }
  const [a, b] = (await page()).planned.map((f: any) => f.id) as [string, string], [d1, d2] = await drafts(x, a, 2) as [string, string]; let n = 0; x.answer = () => said(a, b)[n++]!;
  // the planner: it is said first who answers, where and at what price
  await press("Ask the planner for changes…", shown("gemma4:4b")); assert.equal(x.asked.length, 0); await look("said first"); await press("Ask the planner", shown(QUESTION)); await into("In my words", "Cards, then reminders"); await look("a question"); await press("Answer", `!${shown("The planner asks\n")} && ${shown("Cards, then reminders")}`);
  await press("Ask the planner for changes…", the("Ask the planner")); await press("Ask the planner", shown("Changes that wait for you")); await p.until(shown("2 changes")); await p.run("document.querySelectorAll('main .item details').forEach((d) => { d.open = true; });"); await look("proposals"); assert.ok(await p.run(`return ${shown(BAD)};`), "it stands there as it was written");
  await press(`Accept: Refunds ${BAD}`, shown(`3. Refunds ${BAD}`)); await press("Decline: Reminders by mail", `!${shown("Reword Reminders")}`);
  // an alternative beside the newest version, and dropped
  await press("Compare versions", shown("Another way, on request")); await look("compare"); await into("What if…", "Invoices first"); await press("Ask for an alternative…", the("Ask for it")); await press("Ask for it", shown("Alternative A, not in force")); await p.run(`${the("Compare with version 5")}.click();`); await p.until(shown("Alternative A beside version")); await p.until(shown("Added: Invoices")); assert.ok(await p.run(`return ${shown("Reworded")};`)); await look("beside");
  await press("Drop", the("Drop it")); await press("Drop it", `${ready} && !${shown("Alternative A")}`);
  await press("What if, or something else", the("Ask a model…")); await into("In your words", "What if cards came last?"); await press("Ask a model…", the("Ask it")); await press("Ask it", shown("1 answer of a model")); await press("1 answer of a model", shown("It would be about a week later."));
  // the director, from the record
  await p.run(`const s = [...document.querySelectorAll("main select")].find((x) => [...x.options].some((o) => o.textContent === "Why does Reminders wait?")); s.value = [...s.options].find((o) => o.textContent === "Why does Reminders wait?").value;`); await press("Ask", shown("Reminders waits because Card payments is not merged.")); assert.ok(await p.run(`return ${shown("Answered from the record, without a model.")};`)); await look("the director"); assert.match(await p.run("return document.querySelector('.answer a').href;"), /record#\/entry\/\d+$/);
  // a finding, from the page of the feature
  await press("See why: Card payments", shown("How well it is founded")); await press("A finding speaks against it…", "document.querySelector('main form select')"); await p.run("const s = document.querySelector('main form select'); s.value = [...s.options].find((o) => o.textContent === 'Export limits').value;"); await into("What it speaks against", "Only ten calls a minute."); await look("why"); await press("Mark it", the("It does not hold any more")); await at("#/"); await p.until(shown("A finding speaks against it")); await p.until(shown("Reminders waits because")); /* the answer stays when the page is read again */ await press("See why: Card payments", the("It does not hold any more")); await into("Why it does not hold any more", "It was raised."); await press("It does not hold any more", `!${the("It does not hold any more")} && ${shown("How well it is founded")}`); await at("#/"); await p.until(ready);
  // the drafts: the first is accepted, the second declined
  const order = (await page()).drafts.map((d: any) => d.draftId), nth = (label: string): string => `[...document.querySelectorAll("main button")].filter((b) => b.getAttribute("aria-label") === ${JSON.stringify(label)})`; assert.equal(order.length, 2);
  await p.run(`${nth("Accept the draft for Card payments")}[${order.indexOf(d1)}].click();`); await p.until(`${nth("Accept the draft for Card payments")}.length === 0`); assert.ok(await p.run(`return ${shown("Out of date")};`), "the feature was changed by the first one"); await p.run(`${nth("Decline the draft for Card payments")}[0].click();`); await p.until(`${nth("Decline the draft for Card payments")}.length === 0`);
  // two versions, chosen
  await press("Compare versions", "document.querySelectorAll('main .seek select').length === 2"); await p.run("const s = document.querySelector('main .seek select'); s.value = '1'; s.dispatchEvent(new Event('change'));"); await p.until(shown("beside version 1")); await p.until(shown("Added: Reminders"));
  assert.deepEqual(found, []); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d|favicon/.test(e)), []); const own = p.place!; assert.ok(p.requests.every((u) => u.startsWith(`${own}/`) || u.startsWith("about:")), p.requests.join("\n")); assert.ok(p.requests.every((u) => !/invoices|cards|reminders/i.test(decodeURIComponent(u))), "no word of a person or of a plan in an address");
  const refunds = (await page()).planned.find((f: any) => f.name.startsWith("Refunds")).id; return shape(x, { [refunds]: "R3", [a]: "R1", [b]: "R2", [d1]: "D1", [d2]: "D2" });
}

test("every act of `kiln roadmap` and `kiln director` is done on the Roadmap page, and the record is the one that the terminal leaves", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  let terminal: string[] = [], browser: string[] = [];
  await Promise.all([
    room(async (x) => { writeFileSync(join(x.wiki, "pages", "limits.md"), PAGE); await x.f.serve(); terminal = await inTerminal(x); }),
    room(async (x) => { writeFileSync(join(x.wiki, "pages", "limits.md"), PAGE); const web = await startWebServer({ secret: SECRET, routes: [...x.s.routes(), quietEvents] }); try { await onPage(`http://127.0.0.1:${web.port}`, SECRET, "f/shop/roadmap", async (p) => { browser = await inBrowser(x, p); }); assert.match(readFileSync(join(x.configDir, "roadmap-brief.md"), "utf8"), /customers can pay/); } finally { await web.stop(); } }),
  ]);
  assert.ok(terminal.length > 12); assert.deepEqual(browser, terminal);
});
test("an answer that comes late does not draw over the page that is open by now", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => room(async (x) => {
  const web = await startWebServer({ secret: SECRET, routes: [...x.s.routes(), quietEvents] });
  try {
    await onPage(`http://127.0.0.1:${web.port}`, SECRET, "f/shop/roadmap", async (p) => {
      const over = shown("Ask the director"), press = async (label: string, then: string): Promise<void> => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); }; await p.until(over); await press("Add a feature", "document.querySelector('main form input')"); await p.run("document.querySelector('main form input').focus();"); await p.type("Card payments"); await press("Add it", `${over} && ${shown("1. Card payments")}`); await p.run(`const get = window.kiln.get; window.late = 0; window.kiln.get = (path, q) => (q && q.feature ? new Promise((r) => setTimeout(r, 700)).then(() => get(path, q)).finally(() => { window.late++; }) : get(path, q));`);
      const id = (await x.page()).planned[0].id; await p.run(`location.hash = ${JSON.stringify(`#/why/${encodeURIComponent(id)}`)}; setTimeout(() => { location.hash = "#/"; }, 100);`); await p.until("window.late === 1"); await new Promise((r) => setTimeout(r, 300)); assert.ok(await p.run(`return location.hash === "#/" && ${over};`));
    });
  } finally { await web.stop(); }
}));
test("a proposed feature says where it would stand and what it needs, one that waits for another cannot be accepted, and accepted it stands there", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => room(async (x) => {
  const a = await x.row("Card payments"); await x.row("Reminders"); const add = (title: string, more: object): object => ({ op: "add", title, reason: "Customers ask for it.", serves: [], ...more }), gone = await x.row("Invoices");
  x.answer = JSON.stringify({ rows: [add(`Receipts ${BAD}`, { needs: [a], after: a, whyHere: `It is about a payment. ${BAD}` }), add("Choose how", { needs: [`Receipts ${BAD}`] }), add("Paying in parts", { needs: [gone], after: a }), add("By post", { needs: ["Paying in parts"] })] });
  await x.sure("plan"); const p0 = await x.settled(); await x.act("decline", { id: p0.proposals[2].id }); const web = await startWebServer({ secret: SECRET, routes: [...x.s.routes(), quietEvents] });
  try {
    await onPage(`http://127.0.0.1:${web.port}`, SECRET, "f/shop/roadmap", async (p) => {
      await p.until(shown("Changes that wait for you")); const found: string[] = [], has = async (t: string): Promise<void> => assert.ok(await p.run(`return ${shown(t)};`), t);
      await p.run("document.querySelector('main .item details').open = true;"); for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${w} ${dark}: ${f}`)); await pictured(p, `roadmap-place-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false);
      for (const t of ["It would be number 2, after “Card payments”. It needs “Card payments” first", "The order would be:", "Reminders (2 now)", "Why here: It is about a payment.", "It would be the last one.", "Out of date", "“Paying in parts”, which was declined"]) await has(t);
      assert.ok(await p.run(`return [...document.querySelectorAll("main button")].find((b) => b.getAttribute("aria-label") === "Accept: Choose how").disabled;`)); await p.run(`${the(`Accept: Receipts ${BAD}`)}.click();`); await p.until(shown(`2. Receipts ${BAD}`)); await p.until(the("Accept: Choose how"));
      assert.equal(await p.run("return document.querySelectorAll('main img, main script').length;"), 0); assert.deepEqual(found, []); assert.deepEqual(p.dialogs, []); assert.deepEqual((await x.page()).planned.map((f: any) => f.name), ["Card payments", `Receipts ${BAD}`, "Reminders", "Invoices"]);
    });
  } finally { await web.stop(); }
}));
test("a planned feature is moved, dropped after one question that names what needs it, and put back, with the keyboard kept in its place", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => room(async (x) => {
  const a = await x.row("Card payments"), b = await x.row(`Refunds ${BAD}`); await x.row("Part refunds", { needs: [b] }); const web = await startWebServer({ secret: SECRET, routes: [...x.s.routes(), quietEvents] }), names = async (): Promise<string[]> => (await x.page()).planned.map((f: any) => f.name);
  try {
    await onPage(`http://127.0.0.1:${web.port}`, SECRET, "f/shop/roadmap", async (p) => {
      const at = (k: string): string => `document.querySelector('[data-key="${k}"]')`, press = (k: string): Promise<unknown> => p.run(`const b = ${at(k)}; b.focus(); b.click();`), text = (): Promise<string> => p.run<string>("return document.querySelector('main').innerText;"), focus = (): Promise<string | null> => p.run("return document.activeElement.getAttribute('data-key');"); await p.until(shown("Planned features"));
      assert.match(await text(), /It cannot go above “Refunds/); assert.equal(await p.run(`return ${at(`up:${a}`)}.disabled;`), true); await press(`up:${b}`); await p.until(shown(`1. Refunds ${BAD}`)); assert.deepEqual(await names(), [`Refunds ${BAD}`, "Card payments", "Part refunds"]); assert.equal(await focus(), `down:${b}`, "it cannot go further up, so the other button has the focus");
      await press(`drop:${b}`); await p.until(shown("If you drop it, that feature no longer needs it")); assert.equal(await focus(), `drop-why:${b}`); const found: string[] = []; await p.run(`const t = ${at(`drop-why:${b}`)}; t.value = "By hand for now"; t.dispatchEvent(new Event("input", { bubbles: true }));`);
      for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${w} ${dark}: ${f}`)); await pictured(p, `roadmap-drop-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false);
      await press(`keep:${b}`); await p.until(`!${at(`drop-why:${b}`)}`); assert.equal((await names()).length, 3); await press(`drop:${b}`); await p.until(at(`drop-why:${b}`)); assert.equal(await p.run(`return ${at(`drop-why:${b}`)}.value;`), "By hand for now", "what was typed is kept");
      await press(`up:${(await x.page()).planned[1].id}`); await p.until(shown("1. Card payments")); assert.equal(await p.run(`return !!${at(`drop-why:${b}`)};`), true, "a move beside it leaves the question open");
      await press(`drop-it:${b}`); await p.until(shown("Dropped (1)")); assert.deepEqual(await names(), ["Card payments", "Part refunds"]); await p.run(`${at("dropped")}.open = true;`); assert.match(await text(), /dropped by you.*By hand for now/s); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `dropped: ${f}`));
      await press(`put-back:${b}`); await p.until(shown(`2. Refunds ${BAD}`)); assert.deepEqual(await names(), ["Card payments", `Refunds ${BAD}`, "Part refunds"]); assert.equal(await focus(), `drop:${b}`); assert.equal(await p.run("return document.getElementById('trouble') === null;"), true); assert.equal(await p.run("return document.querySelectorAll('main img, main script').length;"), 0); assert.deepEqual(found, []); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/404 \(Not Found\)/.test(e)), []);
    });
  } finally { await web.stop(); }
}));
