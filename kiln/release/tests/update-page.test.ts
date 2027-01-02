// r32 T018 (US4, SC-010): a person updates on the page of an installed KILN that runs, in the Chrome of this machine: the page waits while KILN starts again, comes back by itself as the new one, and goes back again.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUDIT, CHROME, pictured, withChrome, type Page } from "../../packages/cli/tests/support/chrome.ts";
import { releaseAt, removed } from "./support/installed.ts";
import { later, person, run } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32pg-")), shop = join(dir, "shop"), has = (t: string): string => `document.querySelector("main").innerText.includes(${JSON.stringify(t)})`, started: ChildProcess[] = [];
after(() => { for (const c of started) if (c.exitCode === null && c.signalCode === null) c.kill("SIGKILL"); removed(dir); });
test("updated on the page, and back", { skip: CHROME ? false : "no Chrome on this machine" }, async () => {
  const [one] = await Promise.all([releaseAt(shop, "1.0.0"), releaseAt(shop, "1.1.0", { news: ["A gate can be read aloud"] })]), web = await playReleases(shop, "1.1.0"), p = person(dir, web); assert.equal((await run(p, [], readFileSync(join(one.folder, "install.sh"), "utf8"))).code, 0);
  mkdirSync(join(p.home, "kiln")); writeFileSync(join(p.home, "kiln/workshop.yaml"), "name: Tea\nowner: Mara\n"); assert.equal((await later(p, "check", "config")).code !== null, true);
  const c = spawn(p.kiln, ["workshop", "start"], { env: p.env, cwd: p.home, stdio: ["ignore", "pipe", "pipe"] }); started.push(c); let out = ""; for (const s of [c.stdout!, c.stderr!]) s.setEncoding("utf8").on("data", (d: string) => { out += d; });
  for (const end = Date.now() + 40_000; !/^ready$/m.test(out); await new Promise((y) => setTimeout(y, 50))) if (Date.now() > end) throw new Error(out); const url = /http:\/\/127\.0\.0\.1:\S+/.exec(out)![0], at = (page: string): string => url.replace("/?", `/${page}?`), now = (): string => readlinkSync(join(p.root, "current"));
  const wait = async (b: { until(c: string): Promise<void> }, what: string): Promise<void> => { for (let i = 0; ; i++) try { await b.until(what); return; } catch (e) { if (i === 4) throw new Error(`${(e as Error).message}\n${out}`); } }; // KILN needs longer than one look
  // everything is done with the keyboard, and what stands there is looked at in both widths and both colours before it
  const found: string[] = [], keyed = async (b: Page, what: string, name: string): Promise<void> => { for (const [w, dark] of [[1280, false], [390, false], [390, true]] as const) { await b.look(w, dark); found.push(...(await b.run<string[]>(AUDIT)).map((f) => `${name} ${w} ${dark}: ${f}`)); await pictured(b, `${name}-${w}${dark ? "-dark" : ""}`, w); } await b.look(1280, false); assert.equal(await b.run<boolean>(`const e = document.querySelector(${JSON.stringify(what)}); e.focus(); return document.activeElement === e && e.tabIndex >= 0;`), true, name); await b.key("Enter"); };
  try {
    await withChrome(at("version"), async (b) => {
      await wait(b, has("1.0.0, installed")); await keyed(b, '[data-key="look"]', "update-look"); await wait(b, has("A gate can be read aloud.")); assert.equal(now(), "1.0.0"); await keyed(b, '[data-key="update"]', "update-offer"); await wait(b, has("KILN 1.1.0 runs.")); assert.equal(now(), "1.1.0"); assert.ok(await b.run(`return ${has("1.1.0, installed")};`)); assert.equal(c.exitCode, null);
      await keyed(b, '[data-key="back"]', "update-done"); await wait(b, has("reads your workshop as it is")); await wait(b, `document.querySelector('.standing[role="group"] button')`); await keyed(b, '.standing[role="group"] button', "update-back"); await wait(b, has("KILN 1.0.0 runs.")); assert.equal(now(), "1.0.0"); assert.equal(c.exitCode, null); assert.deepEqual(b.dialogs, []); assert.deepEqual(found, []);
    });
  } finally { const gone = new Promise((y) => c.once("exit", y)); c.kill("SIGTERM"); await gone; await web.close(); }
});
