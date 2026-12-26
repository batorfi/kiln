// r61 T060 (US6, FR-051, SC-007, SC-009): the page *Foundations* in a real browser: a draft is asked for, changed and approved, a choice is listed and decided, the skeleton goes on the roadmap, and the first roadmap is asked for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { startWebServer } from "#server/http.ts";
import { AUDIT, CHROME, pictured } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";
import { foundationRoom, played, PRINCIPLES } from "./support/foundation-room.ts";

const BAD = `<img src=x onerror="document.title='owned'">`;
const shown = (s: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`;
const the = (label: string): string => `[...document.querySelectorAll("main button, main a, main summary")].find((b) => ((b.getAttribute("aria-label") || b.textContent).trim() === ${JSON.stringify(label)}) && b.getClientRects().length > 0 && !b.disabled)`;

test("from nothing to the first Roadmap gate on one page, and nothing on it asks for a path, a key or an id", { skip: !CHROME }, () => foundationRoom(async (x) => {
  const server = await startWebServer({ secret: "test-secret", routes: [...x.s.routes(), quietEvents] }), found: string[] = [];
  try {
    await onPage(`http://127.0.0.1:${server.port}`, "test-secret", "f/shop/foundations", async (p) => {
      const press = async (label: string, then: string): Promise<void> => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); };
      const look = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${what} ${w} ${dark}: ${f}`)); await pictured(p, `${what}-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false); assert.doesNotMatch(await p.run<string>("return document.querySelector('main').innerText;"), /human@|\.specify|undefined|\[object|kiln \w+ --/, what); };
      const field = (key: string): string => `document.querySelector('[data-key=${JSON.stringify(key)}]')`, into = async (key: string, text: string, clear = false): Promise<void> => { await p.until(field(key)); await p.run(`${field(key)}.focus();${clear ? `${field(key)}.value = "";` : ""}`); await p.type(text); };
      await p.until(shown("The first roadmap waits for the constitution.")); await look("found-begin");
      x.answer = (a) => (/framing:constitution/.test(a) ? PRINCIPLES.replace("A loan is never lost.", `A loan is never lost. ${BAD}`) : played(a)); await press("Ask for a draft", the("Draft it")); assert.equal(x.asked.length, 0); await look("found-asked"); await press("Draft it", the("Approve this text")); assert.ok(await p.run(`return ${shown(BAD)} && document.title !== "owned";`), "what a model wrote stands there as text"); await look("found-draft");
      await press("Edit: Constitution", field("text")); await into("text", "### Principle 1\nA loan is never lost, also at night.\n", true); await press("Save the draft", shown("It cannot be approved yet")); assert.ok(await p.run(`return !${the("Approve this text")};`)); await press("Edit: Constitution", field("text")); await into("text", PRINCIPLES, true); await press("Save the draft", the("Approve this text")); await press("Approve this text", shown("Constitution, version 1.0.0"));
      await press("Technology decisions", the("Ask which choices are open")); await press("Ask which choices are open", the("Ask it")); await press("Ask it", the("These are the choices")); await look("found-list"); await press("These are the choices", the("Decide: Where loans are kept"));
      await p.run(`${field("pick:store:SQLite")}?.click() ?? [...document.querySelectorAll("input[type=radio]")].find((r) => r.value === "SQLite").click();`); const follows = await p.run<string>("return document.querySelector('[data-key^=\"follows:\"]').dataset.key;"); await into(follows, "One file."); await look("found-decide"); await press("Decide: Where loans are kept", shown("Decided by you"));
      await press("Walking skeleton", the("Put it on the roadmap")); await press("Put it on the roadmap", the("Put it there")); await press("Put it there", the("Check it in a fresh copy")); await look("found-skeleton");
    });
  } finally { await server.stop(); }
  assert.deepEqual(found, []);
}));

test("the first roadmap is asked for beside the foundations, and the Roadmap gate is where the page then leads", { skip: !CHROME }, () => foundationRoom(async (x) => {
  await x.act("save", { kind: "constitution", text: PRINCIPLES }); await x.act("approve", { kind: "constitution", seen: (await x.doc("constitution")).draft.seen }); const server = await startWebServer({ secret: "test-secret", routes: [...x.s.routes(), quietEvents] });
  try {
    await onPage(`http://127.0.0.1:${server.port}`, "test-secret", "f/shop/foundations", async (p) => {
      const press = async (label: string, then: string): Promise<void> => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); }; await p.until(the("Ask the planner")); await press("Ask the planner", shown("say what should be reached first")); await p.run(`document.querySelector('[data-key="goal"]').focus();`); await p.type("Lend books and get them back"); await pictured(p, "found-roadmap", 1280);
      await press("Ask the planner", the("Ask it")); await press("Ask it", shown("The first Roadmap gate is open")); assert.ok(await p.run(`return ${the("What waits for you")}.getAttribute("href") === "/needs";`)); await pictured(p, "found-gate", 1280); assert.deepEqual(await p.run<string[]>(AUDIT), []);
    });
  } finally { await server.stop(); }
}, { brief: "false" }));
