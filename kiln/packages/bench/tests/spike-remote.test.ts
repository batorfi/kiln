// r35 T048, T050 (FR-072): what a push would take along, and what may hide it: a history that was cleaned later, a message, a name, an object that git shows in the place of another.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { commitsIn, fetchSpike, notThere, pushesTo, pushSpike, secretsOnTheWay, tipOf } from "#bench/spike/remote.ts";
import { withLab } from "./support/spike.ts";

const look = (text: string): number[] => text.split("\n").flatMap((l, i) => (l.includes("SESAME") ? [i + 1] : []));
test("every version of every file, every message and every author is looked at; what the base has already is not", () => withLab(async (l) => {
  writeFileSync(join(l.repo, "old.txt"), "SESAME was here\n"); l.git(l.repo, "add", "old.txt"); l.git(l.repo, "commit", "-q", "-m", "base");
  const s = await l.begin(), put = (file: string, text: string, message: string, ...more: string[]): string => { writeFileSync(join(s.folder, file), text); l.git(s.folder, "add", "-A"); l.git(s.folder, ...more, "commit", "-q", "-m", message); return l.git(s.folder, "rev-parse", "HEAD"); };
  const one = put("k.txt", "a\nSESAME 1\n", "one"); put("k.txt", "a\n", "two"); put("old.txt", "SESAME was here\nmore\n", "three");
  const four = put("b.txt", "b\n", "four\n\n\x01SESAME after a mark that ends nothing"), five = put("c.txt", "c\n", "five", "-c", "user.name=SESAME");
  const tip = await tipOf(l.repo, s.branch), found = async () => (await secretsOnTheWay(l.repo, s.base, tip, look)).map((f) => [f.commit, f.file, f.line, f.gone]);
  assert.equal(await commitsIn(l.repo, s.base, tip), 5);
  const all = await found(); assert.equal(all.length, 3); assert.deepEqual(all.find((f) => f[1] === "k.txt"), [one, "k.txt", 2, true]); assert.deepEqual(all.filter((f) => f[1] === "").map((f) => f[0]).sort(), [four, five].sort());
  // git can be told to show a harmless object in the place of the real one, and a push sends the real one
  writeFileSync(join(l.root, "clean"), "a\nnothing\n"); l.git(l.repo, "replace", l.git(l.repo, "rev-parse", `${one}:k.txt`), l.git(l.repo, "hash-object", "-w", join(l.root, "clean")));
  assert.equal(l.git(l.repo, "show", `${one}:k.txt`), "a\nnothing"); assert.deepEqual(await found(), all);
  // or that a commit follows another than it does, so that those between are not seen
  mkdirSync(join(l.repo, ".git/info"), { recursive: true }); writeFileSync(join(l.repo, ".git/info/grafts"), `${tip} ${s.base}\n`);
  assert.equal(l.git(l.repo, "rev-list", "--count", tip, `^${s.base}`), "1"); assert.equal(await commitsIn(l.repo, s.base, tip), 5); assert.deepEqual(await found(), all);
}));

test("exactly the commit that was shown goes, never over another branch, and only from a base that is there; a branch that says something else is not taken", () => withLab(async (l) => {
  const server = join(l.root, "server.git"); await assert.rejects(pushesTo(l.repo), /has no "origin"/);
  l.git(l.root, "clone", "-q", "--bare", l.repo, server); l.git(l.repo, "remote", "add", "origin", "https://ana:sesame@example.invalid/x.git"); assert.deepEqual(await pushesTo(l.repo), ["https://example.invalid/x.git"]);
  l.git(l.repo, "remote", "set-url", "origin", server); l.git(l.repo, "fetch", "-q");
  const s = await l.begin(); assert.equal(await notThere(l.repo, s.base), 0);
  writeFileSync(join(s.folder, "a"), "1"); l.git(s.folder, "add", "-A"); l.git(s.folder, "commit", "-q", "-m", "shown"); const shown = await tipOf(l.repo, s.branch);
  writeFileSync(join(s.folder, "a"), "2"); l.git(s.folder, "commit", "-qam", "later");
  await assert.rejects(pushSpike(l.repo, "main", shown), /not a spike's branch/);
  await pushSpike(l.repo, s.branch, shown); assert.equal(l.git(server, "rev-parse", s.branch), shown);
  await fetchSpike(l.repo, { branch: s.branch, base: s.base, commit: shown });
  await assert.rejects(fetchSpike(l.repo, { branch: s.branch, base: s.base, commit: await tipOf(l.repo, s.branch) }), /does not hold the commit/);
  await assert.rejects(fetchSpike(l.repo, { branch: "spike/none", base: s.base, commit: shown }), /has no branch spike\/none/);
  l.git(server, "update-ref", `refs/heads/${s.branch}`, l.git(server, "commit-tree", "-m", "another", `${s.base}^{tree}`)); await assert.rejects(pushSpike(l.repo, s.branch, shown), /push failed/);
}));
