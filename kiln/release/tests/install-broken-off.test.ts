// r32 T008 (FR-005, SC-005): the installation is broken off, at each of its steps. What was there before still works, and the next time it succeeds.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, readlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseAt, removed } from "./support/installed.ts";
import { kiln, person, run, wrote } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32ib-")), shop = join(dir, "shop"), [one, two] = await Promise.all([releaseAt(shop, "1.0.0"), releaseAt(shop, "1.1.0")]), web = await playReleases(shop, "1.0.0"), line = readFileSync(join(one.folder, "install.sh"), "utf8"), me = () => person(dir, web);
after(async () => { await web.close(); removed(dir); });

test("broken off at each step it leaves what was there before, and the next time it succeeds", async () => {
  const fresh = me(), whole = line; for (const part of [0.2, 0.6, 0.95]) { const r = await run(fresh, [], whole.slice(0, Math.floor(whole.length * part))); assert.deepEqual(wrote(fresh), [], `the script came in part: ${r.err}`); }
  web.cut = 1_000_000; const cut = await run(fresh, [], line); web.cut = null; assert.equal(cut.code, 1); assert.match(cut.err, /could not be fetched\. Nothing was installed/); assert.deepEqual(readdirSync(fresh.root), []);
  // killed without a word, at more and more moments: with KILN there, and without
  const had = me(); assert.equal((await run(had, [], line)).code, 0); const said = kiln(had, "check", "config").stdout;
  await Promise.all([fresh, had].map(async (p) => { const script = readFileSync(join(two.folder, "install.sh"), "utf8"); for (const ms of [100, 500, 1200, 1800, 2400, 3000, 3600]) {
    const c = spawn("/bin/sh", ["-s"], { env: p.env, cwd: p.home, detached: true, stdio: ["pipe", "ignore", "ignore"] }), end = new Promise((y) => c.on("close", y)); c.stdin.on("error", () => {}); c.stdin.end(script); await new Promise((y) => setTimeout(y, ms)); try { process.kill(-c.pid!, "SIGKILL"); } catch { /* it was done already */ } await end;
    if (p === had || existsSync(p.kiln)) { const now = kiln(p, "check", "config"); assert.equal(now.status, 0, `after ${ms} ms: ${now.stderr}`); assert.equal(now.stdout, said); }
  } }));
  for (const p of [fresh, had]) { const r = await run(p, ["--to", "1.1.0"], line); assert.equal(r.code, 0, r.err); assert.equal(readlinkSync(join(p.root, "current")), "1.1.0"); assert.deepEqual(readdirSync(p.root).filter((d) => d.startsWith(".")), [], "nothing is left of what was broken off"); }
});
