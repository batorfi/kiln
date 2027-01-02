// r32 T009 (FR-007): `kiln uninstall` removes the program and its command, and nothing of the person.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseAt, removed, stateOf } from "./support/installed.ts";
import { kiln, person, run } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32un-")), shop = join(dir, "shop"), one = await releaseAt(shop, "1.0.0"), web = await playReleases(shop, "1.0.0"), line = readFileSync(join(one.folder, "install.sh"), "utf8");
after(async () => { await web.close(); removed(dir); });

test("without a yes nothing goes; with it the program goes, the workshop and what else lies in the folder of the command stay", async () => {
  const p = person(dir, web); assert.equal((await run(p, [], line)).code, 0); mkdirSync(join(p.home, "kiln")); writeFileSync(join(p.home, "kiln/workshop.yaml"), "name: Mine\n"); writeFileSync(join(p.bin, "uv"), "theirs"); const mine = await stateOf(join(p.home, "kiln"));
  const no = kiln(p, "uninstall"); assert.equal(no.status, 1, no.stderr); assert.notEqual(no.stdout, "", no.stderr); assert.match(no.stdout, /^This removes the program, 1 version, \d+ MB\.\nYour workshop stays: ~\/kiln, 0 factories\.\n/); assert.match(no.stderr, /Nobody can be asked here, so nothing was removed/); assert.ok(existsSync(p.kiln));
  const r = kiln(p, "uninstall", "--yes"); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /KILN is removed\. ~\/kiln is as it was/); assert.equal(existsSync(p.root), false); assert.deepEqual(readdirSync(p.bin), ["uv"]); assert.deepEqual(await stateOf(join(p.home, "kiln")), mine);
  assert.equal((await run(p, [], line)).code, 0, "and it can come back"); assert.equal(kiln(p, "check").status === null, false);
});
test("a folder that the person chose is still known when KILN comes back", async () => {
  const p = person(dir, web); assert.equal((await run(p, [], line)).code, 0); const other = join(p.home, "work shop"); mkdirSync(other); writeFileSync(join(p.root, "home"), `${other}\n`);
  assert.match(kiln(p, "uninstall", "--yes").stdout, /Your workshop stays: ~\/work shop/); assert.deepEqual(readdirSync(p.root), ["home"]); assert.equal(existsSync(p.kiln), false);
});
test("while KILN runs it stays, and an agent cannot remove it", async () => {
  const p = person(dir, web); assert.equal((await run(p, [], line)).code, 0);
  const c = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", join(p.root, "1.0.0/kiln/x")], { stdio: "ignore" }); try { const r = kiln(p, "uninstall", "--yes"); assert.equal(r.status, 1); assert.match(r.stderr, /KILN 1\.0\.0 runs just now\. End it first/); } finally { const gone = new Promise((y) => c.on("exit", y)); c.kill(); await gone; }
  p.env.CLAUDECODE = "1"; const r = kiln(p, "uninstall", "--yes"); assert.match(r.stdout, /Nothing is done yet\. The person decides this/); assert.ok(existsSync(p.kiln)); assert.ok(existsSync(p.root));
});
