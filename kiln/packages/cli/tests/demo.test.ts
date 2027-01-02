// r32 T023 to T025 (FR-016 to FR-019, SC-007, designs p2, p3): the demo: fetched after a yes, to read and for nothing else, and removed without a trace. GitHub is played on this machine.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { PASSED } from "#server/door/pass-on.ts";
import { DEMO_FACTORY, DEMO_HOST, storyAt } from "#server/door/demo.ts";
import { featureRecord } from "#server/records.ts";
import { release } from "#record/release.ts";
import { playReleases } from "../../../release/tests/support/played-releases.ts";
import { leaksIn } from "../../../release/demo.ts";
import { DemoService, openDemo, takeDemo } from "../src/demo.ts";
import { setupRoom } from "./support/setup-room.ts";
import { AUDIT, CHROME, pictured, withChrome } from "./support/chrome.ts";

const PACKED = join(import.meta.dirname, "../../../fixtures/demo/kiln-demo.tgz"), MAIN = join(import.meta.dirname, "../src/main.ts"), V = release().version;
const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32demo-")), shop = join(dir, "shop"), whole = readFileSync(PACKED); mkdirSync(join(shop, V), { recursive: true });
const put = (bytes: Buffer): void => { writeFileSync(join(shop, V, `kiln-demo-${V}.tgz`), bytes); }, file = (name: string, d: Buffer) => ({ name, bytes: d.length, sha256: createHash("sha256").update(d).digest("hex") }); put(whole);
writeFileSync(join(shop, V, "release.json"), JSON.stringify({ schema: 1, version: V, commit: "a".repeat(40), at: "2026-12-30T10:00:00Z", form: 1, needs: { node: ">=22.19.0", system: "darwin", chip: "arm64" }, package: file(`kiln-${V}.tgz`, Buffer.from("x")), demo: file(`kiln-demo-${V}.tgz`, whole), news: [], wrong: [], withdrawn: {}, agents: {} }));
const web = await playReleases(shop, V); after(async () => { await web.close(); rmSync(dir, { recursive: true, force: true }); });
let n = 0; const demo = async (): Promise<string> => { const at = join(dir, `demo-${++n}`); await takeDemo(PACKED, at); return at; };
const files = (root: string): string[] => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name))).sort(), print = (root: string): string => files(root).filter((f) => !/sqlite-(shm|wal)$|front-door\.json$/.test(f)).map((f) => `${f} ${createHash("sha256").update(readFileSync(join(root, f))).digest("hex")}`).join("\n");
/** `kiln demo` with a home of its own. */
function run(home: string, args: string[], seen?: (out: string, end: () => void) => void): Promise<{ code: number | null; out: string; err: string }> {
  mkdirSync(home, { recursive: true }); const c = spawn(process.execPath, [MAIN, "demo", ...args], { env: { PATH: process.env.PATH, HOME: home, TMPDIR: process.env.TMPDIR, KILN_RELEASES: web.base, KILN_BROWSER: "" }, cwd: home, stdio: ["ignore", "pipe", "pipe"] }); let out = "", err = "";
  c.stdout.on("data", (d) => { out += d; seen?.(out, () => c.kill("SIGINT")); }); c.stderr.on("data", (d) => { err += d; }); return new Promise((y) => c.once("close", (code) => y({ code, out, err })));
}

test("it is a whole feature: twelve gates in order, with documents, judges, decisions, screens and what it cost, and its record is whole", async () => {
  const at = await demo(), s = storyAt(at)!; assert.deepEqual(s.gates.map((g) => g.name), ["Roadmap", "Concept", "Architecture", "Experience design", "Specification", "Work plan", "Implementation", "Code review", "UI review", "Verification", "Documentation", "Merge"]);
  assert.ok(s.gates.every((g, i) => i === 0 || g.at > s.gates[i - 1]!.at)); const of = (key: string) => s.gates.find((g) => g.key === key)!;
  for (const k of ["1-concept", "2-architecture", "2a-experience", "3-spec", "4-plan", "8-docs", "9-pr"]) assert.ok(of(k).rounds.at(-1)!.files.length > 0, k); assert.equal(of("2a-experience").rounds[0]!.drawings.length, 3);
  assert.equal(of("3-spec").rounds.length, 2); assert.equal(of("3-spec").rounds[0]!.comments[0]!.text, "Name the holiday. Guests ask us every time."); assert.match(of("2-architecture").rounds[0]!.objections[0]!.answer!, /hours\.mjs/); assert.match(of("2-architecture").says, /1 objection/);
  assert.ok(s.numbers.person > 10 * 60_000 && s.numbers.to - s.numbers.from > 60 * 60_000); assert.ok(s.numbers.tokens > 0 && s.numbers.tests > 5 && s.numbers.files > 3);
  const r = (await featureRecord({ store: join(at, DEMO_FACTORY), feature: s.feature, factory: s.factory, hostDir: join(at, DEMO_HOST), running: false }))!; assert.equal(r.line.outcome, "merged"); assert.equal(r.archive?.trouble, null); assert.ok(r.steps.length > 20);
});

test("nothing in it is of a real person, machine or account, and it does not hold what setup saw of the machine", async () => {
  const at = await demo(), all = files(at).map((path) => ({ path, data: readFileSync(join(at, path)) })); assert.deepEqual(leaksIn(all), []);
  assert.deepEqual([...new Set(all.map((f) => f.path.split("/").slice(0, 2).join("/")))].sort(), ["demo.json", "drawings/first-page-closed.html", "drawings/first-page-holiday.html", "drawings/first-page-open.html", "factories/tea-shop", "host/courses", "host/events.jsonl", "host/traces"].filter((x) => all.some((f) => f.path.startsWith(x))).sort());
  assert.ok(statSync(PACKED).size < 2_000_000); assert.ok(leaksIn([{ path: "x", data: Buffer.from("see /Users/somebody1/shop") }]).length > 0, "the check finds one");
});

test("whatever changes something is refused, at every address of KILN, and the demo is as it was", async () => {
  const at = await demo(), before = print(at), d = await openDemo({ at }), base = `http://127.0.0.1:${d.port}`, ask = (path: string, method: string, body?: string) => fetch(base + path, { method, headers: { "x-kiln-secret": d.secret, "content-type": "application/json" }, ...(body === undefined ? {} : { body }) });
  try {
    const routes = readdirSync(join(import.meta.dirname, "../src")).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(join(import.meta.dirname, "../src", f), "utf8").matchAll(/\bact\("(\/[\w/-]+)"|path: "(\/[\w/-]+)", method: "POST"/g)].map((m) => m[1] ?? m[2]!)), posts = [...new Set([...PASSED.POST, ...routes, "/coming-back/close"])]; assert.ok(posts.length > 30, String(posts.length));
    for (const p of posts) for (const at_ of [`/api${p}`, `/f/tea-shop/api${p}`]) { const r = await ask(at_, "POST", JSON.stringify({ confirmed: true, act: "approve", gateId: "x" })); assert.equal(r.status, 403, at_); assert.match(await r.text(), /This is a demo/); }
    for (const m of ["PUT", "DELETE", "PATCH"]) assert.equal((await ask("/api/demo", m, "{}")).status, 403); assert.equal((await ask("/api/demo/remove", "POST", "{}")).status, 422); assert.ok(existsSync(at));
    for (const p of PASSED.GET) { const r = await ask(`/f/tea-shop/api${p}`, "GET"); assert.equal(r.status, 404, p); await r.text(); } for (const p of ["/api/setup", "/api/health", "/api/policy", "/api/version", "/api/needs", "/f/other/api/record/feature", "/api/demo/drawing?name=../demo.json"]) assert.equal((await ask(p, "GET")).status, 404, p);
    const s = storyAt(at)!, q = `name=${s.feature}`; for (const p of ["/api/demo", "/api/records", `/f/tea-shop/api/record/feature?${q}`, `/f/tea-shop/api/record/entries?feature=${s.feature}`, "/api/frame", "/", "/records", `/f/tea-shop/feature?${q}`, "/f/tea-shop/record"]) { const r = await ask(p, "GET"); assert.equal(r.status, 200, p); await r.text(); }
    for (const p of ["/needs", "/policy", "/setup", "/f/tea-shop/gate"]) assert.match(await (await ask(p, "GET")).text(), /not part of the demo/); assert.equal((await fetch(`${base}/api/demo`)).status, 403, "and only for who has the address");
  } finally { await d.close(); } assert.equal(print(at), before);
});

test("in the terminal: its size and a question first, then it is opened, and --remove takes it away", async () => {
  const home = join(dir, "home 1"), at = join(home, ".local/share/kiln/demo"); let r = await run(home, []); assert.equal(r.code, 1); assert.match(r.out, /0\.\d MB from github\.com\. It stands apart from your workshop/); assert.match(r.err, /nothing was fetched/); assert.ok(!existsSync(at)); assert.ok(!web.asked.some((x) => x.includes("kiln-demo")));
  r = await run(home, ["--yes"], (out, end) => { if (/Ctrl\+C ends it/.test(out)) end(); }); assert.equal(r.code, 0, r.err); assert.match(r.out, /it is what was published  ✓\nThe demo is open:\n  http:\/\/127\.0\.0\.1:\d+\/\?secret=\S+\nCtrl\+C ends it\.\n$/); assert.deepEqual(readdirSync(home), [".local"], "no workshop was made"); assert.deepEqual(readdirSync(join(home, ".local/share/kiln")), ["demo"]);
  web.down = true; try { r = await run(home, [], (out, end) => { if (/Ctrl\+C ends it/.test(out)) end(); }); assert.equal(r.code, 0, "once it is there it needs no net"); } finally { web.down = false; }
  r = await run(home, ["--remove"]); assert.equal(r.out, "The demo is removed. Nothing of it is left.\n"); assert.ok(!existsSync(at)); assert.match((await run(home, ["--remove"])).out, /There is no demo here/);
});

test("another file than the published one, a broken one, one with a link in it, no answer: each is said, and nothing is left", async () => {
  const home = join(dir, "home 2"), at = join(home, ".local/share/kiln"), left = () => (existsSync(at) ? readdirSync(at) : []);
  put(Buffer.concat([whole.subarray(0, -1), Buffer.from("x")])); try { const r = await run(home, ["--yes"]); assert.equal(r.code, 1); assert.match(r.err, /not the one that was published/); assert.deepEqual(left(), []); } finally { put(whole); }
  web.down = true; try { const r = await run(home, ["--yes"]); assert.equal(r.code, 1); assert.match(r.err, /^There is no demo for this KILN on GitHub yet\.\n$/); } finally { web.down = false; } assert.deepEqual(left(), []);
  const bad = join(dir, "bad"), made = await demo(); mkdirSync(bad); cpSync(made, join(bad, "demo"), { recursive: true }); symlinkSync("/etc/hosts", join(bad, "demo/drawings/more.html")); const { execFileSync } = await import("node:child_process"); execFileSync("tar", ["-czf", join(dir, "bad.tgz"), "-C", bad, "demo"]); await assert.rejects(takeDemo(join(dir, "bad.tgz"), join(dir, "never")), /no demo that this KILN can read/); assert.ok(!existsSync(join(dir, "never")));
  writeFileSync(join(dir, "text.tgz"), "no archive"); await assert.rejects(takeDemo(join(dir, "text.tgz"), join(dir, "never")), /could not be unpacked/); assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith("never")), []);
});

test("from setup: nothing is asked of GitHub before the press, and nothing is fetched before the size was seen", async () => {
  const at = join(dir, "from setup"), s = new DemoService({ at }), [see, act] = s.routes(), was = process.env.KILN_RELEASES; process.env.KILN_RELEASES = web.base; const from = "http://127.0.0.1:4180/setup";
  const { Readable } = await import("node:stream"), post = async (body: object): Promise<{ status: number; body: any }> => { const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { method: "POST", url: "/setup/demo", headers: {} }); let status = 0, text = ""; const res: any = { headersSent: false, writeHead: (c: number) => { status = c; return res; }, end: (t: string) => { text = t; } }; await act!.handle(req as never, res); return { status, body: JSON.parse(text) }; }; assert.equal(see!.path, "/setup/demo");
  try {
    const asked = web.asked.length; assert.equal((await post({ act: "open", word: "x", from })).status, 409); assert.equal(web.asked.length, asked); assert.equal((await post({ act: "open", from: "https://elsewhere.example/setup" })).status, 400);
    const l = await post({ act: "look" }); assert.equal(l.body.bytes, whole.length); assert.ok(!existsSync(at)); const o = await post({ act: "open", word: l.body.word, from }); assert.equal(o.status, 200, JSON.stringify(o.body)); const u = new URL(o.body.url), page = await (await fetch(`${u.origin}/api/demo`, { headers: { "x-kiln-secret": u.searchParams.get("secret")! } })).json() as { leave: string }; assert.equal(page.leave, from); assert.equal((await post({ act: "open", from })).body.url, o.body.url, "it is open once");
  } finally { await s.end(); if (was === undefined) delete process.env.KILN_RELEASES; else process.env.KILN_RELEASES = was; }
});

test("on the first page of setup: its size when it is pressed, then it is fetched, opened, and there is a way back", { skip: !CHROME }, async () => {
  let s: DemoService | null = null; const was = process.env.KILN_RELEASES; process.env.KILN_RELEASES = web.base;
  try {
    await setupRoom(async (x) => {
      await x.settled(); const from = `http://127.0.0.1:${x.door.port}/setup`, asked = web.asked.length, press = (p: { run(c: string): Promise<unknown> }, t: string) => p.run(`[...document.querySelectorAll("button")].find((b) => b.textContent === ${JSON.stringify(t)}).click()`);
      await withChrome(`${from}?secret=${x.door.secret}`, async (p) => {
        const card = `[...document.querySelectorAll(".card")].find((c) => c.getAttribute("aria-label") === "Look at a finished feature first")`; await p.until(`${card} && /How large is it/.test(${card}.innerText)`); assert.equal(web.asked.length, asked, "GitHub was not asked");
        await press(p, "How large is it?"); await p.until(`/0\\.\\d MB from github\\.com/.test(${card}.innerText)`); assert.ok(!existsSync(join(x.root, "demo")));
        for (const width of [1280, 390]) for (const dark of [false, true]) { await p.look(width, dark); assert.deepEqual(await p.run(AUDIT), [], `${width} ${dark}`); await pictured(p, `demo-setup-${width}${dark ? "-dark" : ""}`, width); }
        await press(p, "Fetch it and look"); await p.until(`document.querySelectorAll(".demo-gates li").length === 12`); assert.ok(existsSync(join(x.root, "demo"))); assert.equal(await p.run(`return document.getElementById("leave").href`), from);
        await p.run(`document.getElementById("leave").click()`); await p.until(`location.pathname === "/setup" && ${card} && /Look at it/.test(${card}.innerText)`); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
      }); await s!.end();
    }, { more: (x) => (s = new DemoService({ at: join(x.root, "demo") })).routes() });
  } finally { if (was === undefined) delete process.env.KILN_RELEASES; else process.env.KILN_RELEASES = was; }
});

test("the pages: all twelve gates with the keyboard, each page says that it is a demo, at 390 pixels and in the dark; then it is removed there", { skip: !CHROME }, async () => {
  const at = await demo(); let gone = false; const d = await openDemo({ at, gone: () => { gone = true; } }), s = storyAt(at)!;
  try {
    await withChrome(d.url, async (p) => {
      await p.until(`document.querySelectorAll(".demo-gates li").length === 12`); assert.equal(await p.run(`return document.querySelectorAll(".nav-rail").length`), 0);
      for (const [i, g] of s.gates.entries()) { await p.until(`document.querySelector(".demo-gates [aria-current]").textContent === ${JSON.stringify(g.name)} && document.querySelector(".demo .stack .card").getAttribute("aria-label") === ${JSON.stringify(g.name)}`); if (g.key === "3-spec") assert.match(await p.run(`return document.querySelector("main").innerText`), /Mara, on FR-003: “Name the holiday/); if (i < 11) { await p.run(`[...document.querySelectorAll(".demo a")].find((a) => a.textContent === "Next gate").focus()`); await p.key("Enter"); } }
      await p.run(`location.hash = "2a-experience"`); await p.until(`document.querySelectorAll("iframe.gd-frame").length === 3`); await p.run(`location.hash = "3-spec"`); await p.until(`document.querySelector(".demo .stack .card").getAttribute("aria-label") === "Specification"`);
      for (const width of [1280, 390]) for (const dark of [false, true]) { await p.look(width, dark); assert.deepEqual(await p.run(AUDIT), [], `${width} ${dark}`); await pictured(p, `demo-${width}${dark ? "-dark" : ""}`, width); } await p.look(1280, false);
      await p.run(`document.getElementById("whole").focus()`); await p.key("Enter"); await p.until(`document.getElementById("whole").getAttribute("aria-expanded") === "true" && document.activeElement.id === "whole"`);
      await p.run(`location.assign([...document.querySelectorAll("a")].find((a) => a.textContent === "See each step in its record").href)`); await p.until(`document.querySelector(".nav-rail__item") && document.querySelector(".demo-line") && document.querySelector("h1") && !document.getElementById("kiln-away") && location.pathname.endsWith("/feature") && /Steps and models/.test(document.querySelector("main").innerText)`); assert.match(await p.run(`return document.querySelector(".demo-line").innerText`), /This is a demo\./); assert.deepEqual(await p.run(`return [...document.querySelectorAll(".nav-rail__item")].map((a) => a.textContent)`), ["The demo", "Records"]); await pictured(p, "demo-record-1280", 1280);
      const dead = `return (async () => { const out = []; for (const a of document.querySelectorAll("a[href]")) { if (!a.getClientRects().length || a.origin !== location.origin) continue; const r = await fetch(a.pathname + a.search); await r.text(); if (!r.ok) out.push(a.textContent + " -> " + a.pathname); } return out; })();`;
      for (const page of ["record", `feature#/${s.feature}`, "records"]) { await p.run(`location.assign(${JSON.stringify(page === "records" ? "/records" : `/f/tea-shop/${page}`)})`); await p.until(`location.pathname.endsWith(${JSON.stringify(page.split("#")[0])}) && document.querySelector(".demo-line") && document.querySelector("main h1") && document.querySelectorAll("main .card").length > 0`); assert.deepEqual(await p.run(dead), [], page); assert.equal(await p.run(`return [...document.querySelectorAll("[data-feed]")].filter((b) => b.getClientRects().length).length`), 0, page); await pictured(p, `demo-${page.split("#")[0]}-1280`, 1280); }
      await p.run(`location.assign("/")`); await p.until(`document.getElementById("enough")`); const press = (t: string) => p.run(`[...document.querySelectorAll("#enough button")].find((b) => b.textContent === ${JSON.stringify(t)}).click()`); await press("Set up my own"); await p.until(`/kiln init/.test(document.getElementById("enough").innerText)`); await press("Remove the demo"); await press("Remove it now"); await p.until(`document.querySelector("h1").textContent === "The demo is removed"`); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []); assert.ok(p.requests.every((r) => /^(http:\/\/127\.0\.0\.1:|data:|about:)/.test(r)));
    });
    assert.ok(!existsSync(at)); for (let i = 0; i < 40 && !gone; i++) await new Promise((y) => setTimeout(y, 50)); assert.ok(gone);
  } finally { await d.close(); }
});
