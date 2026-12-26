// r44 T009, T014 (FR-001, FR-003, FR-007, designs 1 and 2): a place in the Chrome of this machine, in each of its states, with a stand-in for Zed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startWebServer } from "#server/http.ts";
import { PlaceService } from "../src/place-service.ts";
import { SHOP } from "../../explore/tests/support/world.ts";
import { Story, write } from "../../server/tests/support/made-record.ts";
import { AUDIT, CHROME, pictured, type Page } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";
import { playedZed } from "./support/editor.ts";
import { exploreRoom } from "./support/explore-room.ts";
import { FOUND, gateRoom } from "./support/gate-room.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `(document.querySelector("main") ?? { innerText: "" }).innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`;
const press = (p: Page, text: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button")].find((x) => x.textContent === ${JSON.stringify(text)} && x.getClientRects().length); if (!b) throw new Error("no button " + ${JSON.stringify(text)}); b.focus(); b.click();`);
async function sound(p: Page, at: string): Promise<void> { for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); await pictured(p, `r44-${at.replace(/ /g, "-")}-${width}${dark ? "-dark" : ""}`, width); } await p.look(1280, false); }
const status = (t: string): string => `document.getElementById("status").textContent.includes(${JSON.stringify(t)})`;

test("a finding opens from the brief, the others say why they do not, and the factory's copy is explained until it was read", { skip }, () => gateRoom(FOUND, async (x) => {
  const key = x.gateId.split(":")[2]!, dir = mkdtempSync(join(tmpdir(), "k36-usual-")), store = join(dir, "pay"); await write(store, ...Array.from({ length: 6 }, (_v, n) => new Story(`f${n}`).gate(n * 100, n * 100 + 40, key, n < 2 ? "revise" : "approve"))); // r36 T019: another factory of the workshop, where this gate was decided six times
  const s = await startWebServer({ secret: "test-secret", routes: [...x.g.routes(), ...x.places.routes(), quietEvents, { path: "/needs", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }); r.end('{"needs":[],"count":0}'); } }] });
  try { await onPage(`http://127.0.0.1:${s.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(x.gateId)}`, async (p) => {
    await p.until(has("Loans are 14 days")); await p.until(`[...document.querySelectorAll("main button")].some((b) => b.textContent === "Open in Zed" && !b.hidden)`); await p.until(has("It sent work back in 2 of 6 cases.")); assert.equal(await p.run(`return [...document.querySelectorAll("main a")].find((a) => a.textContent === "How this is counted").getAttribute("href");`), `/insights#days=0&of=gate-back&group=${key}`); assert.ok(await p.run(`return ${has("in this workshop waits 40 min (the middle of 6 cases, a small sample)")};`)); await sound(p, "brief");
    for (const t of ["loans.ts:2", "in the factory’s copy", "The judge named no place.", "There is no such file in the judged code", "This is the factory’s copy."]) assert.ok(await p.run(`return ${has(t)};`), t);
    await press(p, "Open in Zed"); await p.until(status("loans.ts:2 is open in Zed")); assert.deepEqual(x.zed.starts(), [[x.ws, join(x.ws, "loans.ts") + ":2"]]); assert.equal(x.g && (await x.read()).state, "open", "nothing is decided by it");
    await press(p, "Open this folder in Zed"); await p.until(status("The folder is open")); assert.deepEqual(x.zed.starts().at(-1), [x.ws]);
    await press(p, "I have read it"); assert.ok(!await p.run(`return ${has("This is the factory’s copy.")};`)); assert.deepEqual(p.dialogs, []);
  }, [{ id: "pay", name: "pay", store }]); } finally { await s.stop(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}));
test("a place in Explore: opened, copied, unfolded, moved, changed, gone, leading out, not started, and without Zed", { skip }, () => {
  let command: string | null = null;
  return exploreRoom(async (r) => {
    const zed = playedZed(r.w.root), code = join(r.w.repo, "packages/orders/index.js"), first = 'import { price } from "prices";\n', rest = SHOP["packages/orders/index.js"]!.slice(first.length), NAME = "packages/orders/index.js:1"; command = zed.command;
    await r.at("/explore", async (p, go) => {
      const fill = (label: string, v: string): Promise<void> => p.run(`const i = [...document.querySelectorAll("main label")].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.getClientRects().length).querySelector("input"); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input", { bubbles: true }));`);
      await p.until(has("Explore a repository")); await fill("Folder of the repository", r.w.repo); await press(p, "Look at it first"); await p.until(has("Yes, copy it")); await press(p, "Yes, copy it"); await p.until(has("KILN has not read it yet")); await press(p, "Without a model"); await p.until(`[...document.querySelectorAll("main table a")].some((a) => a.textContent.includes("orders"))`);
      const to = await p.run<string>(`return [...document.querySelectorAll("main table a")].find((a) => a.textContent.includes("orders")).getAttribute("href");`), open = async (): Promise<void> => { await go("/explore#/shop/hot", has("complex")); await go(`/explore${to}`, has(NAME)); }; await open(); await p.until(`[...document.querySelectorAll("main button")].some((b) => b.textContent === "Open in Zed" && !b.hidden)`);
      await press(p, "Open in Zed"); await p.until(status(`${NAME} is open in Zed`)); assert.deepEqual(zed.starts(), [[r.w.repo, `${code}:1`]], "in the repository itself, not in KILN's copy"); assert.ok(await p.run(`return ${has("in your copy")};`));
      await press(p, NAME); await p.until(`document.querySelectorAll("main .source .here").length === 1`); await sound(p, "unfolded"); await press(p, NAME); await p.until(`!document.querySelector("main .source")`);
      const shows = async (words: string, what: string): Promise<void> => { await press(p, "Open in Zed"); await p.until(has(words)); await sound(p, what); }, n = (): number => zed.starts().length;
      writeFileSync(code, `// one\n// two\n${first}${rest}`); await shows("The same line stands at 3 in your copy.", "moved"); assert.equal(n(), 1); await press(p, "Open at line 3"); await p.until(status("index.js:3 is open in Zed")); assert.deepEqual(zed.starts().at(-1), [r.w.repo, `${code}:3`]);
      writeFileSync(code, `import { cost } from "prices";\n${rest}`); await shows("This has changed since it was written down.", "changed"); assert.ok(await p.run(`return ${has('import { cost } from "prices";')} && ${has(first.trim())};`)); assert.equal(n(), 2); await press(p, "Open it anyway"); await p.until(`!document.querySelector("main .place .standing")`); assert.equal(n(), 3);
      renameSync(code, `${code}.old`); await shows("The file is not in your copy any more.", "gone"); await press(p, "Show the cited lines"); await p.until(`document.querySelector("main .source .here")`); await open();
      symlinkSync(zed.command, code); await shows("This leads to a file outside of the repository.", "outside"); assert.equal(n(), 3); rmSync(code); renameSync(`${code}.old`, code); writeFileSync(code, first + rest);
      mkdirSync(join(r.w.root, "no-config-zed")); command = playedZed(join(r.w.root, "no-config-zed"), 3).command; await shows("Zed did not open.", "not started"); command = null; await shows("There is no Zed on this machine any more.", "no Zed"); await open(); await p.until(has(NAME)); assert.ok(!await p.run(`return [...document.querySelectorAll("main button")].some((b) => b.textContent === "Open in Zed" && b.getClientRects().length);`), "without Zed it is not offered"); assert.ok(await p.run(`return [...document.querySelectorAll("main button")].some((b) => b.textContent === "Copy" && b.getClientRects().length);`));
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 4\d\d/.test(e)), []);
    });
  }, { files: SHOP, places: (hostDir) => new PlaceService({ hostDir, me: () => "human@ana", zed: () => command }) });
});
