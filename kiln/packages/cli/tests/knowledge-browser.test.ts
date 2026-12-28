// r56 T043 (FR-040, FR-043, SC-008 to SC-010, SC-012, SC-014): the Knowledge screen in the Chrome of this machine: contrast, names, focus, the keyboard alone, and what a harmful page can do. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { captureItem, WorkshopStore, writeRawContent } from "#server/feed-store.ts";
import { commitIndexCompleted } from "#knowledge/store.ts";
import { shot } from "./support/shot.ts";
import { filesOf, git, said } from "./support/acts.ts";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { ANSWER, PAGES, SECRET, withWeb, type Web } from "./support/knowledge-web.ts";

const none = CHROME ? false : "there is no Chrome on this machine";
type Open = (at: string, ready?: string) => Promise<void>;
const screen = (run: (p: Page, x: Web, open: Open) => Promise<void>, o: Parameters<typeof withWeb>[1] = {}): Promise<void> => withWeb((x) => onPage(x.origin, SECRET, "f/shop/knowledge", async (p) => {
  await p.until("document.querySelector('h1')");
  await run(p, x, async (at, ready = "true") => { await p.run(`document.getElementById("view").replaceChildren(); if (location.hash === ${JSON.stringify(`#${at}`)}) location.reload(); else location.hash = ${JSON.stringify(`#${at}`)};`).catch(() => {}); await p.until(`document.querySelector('h1') && (${ready})`); });
}), o);
const has = (s: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(s)})`;
const text = (p: Page): Promise<string> => p.run("return document.querySelector('main').textContent;");
/** Goes on with the Tab key until the control with this name has the focus, and notes a focus that cannot be seen. */
const walker = (p: Page, unseen: string[]) => async (name: string): Promise<void> => {
  for (let i = 0; i < 120; i++) {
    await p.key("Tab");
    const f = await p.run<{ name: string; shown: boolean }>(`const e = document.activeElement, s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join(" ") || e.textContent).trim(), shown: e === document.body || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };`);
    if (!f.shown) unseen.push(f.name.slice(0, 40));
    if (f.name.startsWith(name)) return;
  }
  throw new Error(`"${name}" cannot be reached with the Tab key\n${(await text(p)).slice(0, 900)}`);
};
const lints = { script: (i: { role: string }, n: number) => (i.role === "keeper" ? import("./support/acts.ts").then((a) => a.keeper(i as never, n)) : said({ findings: [{ page: "pages/limits.md", text: "contradicts leases" }] })) };

test("every place of the screen can be read and used: light and dark, wide and narrow", { skip: none }, () => screen(async (p, x, open) => {
  const q = (await x.act("ask", { text: "How long is a lease?" })).body.done.id; await x.ended(q);
  const plan = (await x.act("ingest", { in: "factory", name: "billing", text: "# Billing\n\nThree times.\n" })).body.done.plan, w = await x.done((await x.act("ingest", { in: "factory", name: "billing", text: "# Billing\n\nThree times.\n", confirmed: plan.digest })).body.done.work.id); await x.done((await x.act("lint", { in: "factory" })).body.done.id);
  const id = encodeURIComponent(w.id), places: [string, string][] = [["/", has("Limits")], ["/flagged/restricted", has("Lease price")], ["factory/leases", has("Attempt") + " || " + has("30 seconds")], ["factory/price", has("Restricted.")], ["factory/concept/notes", has("Open it there")], ["factory/gone", has("deleted or renamed")], ["/search", has("Titles and text")], ["/questions", has("Only you see these")], [`/question/${q}`, has("KILN removed this citation")], [`/question/${q}/file`, has("Filed by")], ["/add", has("What happens")], ["/added", has("Take it back")], [`/added/back/${id}`, has("It came with this document")], [`/added/source/${id}`, has("Three times")], ["/write", has("No model is asked")], ["/edit/factory/limits", has("How it reads")], ["/validate/factory/limits", has("What did you check it against")], ["/upkeep", has("Mark as settled")], ["/nowhere", has("no such page")]];
  const found: string[] = [];
  for (const [at, ready] of places) { await open(at, ready); for (const [width, dark] of [[1280, false], [1280, true], [400, false], [400, true]] as const) { await p.look(width, dark); for (const f of await p.run<string[]>(AUDIT)) found.push(`${at} ${width} ${dark ? "dark" : "light"}: ${f}`); } }
  assert.deepEqual(found, []); assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), [], "nothing went wrong in the page");
}, lints));

test("with the keyboard alone: search, read, ask, file, settle, add a document and correct a page; what has the focus can always be seen", { skip: none }, () => screen(async (p, x, open) => {
  const unseen: string[] = [], to = walker(p, unseen), press = async (name: string): Promise<void> => { await to(name); await p.key("Enter"); }; await p.look(1280, false);
  const before = filesOf(x.wiki), shop = filesOf(x.shop);
  await to("Search or ask"); await p.type("three at once"); await p.key("Enter"); await p.until(has("1 page with")); assert.doesNotMatch(await p.run<string>("return location.href;"), /three/); await press("Limits"); await p.until("location.hash === '#factory/limits'"); assert.match(await text(p), /Three at once/);
  await open("/questions"); await to("Your question"); await p.type("How long is a lease?"); await press("Ask"); await p.until(has("It lasts thirty seconds.")); await x.done((await x.act("lint", { in: "factory" })).body.done.id); assert.deepEqual(filesOf(x.wiki), before); assert.deepEqual(filesOf(x.shop), shop);
  await open("/upkeep", has("Mark as settled")); await press("Mark as settled"); await p.until("[...document.querySelectorAll('main button')].filter((b) => b.textContent === 'Mark as settled').length === 1"); await press("Mark as settled"); await p.until(has("No finding is open")); assert.deepEqual(filesOf(x.wiki), before, "until here nothing was written");
  await open("/questions", has("Answered")); await press("How long is a lease?"); await p.until(has("File this answer")); await press("File this answer"); await p.until(has("Filed by")); await press("File"); await p.until("location.hash === '#factory/how-long-is-a-lease'"); assert.ok(existsSync(join(x.wiki, "pages/how-long-is-a-lease.md")));
  await open("/add"); await to("What do you want"); await p.type("# Billing\n\nRetries three times.\n"); await press("Add"); await p.until(has("Take it back")); assert.equal(readFileSync(join(x.wiki, "raw/billing.md"), "utf8"), "# Billing\n\nRetries three times.\n"); await press("About billing"); await p.until(has("What it says"));
  await press("Edit"); await p.until(has("How it reads")); await to("Text, as Markdown"); await p.run("const a = document.activeElement; a.setSelectionRange(a.value.length, a.value.length);"); await p.type("Corrected by hand.\n"); await p.until("document.querySelector('.prose') && document.querySelector('.prose').textContent.includes('Corrected by hand')"); await press("Save"); await p.until("location.hash === '#factory/about-billing' && " + has("Corrected by hand")); assert.match(git(x.wiki, "log", "-1", "--format=%an"), /ana/);
  assert.deepEqual(unseen, []); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
}, lints));

test("taking back, a new page, what was not saved, and somebody else's change", { skip: none }, () => screen(async (p, x, open) => {
  const press = (name: string) => p.run(`const b = [...document.querySelectorAll("main button, main a")].find((e) => e.textContent.trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no " + ${JSON.stringify(name)}); b.click();`), write = (label: string, value: string) => p.run(`const e = [...document.querySelectorAll("input, textarea")].find((k) => [...(k.labels ?? [])].some((l) => l.textContent.startsWith(${JSON.stringify(label)}))); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event("input", { bubbles: true }));`);
  const before = filesOf(x.wiki); await open("/add"); await write("What do you want", "Three times.\n"); await write("Name", "billing"); await press("Add"); await p.until(has("Take it back")); await press("Take it back"); await p.until(has("Goes away too")); await press("Take it back"); await p.until(has("Taken back")); const after = filesOf(x.wiki); for (const f of Object.keys(before).filter((k) => k !== "log.md")) assert.equal(after[f], before[f], f); assert.ok(!Object.hasOwn(after, "raw/billing.md"));
  await open("/write"); await write("Title", "Restoring one table"); await write("Text, as", "Ask first. <b>x</b> [[limits]]"); await open("/"); await open("/write"); assert.equal(await p.run("return document.querySelector('textarea').value;"), "Ask first. <b>x</b> [[limits]]", "it stayed in the tab"); await press("Save"); await p.until("location.hash === '#factory/restoring-one-table'"); assert.match(await text(p), /Ask first\. <b>x<\/b> Limits/);
  await open("/edit/factory/limits", has("How it reads")); await write("Text, as", "# Limits\n\nMine.\n"); writeFileSync(join(x.wiki, "pages/limits.md"), "# Limits\n\nTheirs.\n"); git(x.wiki, "commit", "-qam", "by hand"); await press("Save"); await p.until(has("Nothing was overwritten")); assert.equal(readFileSync(join(x.wiki, "pages/limits.md"), "utf8"), "# Limits\n\nTheirs.\n");
  await press("Start from the page now, with your text beside it"); assert.equal(await p.run("return document.querySelector('textarea').value;"), "# Limits\n\nTheirs.\n"); assert.match(await p.run<string>("return document.querySelectorAll('textarea')[1].value;"), /Mine/); await write("Text, as", "# Limits\n\nTheirs and mine.\n"); await press("Save"); await p.until("location.hash === '#factory/limits' && " + has("Theirs and mine."));
  writeFileSync(join(x.wiki, "pages/limits.md"), "# Limits\n\nChanged on disk.\n"); await open("factory/limits", has("Changed on disk")); // FR-002
  assert.deepEqual(p.errors.filter((e) => !/409|favicon/.test(e)), []);
}));

test("a Feed item is sent whole, a secret is refused with its line, and a restricted document is kept as a page where the model is elsewhere", { skip: none }, () => screen(async (p, x, open) => {
  const press = (name: string) => p.run(`const b = [...document.querySelectorAll("main button")].find((e) => e.textContent.trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no " + ${JSON.stringify(name)}); b.click();`), set = (code: string) => p.run(`const [area, name, focus, closed] = [document.querySelector("textarea"), ...document.querySelectorAll("input[type=text], input[type=checkbox]")]; ${code}`);
  const store = new WorkshopStore(x.w.host), words = "The vacuum takes 50 minutes. ".repeat(40).trim(), item = captureItem(x.w.host, store, { kind: "text", contentHash: "h", source: "web-text", secretFlagged: false }, Date.now()); writeRawContent(x.w.host, item.id, Buffer.from(words)); store.close();
  await open(`/feed/${item.id}`, has("The whole note goes")); assert.equal(await p.run("return document.querySelector('textarea').value;"), words); assert.match(await text(p), /The text goes to gemma-test, at local/); await set(`name.value = "vacuum";`); await press("Send"); await p.until(has("Take it back")); assert.equal(readFileSync(join(x.wiki, "raw/vacuum.md"), "utf8"), words);
  await open("/add"); const sent = x.sent.length; await set(`area.value = "one\\npassword: ${"hunter2Zx".repeat(3)}"; name.value = "keys";`); await press("Add"); await p.until(has("Line 2 looks like a password")); assert.ok(!existsSync(join(x.wiki, "raw/keys.md")));
  await set(`area.value = "The supplier allows one an hour."; name.value = "supplier"; closed.checked = true;`); await press("Add"); await p.until(has("KILN will not send this")); await press("Keep it as a page"); await p.until("location.hash === '#factory/supplier' && " + has("Restricted.")); assert.equal(x.sent.length, sent); assert.deepEqual(p.errors.filter((e) => !/422|favicon/.test(e)), []);
}, { remote: true }));

// found by hand on 2026-12-24: the answer was there after five seconds, and the list still said "Being answered" after 200
test("the list of questions says by itself when an answer has come, and leaves what is being typed alone", { skip: none }, () => {
  let go = (): void => {}; const held = new Promise<void>((r) => { go = r; });
  return screen(async (p, x, open) => {
    const id = (await x.act("ask", { text: "How long is a lease?" })).body.done.id; await open("/questions", has("Being answered")); await p.run("document.querySelector('textarea').focus();"); await p.type("half a sent");
    go(); await x.ended(id); await p.until(has("Answered")); assert.deepEqual(await p.run("return [document.activeElement.tagName, document.activeElement.value];"), ["TEXTAREA", "half a sent"]);
  }, { answer: async () => { await held; return ANSWER; } });
});

test("r66: who waits for another writer is told for whom, and pages that were added to the list are named", { skip: none }, () => screen(async (p, x, open) => {
  const home = fileURLToPath(new URL("../..", import.meta.url)), end = join(x.w.root, "end"), { NODE_OPTIONS: _, ...env } = process.env;
  const other = spawn(process.execPath, ["--input-type=module", "-e", `import { existsSync } from "node:fs"; import { nameTurns } from "#durable/turns.ts"; import { inTurn } from "#knowledge/vault.ts"; nameTurns("The factory shop-web"); await inTurn(process.argv[1], async () => { console.log("has it"); while (!existsSync(process.argv[2])) await new Promise((r) => setTimeout(r, 25)); });`, x.wiki, end], { cwd: home, env, stdio: ["ignore", "pipe", "inherit"] });
  try {
    await once(other.stdout, "data"); const doc = { in: "factory", name: "waits", text: "A lease is short.\n" }, { digest } = (await x.act("ingest", doc)).body.done.plan; const kept = x.act("ingest", { ...doc, confirmed: digest }); await new Promise((r) => setTimeout(r, 2200)); const t = (await x.get("/knowledge/work")).body.turns; assert.deepEqual(t.map((y: { in: string; who: string }) => [y.in, y.who]), [["factory", "The factory shop-web"]]);
    await open("/added", has("Your turn comes next")); assert.match(await text(p), /The factory shop-web writes into this base now\./); assert.deepEqual(await p.run<string[]>(AUDIT), []); await shot(p, "f7-turn"); writeFileSync(end, ""); assert.equal((await kept).status, 200); await p.until(`!(${has("Your turn comes next")})`);
  } finally { writeFileSync(end, ""); other.kill(); }
  // as an owner says it at its start
  const list = readFileSync(join(x.wiki, "index.md"), "utf8"); writeFileSync(join(x.wiki, "index.md"), `${list}- [[leases]]: Leases <b>\n`); git(x.wiki, "commit", "-qam", "list"); const noted = await commitIndexCompleted(x.o.f.commands, "factory", 1, git(x.wiki, "rev-parse", "HEAD").trim()); assert.equal(noted.status, "applied");
  await open("/"); await p.run("location.reload();").catch(() => {}); await p.until(has("The list of pages is complete again")); assert.match(await text(p), /1 page stood in the factory’s base but not in its list\. KILN added it/); await p.run(`document.querySelector('[data-key^="completed:"]').open = true;`); assert.ok(await p.run(`return Boolean(document.querySelector('[data-key^="completed:"] a[href$="factory/leases"]'));`)); assert.deepEqual(await p.run<string[]>(AUDIT), []); await shot(p, "f7-list");
}));

const HARM = `<img src=x onerror="document.title='run'"> <script>document.title='run'</script> ![x](https://evil.example/a.png) [link](javascript:document.title='run') <iframe src="https://evil.example"></iframe>`;
test("a harmful page, question or answer does nothing: no request leaves for another place, nothing is run, no markup comes about", { skip: none }, () => screen(async (p, x, open) => {
  const id = (await x.act("ask", { text: `How long? ${HARM}` })).body.done.id; await x.ended(id);
  for (const at of ["/", "factory/harm", "/questions", `/question/${id}`, `/question/${id}/file`, "/edit/factory/harm"]) { await open(at); await new Promise((r) => setTimeout(r, 250)); assert.equal(await p.run("return document.querySelectorAll('main img, main iframe, main script, main [onerror], main a[href^=javascript], main a[href^=http]').length;"), 0, at); assert.notEqual(await p.run("return document.title;"), "run", at); }
  await open("factory/harm"); assert.match(await text(p), /<img src=x onerror/); assert.deepEqual(p.requests.filter((u) => !u.startsWith(`${p.place}/`)), []); assert.deepEqual(p.dialogs, []);
}, { pages: { ...PAGES, "pages/harm.md": `# Harm ${HARM}\n\n${HARM}\n\n- ${HARM}\n\n| ${HARM} |\n|---|\n| ${HARM} |\n` }, answer: () => JSON.stringify({ operation: "query", answer: HARM, citedPages: ["factory:harm", "factory:leases"] }) }));

const linking = { script: (i: { role: string }, n: number) => (i.role === "keeper" ? import("./support/acts.ts").then((a) => a.keeper(i as never, n)) : said({ findings: [{ page: "pages/limits.md", kind: "unlinked", words: "at once", to: "pages/price.md", text: "not allowed" }, { page: "pages/table.md", kind: "unlinked", words: "a lease", to: "pages/leases.md", text: "The page speaks of a lease, which another page describes" }, { page: "pages/leases.md", text: "contradicts limits" }] })) };
test("links (g13): what would change is shown, one press sets it, Undo takes it back, a dead one is led to a page, and all of it can be read", { skip: none }, () => screen(async (p, x, open) => {
  const T = "# Table\n\nIt holds a lease for a while.\n", press = (name: string) => p.run(`const b = [...document.querySelectorAll("main button")].find((e) => (e.getAttribute("aria-label") || e.textContent).trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no " + ${JSON.stringify(name)}); if (b.disabled) throw new Error("held"); b.click();`), file = (n: string): string => readFileSync(join(x.wiki, `pages/${n}.md`), "utf8");
  const noted = (s: string) => p.until(`[...document.querySelectorAll("main .standing")].some((e) => e.textContent.includes(${JSON.stringify(s)}))`); // on the page, not only said
  writeFileSync(join(x.wiki, "pages/table.md"), T); git(x.wiki, "add", "-A"); git(x.wiki, "commit", "-qm", "laid"); await x.done((await x.act("lint", { in: "factory" })).body.done.id);
  await open("/upkeep", has("3 links to look at")); const t = await text(p); assert.match(t, /1 other open finding/); assert.match(t, /The link “nowhere” leads nowhere, and KILN found no page/); assert.match(t, /The index does not name this page\./); assert.match(t, /Now It holds a lease for a while\.Then It holds a lease for a while\./); assert.doesNotMatch(t, /Lease price|at once/); // an open page is not told of a restricted one
  const found: string[] = []; for (const [width, dark] of [[1280, false], [1280, true], [400, false], [400, true]] as const) { await p.look(width, dark); for (const f of await p.run<string[]>(AUDIT)) found.push(`${width} ${dark}: ${f}`); } await p.look(1280, false);
  await press("Add the link: Table"); await noted("“Table” now leads to “Leases”."); assert.equal(file("table"), T.replace("a lease", "[[leases|a lease]]")); assert.match(git(x.wiki, "log", "-1", "--format=%an"), /ana/); for (const f of await p.run<string[]>(AUDIT)) found.push(`done: ${f}`);
  await press("Undo"); await p.until("!document.querySelector('[data-key=undo-link]') && " + has("3 links to look at")); assert.equal(file("table"), T);
  await assert.rejects(() => press("Update the link: Leases"), /held/); await p.run(`const s = [...document.querySelectorAll("main select")].find((e) => e.id.startsWith("link-")); s.value = "limits"; s.dispatchEvent(new Event("change", { bubbles: true }));`); await press("Update the link: Leases"); await noted("“Leases” now leads to “Limits”."); assert.match(file("leases"), /See \[\[limits\]\] and \[\[limits\]\]\./);
  await press("Update the 2 that are ready"); await noted("2 done."); assert.match(readFileSync(join(x.wiki, "index.md"), "utf8"), /\[\[table\]\]: Table/); assert.match(file("table"), /\[\[leases\|a lease\]\]/);
  assert.deepEqual(found, []); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
}, linking));
