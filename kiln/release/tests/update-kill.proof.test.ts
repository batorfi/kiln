// r32 T032 (FR-022, FR-025, SC-004, SC-005): the update and the way back are killed, at many moments, also while the form changes. Afterwards one whole version is in use, it opens the workshop, what belongs to the person is there, and the next try succeeds.
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseAt, removed } from "./support/installed.ts";
import { later, person, run, type Place } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const form2 = (p: string): void => writeFileSync(join(p, "kiln/packages/record/src/form.ts"), 'import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";\nexport const FORM = 2;\nexport const STEPS: Readonly<Record<number, (home: string) => void | Promise<void>>> = { 1: async (home) => { const at = join(home, "workshop.yaml"); await new Promise((y) => setTimeout(y, 300)); if (!readFileSync(at, "utf8").includes("# form 2")) appendFileSync(at, "# form 2\\n"); await new Promise((y) => setTimeout(y, 300)); } };\n');
const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32uk-")), shop = join(dir, "shop"), [one] = await Promise.all([releaseAt(shop, "1.0.0"), releaseAt(shop, "1.1.0"), releaseAt(shop, "1.2.0", { form: 2, change: form2 })]), line = readFileSync(join(one.folder, "install.sh"), "utf8");
const near = await playReleases(shop, "1.1.0"), far = await playReleases(shop, "1.2.0"); after(async () => { await near.close(); await far.close(); removed(dir); });
const now = (p: Place): string => readlinkSync(join(p.root, "current")), theirs = (p: Place): string => readFileSync(join(p.home, "kiln/workshop.yaml"), "utf8").replaceAll("# form 2\n", "") + readFileSync(join(p.home, "kiln/agents/mine.md"), "utf8");
async function killed(p: Place, ms: number, ...a: string[]): Promise<boolean> { const c = spawn(p.kiln, a, { env: p.env, cwd: p.home, detached: true, stdio: "ignore" }), end = new Promise<boolean>((y) => c.once("close", (_c, s) => y(s === "SIGKILL"))); await new Promise((y) => setTimeout(y, ms)); try { process.kill(-c.pid!, "SIGKILL"); } catch { /* it was done already */ } return end; }
async function mine(web: typeof near): Promise<Place> { const p = person(dir, web); assert.equal((await run(p, [], line)).code, 0); const home = join(p.home, "kiln"); mkdirSync(join(home, "agents"), { recursive: true }); mkdirSync(join(home, "host")); writeFileSync(join(home, "workshop.yaml"), "name: Tea\nowner: Mara\n"); writeFileSync(join(home, "agents/mine.md"), "My own words.\n"); await later(p, "check", "config"); return p; }
const whole = async (p: Place, words: string, at: string): Promise<void> => { const r = await later(p, "--version"); assert.equal(r.code, 0, `${at}: ${r.err}`); assert.match(r.out, new RegExp(`^kiln ${now(p).replaceAll(".", "\\.")} `), at); const c = await later(p, "update", "--back"); assert.doesNotMatch(c.err, /^\s+at |does not know the form/m, at); assert.equal(theirs(p), words, `${at}: what belongs to the person`); };

const left = (p: Place): string[] => readdirSync(p.root).filter((d) => d.startsWith(".new"));
describe("four people, each with a KILN of their own", { concurrency: 4 }, () => { for (const [name, web, to] of [["the same form", near, "1.1.0"], ["a new form", far, "1.2.0"]] as const) {
  test(`killed while it updates: ${name}`, { timeout: 300_000 }, async () => {
    const p = await mine(web), words = theirs(p); let hits = 0; assert.equal(words, "name: Tea\nowner: Mara\nMy own words.\n");
    for (const ms of [200, 500, 800, 1100, 1400, 1700, 2000, 2300, 2700, 3200, 4000]) { if (await killed(p, ms, "update", "--yes")) hits++; await whole(p, words, `update, ${ms} ms`); if (now(p) === to) { const b = await later(p, "update", "--back", "--yes"); assert.equal(now(p), "1.0.0", b.out + b.err); } }
    const u = await later(p, "update", "--yes"); assert.equal(now(p), to, u.out + u.err); assert.equal(theirs(p), words); assert.ok(hits >= 5, `only ${hits} were killed while they ran`); assert.deepEqual(left(p), [], "nothing is left of what was broken off");
  });
  test(`killed while it goes back: ${name}`, { timeout: 300_000 }, async () => {
    const p = await mine(web), words = theirs(p); let hits = 0; const u = await later(p, "update", "--yes"); assert.equal(now(p), to, u.out + u.err);
    for (const ms of [200, 400, 600, 800, 1000, 1300, 1700, 2200]) { if (await killed(p, ms, "update", "--back", "--yes")) hits++; await whole(p, words, `back, ${ms} ms`); if (now(p) !== to) { const f = await later(p, "update", "--yes"); assert.equal(now(p), to, f.out + f.err); } }
    const b = await later(p, "update", "--back", "--yes"); assert.equal(now(p), "1.0.0", b.out + b.err); assert.equal((await later(p, "check", "config")).err, ""); assert.equal(theirs(p), words); assert.ok(hits >= 3, `only ${hits} were killed while they ran`); assert.deepEqual(left(p), []);
  });
} });
