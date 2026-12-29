// From the rehearsal of 2026-12-29 (design g01f): after setup no feature could begin until somebody put Spec Kit on main by hand. Git is real, the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import { commitConstitutionApproved } from "#server/setup/registry.ts";
import { GateService } from "../src/gate-service.ts";
import { specKitCommand } from "../src/to-main.ts";
import { openPlayed } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { openRoadmap, roadmapGate, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { AUDIT, CHROME } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS, RULES = ".specify/memory/constitution.md";
const git = (at: string, ...a: string[]): string => execFileSync("git", ["-c", "commit.gpgsign=false", ...a], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(), put = (at: string, files: Record<string, string>): void => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(at, p)), { recursive: true }); writeFileSync(join(at, p), t); } };
const said = async (go: () => Promise<number>): Promise<{ code: number; text: string }> => { const out: string[] = [], was = { log: console.log, error: console.error }; console.log = console.error = (...x: unknown[]) => { out.push(x.join(" ")); }; try { return { code: await go(), text: out.join("\n") }; } finally { Object.assign(console, was); } };
test("one press puts Spec Kit and the approved constitution on main, and then the feature can begin; the terminal does the same", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k63m-"))), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"), home = join(configDir, "factories/shop"), shop = join(dir, "shop"), own = join(home, "worktree"); mkdirSync(hostDir); mkdirSync(shop); cpSync(CONFIG, configDir, { recursive: true }); mkdirSync(home, { recursive: true }); put(configDir, { "workshop/workshop.sqlite": "" });
  git(shop, "init", "-q", "-b", "main"); git(shop, "config", "user.name", "t"); git(shop, "config", "user.email", "t@example.invalid"); put(shop, { "a.js": "1\n" }); git(shop, "add", "-A"); git(shop, "commit", "-qm", "first"); git(shop, "worktree", "add", "-q", "-b", "kiln/shop", own);
  put(own, { ".specify/init-options.json": "{}\n", ".specify/scripts/bash/setup-plan.sh": "#!/bin/sh\n", ".pi/prompts/speckit.plan.md": "plan\n", [RULES]: "the template\n" }); git(own, "add", "-A"); git(own, "commit", "-qm", "specify init"); put(own, { [RULES]: "our rules\n" });
  const store = join(dir, "s"), has = (): boolean => { try { git(shop, "cat-file", "-e", "main:.specify/scripts/bash/setup-plan.sh"); return true; } catch { return false; } }, missing: string[] = [];
  const f = await openPlayed(dir, { missing, before: async () => { missing.splice(0, 9, ...(has() ? [] : ["Spec Kit is set up in this project, and not yet committed on main"])); } }), g = new GateService({ f, storeDir: store, hostDir, configDir, repoPath: own, me: () => "human@anna" }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] });
  symlinkSync(store, join(home, "store")); const run = (...a: string[]) => said(() => specKitCommand(["--store", join(home, "store"), "--host-dir", hostDir, "--config-dir", configDir, ...a], { ask: null }));
  try {
    await f.ready; assert.equal((await commitConstitutionApproved(((k: string, kind: string, r: never, e: never) => f.commands.run(k, kind, r, e)) as never, { by: "human@anna", origin: "drafted", version: "1.0.0" })).status !== "refused", true); await withRows(f, [{ id: "retry", short: "Retry a failed card payment" }]); await openRoadmap(f); const id = await roadmapGate(f);
    const t0 = await run(); assert.equal(t0.code, 0); assert.match(t0.text, /Not on main yet: Spec Kit and the constitution, 4 files:[\s\S]*To put them there: kiln factory spec-kit --to-main/); assert.equal((await run("--to-main")).code, 2, "nobody is there to ask"); assert.equal(has(), false);
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(id)}`, async (p) => {
      const text = (): Promise<string> => p.run<string>("return document.querySelector('main').innerText;"); await p.until(`document.querySelector('[data-key="to-main"]')`); let t = await text();
      for (const w of ["Put them on main?", "Setup left Spec Kit and the constitution on the branch kiln/shop", "4 files, with the constitution as you approved it", "Nothing is sent to a code host.", "Missing before it can begin"]) assert.ok(t.includes(w), `${w}\n${t}`); assert.doesNotMatch(t, /undefined|\[object|human@/);
      for (const w of [1440, 390]) { await p.look(w, w === 390); assert.deepEqual(await p.run<string[]>(AUDIT), []); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `to-main-${w}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } }
      // main moves while the page is open: what was read is not true any more
      put(shop, { "b.js": "2\n" }); git(shop, "add", "b.js"); git(shop, "commit", "-qm", "second"); await p.run(`document.querySelector('[data-key="to-main"]').click();`); await p.until(`/changed since you looked/.test(document.body.innerText)`); assert.equal(has(), false);
      await p.run("location.reload();").catch(() => {}); await p.until(`document.querySelector('[data-key="to-main"]')`); await p.run(`document.querySelector('[data-key="to-main"]').click();`); await p.until(`/Everything it needs is there/.test(document.querySelector("main").innerText)`); t = await text(); assert.doesNotMatch(t, /Put them on main/);
    });
    assert.equal(git(shop, "show", `main:${RULES}`), "our rules"); assert.equal(git(shop, "status", "--porcelain"), ""); assert.match((await run()).text, /has all that setup made/);
    // the constitution is changed and approved again: the feature could begin, and the page offers it all the same
    put(own, { [RULES]: "new rules\n" }); const v = await g.gate(id) as { toMain?: { needed: boolean; what: string; seen: string } }; assert.deepEqual([v.toMain!.needed, v.toMain!.what], [false, "the constitution"]); const t2 = await run("--to-main", "--yes"); assert.equal(t2.code, 0, t2.text); assert.equal(git(shop, "show", `main:${RULES}`), "new rules"); assert.equal((await g.gate(id) as { toMain?: object }).toMain, undefined);
    await assert.rejects(g.act({ act: "to-main", gateId: id, key: "k-late-press-1", seen: v.toMain!.seen }), /has all of it already/);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
