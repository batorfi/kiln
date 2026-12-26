// r44 T033, T034 (FR-020 to FR-023, design 6): a knowledge base prepared for Zed: shown first, one file and only where there is none, no page changed, and KILN's own look at the pages as before.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { listPages } from "#knowledge/find.ts";
import { listVaultFiles } from "#knowledge/vault.ts";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { addForZed, forZed, newestSpec, SETTINGS, SETTINGS_TEXT } from "../src/for-zed.ts";
import { agentRoom, page } from "./support/agent-room.ts";
import { filesOf } from "./support/acts.ts";
import { AUDIT, CHROME, pictured, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { playedZed } from "./support/editor.ts";
import { kiln } from "./support/kiln.ts";
import { SECRET, withWeb } from "./support/knowledge-web.ts";

const skip = CHROME ? false : "no Chrome on this machine", dir = async (run: (d: string) => Promise<void>): Promise<void> => { const d = realpathSync(mkdtempSync(join(tmpdir(), "kiln-for-zed-"))); try { await run(d); } finally { rmSync(d, { recursive: true, force: true }); } };
const base = (d: string, name: string, scope: "factory" | "workshop" | "team" = "factory") => { const path = join(d, name); mkdirSync(path, { recursive: true }); return { scope, path }; };

test("one file where there is none; what is there stays, whatever it is, and nothing is written through a link", () => dir(async (d) => {
  const b = base(d, "a base"), z = forZed(b); assert.equal(z.state, "new"); assert.equal(await addForZed(b, "another digest"), false); assert.ok(!existsSync(join(b.path, ".zed"))); assert.equal(await addForZed(b, z.digest), true); assert.equal(readFileSync(join(b.path, SETTINGS), "utf8"), SETTINGS_TEXT); assert.equal(forZed(b).state, "there"); assert.equal(await addForZed(b, forZed(b).digest), false);
  const own = base(d, "own"); mkdirSync(join(own.path, ".zed")); writeFileSync(join(own.path, SETTINGS), "// mine\n{ \"tab_size\": 2 }\n"); const o = forZed(own); assert.equal(o.state, "without it"); assert.equal(await addForZed(own, o.digest), false); assert.match(readFileSync(join(own.path, SETTINGS), "utf8"), /mine/);
  const half = base(d, "half"); mkdirSync(join(half.path, ".zed")); assert.equal(await addForZed(half, forZed(half).digest), true, "a folder without settings gets them");
  const out = join(d, "outside"); mkdirSync(out); const led = base(d, "led"); symlinkSync(out, join(led.path, ".zed")); assert.equal(forZed(led).state, "in the way"); assert.equal(await addForZed(led, forZed(led).digest), false);
  const file = base(d, "file"); mkdirSync(join(file.path, ".zed")); symlinkSync(join(out, "x.json"), join(file.path, SETTINGS)); assert.equal(forZed(file).state, "in the way"); assert.equal(await addForZed(file, forZed(file).digest), false); assert.deepEqual(readdirSync(out), []);
  const team = base(d, "team", "team"); assert.equal(forZed(team).state, "shared"); assert.equal(await addForZed(team, forZed(team).digest), false); assert.ok(!existsSync(join(team.path, ".zed"))); assert.ok(typeof JSON.parse(SETTINGS_TEXT) === "object");
}));
test("the newest specification is the one with the highest number, and a folder without one is passed over", () => dir(async (d) => {
  assert.equal(newestSpec(d), null); for (const n of ["002-late-fees", "010-retries", "9-old"]) { mkdirSync(join(d, "specs", n), { recursive: true }); writeFileSync(join(d, "specs", n, "spec.md"), "# x\n"); } mkdirSync(join(d, "specs", "011-empty")); assert.equal(newestSpec(d), "specs/010-retries/spec.md");
}));
test("in the terminal: shown, then added with --yes; no page, no commit and no list of pages is another one", () => agentRoom(async (r) => {
  r.pages({ "pages/loans.md": page("Loans", "See [[orders]].") }); const cmd = (...a: string[]) => kiln(["wiki", "for-zed", "--store", r.w.store, "--host-dir", r.w.hostDir, ...a]), bases = [{ scope: "factory" as const, path: r.wiki }], look = async (): Promise<string> => JSON.stringify([await listPages(bases), await listVaultFiles(r.wiki), gitIn(r.wiki, "rev-parse", "HEAD"), gitIn(r.wiki, "diff", "HEAD")]), before = await look();
  const shown = await cmd(); assert.equal(shown.code, 0, shown.stderr); assert.match(shown.stdout, /One new file, and no page is changed: .*wiki\/\.zed\/settings\.json[\s\S]*markdown-oxide[\s\S]*made by other people[\s\S]*Nothing was added yet/); assert.ok(!existsSync(join(r.wiki, ".zed")));
  const refused = await cmd("--yes"); assert.equal(refused.code, 1); assert.match(refused.stderr, /only a Curator writes in this factory's knowledge\. Nothing was added/); assert.ok(!existsSync(join(r.wiki, ".zed")));
  r.w.write("workshop.yaml", "name: Anna's workshop\nowner: anna\nroster:\n  - person: human@anna\n    roles: [Curator]\n");
  const added = await cmd("--yes"); assert.equal(added.code, 0, added.stderr); assert.match(added.stdout, /Added\./); assert.equal(await look(), before); assert.equal(gitIn(r.wiki, "status", "--porcelain").trim(), "?? .zed/"); assert.match((await cmd()).stdout, /prepared already/);
}));

const has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`, press = (p: Page, text: string): Promise<void> => p.run(`const b = [...document.querySelectorAll("main button, main a")].find((x) => x.textContent === ${JSON.stringify(text)} && x.getClientRects().length); if (!b) throw new Error("nothing to press: " + ${JSON.stringify(text)}); b.focus(); b.click();`);
async function sound(p: Page, at: string): Promise<void> { for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}${dark ? ", dark" : ""}`); await pictured(p, `r44-${at}-${width}${dark ? "-dark" : ""}`, width); } await p.look(1280, false); }
test("on its page: what is added, a yes, and the folder and the newest specification open in Zed", { skip }, () => dir(async (d) => { const zed = playedZed(d); await withWeb(async (x) => {
  mkdirSync(join(x.w.repo, "specs", "004-late-fees"), { recursive: true }); writeFileSync(join(x.w.repo, "specs", "004-late-fees", "spec.md"), "# Late fees\n"); const before = filesOf(x.wiki);
  await onPage(x.origin, SECRET, "f/shop/knowledge", async (p) => {
    await p.until(has("Read these pages in Zed")); await press(p, "Read these pages in Zed"); await p.until(has("One new file. No page is changed.")); await sound(p, "for-zed"); assert.deepEqual(filesOf(x.wiki), before, "looking adds nothing");
    await press(p, "Add it"); await p.until(has("The file is there.")); assert.equal(readFileSync(join(x.wiki, SETTINGS), "utf8"), SETTINGS_TEXT); assert.equal(gitIn(x.wiki, "status", "--porcelain").trim(), "?? .zed/", "no page was changed"); assert.equal(await p.run(`return ${has("Add it")};`), false);
    await press(p, "Open in Zed"); await p.until("document.getElementById('status').textContent.includes('is open in Zed')"); assert.deepEqual(zed.starts(), [[realpathSync(x.wiki)]]);
    await p.run(`const b = [...document.querySelectorAll("main button")].find((x) => x.getAttribute("aria-label") === "Open specs/004-late-fees/spec.md in Zed"); b.click();`); for (let i = 0; i < 100 && zed.starts().length < 2; i++) await new Promise((w) => setTimeout(w, 50)); assert.deepEqual(zed.starts()[1], [realpathSync(x.w.repo), `${realpathSync(x.w.repo)}/specs/004-late-fees/spec.md:1`]);
    await p.run("location.hash = '#/zed/workshop';"); await p.until(has("Read the knowledge of")); await sound(p, "for-zed-workshop");
  });
  assert.equal((await x.act("for-zed", { in: "factory", digest: "x" })).status, 409); assert.equal((await x.act("for-zed", { in: "elsewhere", digest: "x" })).status, 400); assert.equal((await x.act("for-zed", { in: "factory", digest: "x", folder: "/" })).status, 400);
}, { zed: zed.command }); }));
