// r32 T003 (FR-008, FR-009, SC-003): an installed KILN, with an empty home and a program that nobody may write to, goes from setup to a merged pull request. Everything of the person is in their home, and not one file of the program has changed.
// The models, GitHub and the person are played (kiln/release/walk.ts).
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { files, room, setUp, walk } from "../../../release/walk.ts";
import { programAt, removed, REPO, stateOf } from "../../../release/tests/support/installed.ts";

const dir = mkdtempSync(join(tmpdir(), "k32i-")), program = await programAt(join(dir, "1.0.0")), before = await stateOf(program), main = [process.execPath, join(program, "kiln/packages/cli/src/main.ts")], agents = join(REPO, "kiln.config/agents");
after(() => { removed(program); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });
const at = (name: string) => room(join(dir, name), main, agents), unchanged = async (): Promise<void> => assert.deepEqual(await stateOf(program), before);

test("an account without anything: what only looks says so in a sentence, and makes nothing in the program", { concurrency: true }, async () => {
  const r = await at("empty"); try {
    const look = await Promise.all([["doctor"], ["check"], ["now"], ["status"], ["needs"], ["insights"], ["flow", "list"], ["health"], ["agent", "list"]].map(async (a) => ({ a: a.join(" "), ...(await r.kiln(...a)) })));
    for (const x of look) { assert.ok(x.code !== null && x.out + x.err !== "", x.a); assert.doesNotMatch(x.out + x.err, /\n\s+at .+:\d+:\d+|EACCES|EROFS|ENOENT/, `${x.a}\n${x.out}${x.err}`); }
    const check = await r.kiln("check", "flow"); assert.equal(check.code, 2); assert.match(check.err, /this one is installed/); await unchanged();
  } finally { await r.close(); }
});
test("from setup to the merge: all of it is in the home of the person, and the program is as it was", async () => {
  const r = await at("whole"); try {
    await setUp(r); await r.owner(); await walk(r); await unchanged();
    assert.ok(files(r, "main").includes("src/hours.mjs")); assert.match(await r.must("health"), /./); for (const d of ["factories", "host", "workshop", "workshop.yaml"]) assert.ok(existsSync(join(r.home, "kiln", d)), d);
    assert.deepEqual(readdirSync(r.home).filter((f) => !["kiln", ".gitconfig", "Library", ".cache", ".config", ".local", ".npm"].includes(f)), [], "nothing of KILN beside it in the home; the others are caches of git, uv and npm");
  } finally { await r.close(); }
});
