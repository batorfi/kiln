// r65 T017, T018, T020 (SC-006, designs c1 to c4, c6): the questions of a clarification at the Specification gate, in a real browser and with the keyboard. The model is played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import type { Factory } from "#durable/factory.ts";
import { GateService } from "../src/gate-service.ts";
import { openPlayed, whole } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { walkTo } from "../../durable/tests/walk/support.ts";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS, ME = "human@anna", G = "gate:retry:3-spec:1";
const SPEC = "# Specification: Retry\n\nA payment is tried again.\n\n## User Scenarios\n\nSomebody pays.\n\n### Edge Cases\n\n- The card is gone.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: The page says so.\n- **FR-003**: Nobody pays twice.\n\n## Success Criteria\n\n- **SC-001**: 9 of 10 payments go through.\n";
const q = (name: string, asks: string) => ({ name, asks, why: "Two people would build two <b>things</b>.", options: ["90 seconds", "3 minutes"], suggested: 0, because: "people wait that long" }), A = q("the longest time", "How long may a payment take, with all its tries?"), B = q("who is told", "Who is told when it fails?"), C = q("the log", "How long are the tries kept?");
const says = (questions: object[], changes?: object[]): string => JSON.stringify({ ...(changes ? { changes } : {}), questions });
type Reply = string | (() => Promise<string>);
interface X { f: Factory; g: GateService; dir: string; file(): string; gets: { look: object } }
async function shop(replies: Reply[], run: (x: X) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k65b-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"), base = whole(dir), left = [...replies], gets = { look: { model: "asker", roleVersion: 1, where: "remote", same: false } }; mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  const f = await openPlayed(dir, { ...base, writes: (role, n) => (role === "spec-writer" ? { "spec.md": SPEC } : base.writes(role, n)), turn: (async (role: string, n: number) => { if (role !== "spec-clarifier") return base.turn(role, n); const r = left.shift(); if (r === undefined) throw new Error("nobody answers"); return { results: [typeof r === "function" ? await r() : r] }; }) as never, clarifier: async () => gets.look as never });
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a failed card payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "3-spec"); await run({ f, dir, gets, file: () => readFileSync(join(dir, "copy/retry/specs/001-retry/spec.md"), "utf8"), g: new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => ME }) }); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const doc = (x: X): Promise<any> => x.g.document(G) as Promise<any>; let k = 0;
const act = (x: X, what: object): Promise<any> => x.g.act({ act: "clarify", gateId: G, key: `key-number-${++k}`, ...what }) as Promise<any>;
const rest = async (x: X): Promise<any> => { for (let i = 0; i < 400; i++) { const v = await doc(x); if (!["looking", "writing"].includes(v.clarify.now?.state)) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error("it still works"); };
const decide = async (x: X, more: object): Promise<any> => { const v = await x.g.gate(G) as any; return x.g.decide({ act: "move", gateId: G, key: `key-number-${++k}`, kind: "approve", briefRef: v.briefRef, stateVersion: v.stateVersion, ...more }); };

test("the page is told who asks, the open question and what each answer changed; an old comment says so; a decision names what was read", () => shop([says([A, B, C]), says([B, C], [{ part: "FR-001", text: "It tries 3 times within 90 seconds." }])], async (x) => {
  let v = await doc(x); assert.deepEqual([v.clarify.why, v.clarify.model, v.clarify.place, v.clarify.same, v.clarify.now, v.clarify.most, v.clarify.runsLeft], [null, "asker", "elsewhere", false, null, 5, 3]); assert.equal(typeof v.clarify.limit, "number");
  const key = v.files[0].rows.find((r: any) => r.id === "FR-001").key; await x.g.draft({ gateId: G, kind: "comment", file: "spec.md", part: key, text: "Always?" });
  await assert.rejects(act(x, { do: "start" }), /model is missing/); await assert.rejects(act(x, { do: "dance" }), /does not know/); await assert.rejects(act(x, { do: "stop", other: 1 }), /other/); await assert.rejects(act(x, { do: "start", model: "another" }), (e: any) => e.status === 409 && /now asker would ask/.test(e.message));
  assert.equal((await act(x, { do: "start", model: "asker" })).done, "clarify"); v = await rest(x); assert.equal(v.clarify.now.question.asks, A.asks); assert.doesNotMatch(JSON.stringify(v), /Who is told|the log/, "what waits is not told");
  await act(x, { do: "answer", n: 1, suggested: true }); v = await rest(x); const row = v.files[0].rows.find((r: any) => r.id === "FR-001"); assert.equal(row.since, true); assert.deepEqual(row.clarified.filter((p: any) => p.kind === "added").map((p: any) => p.text.trim()).join(" ").includes("90 seconds"), true); assert.equal(v.questions.all, 0, "an entry under Clarifications is no question of the writer"); assert.equal(v.files[0].rows.find((r: any) => r.question)?.settled, 1);
  assert.deepEqual(v.clarify.now.answers.map((a: any) => [a.n, a.who, a.suggested, a.state, a.parts.map((p: any) => p.title)]), [[1, "you", true, "written", ["FR-001"]]]); assert.match(JSON.stringify((await x.g.gate(G) as any).parts), /Clarified at this gate: 1 question, 1 of the answers as KILN suggested/);
  await assert.rejects(decide(x, { answers: v.digest }), (e: any) => e.status === 409 && /was clarified since you read it/.test(e.message)); await assert.rejects(decide(x, { answers: v.digest, clarified: "2" }), /read the whole document/); await decide(x, { answers: v.digest, clarified: v.clarify.now.change });
  assert.match(((await x.g.gate(G)) as any).state, /decided/);
}));

test("a person starts it, answers with the keyboard, writes a comment meanwhile, stops, takes an answer back and approves", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => {
  let free = (): void => {}; const held = new Promise<void>((r) => { free = r; });
  return shop([says([A, B, C]), async () => { await held; return says([B, C], [{ part: "FR-001", text: "It tries 3 times within 90 seconds." }]); }, says([C], [{ part: "FR-003", text: "Nobody pays twice, and support is told." }, { kind: "FR", after: "FR-003", text: "Support gets a message." }])], async (x) => {
    const web = await startWebServer({ secret: "test-secret", routes: [...x.g.routes(), quietEvents] }), found: string[] = [];
    const look = async (p: Page, what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((y) => `${what} ${w} ${dark}: ${y}`)); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `${what}-${w}${dark ? "-dark" : ""}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } } await p.look(1280, false); };
    const text = (p: Page): Promise<string> => p.run("return document.querySelector('main').innerText;"), focus = (p: Page): Promise<string> => p.run("return document.activeElement.textContent;"), has = async (p: Page, ...w: string[]): Promise<void> => { const t = await text(p); for (const y of w) assert.ok(t.includes(y), `${y}\n${t}`); assert.doesNotMatch(t, /human@|undefined|\[object|NaN/); };
    const PART = (id: string): string => `[...document.querySelectorAll(".gd-part")].find((e) => e.querySelector(".gd-id")?.textContent === "${id}")`, press = (sel: string): string => `(() => { const b = ${sel}; if (!b) throw new Error("not there"); b.focus(); b.click(); })()`, byText = (root: string, w: string): string => `[...${root}.querySelectorAll("button")].find((b) => b.textContent === ${JSON.stringify(w)})`;
    try { await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(G)}`, async (p) => {
      await p.until(`document.querySelector('[data-key="cl:start"]')`).catch(async (e) => { throw new Error(`${e.message}\n${JSON.stringify(p.errors)}\n${(await text(p)).slice(0, 1500)}`); }); await has(p, "Is something unclear or missing?", "at most 5 questions, one at a time", "Asks: asker, elsewhere. The writer was another model.", "left for this feature"); await look(p, "c1");
      const words = byText(PART("FR-003"), "Change the words"); await p.run(press(words)); await p.run(`const t = ${PART("FR-003")}.querySelector("textarea"); t.value = "Nobody pays twice, ever."; t.dispatchEvent(new Event("input", { bubbles: true }));`); await p.run(press(byText(PART("FR-003"), "Keep"))); await p.until(`${PART("FR-003")}.querySelector("ins.gd-mine")`);
      await p.run(`document.querySelector('[data-key="cl:start"]').focus();`); await p.key("Enter"); await p.until(`/How long may a payment take/.test(document.activeElement.textContent)`); await has(p, "Question 1 of at most 5", "Two people would build two <b>things</b>.", "90 seconds (suggested)", "Suggested because: people wait that long", "KILN asks you: question 1 of at most 5"); await look(p, "c2");
      await p.key("Tab"); assert.equal(await focus(p), "90 seconds (suggested)"); await p.key("Enter"); await p.until(`/KILN writes your answer/.test(document.activeElement.textContent)`); assert.equal(await p.run(`return document.querySelector('[data-key="move:approve"]').disabled;`), true); await has(p, "It waits until your answer is written in.");
      // somebody goes on commenting while the model works: neither the words nor the focus are lost
      await p.run(press(byText(PART("FR-001"), "Comment"))); await p.type("Always?"); await new Promise((r) => setTimeout(r, 700)); await p.run(`document.activeElement.setSelectionRange(2, 2);`); free(); await p.until(`/Question 2 of at most 5/.test(document.body.innerText)`);
      assert.deepEqual(await p.run("const a = document.activeElement; return [a.tagName, a.value, a.selectionStart];"), ["TEXTAREA", "Always?", 2]); await p.run(press(byText(PART("FR-001"), "Keep"))); await p.until(`!${PART("FR-001")}.querySelector("textarea") && /Your comment on FR-001 is still there/.test(document.body.innerText)`); await has(p, "Suggested, and taken: 90 seconds"); assert.ok(await p.run(`return /within 90 seconds/.test(${PART("FR-001")}.querySelector("ins").textContent);`));
      await p.run(`document.querySelector('[data-key="cl:own"]').focus();`); await p.type("Support, by e-mail"); await p.key("Tab"); assert.equal(await focus(p), "Answer with my words"); await p.key("Enter"); await p.until(`/How long are the tries kept/.test(document.activeElement.textContent)`); await has(p, "You: Support, by e-mail", "FR-003 is in your words, so KILN left it alone.", "FR-004", "1 proposal for your own words waits"); await look(p, "c3");
      await p.run(press(byText("document", "Take it"))); await p.until(`/You took the proposal/.test(document.body.innerText)`); assert.match(await p.run(`return ${PART("FR-003")}.innerText;`), /support is told/);
      await p.run(press(byText("document", "Stop here"))); await p.until(`/2 answers are in the document/.test(document.activeElement.textContent)`); await has(p, "Clear now: the longest time, who is told", "Not asked any more: the log", "You can do this 2 more times", "2 questions clarified"); await look(p, "c4");
      await p.run(press(`document.querySelector('[data-key="cl:back1"]')`)); await p.until(`/You took your answer back/.test(document.body.innerText) && !/KILN takes/.test(document.body.innerText)`); assert.match(x.file(), /It tries 3 times\.\n/); assert.doesNotMatch(await p.run(`return ${PART("FR-001")}.innerText;`), /90 seconds/);
      await p.run(press(byText(PART("FR-004"), "Change the words"))); await p.run(`const t = ${PART("FR-004")}.querySelector("textarea"); t.value = "Support gets an e-mail."; t.dispatchEvent(new Event("input", { bubbles: true }));`); await p.run(press(byText(PART("FR-004"), "Keep"))); await p.until(`${PART("FR-004")}.querySelector("ins.gd-mine")`);
      await p.run(press(`document.querySelector('[data-key="cl:back2"]')`)); await p.until(`/Answer 2 stays/.test(document.activeElement.textContent)`); await has(p, "FR-004 has changed since"); await look(p, "c4-stays");
      await p.run(press(`document.querySelector('[data-key="move:approve"]')`)); await p.run(`document.querySelector('[data-key="do"]').click();`); await p.until("/is decided/.test(document.querySelector('h1').textContent)"); assert.match(x.file(), /Support gets an e-mail\./); assert.match(x.file(), /support is told/);
      assert.deepEqual(p.errors.filter((e) => !/404 \(Not Found\)|422/.test(e)), []);
    }); assert.deepEqual(found, []); } finally { free(); await web.stop(); }
  });
});

test("nothing found, no answer of the model, and a project without the role: each is said, and the gate can be decided", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => shop([says([])], async (x) => {
  const web = await startWebServer({ secret: "test-secret", routes: [...x.g.routes(), quietEvents] }), start = `document.querySelector('[data-key="cl:start"]').focus(); document.querySelector('[data-key="cl:start"]').click();`;
  try { await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(G)}`, async (p) => {
    await p.until(`document.querySelector('[data-key="cl:start"]')`); await p.run(start); await p.until(`/Nothing important is unclear/.test(document.activeElement.textContent)`); assert.equal(x.file(), SPEC);
    await p.run(start); await p.until(`/asker did not answer/.test(document.activeElement.textContent)`); assert.equal(await p.run(`return document.querySelector('[data-key="move:approve"]').disabled;`), false); const audit = await p.run<string[]>(AUDIT); assert.deepEqual(audit, []);
    await p.run(`[...document.querySelectorAll("button")].find((b) => b.textContent === "Stop here").click();`); await p.until(`/You stopped it/.test(document.body.innerText)`); x.gets.look = { missing: "Spec Kit's command clarify is not in this project" }; await p.run(`document.body.dataset.old = "1"; setTimeout(() => location.reload(), 0);`).catch(() => {}); await p.until(`!document.body.dataset.old && /command clarify is not in this project/.test(document.body.innerText)`);
  }); } finally { await web.stop(); }
}));
