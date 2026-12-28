// r68 T023 (US2, US3, US5, SC-008, designs c4, c5, c8, c9): the prepared steps, the card at a gate, "Needs you" and Claude Code among the other agents, in the Chrome of this machine and before the real front door. With KILN_PICTURES=<dir> the pages are kept as pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startWebServer } from "#server/http.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { AgentService } from "../src/agent-service.ts";
import { GateService } from "../src/gate-service.ts";
import { PreparedService } from "../src/prepared-service.ts";
import { personHere } from "../src/web-operator.ts";
import { GOOD, openPlayed, type Writes } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { allowClaude } from "./support/allow-claude.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { AS_CLAUDE, kiln, type Ran } from "./support/kiln.ts";
import { pagesOf, realEvents } from "./support/door.ts";

const skip = CHROME ? false : "no Chrome on this machine", G = "gate:retry:1-concept:1", has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`, key = (k: string): string => `document.querySelector(${JSON.stringify(`[data-key="${k}"]`)})`;
const FIRST = `${GOOD["concept.md"]}\n## Open questions\n\n- Q: Cards only? → suggested: Yes | Invoices too\n`, writes: Writes = (role) => (role === "feature-researcher" ? { "known.md": "# Known\n\nShort.\n" } : role === "concept-writer" ? { "concept.md": FIRST } : { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" });
async function sound(p: Page, at: string): Promise<void> {
  for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) {
    await p.look(width, dark); await new Promise((r) => setTimeout(r, 120)); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); assert.equal(await p.run<boolean>("return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;"), false, `${at} fits ${width}`); assert.doesNotMatch(await p.run<string>("return document.querySelector('main').innerText;"), /undefined|\[object|NaN|human@/);
    if (process.env.KILN_PICTURES) { mkdirSync(process.env.KILN_PICTURES, { recursive: true }); writeFileSync(join(process.env.KILN_PICTURES, `${at}-${width}${dark ? "-dark" : ""}.png`), Buffer.from((await p.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); }
  }
  await p.look(1280, false);
}
interface Room { host: string; store: string; claude(...a: string[]): Promise<Ran>; number(r: Ran): number; state(n: number): Promise<string>; open(page: string, run: (p: Page) => Promise<void>): Promise<void>; gateOpen(): Promise<boolean>; events(): string[] }
async function room(go: (r: Room) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k68b-"))), host = join(dir, "host"), store = join(dir, "s"), conf = join(dir, "conf"), home = join(dir, "me"); mkdirSync(host); mkdirSync(home); const f = await openPlayed(dir, { writes }); let web: Awaited<ReturnType<typeof startWebServer>> | undefined, pages: Awaited<ReturnType<typeof pagesOf>> | undefined;
  try {
    await f.ready; await f.serve(); await withRows(f, [{ id: "retry", short: "Retry" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await f.walks.next("retry"); await allowClaude(host, conf, store);
    const me = (): string => personHere(host, conf), shop = [{ id: "shop", store }], gates = new GateService({ f, storeDir: store, hostDir: host, configDir: conf, repoPath: dir, me } as never); web = await startWebServer({ secret: "test-secret", routes: [...gates.routes(), realEvents(f, store), { path: "/needs", handle: async (_q, res) => { const open = (await f.walks.next("retry")).openGate; res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(open ? [{ section: "waiting-on-you", headline: "retry waits at Concept", gateId: open.gateId, blocks: "retry", waitingSince: Date.now(), through: "human" }] : [])); } }] });
    pages = await pagesOf({ port: web.port }, "test-secret", [], () => [...new PreparedService({ hostDir: host, me, factories: () => shop }).routes(), ...new AgentService({ hostDir: host, configDir: conf, me }).routes()]); const door = pages;
    await go({ host, store, claude: (...a) => kiln([...a, "--host-dir", host, "--config-dir", conf], { ...AS_CLAUDE, HOME: home }, 60_000, dir), number: (r) => { assert.equal(r.code, 0, r.stdout + r.stderr); return Number(/kiln confirm (\d+)/.exec(r.stdout)![1]); },
      state: async (n) => (await import("../src/prepared.ts")).withSteps(host, (x) => x.one(n)!.state), gateOpen: async () => (await f.walks.next("retry")).openGate?.gateId === G, events: () => readEvents(join(host, "events.jsonl")).map((e) => e.type).filter((t) => t.startsWith("client.")),
      open: (page, run) => withChrome(door.at(page), async (p) => { await run(p); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of (4\d\d|503)/.test(e)), []); }) });
  } finally { await pages?.stop(); await web?.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const wait = (p: Page, js: string): Promise<void> => p.until(js).catch(async (e: Error) => { throw new Error(`${js}: ${e.message}\n${JSON.stringify(p.errors)}\n${(await p.run<string>("return document.querySelector('main').innerText;")).slice(0, 3000)}`); }) as Promise<void>;
const enter = async (p: Page, k: string): Promise<void> => { await wait(p, `${key(k)} && !${key(k)}.disabled`); await p.run(`${key(k)}.focus();`); await p.key("Enter"); };
const GATE = `f/shop/gate#/${encodeURIComponent(G)}`;

test("at the gate stands what Claude Code prepared. One that is for an older state is not carried out, and the person confirms the right one with the keyboard", { skip, timeout: 120_000 }, () => room(async (r) => {
  const at = ["--store", r.store], early = r.number(await r.claude("gate", "approve", ...at)); assert.equal((await r.claude("gate", "answer", "Q1", "a", ...at)).code, 0); const n = r.number(await r.claude("gate", "approve", ...at));
  await r.open(GATE, async (p) => {
    await wait(p, `${key(`yes:${n}`)} && ${has("prepared for an older state")}`); assert.ok(await p.run(`return ${has("Approve Concept, round 1, of Retry")} && ${has("Q1. Cards only?")} && ${has("They count as yours when you confirm")} && !${key(`yes:${early}`)};`)); await sound(p, "gate");
    await enter(p, `drop:${early}`); await wait(p, `!${has("prepared for an older state")}`); assert.equal(await r.state(early), "thrown-away"); assert.equal(await r.gateOpen(), true, "to throw away decides nothing");
    await enter(p, `yes:${n}`); await wait(p, `document.querySelector("main h1").textContent.endsWith("is decided")`); assert.equal(await r.state(n), "done"); assert.equal(await r.gateOpen(), false); assert.ok(!(await p.run<boolean>(`return Boolean(${key(`step:${n}`)});`)));
  });
  assert.deepEqual(r.events().filter((t) => t === "client.confirmed" || t === "client.dropped"), ["client.dropped", "client.confirmed"]);
}));

test("the page of the prepared steps: each is confirmed for itself, in two windows only once, and nothing for all", { skip, timeout: 120_000 }, () => room(async (r) => {
  const at = ["--store", r.store], a = r.number(await r.claude("agent", "allow", "zed", "--runs", "here", "--about", "played")), b = r.number(await r.claude("gate", "approve", ...at));
  await r.open("prepared", async (p) => {
    await wait(p, `${key(`yes:${a}`)} && ${key(`yes:${b}`)}`); assert.equal(await p.run("return document.querySelectorAll('main b').length;"), 0, "it is text"); assert.ok(await p.run(`return ${has("There is no button for all of them")} && ${has("Open the gate")};`)); await sound(p, "prepared");
    await r.open("prepared", async (q) => { await wait(q, key(`drop:${a}`)); await enter(q, `drop:${a}`); await wait(q, `!${key(`drop:${a}`)}`); }); assert.equal(await r.state(a), "thrown-away");
    await wait(p, `!${key(`yes:${a}`)}`); // the other window hears of it by itself
    const c = r.number(await r.claude("gate", "revise", ...at, "--note", "Say <b>why</b>.")); await wait(p, key(`yes:${c}`)); assert.ok(await p.run(`return ${has("Say <b>why</b>.")};`)); await enter(p, `drop:${c}`); await wait(p, `!${key(`yes:${c}`)}`); assert.equal(await p.run("return document.querySelectorAll('main b').length;"), 0, "it is text");
  });
  await r.open("needs", async (p) => { await wait(p, has("Claude Code prepared: Approve Concept")); assert.ok(await p.run(`return ${has("One thing waits for you")};`), "a prepared step is not counted"); await sound(p, "needs"); });
}));

test("Claude Code among the other agents: what it may, what it can do, what it was given and prepared, and how it ends", { skip, timeout: 120_000 }, () => room(async (r) => {
  const at = ["--store", r.store]; assert.equal((await r.claude("gate", "read", ...at)).code, 0); r.number(await r.claude("gate", "approve", ...at));
  await r.open("policy/agents#/agent/Claude%20Code", async (p) => {
    await wait(p, has("What it can do")); assert.ok(await p.run(`return ${has("does not run on this machine")} && ${has("you confirm it")} && ${has("it waits for you")} && ${has("Prepared: approves the gate")} && !${has("Its settings")};`)); await sound(p, "claude-code");
    await p.run("[...document.querySelectorAll('main button')].find((x) => x.textContent === 'End all of it').click();"); await wait(p, has("It may not ask any more")); await p.run("location.hash = '#/allow/Claude%20Code';"); await wait(p, "document.querySelector('main input[value=here]')"); assert.equal(await p.run("return document.querySelector('main input[value=here]').disabled;"), true, "its model never runs here");
  });
  assert.equal((await r.claude("gate", "read", ...at)).code, 3);
}));
