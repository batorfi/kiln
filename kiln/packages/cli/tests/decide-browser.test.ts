// r61 T021 to T029 (US2, SC-003, SC-004, SC-007, SC-009): everything that waits is found and decided in a real browser with a real owner, and the record afterwards is the one that the terminal leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { actorFor } from "#contracts/events/grammar.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { showRecord } from "#durable/record/tools.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { json, kiln, startKilnOwner, type KilnOwner } from "./support/kiln.ts";

import { startWebServer } from "#server/http.ts";
import { onPage as onDoor, quietEvents } from "./support/door.ts";
const ME = actorFor(userInfo().username), FIXTURE = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), WALK = fileURLToPath(new URL("../../../fixtures/walk-interface.json", import.meta.url)), BAD = `<img src=x onerror="document.title='gone'"> the limit is missing`;
interface Owner { store: string; port: number; secret: string; end(): Promise<void>; admit(feature: string): Promise<void>; next(feature: string, after?: string): Promise<any> }
async function place(run: (x: { dir: string; own(name: string): Promise<Owner> }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-dec-"))), all: KilnOwner[] = [], config = join(dir, "config"); cpSync(FIXTURE, config, { recursive: true }); mkdirSync(join(dir, "host"));
  const own = async (name: string): Promise<Owner> => {
    const store = join(dir, name), o = startKilnOwner(store, {}, 20_000, config, ["--host-dir", join(dir, `${name}.host`)]); all.push(o); await o.ready; const m = /^web: http:\/\/127\.0\.0\.1:(\d+)\/\?secret=([0-9a-f]+)$/m.exec(o.stdout())!;
    const by = async <T>(use: (c: any) => Promise<T>): Promise<T> => { const c = await connect(channelSocketPath(store)); try { return await use(c); } finally { c.close(); } };
    return { store, port: Number(m[1]), secret: m[2]!, end: async () => { o.kill(); await o.exited; }, admit: (f) => by((c) => c.admit(`a-${f}`, f, JSON.parse(readFileSync(WALK, "utf8")))), next: (f, after) => by((c) => c.featureNext(f, after)) };
  };
  try { await run({ dir, own }); } finally { for (const o of all) { o.kill(); await o.exited; } rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
/** What both ways do: once Concept is sent back with a note, the rest is approved. */
const moveAt = (key: string, round: number): { kind: string; note?: string; target?: string; shown?: string } => (key === "2-architecture" && round === 1 ? { kind: "reject", note: BAD, target: "1-concept", shown: "Concept" } : { kind: "approve" });
const partsOf = (gateId: string): { key: string; round: number } => { const [, , key, round] = gateId.split(":"); return { key: key!, round: Number(round) }; };
async function inTerminal(o: Owner, dir: string, feature: string): Promise<void> {
  writeFileSync(join(dir, "admit.json"), JSON.stringify({ fixRounds: 2 })); let after: string | undefined;
  for (let n = 0; n < 30; n++) {
    const v = await o.next(feature, after); if (!v.openGate) return; const id = v.openGate.gateId as string, { key, round } = partsOf(id), m = moveAt(key, round), text = (await kiln(["gate", "brief", "--store", o.store, "--gate", id])).stdout, sv = /^state-version: (.+)$/m.exec(text)![1]!;
    const r = json(await kiln(["gate", "move", "--store", o.store, "--gate", id, "--key", `t${n}`, "--kind", m.kind, "--by", ME, "--brief-ref", v.openGate.briefRef, "--state-version", sv, ...(m.note ? ["--note", m.note] : []), ...(m.target ? ["--target", m.target] : []), ...(key === "gate0" ? ["--admit", join(dir, "admit.json")] : [])])); assert.equal(r.status, "committed", JSON.stringify(r)); after = id;
  }
  throw new Error("it did not end");
}
const goTo = async (p: Page, o: Owner, path: string, ready: string): Promise<void> => { await p.run(`document.body.dataset.old = "1"; location.href = ${JSON.stringify(`http://127.0.0.1:${o.port}${path}`)};`).catch(() => {}); await p.until(`!document.body.dataset.old && document.querySelector(".nav-rail__host") && (${ready})`); };
const button = (text: string): string => `[...document.querySelectorAll("main button")].find((b) => b.textContent === ${JSON.stringify(text)} && b.getClientRects().length > 0)`;
async function onPage(p: Page, gateId: string): Promise<void> {
  const { key, round } = partsOf(gateId), m = moveAt(key, round); assert.equal(await p.run("return document.querySelectorAll('input[name=move]:checked').length;"), 0, "nothing is chosen beforehand"); assert.equal(await p.run("return document.querySelector('form button[type=submit]').disabled;"), true);
  await p.run(`document.querySelector('input[name=move][value=${m.kind}]').click();`); if (m.note) { await p.run("document.querySelector('form textarea').focus();"); await p.type(m.note); } if (m.shown) await p.run(`const s = document.querySelector("form select"); s.value = [...s.options].find((o) => o.textContent === ${JSON.stringify(m.shown)}).value; s.dispatchEvent(new Event("change"));`);
  await p.run("document.querySelector('form button[type=submit]').click();"); if (key === "9-pr") { await p.until(`document.querySelector("form .standing")`); assert.match(await p.run("return document.querySelector('form .standing').textContent;"), /Merge .*cannot take that back/s); await p.run("document.querySelector('form .standing button').click();"); }
  await p.until("/is decided/.test(document.querySelector('h1').textContent)");
}
/** An event without its times, its numbers and its name. The archive is made some time after the end, by neither way. */
const shape = async (store: string, feature: string): Promise<string[]> => (await showRecord(store)).filter((e) => e.correlation === `run:${feature}` && e.type !== "feature.archived").map((e) => JSON.stringify([e.type, e.subject, e.actor, e.data]).replaceAll(feature, "F").replace(/"(?:unit|task|owner|seq|ms|at|key|taskId|elapsedMs|durationMs)":(?:\d+|"[^"]*")/g, '"n":0').replace(/(unit|task):\d+/g, "$1:n").replace(/[0-9a-f]{16,}/g, "h").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "t"));

test("a feature is decided at every gate in the browser, with a restart in the middle, and the record is the one that the terminal leaves", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => place(async ({ dir, own }) => {
  const t = await own("term"); await t.admit("one"); await inTerminal(t, dir, "one"); await t.end();
  let o = await own("web"); await o.admit("one"); await o.next("one");
  await withChrome(`http://127.0.0.1:${o.port}/?secret=${o.secret}`, async (p) => {
    await p.until("document.querySelector('.nav-rail__host')"); const id = (await p.run<string>("return window.kiln.factory;")), at = `/f/${id}/`, found: string[] = [], seen = new Set<string>();
    const look = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${what} ${w} ${dark}: ${f}`)); } await p.look(1280, false); };
    let decided = 0, after: string | undefined;
    assert.deepEqual(await p.run(`return window.kiln.get("/place/editor");`), { zed: false }, "r44: the owner answers for places, and no test finds the real Zed"); assert.equal(await p.run(`return window.kiln.post("/place/open", { seal: "x".repeat(60) }).then(() => 0, (e) => e.status);`), 409);
    for (let n = 0; n < 30; n++) {
      const v = await o.next("one", after); if (!v.openGate) break; const g = v.openGate.gateId as string;
      // found from Needs you, never by typing an id
      await goTo(p, o, "/needs", `[...document.querySelectorAll("main a")].some((a) => decodeURIComponent(a.hash) === "#/${g}")`); if (n === 1) await look("needs"); await p.run(`document.body.dataset.old = "1"; [...document.querySelectorAll("main a")].find((a) => decodeURIComponent(a.hash) === "#/${g}").click();`).catch(() => {}); await p.until("!document.body.dataset.old && document.querySelector('input[name=move]')");
      assert.equal(await p.run("return document.querySelectorAll('main img, main script').length;"), 0); const text = await p.run<string>("return document.querySelector('main').innerText;"); assert.doesNotMatch(text, /human@|undefined|\[object|\/private\/|gate:one|@build/, g); seen.add(partsOf(g).key);
      if (partsOf(g).round === 2 && partsOf(g).key === "1-concept") assert.ok(text.includes(BAD), "the note stands there as it was written");
      if (["gate0", "2-architecture", "6-review", "9-pr"].includes(partsOf(g).key)) await look(g);
      await onPage(p, g); decided++; after = g; if (n === 1) await look("decided");
      if (n === 5) { await o.next("one", after); await o.end(); o = await own("web"); }
      if (n === 6) { await goTo(p, o, at, "document.querySelector('.track')"); await look("now"); await goTo(p, o, "/", "document.querySelector('.thirds, .track')"); }
    }
    assert.equal(decided, 14); assert.equal(seen.size, 12);
    await goTo(p, o, `${at}feature#/one`, "document.querySelector('.gates')"); await look("feature"); assert.ok((await p.run<string>("return document.querySelector('main').innerText;")).includes(BAD)); await goTo(p, o, `${at}feature#/one/entries`, `${button("Check it now")}`); await p.run(`${button("Check it now")}.click();`); await p.until("/None is missing/.test(document.querySelector('main').textContent)"); await p.run(`${button("Read entry by entry")}.click();`); await p.until("document.querySelectorAll('main details').length > 20");
    for (const [path, ready] of [["/records", "document.querySelector('table')"], ["/coming-back", "document.querySelector('.stat-row')"], [`${at}record`, "document.querySelector('table')"], [`${at}roadmap`, "/Planned features/.test(document.querySelector('main').textContent)"], [at, "/Nothing is worked on/.test(document.querySelector('h1').textContent)"]] as const) { await goTo(p, o, path, ready); await look(path); }
    // r61 T035: an answer of the director points at an entry, which opens in the record and says why it is there
    await goTo(p, o, `${at}record#/entry/9`, "document.querySelector('main details[open]')"); assert.match(await p.run("return document.querySelector('main details[open] summary').textContent;"), /^9\b/); await p.run("[...document.querySelectorAll('main details[open] a')].find((a) => a.textContent === 'Why is it there?').click();"); await p.until("/Why did this happen/i.test(document.querySelector('main').textContent) && /after entry 9\\./.test(document.querySelector('.past').textContent)"); await look("an entry");
    assert.deepEqual(found, []); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !e.endsWith("/api/place/open")).filter((e) => !/ERR_(?:CONNECTION|INCOMPLETE|EMPTY)|favicon\.ico/.test(e)), []); assert.ok(p.requests.every((u) => u.startsWith("http://127.0.0.1:") || u.startsWith("about:")), p.requests.join("\n"));
  });
  await o.end(); const [a, b] = [await shape(t.store, "one"), await shape(o.store, "one")]; assert.ok(a.length > 60); assert.deepEqual(b.filter((e) => !a.includes(e)), []); assert.deepEqual(a.filter((e) => !b.includes(e)), []); assert.equal(b.length, a.length);
}));

test("ten gates that wait are there after a restart and are all decided; the rest is handed over, ended, sent back, and what a person wants to hear of is kept", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => place(async ({ own }) => {
  let o = await own("ten"); const names = Array.from({ length: 10 }, (_x, i) => `part-${i}`); for (const n of names) { await o.admit(n); await o.next(n); }
  await o.end(); o = await own("ten");
  await withChrome(`http://127.0.0.1:${o.port}/?secret=${o.secret}`, async (p) => {
    await p.until("document.querySelector('.nav-rail__host')"); const at = `/f/${await p.run<string>("return window.kiln.factory;")}/`, links = `[...document.querySelectorAll("main a")].filter((a) => /gate0/.test(decodeURIComponent(a.hash)))`;
    const open = (g: string): Promise<void> => goTo(p, o, `${at}gate#/${encodeURIComponent(g)}`, "document.querySelector('input[name=move]')");
    await goTo(p, o, "/needs", `${links}.length === 10`); assert.match(await p.run("return document.querySelector('h1').textContent;"), /^(Ten|10) things wait/i);
    for (let left = 10; left > 0; left--) {
      await goTo(p, o, "/needs", `new Set(${links}.map((a) => a.hash)).size === ${left}`); const g = await p.run<string>(`return decodeURIComponent(${links}[0].hash).slice(2);`); await p.run(`document.body.dataset.old = "1"; ${links}[0].click();`).catch(() => {}); await p.until("!document.body.dataset.old && document.querySelector('input[name=move]')"); await onPage(p, g);
    }
    for (const n of names) assert.ok((await showRecord(o.store)).some((e) => e.type === "move.committed" && e.subject.startsWith(`gate:${n}:gate0`) && e.actor === ME), n);
    // one of them goes on until the Specification is approved; the others wait at Concept
    let after = "gate:part-0:gate0:1"; for (;;) { const g = (await o.next("part-0", after)).openGate.gateId as string, { key } = partsOf(g); if (key === "4-plan") break; await open(g); if (key === "2-architecture") { await p.run("document.querySelector('input[name=move][value=approve]').click();"); await p.run("document.querySelector('form button[type=submit]').click();"); await p.until("/is decided/.test(document.querySelector('h1').textContent)"); } else await onPage(p, g); after = g; }
    await goTo(p, o, at, `/Hand over the rest/.test(document.querySelector("main").textContent)`);
    const say = async (first: string, then: string): Promise<void> => { await p.run(`${button(first)}.click();`); await p.until(button(then)); await p.run(`${button(then)}.click();`); };
    await say("Hand over the rest…", "Hand it over"); await p.until(button("End it")); assert.ok((await showRecord(o.store)).some((e) => e.type === "delegation.armed" && e.actor === ME)); await p.run(`${button("End it")}.click();`); await p.until(`/you ended it\\. A feature can be handed over once/i.test(document.querySelector("main").textContent)`);
    await p.run(`const m = [...document.querySelectorAll("main details")].find((d) => /Send it back/.test(d.textContent)); m.open = true; const s = m.querySelector("select"); s.value = [...s.options].find((o) => o.textContent === "Concept").value; s.dispatchEvent(new Event("change", { bubbles: true })); m.querySelector("textarea, input[type=text]").focus();`); await p.type(BAD);
    // what happens elsewhere at this moment renews the page, but it does not take the question away
    await p.run(`${button("Send back…")}.click();`); await p.until(button("Send it back")); await o.admit("late"); await o.next("late"); await new Promise((r) => setTimeout(r, 1200)); assert.equal(await p.run(`return !!${button("Send it back")};`), true); await p.run(`${button("Send it back")}.click();`);
    await p.until(`/late/.test(document.querySelector("main").textContent)`);
    const moved = await o.next("part-0", "gate:part-0:4-plan:1"); assert.match(moved.openGate.gateId, /1-concept/); assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0);
    await goTo(p, o, at, `[...document.querySelectorAll("main summary")].some((s) => /Notify me about/.test(s.textContent))`);
    await p.run(`const d = [...document.querySelectorAll("main details")].find((d) => /Notify me about/.test(d.textContent)); d.open = true; const c = [...d.querySelectorAll("input")].find((i) => /Merge/.test(i.closest("label").textContent)); if (!c.checked) c.click(); [...d.querySelectorAll("button")].find((b) => b.textContent === "Save").click();`); await new Promise((r) => setTimeout(r, 500));
    await o.end(); o = await own("ten"); await goTo(p, o, at, `[...document.querySelectorAll("main details input")].some((i) => /Merge/.test(i.closest("label")?.textContent ?? "") && i.checked)`);
    assert.deepEqual(p.dialogs, []);
  });
}));

test("a gate is handed to another Decider on its page, which says to whom, by whom and when", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => place(async ({ dir, own }) => {
  writeFileSync(join(dir, "config", "workshop.yaml"), `name: w\nowner: ${ME}\nroster:\n  - person: ${ME}\n    roles: [Decider]\n  - person: human@mara\n    roles: [Decider]\n`); const o = await own("hand"); await o.admit("one"); const id = (await o.next("one")).openGate.gateId as string;
  await withChrome(`http://127.0.0.1:${o.port}/?secret=${o.secret}`, async (p) => {
    await p.until("document.querySelector('.nav-rail__host')"); await goTo(p, o, `/f/${await p.run<string>("return window.kiln.factory;")}/gate#/${encodeURIComponent(id)}`, button("Hand it over")); assert.deepEqual(await p.run("return [...document.querySelectorAll('main select[aria-label=Whom] option')].map((x) => x.textContent);"), ["mara"]);
    for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${w} ${dark}`); } await p.look(1280, false);
    await p.run(`${button("Hand it over")}.click();`); await p.until(`/You handed it to mara on /.test(document.querySelector("main").textContent)`); assert.ok(await p.run("return !!document.querySelector('input[name=move]');"), "whoever could decide still can");
    assert.deepEqual((await showRecord(o.store)).filter((e) => e.type === "gate.hand-over").map((e) => [e.actor, e.subject, (e.data as any).to]), [[ME, id, "human@mara"]]); assert.deepEqual(p.dialogs, []);
  });
}));
test("a gate that is opened while its factory still starts goes on by itself, also when the frame knew before the page that it runs", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  let asked = 0; const web = await startWebServer({ secret: "test-secret", routes: [quietEvents, { path: "/gate/read", handle: (_q, r) => {
    r.writeHead(++asked < 3 ? 503 : 200, { "content-type": "application/json" }).end(JSON.stringify(asked < 3 ? { error: "this factory is not running" } : { state: "decided", gate: "Concept", feature: "one", name: "Renewals", round: 1, by: "you", move: "approved", at: 1 }));
  } }] });
  try { await onDoor(`http://127.0.0.1:${web.port}`, "test-secret", "f/shop/gate#/gate%3Aone%3A1-concept%3A1", async (p) => { await p.until("/Concept is decided/.test((document.querySelector('h1') || {}).textContent)"); assert.equal(asked, 3); }); } finally { await web.stop(); }
});
