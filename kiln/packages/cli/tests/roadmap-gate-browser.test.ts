// r63 T012 (design g01): the Roadmap gate and a feature at its limit, read and decided in a real browser. Models and the copy are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import { GateService } from "../src/gate-service.ts";
import { openPlayed } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { openRoadmap, roadmapGate, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { AUDIT, CHROME, pictured, type Page } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS;
const who = [["Researcher", "claude-opus-5.6"], ["Concept writer", "gemini-4-neon"], ["Spec writer", "claude-opus-5.6"], ["Worker", "gemini-4-neon"], ["Code reviewer", "claude-opus-5.6"]].map(([name, model]) => ({ role: name!, name: name!, model: model!, where: "remote" }));
test("the page says what approving begins; approving there begins it with the limit that was typed; at the limit the person raises it and it goes on", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63b-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  const f = await openPlayed(dir, { pays: { most: 1, real: 0.6 }, look: { who, leaves: ["changes to the code", "specifications", "designs"], main: { name: "main", commit: "c0ffee" } } });
  const g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => "human@anna" }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] }), found: string[] = [];
  const look = async (p: Page, what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((x) => `${what} ${w} ${dark}: ${x}`)); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `${what}-${w}${dark ? "-dark" : ""}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } } await p.look(1280, false); };
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a failed card payment", serves: ["PAY-3"] }, { id: "refund", short: "Refund a part of an order", deps: ["retry"] }, { id: "pdf", short: "Invoices as PDF" }]); await openRoadmap(f); const id = await roadmapGate(f);
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(id)}`, async (p) => {
      await p.until("/Shall KILN build/.test((document.querySelector('h1') || {}).textContent)"); await look(p, "roadmap-gate"); for (const [w, dark] of [[1280, false], [390, true]] as const) { await p.look(w, dark); await pictured(p, `gate-choice-${w}`, w); } await p.look(1280, false);
      // another one is chosen: the question, the words and the button follow, the note stays, and the first one is chosen again
      await p.run(`const n = document.querySelector("main form textarea"); n.value = "my note"; n.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("input[name=move][value=approve]").click(); document.querySelector("input[name=begins][value=pdf]").click();`); const other = await p.run<string[]>(`return [document.querySelector("h1").textContent, document.querySelector("form button[type=submit]").textContent, document.querySelector("main").innerText, document.querySelector("main form textarea").value, document.activeElement.value];`);
      assert.deepEqual([other[0], other[1], other[3], other[4]], ["Shall KILN build “Invoices as PDF” next?", "Approve and begin “Invoices as PDF”", "my note", "pdf"]); assert.match(other[2]!, /You chose number 3 before number 1/); assert.match(other[2]!, /Not ready \(1\)/); found.push(...(await p.run<string[]>(AUDIT)).map((x) => `other choice: ${x}`));
      await p.run(`document.querySelector("input[name=begins][value=retry]").click();`); assert.equal(await p.run("return /You chose number/.test(document.querySelector('main').innerText);"), false); const text = await p.run<string>("return document.querySelector('main').innerText;");
      for (const w of ["Retry a failed card payment", "Your own files are not touched", "needs Retry a failed card payment first", "can begin", "The most this feature may cost"]) assert.ok(text.includes(w), w); assert.doesNotMatch(text, /human@|undefined|\[object/);
      await p.run(`const l = [...document.querySelectorAll("main label")].find((x) => x.textContent.includes("The most this feature may cost")).querySelector("input"); if (l.value !== "5.00") throw new Error(l.value); l.value = "1.50"; document.querySelector("input[name=move][value=approve]").click(); document.querySelector("form button[type=submit]").click();`);
      await p.until("/is decided/.test(document.querySelector('h1').textContent)");
      for (let n = 0; n < 200 && !(await f.spend("retry"))?.stopped; n++) await new Promise((r) => setTimeout(r, 25)); assert.equal((await f.spend("retry"))!.limitUsd, 1.5);
      await p.run(`document.body.dataset.old = "1"; location.href = "/f/shop/";`).catch(() => {}); await p.until(`!document.body.dataset.old && document.querySelector('[aria-label="The limit is reached"]')`); await look(p, "at-its-limit"); const now = await p.run<string>("return document.querySelector('main').innerText;"); assert.doesNotMatch(now, /2 features are under way/); assert.match(now, /Roadmap gate\s*,?\s*approved: it began this feature/);
      await p.run(`[...document.querySelectorAll("main button")].find((b) => b.textContent === "Raise the limit").click();`); assert.equal((await f.walks.next("retry")).openGate?.gateKey, "1-concept"); await p.until(`!document.querySelector('[aria-label="The limit is reached"]')`); assert.deepEqual(p.errors.filter((e) => !/404 \(Not Found\)/.test(e)), [], "this small server has not every route");
    });
    assert.deepEqual(found, []);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
