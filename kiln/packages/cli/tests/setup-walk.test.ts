// r61 T058, T066 (SC-006, research R12): from an empty home to the first Roadmap gate in the browser, for a repository that exists and for a new product; and `kiln init` as a process, which leaves nothing running, however it ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { showRecord } from "#durable/record/tools.ts";
import { CHROME, withChrome, type Page } from "./support/chrome.ts";
import { MAIN } from "./support/kiln.ts";
import { PlayedOwner } from "./support/setup-owner.ts";
import { setupRoom, type SetupRoom } from "./support/setup-room.ts";

const shown = (s: string): string => `document.querySelector("main")?.innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`, field = (key: string): string => `document.querySelector('[data-key=${JSON.stringify(key)}]')`;
const the = (label: string): string => `[...document.querySelectorAll("main button, main a")].find((b) => (b.getAttribute("aria-label") || b.textContent).trim() === ${JSON.stringify(label)} && b.getClientRects().length > 0 && !b.disabled)`;
const press = async (p: Page, label: string, then: string): Promise<void> => { await p.until(the(label)); await p.run(`${the(label)}.click();`); await p.until(then); }, into = async (p: Page, key: string, text: string): Promise<void> => { await p.until(field(key)); await p.run(`const e = ${field(key)}; e.focus(); e.select();`); await p.type(text); };
const CONCEPTS = { vision: "# Vision\n\n## Why it exists\n\nSeeds are thrown away.\n\n## Who it is for\n\nGardeners.\n\n## What we believe\n\nA seed is shared.\n\n## What it is not\n\nIt is no shop.\n\n**In one sentence:** Seeds are shared.\n", brief: `# Product brief\n\n${BRIEF_HEADINGS.map((h) => `## ${h}\n\n- ${h} of the seed swap\n`).join("\n")}\n**In one sentence:** Gardeners share seeds.\n`, prd: "# PRD\n\n## Goals\n\n- Seeds are shared. [[vision]]\n\n## Success measures\n\n- Ten swaps in a month. [[vision]]\n\n## Requirements\n\n- **SWAP-1** (Must) A gardener offers a seed. → [[vision]]\n\n**In one sentence:** Offering seeds.\n" };
async function walk(x: SetupRoom, made: "here" | "new"): Promise<void> {
  await withChrome(`http://127.0.0.1:${x.door.port}/setup?secret=${x.door.secret}`, async (p) => {
    await press(p, "This is right, go on", shown("Choose the models")); await press(p, "Try them and go on", shown("Name your workshop")); await into(p, "name", "Seeds"); await into(p, "owner", "Anna"); await press(p, "Go on", shown("Where is the code?"));
    if (made === "here") await into(p, "where:here", x.repo); else { await p.run(`${field("from:new")}.click();`); await into(p, "fname", "Seed swap"); } await press(p, "Look at it first", the("Make this factory")); await press(p, "Make this factory", shown("What should KILN read first?"));
    await p.until(shown("Runs")); if (made === "here") { await press(p, "Read what is ticked", the("Read them")); await press(p, "Read them", shown("What is left")); const k = (await x.page()).knowledge.done; assert.deepEqual(k.failed, []); assert.ok(k.read.includes("README.md"), "the factory took the texts, by its own rules"); } else await press(p, "Go on", shown("What is left"));
    if (made === "new") { // what the page Concepts sends when a person writes and approves; that page has tests of its own
      await press(p, "Go to Concepts", "location.pathname === '/f/seed-swap/concepts' && window.kiln && document.querySelector('h1')");
      for (const [name, text] of Object.entries(CONCEPTS)) await p.run(`const send = async (command, more) => { const d = await window.kiln.raw("/concepts/draft?name=${name}").then((r) => (r.ok ? r.json() : {})), r = await window.kiln.raw("/concepts/act", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ command, name: "${name}", read: d.digest, ...more }) }); if (!r.ok) throw new Error(command + " ${name}: " + JSON.stringify(await r.json())); }; await send("start", {}); await send("text", { options: { text: ${JSON.stringify(text)} } }); const c = await window.kiln.raw("/concepts/check?name=${name}${name === "brief" ? "&interface=true" : ""}").then((r) => r.json()); await send("approve", { options: { digest: c.digest, ${name === "brief" ? 'interface: "true"' : ""} } });`);
      await p.run(`location.assign("/setup");`); await p.until(the("Go to Foundations"));
    }
    await press(p, "Go to Foundations", "location.pathname.endsWith('/foundations') && document.querySelector('main h1')"); if (made === "new") { await press(p, "Ask for another draft", the("Draft it")); assert.ok(await p.run(`return !${the("Approve this text")};`), "a text that says nothing cannot be approved"); await press(p, "Draft it", the("Approve this text")); }
    await press(p, "Approve this text", shown("Constitution, version")); await into(p, "goal", "Lend books and get them back"); await press(p, "Ask the planner", the("Ask it")); await press(p, "Ask it", shown("The first Roadmap gate is open"));
    await p.run(`location.assign("/setup");`); await p.until(shown("KILN is set up"));
    assert.deepEqual(p.dialogs, []);
  });
  const store = x.setup().steps.first_factory.choices.factory.storePath, seen = await showRecord(store); assert.ok(seen.some((e) => e.type === "constitution.approved")); assert.ok(seen.some((e) => e.type === "gate.opened" && /roadmap/.test(JSON.stringify(e)))); assert.equal(x.setup().steps.first_roadmap.status, "done"); assert.equal(x.setup().steps.team.status, "reachable");
}
for (const made of ["here", "new"] as const) test(`from an empty home to the first Roadmap gate: ${made === "here" ? "a repository that exists" : "a new product"}`, { skip: !CHROME }, () => { let o!: PlayedOwner; return setupRoom((x) => walk(x, made).finally(() => o.stop()), { owner: (x) => (o = new PlayedOwner(x)) }); });

const running = (store: string): string[] => { try { return execFileSync("pgrep", ["-f", `owner --store ${store}`], { encoding: "utf8" }).trim().split("\n").filter(Boolean); } catch { return []; } }, soon = async (what: string, ok: () => unknown | Promise<unknown>, ms = 30_000): Promise<void> => { for (const end = Date.now() + ms; Date.now() < end;) { if (await ok()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`it did not come: ${what}`); };
async function init(x: SetupRoom): Promise<{ proc: ChildProcess; out: () => string; page(): Promise<any>; gone: Promise<number | null> }> {
  let out = ""; const proc = spawn(process.execPath, [MAIN, "init", "--config-dir", x.configDir, "--host-dir", join(x.root, "host-2")], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, HOME: x.home, OPENROUTER_API_KEY: "" } }); for (const s of [proc.stdout!, proc.stderr!]) s.setEncoding("utf8").on("data", (d: string) => { out += d; });
  const gone = new Promise<number | null>((yes) => proc.once("exit", yes)); await soon("ready", () => /^ready$/m.test(out)).catch((e) => { proc.kill("SIGKILL"); throw new Error(`${(e as Error).message}\n${out}`); }); const [, port, secret] = /127\.0\.0\.1:(\d+)\/setup\?secret=(\w+)/.exec(out)!;
  return { proc, out: () => out, gone, page: async () => (await fetch(`http://127.0.0.1:${port}/api/setup`, { headers: { "x-kiln-secret": secret! } })).json() };
}
test("`kiln init` runs the factory that setup has made; ended or killed, nothing is left running, and it goes on where it was", () => setupRoom(async (x) => {
  await x.to("knowledge"); const store = x.setup().steps.first_factory.choices.factory.storePath; assert.deepEqual(running(store), []);
  for (const end of ["SIGTERM", "SIGKILL"] as const) {
    const k = await init(x); try {
      await soon("the factory runs", async () => (await k.page()).factory.runs).catch(async (e) => { throw new Error(`${(e as Error).message}: ${JSON.stringify((await k.page()).factory)}\n${k.out()}`); }); assert.equal((await k.page()).now, "knowledge"); assert.equal(running(store).length, 1);
      if (end === "SIGTERM") { const second = spawn(process.execPath, [MAIN, "init", "--config-dir", x.configDir, "--host-dir", join(x.root, "host-2")], { env: { ...process.env, HOME: x.home } }); let says = ""; second.stdout.setEncoding("utf8").on("data", (d: string) => { says += d; }); assert.equal(await new Promise((yes) => second.once("exit", yes)), 0); assert.match(says, /KILN runs already.*\/setup/); assert.doesNotMatch(says, /secret/); }
      k.proc.kill(end); const code = await k.gone; if (end === "SIGTERM") { assert.equal(code, 0, k.out()); assert.match(k.out(), /KILN has ended, and the factory library with it/); } await soon("the owner has ended", () => running(store).length === 0, 20_000);
    } finally { k.proc.kill("SIGKILL"); }
  }
}));
test("killed before the first step and after each one of the first three, setup goes on there", () => setupRoom(async (x) => {
  const at = async (): Promise<string> => { const k = await init(x); try { return (await k.page()).now; } finally { k.proc.kill("SIGKILL"); await k.gone; } };
  assert.equal(await at(), "machine"); await x.settled(); await x.act("machine"); assert.equal(await at(), "models"); await x.act("models", { judge: "gemma4:31b", worker: "gemma4:12b" }); await x.settled(); assert.equal(await at(), "workshop_storage"); await x.act("storage", { name: "Seeds", owner: "Anna" }); assert.equal(await at(), "first_factory");
}));
