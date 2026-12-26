// r36 T018, T019, T020 (designs 2, 2b, 2c, 2d, 1b and 7): Insights in the Chrome of this machine and in the terminal, from the same records: the same numbers, each leading to its cases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { WorkshopStore } from "#server/factory-registry.ts";
import { openDoor } from "#server/door/door.ts";
import { usually } from "../src/insight-commands.ts";
import { pageFiles } from "../src/front-door.ts";
import { ME, min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "./support/chrome.ts";

const skip = CHROME ? false : "no Chrome on this machine", BEN = "human@ben", run = promisify(execFile), MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url)), DAY = 1440;
const base = Math.floor((Date.now() - T0) / min) - 60 * DAY, text = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;");
/** A feature that began `day` days into the two months before now, with every number easy to work out. */
function made(n: number, day: number): { s: Story; asks: object[] } {
  const a = base + day * DAY, s = new Story(`feature-${n}`), asks: object[] = [], back = n % 3 === 0, model = n % 4 === 0 ? "far-model" : "gemma4:12b", judge = (at: number): number => { const u = s.begin(at, "judge:6-review:1", true); s.lane(at, u, true).lane(at + 6, u, false).put(at + 6, "unit.settled", { unit: u, label: "judge:6-review:1", owner: "task:1", role: "code-reviewer", model, verdict: back ? "objection" : "approve", findings: back ? 2 : 0 }, { subject: `unit:${u}` }); asks.push({ role: "code-reviewer", servedModel: model, locality: n % 4 === 0 ? "remote" : "local", row: s.feature, unit: u, ms: 5000, tokens: { input: 900, output: 100 }, costUsd: n % 4 === 0 ? 0.21 : 0, at: at + 5 }); return at + 6; };
  s.gate(a, a + 5, "gate0").admit(a + 5, { "2a-experience": n % 2 === 0, "6a-ui-review": n < 3 }); if (n % 5 === 0) s.put(a + 6, "delegation.armed", { of: "g", by: ME, at: "x" }); s.step(a + 6, a + 40, "author:3-spec:1").gate(a + 40, a + 40 + 60 + n * 10, "3-spec", "approve", n % 5 === 0 ? "delegation:d1" : ME);
  let t = judge(a + 600); s.gate(t, t + 120 + n * 5, "6-review", back ? "revise" : "approve", n % 2 ? BEN : ME); t += 120 + n * 5; if (back) { s.back(t, "6-review", "@build", ["6-review"], "revise").step(t, t + 60, "worker:6-review:2"); s.gate(t + 70, t + 100, "6-review"); t += 100; }
  s.put(t + 1, "walk.fix-round", { kind: "mitigate", n: 1, cap: 2, verdict: "fail", pass: 1 }).gate(t + 10, t + 50, "7-verification").gate(t + 60, t + 70 + (n % 4) * DAY, "9-pr"); return { s: s.put(t + 71 + (n % 4) * DAY, "walk.completed", { approved: [] }), asks };
}
async function workshop(use: (w: { dir: string; host: string; list: { id: string; name: string; store: string }[]; add(id: string, name: string, ...m: { s: Story; asks: object[] }[]): Promise<void> }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k36-insights-"))), host = join(dir, "host"), list: { id: string; name: string; store: string }[] = []; mkdirSync(host); const w = new WorkshopStore(host);
  try { await use({ dir, host, list, add: async (id, name, ...m) => { const store = join(dir, id); if (m.length) await write(store, ...m.map((x) => x.s)); else mkdirSync(store); w.registerFactory(id, store, name, 1); list.push({ id, name, store }); for (const x of m) for (const { at, ...data } of x.asks as { at: number }[]) appendFileSync(join(host, "events.jsonl"), `${JSON.stringify({ seq: 1, type: "model.request-settled", subject: `factory:${id}`, time: new Date(T0 + at * min).toISOString(), actor: "system", data: { ...data, factory: id } })}\n`); } }); } finally { w.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}

test("Insights: every tab, a number and its cases, few features, none, a record that is left out; wide, dark and narrow; and nothing is written", { skip }, () => workshop(async ({ dir, host, list, add }) => {
  await add("shop", "orders-api", ...Array.from({ length: 24 }, (_x, n) => made(n, n * 2))); await add("pay", "billing", made(30, 40), made(31, 41)); await add("gone", "inspections"); const before = readdirSync(host).filter((f) => !/front-door|sqlite/.test(f)).sort();
  const door = await openDoor({ dir: host, hostDir: host, me: () => ME, alone: false, factories: () => list, files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) });
  try {
    await withChrome(`http://127.0.0.1:${door.port}/insights?secret=${door.secret}`, async (p) => {
      const go = async (hash: string, until: string): Promise<void> => { await p.run(`document.querySelector('main h1').dataset.old = "1"; location.hash = ${JSON.stringify(hash)};`); await p.run("await new Promise((r) => setTimeout(r, 30));").catch(() => {}); await p.until(until); };
      const sound = async (what: string): Promise<void> => { for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${what} at ${w}${dark ? ", dark" : ""}`); await pictured(p, `${what}${w === 390 ? "" : dark ? "-dark" : "-wide"}`, w); } await p.look(1280, false); };
      await p.until("document.querySelector('.stat-row')"); let t = await text(p); assert.match(t, /26 merged/i); assert.match(t, /inspections is left out\.\s+It has no record yet\. 2 other factories are counted\./); assert.match(t, /Only you see this\. KILN shows no figures about other people\./); assert.match(t, /UI review\s+3 of 26 \(12%\)/); assert.doesNotMatch(t, /\bben\b|human@/i);
      assert.equal(await p.run("return document.querySelectorAll('.dots a').length;"), 26); await sound("gates");
      // a number leads to exactly its cases
      const link = await p.run<string[]>("const a = [...document.querySelectorAll('section[aria-label=\"How often a gate sends work back\"] tr')].find((r) => r.innerText.startsWith('Code review')).querySelector('.num a'); return [a.innerText, a.getAttribute('href')];"); const [, hits, all] = /^(\d+) of (\d+)/.exec(link[0]!)!.map(Number); assert.deepEqual([hits, all], [9, 35]);
      await go(link[1]!, "/What this counts/i.test(document.querySelector('main').innerText)"); assert.equal(await p.run("return document.querySelectorAll('main .plain tbody tr').length;"), all); assert.match(await text(p), /9 of 35 decisions \(26%\), in the last 90 days, in 2 factories\./); assert.match(await text(p), /a colleague/); await sound("cases");
      await p.run("[...document.querySelectorAll('.tabs a')].find((a) => /^Sent back/.test(a.textContent)).click();"); await p.until(`document.querySelectorAll('main .plain tbody tr').length === ${hits}`); assert.ok(await p.run("return [...document.querySelectorAll('main .plain a')].some((a) => /^\\/f\\/shop\\/record#\\/entry\\/\\d+$/.test(a.getAttribute('href')));"));
      for (const [tab, says] of [["time", "How long KILN works towards a gate"], ["models", "The same role on two models"], ["judges", "How often a judge objects"], ["not", "Findings that proved right"]] as const) { await go(`#tab=${tab}`, `document.querySelector('.tabs a[aria-current]') && document.querySelector('main').innerText.toLowerCase().includes(${JSON.stringify(says.toLowerCase())})`); t = await text(p); assert.doesNotMatch(t, /undefined|NaN|\[object|human@/); await sound(tab); }
      // as a table, by keyboard, and the choice stays under the hand
      await go("#tab=gates", "document.querySelector('.stat-row')"); await p.run("const b = document.querySelector('[data-key=\"as-gate-wait\"]'); b.focus(); b.click();"); assert.equal(await p.run("return document.activeElement.getAttribute('data-key');"), "as-gate-wait"); assert.match(await p.run("return document.querySelector('section[aria-label=\"How long a gate waits\"] table.plain').innerText;"), /Code review[\s\S]*35/); await p.run("document.querySelector('[data-key=\"as-dots\"]').click();"); assert.match(await text(p), /IT TOOK|It took/); await sound("tables");
      // one factory with two features: no rate, but the features
      await p.run("const s = document.querySelector('[data-key=factory]'); s.value = 'pay'; s.dispatchEvent(new Event('change'));"); await p.until("/Not many cases yet/i.test(document.querySelector('main').innerText)"); t = await text(p); assert.match(t, /Two|2 features/); assert.doesNotMatch(t, /%/); assert.equal(await p.run("return document.querySelectorAll('.tabs').length;"), 0); await sound("few");
      await p.run("const s = document.querySelector('[data-key=factory]'); s.value = 'gone'; s.dispatchEvent(new Event('change'));"); await p.until("/No numbers yet/i.test(document.querySelector('main').innerText)"); await sound("none"); await go("#of=nothing&group=x", "/no such measure/.test(document.querySelector('main').innerText)");
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of 404/.test(e)), []); assert.ok(p.requests.every((u) => u.startsWith("http://127.0.0.1:") || u.startsWith("about:")));
    });
    assert.deepEqual(readdirSync(host).filter((f) => !/front-door|sqlite/.test(f)).sort(), before);
    // the terminal says the same
    const kiln = async (...a: string[]): Promise<{ out: string; err: string; code: number }> => { try { const r = await run(process.execPath, [MAIN, "insights", ...a, "--host-dir", host, "--config-dir", join(dir, "config")]); return { out: r.stdout, err: r.stderr, code: 0 }; } catch (e) { const x = e as { stdout: string; stderr: string; code: number }; return { out: x.stdout, err: x.stderr, code: x.code }; } };
    const [gates, cases, few, every, odd, days, none] = await Promise.all([kiln("gates"), kiln("gates", "--cases", "code review"), kiln("--in", "billing"), kiln(), kiln("people"), kiln("--days", "7"), kiln("--cases", "Nobody")]);
    assert.equal(gates.code, 0, gates.err); assert.match(gates.out, /^2 factories, in the last 90 days: 26 features begun, 26 merged/); assert.match(gates.out, /inspections is left out: It has no record yet/); assert.match(gates.out, /Code review +9 of 35 +26%/); assert.doesNotMatch(gates.out, /ben\b|human@|Judges and fixes/); assert.match(cases.out, /Code review: How often a gate sends work back/); assert.equal([...cases.out.split("How often a gate sends work back")[1]!.split("\n\n")[0]!.matchAll(/ entry \d+/g)].length, 35);
    assert.match(few.out, /KILN shows them one by one/); assert.doesNotMatch(few.out, /%/); assert.match(every.out, /Never as a winner[\s\S]*Not measured[\s\S]*KILN does not watch you read/); assert.deepEqual([odd.code, days.code, none.code], [2, 2, 1]); assert.match(odd.err, /usage: kiln insights/);
    // after a brief: the workshop where it is named, else the factory of the gate alone, and nothing where nobody decided there
    const [wide, one, nobody, away] = await Promise.all([usually(list[0]!.store, "6-review", host, join(dir, "config")), usually(list[1]!.store, "6-review"), usually(list[0]!.store, "1-concept", host, join(dir, "config")), usually(join(dir, "nowhere"), "6-review")]);
    assert.match(wide, /Good to know, only for your information\n  Code review in this workshop waits 2 h \d\d \(the middle of 35 cases\)\. It sent work back in 9 of 35 cases\./); assert.match(one, /Code review was decided 3 times in this factory so far: feature-31, approved; feature-30, approved; feature-30, asked for a revision\./); assert.deepEqual([nobody, away], ["", ""]);
  } finally { await door.close(); }
}));
