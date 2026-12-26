// r61 T062 (US6, FR-052, SC-007, SC-009): the page *Code* in a real browser: the estimate, the start, the scan while it runs, stopping it, a correction and an answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { startWebServer } from "#server/http.ts";
import { AUDIT, CHROME, pictured } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";
import { described, scanRoom } from "./support/scan-room.ts";

const BAD = `<img src=x onerror="document.title='owned'">`;
const shown = (s: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`;
const the = (label: string): string => `[...document.querySelectorAll("main button, main a, main summary")].find((b) => ((b.getAttribute("aria-label") || b.textContent).trim() === ${JSON.stringify(label)}) && b.getClientRects().length > 0 && !b.disabled)`;

test("the code is scanned, corrected and answered on its page, and nothing on it asks for a path, a key or an id", { skip: !CHROME }, () => scanRoom(async (x) => {
  const server = await startWebServer({ secret: "test-secret", routes: [...x.s.routes(), quietEvents] }), found: string[] = [];
  try {
    await onPage(`http://127.0.0.1:${server.port}`, "test-secret", "f/shop/code", async (p) => {
      const press = async (label: string, then: string): Promise<void> => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); };
      const look = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${what} ${w} ${dark}: ${f}`)); await pictured(p, `${what}-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false); assert.doesNotMatch(await p.run<string>("return document.querySelector('main').innerText;"), /human@|undefined|\[object|kiln\.config|\/vault/); };
      const into = async (key: string, text: string): Promise<void> => { const f = `document.querySelector('[data-key=${JSON.stringify(key)}]')`; await p.until(f); await p.run(`${f}.focus();`); await p.type(text); };
      await p.until(shown("What KILN takes this repository for")); await look("code-before");
      let go!: () => void; const gate = new Promise<void>((r) => { go = r; }); let n = 0; x.answer = async (_i, m) => { if (++n === 2) await gate; return described(m).replace("Who looks", `Who ${n === 1 ? BAD : ""} looks`); };
      await press("Start the scan", the("Start it")); assert.equal(x.asked.length, 0); await look("code-asked"); await press("Start it", shown("Module 2 of 3")); await look("code-runs");
      await press("Stop after this module", shown("It stops after this module.")); go(); await p.until(shown("It was stopped")); await press("Start the scan", the("Start it")); await press("Start it", shown("3 of 3 modules")); await p.until(shown("Scan again"));
      assert.ok(await p.run(`return ${shown(BAD)} && document.title !== "owned";`), "what a model wrote stands there as text");
      await press("Correct: Has screens", "document.querySelector('[data-key=\"text:shape.interface\"]').getClientRects().length"); await into("text:shape.interface", "yes, in another repository"); await press("Save: Has screens", shown("Corrected by you"));
      const q = await p.run<string>("return document.querySelector('[data-key^=\"answer:\"]').dataset.key;"); await p.run(`document.querySelector('[data-key=${JSON.stringify(q)}]').closest("details").open = true;`); await into(q, "The desk does."); await p.run(`document.querySelector('[data-key=${JSON.stringify(q)}]').closest("details").querySelector("button").click();`); await p.until(shown("1 answer")); 
      await p.run("document.querySelectorAll('main details').forEach((d) => { d.open = true; });"); await look("code-after");
    });
  } finally { await server.stop(); }
  assert.deepEqual(found, []);
}));
