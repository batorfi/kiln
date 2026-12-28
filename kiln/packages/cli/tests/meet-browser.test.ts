// r66 T025 to T027 (US1 to US4, designs f1 to f6): what other features have to do with this one, in a real browser. The board, Git and the commands are real. Only the models and the other factory are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { means } from "#bench/spike/contained.ts";
import type { OthersApi } from "#durable/types.ts";
import { othersOn } from "#server/board-port.ts";
import { startWebServer } from "#server/http.ts";
import { GateService } from "../src/gate-service.ts";
import { meeting } from "../src/meet-commands.ts";
import { paper } from "../src/gate-paper-commands.ts";
import { branch } from "../../workshop/tests/support/pairs.ts";
import { roadmapGate } from "../../durable/tests/walk/support-child/roadmap.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { startChannel } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { onPage, quietEvents, realEvents } from "./support/door.ts";
import { git, put, type Shop } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";
import { shot } from "./support/shot.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), skip = !CHROME ? "there is no Chrome on this machine" : means() === null ? "commands cannot be shut in on this machine" : false;
type Row = Parameters<OthersApi["tell"]>[0][number];
const row = (x: Partial<Row>): Row => ({ feature: "vouchers", title: "Vouchers", branch: "v", head: null, base: "b", baseName: "main", documents: "specs/002-vouchers", gate: "@build", gateName: "Implementation", place: 8, places: 12, round: 1, state: "working", task: 4, of: 9, built: false, planned: [], changed: [], began: Date.now(), since: Date.now(), at: Date.now(), ...x } as Row);
interface On { b: Built & Shop; p: Page; tell(rows: Row[]): Promise<void>; has(words: string[], not?: string[]): Promise<string>; until(words: string): Promise<void>; click(key: string): Promise<void>; look(name: string): Promise<void>; term(sub: "wait" | "try-together", ...a: string[]): Promise<{ code: number; text: string }>; read(...a: string[]): Promise<string> }
async function on(o: Parameters<typeof toMerge>[1] & object, first: (b: Built & Shop, tell: On["tell"]) => Promise<void>, run: (x: On) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k66b-"))), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"), store = join(dir, "s"), found: string[] = []; mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  let b: (Built & Shop) | undefined, web: Awaited<ReturnType<typeof startWebServer>> | undefined, theirs: ReturnType<typeof othersOn> | undefined;
  try {
    b = await toMerge(dir, { host: false, ...o, board: { hostDir, store } }); const { f, repo } = b; theirs = othersOn({ hostDir, store: join(dir, "other"), factory: "shop-web", repo }); const tell: On["tell"] = (rows) => theirs!.tell(rows, true); await first(b, tell);
    const g = new GateService({ f, storeDir: store, hostDir, configDir, repoPath: repo, me: () => "human@anna" }), gate = o.to === "roadmap" ? await roadmapGate(f) : (await f.walks.next("retry")).openGate!.gateId; web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), realEvents(f, store)] });
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(gate)}`, async (p) => {
      const text = (): Promise<string> => p.run<string>("return document.querySelector('main').innerText;"), wait = (js: string): Promise<void> => p.until(js).catch(async (e) => { throw new Error(`${js}: ${e.message}\n${JSON.stringify(p.errors)}\n${(await text()).slice(0, 5000)}`); }) as Promise<void>, of = { store, me: "human@anna", hostDir };
      await wait("document.querySelector('h1') && document.querySelector('.card')");
      await run({ b: b!, p, tell, until: (w) => wait(`document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(w.toLowerCase())})`),
        has: async (words, not = []) => { const t = await text(); for (const w of words) assert.ok(t.toLowerCase().includes(w.toLowerCase()), `${w}\n${t}`); for (const w of not) assert.ok(!t.toLowerCase().includes(w.toLowerCase()), `not: ${w}\n${t}`); assert.doesNotMatch(t, /human@|undefined|\[object|NaN/); assert.ok(!t.includes(dir), "no place of this machine"); return t; },
        click: async (key) => { const at = `document.querySelector(${JSON.stringify(`[data-key="${key}"]`)})`; await wait(`${at} && !${at}.disabled`); await p.run(`const b = ${at}; if (b.tagName === "DETAILS") b.querySelector("summary").click(); else { b.focus(); b.click(); }`); },
        look: async (name) => { for (const [w, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(w, dark); await new Promise((r) => setTimeout(r, 120)); found.push(...(await p.run<string[]>(AUDIT)).map((x) => `${name} ${w} ${dark}: ${x}`)); if (await p.run<boolean>("return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;")) found.push(`${name} ${w}: wider than the window`); } await shot(p, name); await p.look(1440, false); },
        term: (sub, ...a) => meeting({ client: f as never, ...of, name: "shop" }, sub, a), read: async (...a) => { const r = await paper({ client: f as never, ...of } as never, "read", a); assert.equal(r.code, 0, r.text); return r.text; } });
      assert.deepEqual(p.errors.filter((x) => !/40[49] |422 /.test(x)), []);
    }); assert.deepEqual(found, []);
  } finally { await web?.stop(); await b?.f.close().catch(() => {}); (theirs as { close(): void } | undefined)?.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const RETRY = { path: "src/retry.mjs", task: { n: 7, title: "Take a voucher", built: null } };

test("Roadmap: what else is under way in the project is said before anything begins", { skip, timeout: 90_000 }, () => on({ to: "roadmap" }, async (_b, tell) => tell([row({ changed: ["src/checkout/pay.mjs"], planned: [RETRY] }), row({ feature: "secret", title: null, planned: [], changed: ["src/hidden.mjs"], task: null, of: null })]), async ({ until, has, look }) => {
  await until("Under way in the same project"); await has(["Vouchers", "shop-web", "Implementation, with task 4 of 9", "src/checkout", "Another feature", "compares them when its design is there"]); await look("f1-under-way");
}));

test("Work plan: the files that both change, a file that needs no warning, and a wait that ends by itself", { skip, timeout: 120_000 }, () => on({ to: "4-plan" }, async (b, tell) => { const head = branch(b.repo, "v", { "src/retry.mjs": "// theirs <b>now</b>\nexport const voucher = 1;\n" }); await tell([row({ planned: [RETRY], changed: ["src/retry.mjs", "src/voucher.mjs"], head, base: git(b.repo, "rev-parse", "main") })]); }, async ({ b, p, tell, until, has, click, look, term, read }) => {
  await until("“Vouchers” changes a file of this one too"); await has(["Meets another feature", "It is in the factory shop-web, at Implementation, with task 4 of 9.", "src/retry.mjs", "Task 1: Try again after a wait", "not begun", "Task 7: Take a voucher", "The files of one other feature were compared", "Let it wait for “Vouchers”", "Decides nothing."]); await look("f2-meets");
  const other = await p.run<string>(`return [...document.querySelectorAll("[data-key^='wait:']")][0].dataset.key.slice(5);`); await click(`theirs:${other}:src/retry.mjs`); await until("+ export const voucher = 1;"); await has(["// theirs <b>now</b>"]); assert.equal(await p.run("return document.querySelectorAll('main ins b').length;"), 0, "it is text"); await look("f2-changed");
  assert.match(await read(), /! src\/retry\.mjs is changed by "Vouchers" too \(shop-web, task 7, changed in its branch\)\. Here: task 1, not begun\./);
  await click(`quiet:${other}:src/retry.mjs`); await until("No other feature changes a file of this one"); await has(["needs no warning in this project"], ["Let it wait"]); await click("quiet"); await click("warn:src/retry.mjs"); await until("“Vouchers” changes a file of this one too");
  // what a person writes stays while the page looks by itself
  await p.run(`const t = document.querySelector("main textarea"); if (t) { t.value = "half a sentence"; t.dispatchEvent(new Event("input", { bubbles: true })); }`);
  await click(`wait:${other}`); await until("This gate waits for “Vouchers”"); await has(["Waits for a feature", "It waits for “Vouchers”", "Is at", "Implementation, gate 8 of 12", "Both change", "Nothing is decided.", "Do not wait any longer"]); await p.until(`!document.querySelector('.nav-rail a[href="/needs"] .nav-rail__badge')`); await look("f3-waits"); assert.equal((await b.f.walks.next("retry")).openGate!.gateKey, "4-plan", "nothing is decided");
  await click("wait-end"); await until("Let it wait for “Vouchers”"); await has([], ["This gate waits for"]);
  const t = await term("wait", "--for", "Vouchers"); assert.equal(t.code, 0, t.text); assert.match(t.text, /^Nothing is decided\. This gate comes back when “Vouchers” is merged, dropped or stopped\./); assert.equal((await term("wait", "--for", "nothing")).code, 1); assert.equal((await term("wait")).code, 2); await until("This gate waits for “Vouchers”"); assert.match(await read(), /‖ It waits for “Vouchers” \(shop-web\)/);
  put(b.repo, { "src/retry.mjs": "export const voucher = 1;\n" }); git(b.repo, "add", "."); git(b.repo, "commit", "-qm", "Vouchers"); await tell([row({ state: "merged", built: true, planned: [RETRY], changed: ["src/retry.mjs"], head: git(b.repo, "rev-parse", "v"), base: git(b.repo, "rev-parse", "main~1") })]);
  await until("“Vouchers” is in main since"); await has(["Main was brought into this feature, and no line conflicts.", "src/retry.mjs looks different from when the plan was written. Task 1 changes it."], ["This gate waits for"]); await look("f3-back");
}));

test("Merge: a feature that fits alone and not with another one is named, with the places, and can be tried again", { skip, timeout: 150_000 }, () => on({ turn: (t) => { if (t.role === "plan-writer") put(t.docs, { "tasks.md": "# Tasks: Retry\n\n- [ ] T001 Try again after a wait, in `src/retry.mjs` and `tests/retry.test.mjs` (FR-001)\n" }); if (t.role === "worker") put(t.at, { "src/retry.mjs": 'import { pay } from "./pay.mjs";\nexport const retry = (n) => pay(n);\n', "tests/retry.test.mjs": 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { retry } from "../src/retry.mjs";\ntest("it tries", () => assert.equal(retry(3).ok, true));\n' }); return undefined; } }, async (b, tell) => {
  const base = git(b.repo, "rev-parse", "main"), done = { gate: "7-verification", gateName: "Verification", place: 10, built: true, task: null, of: null, base }, head = branch(b.repo, "v", { "src/pay.mjs": 'export const pay = (amount, code) => {\n  if (!code) throw new Error("a code is missing");\n  return { amount, ok: true };\n};\n', "tests/pay.test.mjs": 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { pay } from "../src/pay.mjs";\ntest("it pays", () => assert.equal(pay(3, "A").ok, true));\n' }), fits = branch(b.repo, "h", { "src/help.mjs": "export const help = 1;\n" });
  await tell([row({ ...done, head, changed: ["src/pay.mjs", "tests/pay.test.mjs"] }), row({ ...done, feature: "help", title: "Help pages", branch: "h", head: fits, changed: ["src/help.mjs"] })]);
}, async ({ b, p, until, has, click, look, term, read }) => {
  await until("Together with other features"); await until("They fit"); await until("With “Vouchers”: node --test tests/"); await has(["It fails with both", "This command passes in “Vouchers” alone, and in this feature alone.", "a code is missing", "What the two have to do with each other", "pay", "src/pay.mjs:1", "src/retry.mjs:", "KILN does not say which one goes first.", "Let it wait for “Vouchers”", "No branch is changed."], ["Let it wait for “Help pages”"]); await look("f5-together");
  const said = await read("together"); assert.match(said, /✕ "Vouchers" \(shop-web, at Verification\): it fails with both/); assert.match(said, /✓ "Help pages"/); assert.match(said, /pay {3}here: newly uses it/);
  const id = await p.run<string>(`return document.querySelector("[data-key^='wait:']").dataset.key.slice(5);`), was = await p.run<string>("return document.querySelector('main').innerText;"); await click(`again:${id}`); await p.until(`/Runs|Is tried next/.test(document.querySelector("main").innerText)`); await until("With “Vouchers”: node --test tests/"); assert.ok(was);
  const t = await term("try-together", "--with", "shop-web/vouchers"); assert.equal(t.code, 0, t.text); assert.equal(git(b.repo, "status", "--porcelain"), "", "no branch was changed");
}));

test("the Factories page: each meeting once, and who waits for whom; a restricted feature has no name", { skip }, () => workshop((w) => atDoor(w, async (a) => {
  const repo = join(w.dir, "shop"); mkdirSync(repo); put(repo, { "a.txt": "a" }); git(repo, "init", "-q", "-b", "main"); git(repo, "add", "."); git(repo, "commit", "-qm", "a");
  const mine = othersOn({ hostDir: w.hostDir, store: w.store, factory: "billing", repo }), other = othersOn({ hostDir: w.hostDir, store: join(w.dir, "other"), factory: "shop-web", repo });
  try {
    await withChrome(`http://127.0.0.1:${a.door.port}/?secret=${a.door.secret}`, async (p) => {
      await p.until("document.querySelector('h1')"); assert.ok(!(await p.run<string>("return document.querySelector('main').innerText;")).toLowerCase().includes("where features meet"));
      await mine.tell([row({ feature: "retry", title: "Retry a payment", planned: [RETRY, { path: "package.json", task: null }], gate: "4-plan", gateName: "Work plan" })], true); await other.tell([row({ planned: [], changed: ["src/retry.mjs"] }), row({ feature: "x", title: null, changed: ["package.json"] })], true); await mine.wait("retry", { store: join(w.dir, "other"), feature: "vouchers" });
      await p.run("location.reload();").catch(() => {}); await p.until(`document.querySelector("main") && /where features meet/i.test(document.querySelector("main").innerText)`); const t = await p.run<string>("return document.querySelector('main').innerText;");
      for (const x of ["src/retry.mjs", "Retry a payment", "Vouchers", "billing, task 7", "shop-web, changed in its branch", "billing waits for shop-web", "package.json", "Another feature", "3 features of the project"]) assert.ok(t.toLowerCase().includes(x.toLowerCase()), `${x}\n${t}`);
      for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${width}`); assert.ok(!(await p.run<boolean>("return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;")), `wider than ${width}`); } await shot(p, "f4-factories"); assert.deepEqual(p.errors.filter((x) => !/favicon/.test(x)), []);
    });
    // a factory that runs takes the word that a file needs no warning, from the page of all factories
    const got: object[] = [], behind = await startWebServer({ secret: "behind", routes: [quietEvents, { path: "/gate/act", method: "POST", handle: async (q: any, r: any) => { let t = ""; for await (const c of q) t += c; got.push(JSON.parse(t)); r.writeHead(200, { "content-type": "application/json" }).end("{}"); } } as never] }), channel = await startChannel(channelSocketPath(w.store), { ready: () => true, webDoor: () => ({ factoryId: "billing", port: behind.port, secret: "behind" }) } as never);
    try { await atDoor(w, (n) => withChrome(`http://127.0.0.1:${n.door.port}/?secret=${n.door.secret}`, async (p) => { const b = `[...document.querySelectorAll("main button")].find((x) => x.getAttribute("aria-label") === "package.json needs no warning")`; await p.until(b); await p.run(`${b}.click();`); for (let i = 0; i < 100 && got.length === 0; i++) await new Promise((r) => setTimeout(r, 50)); const { key, ...rest } = got[0] as { key: string }; assert.ok(key); assert.deepEqual(rest, { act: "no-warning", path: "package.json", on: true }); })); } finally { await channel.close(); await behind.stop(); }
    const { body } = await a.get("/factories/meetings"); assert.equal(body.meetings.length, 2); assert.ok(!JSON.stringify(body).includes(w.dir), "no place of this machine is sent");
  } finally { mine.close(); other.close(); }
})));
