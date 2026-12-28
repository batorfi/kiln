// r66 T019 (FR-009, research R5): a place of its own in which two features, also from two clones, stand together. Nothing of either changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endPlace, placeForPair } from "#workshop/pair.ts";
import { branch, commitAll, git, newRepo, pair, put, SHOP } from "./support/pairs.ts";

async function world(run: (dir: string) => Promise<void>): Promise<void> { const dir = mkdtempSync(join(tmpdir(), "k66p-")); try { await run(dir); } finally { rmSync(dir, { recursive: true, force: true }); } }
/** All that a repository has: branches, worktrees, what lies changed, and every object. */
const all = (repo: string): string => [git(repo, "for-each-ref"), git(repo, "worktree", "list"), git(repo, "status", "--porcelain"), git(repo, "cat-file", "--batch-all-objects", "--batch-check")].join("\n--\n");

test("two branches of one repository stand together in a place of its own, and the repository has nothing new", () => world(async (dir) => {
  const repo = join(dir, "shop"), main = newRepo(repo), p = pair("a function has another name"), a = branch(repo, "a", p.a), b = branch(repo, "b", p.b), was = all(repo);
  const place = await placeForPair(join(dir, "pairs/a"), [repo, repo]), both = await place.join([main, a, b]); assert.deepEqual(both.conflicts, []); await place.stand(both.commit!);
  assert.match(readFileSync(join(place.at, "src/price.mjs"), "utf8"), /function sum/); assert.match(readFileSync(join(place.at, "src/voucher.mjs"), "utf8"), /total/); assert.equal(all(repo), was);
  // what a command left there is gone before the next one stands there, also what Git does not look at
  writeFileSync(join(place.at, ".gitignore"), "out\n"); mkdirSync(join(place.at, "out")); writeFileSync(join(place.at, "out/x"), "x"); writeFileSync(join(place.at, "src/price.mjs"), "changed");
  const alone = await place.join([main, b]); await place.stand(alone.commit!); assert.ok(!existsSync(join(place.at, "out"))); assert.ok(!existsSync(join(place.at, ".gitignore"))); assert.match(readFileSync(join(place.at, "src/price.mjs"), "utf8"), /function total/);
  await endPlace(place.at); assert.deepEqual(readdirSync(join(dir, "pairs")), []);
}));
test("two clones: each has what the other does not know, and neither gets anything", () => world(async (dir) => {
  const one = join(dir, "one"), two = join(dir, "two"); newRepo(one); git(dir, "clone", "-q", one, two); git(two, "config", "user.name", "Ben"); git(two, "config", "user.email", "ben@example.com");
  const p = pair("both take the same number"), a = branch(one, "a", p.a), b = branch(two, "b", p.b), was = [all(one), all(two)]; assert.throws(() => git(one, "cat-file", "-e", b));
  const place = await placeForPair(join(dir, "pairs/a"), [one, two]), both = await place.join([git(one, "rev-parse", "main"), a, b]); await place.stand(both.commit!);
  assert.deepEqual(readdirSync(join(place.at, "src/pages")).sort(), ["help.mjs", "home.mjs", "orders.mjs"]); assert.deepEqual([all(one), all(two)], was);
}));
test("a copy that is a worktree lends the objects of its repository", () => world(async (dir) => {
  const repo = join(dir, "shop"), main = newRepo(repo); git(repo, "worktree", "add", "-q", "-b", "a", join(dir, "copy")); put(join(dir, "copy"), { "new.txt": "new\n" }); const a = commitAll(join(dir, "copy"), "new");
  const place = await placeForPair(join(dir, "pair"), [join(dir, "copy")]); await place.stand((await place.join([main, a])).commit!); assert.ok(existsSync(join(place.at, "new.txt")));
}));
test("lines that conflict are named, with whose they are, and nothing stands there for them", () => world(async (dir) => {
  const repo = join(dir, "shop"), main = newRepo(repo), p = pair("the same line"), a = branch(repo, "a", p.a), b = branch(repo, "b", p.b), place = await placeForPair(join(dir, "pair"), [repo]);
  assert.deepEqual(await place.join([main, a, b]), { commit: null, conflicts: ["src/settings.mjs"], at: 2 });
}));
test("a main that moved on counts, and a branch that is in it already changes nothing", () => world(async (dir) => {
  const repo = join(dir, "shop"); newRepo(repo); const a = branch(repo, "a", { "a.txt": "a\n" }); put(repo, { "m.txt": "m\n" }); const main = commitAll(repo, "main goes on"), place = await placeForPair(join(dir, "pair"), [repo]);
  const x = await place.join([main, a]); await place.stand(x.commit!); assert.ok(existsSync(join(place.at, "a.txt")) && existsSync(join(place.at, "m.txt")));
  assert.equal((await place.join([main, git(repo, "rev-parse", "HEAD~1")])).commit, main); assert.equal((await place.join([git(repo, "rev-parse", "HEAD~1"), a])).commit, a);
}));
test("its Git data lies beside it, and only a file in it says where", () => world(async (dir) => {
  const repo = join(dir, "shop"); newRepo(repo); const place = await placeForPair(join(dir, "pair"), [repo]); assert.ok(statSync(join(place.at, ".git")).isFile()); assert.ok(statSync(`${place.at}.git`).isDirectory());
  // made once more where a crash left half of one
  rmSync(`${place.at}.git`, { recursive: true }); const again = await placeForPair(place.at, [repo]); await again.stand(git(repo, "rev-parse", "main")); assert.equal(readFileSync(join(again.at, "src/price.mjs"), "utf8"), SHOP["src/price.mjs"]);
}));
test("hooks of a project do not run there, and a project that is not there is said", () => world(async (dir) => {
  const repo = join(dir, "shop"), main = newRepo(repo); mkdirSync(join(dir, "tpl/hooks"), { recursive: true }); writeFileSync(join(repo, ".git/hooks/post-checkout"), `#!/bin/sh\ntouch ${join(dir, "ran")}\n`, { mode: 0o755 });
  const place = await placeForPair(join(dir, "pair"), [repo]); await place.stand(main); assert.ok(!existsSync(join(dir, "ran"))); await assert.rejects(placeForPair(join(dir, "other"), [join(dir, "nowhere")]), /cannot be read/);
}));
