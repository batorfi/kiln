// r63 T020 (FR-012 to FR-016, designs g02, g05, g05b, g06): a document read, commented, changed and answered at its gate, in a real browser, over two rounds. The writers are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import { GateService } from "../src/gate-service.ts";
import { GOOD, openPlayed } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS;
const ASKS = `${GOOD["concept.md"]}\n## Open questions\n\n- Q: Cards only? → suggested: Yes | Invoices too\n- Q: Which bank? → suggested: All\n`;
const SECOND = ASKS.replace("Most failures are short.", "In November 82 of 100 failures were short.").replace("- Q: Cards only? → suggested: Yes | Invoices too\n- Q: Which bank? → suggested: All\n", "- Q: Cards only? → A: Yes\n- Q: Which bank? → A: Only ours\n").replace("Orders are lost.", "One order in 40 is lost.");
test("a person comments, changes words and answers in the page; a reload keeps it; it goes with the move; the next round shows what came of it, and approving goes on", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63d-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  const f = await openPlayed(dir, { writes: (role, n) => (role === "feature-researcher" ? { "known.md": "# Known\n\nShort.\n" } : role === "concept-writer" ? { "concept.md": n === 1 ? ASKS : SECOND } : { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" }), turn: (role, n) => (role === "concept-writer" && n === 2 ? { results: ["C1: changed — counted in November\nC2: kept — it is another feature"] } : {}) });
  const g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => "human@anna" }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] }), found: string[] = [];
  const look = async (p: Page, what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((x) => `${what} ${w} ${dark}: ${x}`)); if (await p.run<boolean>("return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;")) found.push(`${what} ${w}: wider than the window`); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `${what}-${w}${dark ? "-dark" : ""}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } } await p.look(1280, false); };
  const PART = (title: string): string => `[...document.querySelectorAll(".gd-part")].find((x) => (x.querySelector(".gd-title") || {}).textContent?.includes(${JSON.stringify(title)}))`, press = (root: string, words: string): string => `(() => { const b = [...${root}.querySelectorAll("button")].find((b) => b.textContent === ${JSON.stringify(words)}); if (!b) throw new Error("no button ${words}"); b.focus(); b.click(); })()`, type = (root: string, words: string): string => `(() => { const t = ${root}.querySelector("textarea"); if (document.activeElement !== t) throw new Error("the field has no focus"); t.value = ${JSON.stringify(words)}; t.dispatchEvent(new Event("input", { bubbles: true })); })()`;
  const texts = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;");
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a failed card payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); const id = (await f.walks.next("retry")).openGate!.gateId;
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(id)}`, async (p) => {
      await p.until(`document.querySelectorAll(".gd-part").length > 2`).catch(async (e) => { throw new Error(`${e.message}\n${JSON.stringify(p.errors)}\n${(await texts(p)).slice(0, 1500)}`); }); const t = await texts(p); for (const w of ["Is this worth building?", "Question 1. Cards only?", "Yes (suggested)", "2 questions must be answered first", "known.md", "KILN checked it without a model"]) assert.ok(t.includes(w), `${w}\n${t}`); assert.doesNotMatch(t, /human@|undefined|\[object/);
      assert.equal(await p.run(`return document.querySelector('[data-key="move:approve"]').disabled;`), true);
      await p.run(press(PART("Premises"), "Comment")); await p.run(type(PART("Premises"), "Who measured <b>it</b>?")); await p.until(`/1 comment/.test(document.querySelector('[data-key="move:revise"]').textContent)`); assert.ok(await p.run(`return !!${PART("Premises")}.querySelector("textarea");`), "keeping it does not take the field away");
      await p.run(press(PART("Premises"), "Keep")); await p.until(`!${PART("Premises")}.querySelector("textarea")`);
      await p.run(press(PART("The problem"), "Change the words")); await p.run(type(PART("The problem"), "One order in 40 is lost.")); await p.run(press(PART("The problem"), "Keep")); await p.until(`${PART("The problem")}.querySelector("ins.gd-mine")`);
      await p.run(press(`document.querySelector('[aria-label="Question 1"]')`, "Yes (suggested)")); await p.until(`/1 question must be answered/.test(document.body.innerText)`);
      await p.run(press(`document.querySelector('[aria-label="Question 2"]')`, "Write an answer…")); await p.run(type(`document.querySelector('[aria-label="Question 2"]')`, "Only ours")); await p.run(press(`document.querySelector('[aria-label="Question 2"]')`, "Keep")); await p.until(`!document.querySelector('[data-key="move:approve"]').disabled`);
      await look(p, "concept-1"); await p.run(press(PART("In scope"), "Comment")); await p.run(type(PART("In scope"), "Invoices?")); // not kept by hand: the page is left at once, and the move is another matter
      await new Promise((r) => setTimeout(r, 900)); await p.run(`document.body.dataset.old = "1"; setTimeout(() => location.reload(), 0);`).catch(() => {}); await p.until(`!document.body.dataset.old && /2 comments/.test((document.querySelector('[data-key="move:revise"]') || {}).textContent)`); const back = await texts(p); for (const w of ["Who measured <b>it</b>?", "Invoices?", "Your answer: Only ours", "2 of 2 questions"]) assert.ok(back.includes(w), w);
      await p.run(`document.querySelector('[data-key="move:revise"]').click();`); await p.run(`document.querySelector('[data-key="do"]').click();`); await p.until("/is decided/.test(document.querySelector('h1').textContent)"); const next = (await f.walks.next("retry", id)).openGate!.gateId;
      await p.run(`document.body.dataset.old = "1"; location.href = ${JSON.stringify(`/f/shop/gate#/${encodeURIComponent(next)}`)}; setTimeout(() => location.reload(), 0);`).catch(() => {}); await p.until(`!document.body.dataset.old && document.querySelectorAll(".gd-part").length > 1`); const two = await texts(p);
      for (const w of ["concept.md, version 2", "Who measured <b>it</b>?", "Changed. Counted in November", "Not changed. It is another feature", "Your words, kept", "Put it on the roadmap", "Both comments of the last round have an answer: 1 changed, 1 not", "Round 1: you wrote 2 comments, 1 changed part, 2 answers"]) assert.ok(two.includes(w), `${w}\n${two}`); assert.ok(await p.run(`return !!${PART("Premises")}.querySelector("ins") && !!${PART("Premises")}.querySelector("del");`)); await look(p, "concept-2");
      await p.run(press("document", "everything")); assert.ok((await texts(p)).includes("Show:")); await p.run(`document.querySelector('[data-key="move:approve"]').click();`); await p.run(`document.querySelector('[data-key="do"]').click();`); await p.until("/is decided/.test(document.querySelector('h1').textContent)"); assert.equal((await f.walks.next("retry", next)).openGate?.gateKey, "2-architecture"); assert.ok(readFileSync(join(dir, "copy/retry/specs/001-retry/concept.md"), "utf8").includes("One order in 40 is lost."));
      assert.deepEqual(p.errors.filter((e) => !/404 \(Not Found\)/.test(e)), []);
    });
    assert.deepEqual(found, []);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
