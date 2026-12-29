// r32 T018 (FR-020 to FR-024, SC-010, designs p4 and p5): the page Version in the Chrome of this machine, in each state that was drawn. What does the work is played, so nothing is fetched and nothing is changed. With KILN_PICTURES=<dir> the pages are kept as pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { HomeFile } from "../src/home-form.ts";
import { NoRelease } from "../src/releases.ts";
import { NotUpdated, type Doing, type Plan, type Source } from "../src/update.ts";
import { VersionService, type Works } from "../src/version-service.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { pagesOf } from "./support/door.ts";

const skip = CHROME ? false : "no Chrome on this machine", has = (t: string): string => `document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`, press = (p: Page, key: string): Promise<unknown> => p.run(`document.querySelector('[data-key="${key}"]').click();`), text = (p: Page): Promise<string> => p.run<string>("return document.querySelector('main').innerText;");
const plan = (more: Partial<Plan> = {}, offer: object = {}): Plan => ({ now: "1.0.0", against: null, form: { factories: 3, bytes: 84 << 20 }, roles: [{ role: "planner", own: false }, { role: "worker", own: true }], withdrawn: null, bad: null, offer: { version: "1.1.0", at: "2027-03-02T09:00:00Z", commit: "5".repeat(40), form: 2, node: "22.19.0", system: "darwin", chip: "arm64", package: { name: "kiln-1.1.0.tgz", bytes: 19 << 20, sha256: "0" }, news: ["A gate can be read aloud", "The planner proposes <b>smaller</b> features"], wrong: [], withdrawn: {}, agents: {}, ...offer } as never, ...more });
const source = (more: Partial<Source> = {}): Source => ({ folder: "/code/kiln", branch: "main", behind: 14, yours: [], ahead: 0, commit: "5952cf7", ...more });
const home: HomeFile = { form: 1, wroteLast: "1.0.0", look: "never", lookedAt: null, newest: null } as never;
function played(o: Partial<Works> & { installed?: boolean } = {}): { works: Works; did: string[] } {
  const did: string[] = []; let weekly = false; return { did, works: { mine: () => ({ version: "1.0.0", commit: "5952cf7", installed: o.installed ?? true }), home: () => ({ ...home, look: weekly ? "weekly" : "never" }) as HomeFile, before: () => null, look: async () => plan(), source: async () => source(), take: async () => { did.push("take"); return { commit: "aaaaaaa", parts: true }; }, does: async () => ({ does: [], gates: 0 }), update: async () => { did.push("update"); }, backPlan: async () => ({ to: "0.9.0", copy: null }), back: async () => { did.push("back"); }, weekly: async (on) => { weekly = on; did.push(`weekly ${on}`); }, ...o } };
}
async function on(works: Works, run: (p: Page) => Promise<void>): Promise<void> {
  const service = new VersionService({ works, pollMs: 100 }), door = await pagesOf({ port: 9 }, "test-secret", [], () => service.routes());
  try { await withChrome(door.at("version"), async (p) => { await p.until(has("This KILN")); await run(p); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/status of (4\d\d|503)/.test(e)), []); assert.doesNotMatch(await text(p), /undefined|\[object|NaN|null/); }); } finally { service.end(); await door.stop(); }
}
async function sound(p: Page, at: string): Promise<void> {
  for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); await new Promise((r) => setTimeout(r, 120)); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${at} at ${width}`); assert.equal(await p.run<boolean>("return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;"), false, `${at} fits ${width}`);
    if (process.env.KILN_PICTURES) { mkdirSync(process.env.KILN_PICTURES, { recursive: true }); writeFileSync(join(process.env.KILN_PICTURES, `${at}-${width}${dark ? "-dark" : ""}.png`), Buffer.from((await p.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); } } await p.look(1280, false);
}

test("it says what is new and what stays, updates only when it is pressed, and shows how far it is", { skip }, async () => {
  let go: (d: Doing) => void = () => {}; const f = played({ update: (_p, d) => new Promise<void>(() => { go = () => d.step("starting"); d.step("fetching"); }) }); await on(f.works, async (p) => {
    assert.deepEqual(f.did, []); await press(p, "look"); await p.until(has("KILN 1.1.0 is there")); const said = await text(p); for (const x of ["You have 1.0.0. Published on", "A gate can be read aloud.", "<b>smaller</b>", "The records of 3 factories get a new form. KILN keeps a copy of the old one, 84 MB.", "planner.md is newer. You have not changed yours", "worker.md is newer. You have changed yours, so it stays.", "19 MB from github.com"]) assert.ok(said.includes(x), `${x}\n${said}`); await sound(p, "offer");
    await press(p, "update"); await p.until(has("Fetching it from GitHub")); await sound(p, "doing"); go({} as Doing); await p.until(`document.querySelector(".version-steps .now").textContent.startsWith("KILN starts again as 1.1.0")`);
  });
});
test("while a step runs it waits when the person wants that, and not now takes it back", { skip }, async () => {
  let busy = true; const f = played({ does: async () => ({ does: busy ? ["A worker builds task 5 of 11, in billing"] : [], gates: 0 }) }); await on(f.works, async (p) => {
    await press(p, "look"); await p.until(has("KILN 1.1.0 is there")); await press(p, "update"); await p.until(has("KILN changes versions when nothing runs")); assert.ok((await text(p)).includes("A worker builds task 5 of 11, in billing.")); assert.deepEqual(f.did, []); await sound(p, "works");
    await press(p, "later"); await p.until(has("KILN changes to 1.1.0 when this step is over")); await press(p, "no"); await p.until(has("Update to 1.1.0")); await press(p, "update"); await p.until(`document.querySelector('[data-key="later"]')`); await press(p, "later"); await p.until(has("when this step is over")); assert.deepEqual(f.did, []); busy = false; await p.until(has("While it is done")); assert.deepEqual(f.did, ["update"]);
  });
});
test("nothing new, GitHub is silent, another file than the published one, and a withdrawn version", { skip }, async () => {
  const answers: (() => Promise<Plan>)[] = [async () => plan({}, { version: "1.0.0" }), async () => { throw new NoRelease("silent", "GitHub could not be reached"); }, async () => plan({ withdrawn: "It could lose a comment at a gate. 1.1.0 has it put right" })]; const f = played({ look: () => answers.shift()!(), update: async () => { throw new NotUpdated("The file is not the one that was published. Nothing was changed. You still have 1.0.0"); } }); await on(f.works, async (p) => {
    await press(p, "look"); await p.until(has("1.0.0 is the newest. Looked just now.")); await press(p, "look"); await p.until(has("Everything works as before.")); await sound(p, "silent"); await press(p, "look"); await p.until(has("1.0.0 was withdrawn.")); assert.ok((await text(p)).includes("It could lose a comment at a gate.")); await sound(p, "withdrawn");
    await press(p, "update"); await p.until(has("You still have 1.0.0.")); assert.equal(await p.run("return document.querySelectorAll('.standing--danger').length;"), 1);
  });
});
test("the way back names what would be missing before it is done, and the weekly look is switched by the person alone", { skip }, async () => {
  const f = played({ home: undefined as never, before: () => ({ version: "0.9.0", form: 0 }), backPlan: async () => ({ to: "0.9.0", copy: { at: "2027-03-01T10:00:00Z", missing: [{ factory: "billing", decisions: [{ at: Date.parse("2027-03-02T10:00:00Z"), what: "Specification approved" }], commits: 2, begun: 1 }] } }) }); let weekly = false; f.works.home = () => ({ ...home, look: weekly ? "weekly" : "never", kept: { at: "2027-03-01T10:00:00Z", folder: "x", form: 0, version: "0.9.0" } }) as HomeFile; f.works.weekly = async (on) => { weekly = on; };
  await on(f.works, async (p) => {
    await p.until(has("cannot read what was written since")); await press(p, "back"); await p.until(`document.querySelector('.standing[role="group"]')`); const said = await text(p); for (const x of ["1 decision is missing", "Specification approved", "billing", "put aside and not deleted"]) assert.ok(said.includes(x), `${x}\n${said}`); assert.deepEqual(f.did, []); await sound(p, "back");
    await p.run(`[...document.querySelectorAll('.standing[role="group"] button')].find((b) => b.textContent === "Go back to 0.9.0").click();`); await p.until(has("While it is done")); assert.deepEqual(f.did, ["back"]);
  });
  await on(f.works, async (p) => { await press(p, "weekly"); await p.until(has("and once a week.")); assert.equal(weekly, true); await press(p, "weekly"); await p.until(has("only when you ask.")); assert.equal(weekly, false); });
});
test("from its source folder: how far it is behind, forward on a yes, and nothing with changes of the person", { skip }, async () => {
  const states = [source({ yours: ["kiln.config/agents/worker.md", "kiln.config/tiers.yaml"] }), source()], f = played({ installed: false, source: async () => states.shift()! }); await on(f.works, async (p) => {
    await press(p, "look"); await p.until(has("2 files are changed by you: worker.md, tiers.yaml.")); assert.equal(await p.run(`return document.querySelector('[data-key="take"]') === null;`), true); await sound(p, "source"); await press(p, "look"); await p.until(has("14 commits behind the main branch on GitHub.") + ` && document.querySelector('[data-key="take"]')`); await press(p, "take"); await p.until(has("The folder is at aaaaaaa now, with the parts of others")); assert.deepEqual(f.did, ["take"]);
  });
});
