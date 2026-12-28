// r63 T047 (SC-001): a small feature from the Roadmap gate to main, by nothing but clicks and typed words in a real browser: from the page Now to the gate that waits, and back. Git and the commands are real, GitHub is a folder and a played `gh`, and only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { means } from "#bench/spike/contained.ts";
import { startWebServer } from "#server/http.ts";
import { GateService } from "../src/gate-service.ts";
import { CHROME } from "./support/chrome.ts";
import { onPage, realEvents } from "./support/door.ts";
import { git, put, type Shop, type Turn } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), skip = !CHROME ? "there is no Chrome on this machine" : means() === null ? "commands cannot be shut in on this machine" : false;
const TEST = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { retry } from "../src/retry.mjs";\ntest("it tries 3 times", () => { let n = 0; assert.equal(retry(() => ++n === 3), true); });\n';
const turn = (t: Turn): undefined => { if (t.role === "plan-writer") put(t.docs, { "tasks.md": "# Tasks: Retry\n\n- [ ] T001 Try again after a wait, in `src/retry.mjs` and `tests/retry.test.mjs` (FR-001)\n" }); if (t.role === "worker") put(t.at, { "tests/retry.test.mjs": TEST }); };

test("a small feature goes from the Roadmap gate to a merge in the browser alone, and the merged code passes its tests", { skip, timeout: 110_000 }, async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k63a-"))), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"), path = process.env.PATH, crossed: string[] = []; mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true }); let b: (Built & Shop) | undefined, web: Awaited<ReturnType<typeof startWebServer>> | undefined;
  try {
    b = await toMerge(dir, { to: "roadmap", turn }); const { f, repo, remote, gh } = b, main = git(repo, "rev-parse", "main"), g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: repo, me: () => "human@anna" }); web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), realEvents(f, join(dir, "s"))] });
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", "f/shop/", async (p) => {
      const text = (): Promise<string> => p.run<string>("return document.querySelector('main').innerText;"), until = (js: string): Promise<void> => p.until(js).catch(async (e) => { throw new Error(`${js}: ${e.message}\n${JSON.stringify([crossed, p.errors])}\n${(await text()).slice(0, 3000)}`); }) as Promise<void>, on = (key: string): string => `document.querySelector('[data-key="${key}"]') && !document.querySelector('[data-key="${key}"]').disabled`;
      const click = async (key: string): Promise<void> => { await until(on(key)); await p.run(`document.querySelector('[data-key="${key}"]').click();`); }, words = async (t: string): Promise<void> => { const at = `[...document.querySelectorAll("main button")].find((x) => x.textContent === ${JSON.stringify(t)} && !x.dataset.key)`; await until(at); await p.run(`${at}.click();`); };
      /** Back to Now by the menu's address, and from there by its own link to the gate that waits. Nothing here asks KILN which gate it is. */
      const now = async (ready: string): Promise<void> => { await p.run(`document.body.dataset.old = "1"; location.href = "/f/shop/";`).catch(() => {}); await until(`!document.body.dataset.old && ${ready}`); }, seen = new Set<string>();
      const next = async (): Promise<string> => { const link = `[...document.querySelectorAll('main a[href*="gate#/"]')].find((a) => !${JSON.stringify([...seen])}.includes(a.getAttribute("href")) && /:[^:]*:\\d+$|gate0/.test(decodeURIComponent(a.getAttribute("href"))) && a.classList.contains("button"))`; await now(link); const to = await p.run<string>(`const a = ${link}; a.click(); return a.getAttribute("href");`); seen.add(to); await until(`/gate/.test(location.pathname) && document.querySelector("h1") && document.querySelector('[data-key="move:approve"], input[name=move]')`); return p.run<string>("return document.querySelector('h1').textContent;"); }, decided = "/is decided/.test(document.querySelector('h1').textContent)";
      await until(`localStorage.getItem("kiln_secret")`); // the first page has to keep the way in, before it is left
      crossed.push(await next()); await p.run("document.querySelector('input[name=move][value=approve]').click(); document.querySelector('form button[type=submit]').click();"); await until(decided);
      for (;;) {
        crossed.push(await next()); await until(`${on("move:approve")} || document.querySelector('[data-key="commands"]')`);
        if (await p.run<boolean>(`return !!document.querySelector('[data-key="commands"]');`)) { await p.run(`const t = document.querySelector('[data-key="commands"]'); t.value = "node --test tests/"; t.dispatchEvent(new Event("input", { bubbles: true }));`); await click("allow-commands"); }
        const last = await p.run<boolean>(`return !!document.querySelector('[data-key="commits"]');`); await click("move:approve"); await click("do"); if (last) await words("Push and open it"); await until(decided); if (last) break;
      }
      await now(on("merge")); assert.equal(git(remote, "rev-parse", "main"), main, "opening it merges nothing"); await click("merge"); await words("Merge it"); await until(`/merged/i.test(document.querySelector("main").textContent) && !document.querySelector('[data-key="merge"]')`); assert.deepEqual(p.errors.filter((x) => !/40[49] |422 |sandbox/i.test(x)), []);
    });
    for (let i = 0; i < 200 && (await f.walks.state("retry")).status !== "done"; i++) await new Promise((r) => setTimeout(r, 50)); assert.equal((await f.walks.state("retry")).status, "done"); assert.equal(crossed.length, 10, crossed.join(" | ")); assert.equal(gh.state().prs.length, 1);
    const merged = join(dir, "merged"); git(dir, "clone", "-q", "--branch", "main", remote, merged); assert.match(execFileSync(process.execPath, ["--test", "tests/"], { cwd: merged, encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } }), /pass 2\b/); assert.equal(git(repo, "status", "--porcelain"), "", "the person's own folder is as it was");
  } finally { await web?.stop(); await b?.f.close().catch(() => {}); process.env.PATH = path; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
