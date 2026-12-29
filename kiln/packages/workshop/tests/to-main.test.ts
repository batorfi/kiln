// From the rehearsal of 2026-12-29: Spec Kit and the approved constitution come onto main as one commit, and nothing of the person's is touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { bringToMain, lookToMain } from "../src/to-main.ts";

const RULES = ".specify/memory/constitution.md", CHARTER = ".specify/memory/experience-charter.md";
const git = (at: string, ...a: string[]): string => execFileSync("git", ["-c", "commit.gpgsign=false", ...a], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(), put = (at: string, files: Record<string, string>): void => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(at, p)), { recursive: true }); writeFileSync(join(at, p), t); } };
/** The person's folder with main open, and the factory's own folder on a branch of its own, as `kiln init` leaves them. */
async function room(run: (x: { shop: string; own: string }) => Promise<void>, o: { committed?: boolean } = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k-main-"))), shop = join(dir, "shop"), own = join(dir, "own"); mkdirSync(shop);
  try {
    git(shop, "init", "-q", "-b", "main"); git(shop, "config", "user.name", "t"); git(shop, "config", "user.email", "t@example.invalid"); put(shop, { "a.js": "1\n", ".gitignore": "*.log\n" }); git(shop, "add", "-A"); git(shop, "commit", "-qm", "first"); git(shop, "worktree", "add", "-q", "-b", "kiln/shop", own);
    put(own, { ".specify/init-options.json": "{}\n", ".specify/scripts/bash/setup-plan.sh": "#!/bin/sh\n", ".pi/prompts/speckit.plan.md": "plan\n", [RULES]: "the template\n", ".claude/skills/speckit-plan/SKILL.md": "kit\n" }); chmodSync(join(own, ".specify/scripts/bash/setup-plan.sh"), 0o755);
    if (o.committed !== false) { git(own, "add", "-A"); git(own, "commit", "-qm", "specify init"); }
    put(own, { [RULES]: "our rules\n", [CHARTER]: "a draft\n", ".specify/feature.json": "{}\n", ".specify/x.log": "x\n", ".claude/skills/mine/SKILL.md": "not Spec Kit's\n", "b.js": "2\n" }); await run({ shop, own });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
test("one commit with Spec Kit and what was approved: no draft, nothing else, and the open folder comes along with what the person has staged", () => room(async ({ shop, own }) => {
  put(shop, { "mine.txt": "mine\n", "a.js": "changed\n" }); git(shop, "add", "mine.txt"); const was = git(shop, "rev-parse", "main"), look = await lookToMain(own, [RULES]);
  assert.deepEqual([look.name, look.branch, look.files.map((f) => f.path), look.kept], ["main", "kiln/shop", [".claude/skills/speckit-plan/SKILL.md", ".pi/prompts/speckit.plan.md", ".specify/init-options.json", RULES, ".specify/scripts/bash/setup-plan.sh"], []]); assert.equal(git(shop, "rev-parse", "main"), was, "looking changes nothing");
  await assert.rejects(bringToMain(own, [RULES], { seen: "other", subject: "s" }), /changed since you looked/); const r = await bringToMain(own, [RULES], { seen: look.seen, subject: "Spec Kit" }); assert.deepEqual([r.name, r.files, git(shop, "rev-parse", "main"), git(shop, "rev-parse", "main^")], ["main", 5, r.commit, was]);
  assert.equal(git(shop, "show", `main:${RULES}`), "our rules"); assert.match(git(shop, "ls-tree", "main", ".specify/scripts/bash/setup-plan.sh"), /^100755/); assert.equal(readFileSync(join(shop, RULES), "utf8"), "our rules\n"); assert.equal(git(shop, "status", "--porcelain"), "M a.js\nA  mine.txt", "the person's own changes are as they were"); assert.equal(git(shop, "show", "--format=", "--name-only", "main").split("\n").length, 5);
  assert.equal(readFileSync(join(own, CHARTER), "utf8"), "a draft\n"); assert.deepEqual((await lookToMain(own, [RULES])).files, []); await assert.rejects(bringToMain(own, [RULES], { seen: (await lookToMain(own, [RULES])).seen, subject: "s" }), /has all of it already/);
  // the rules are changed and approved again: only that file goes, over the older text
  put(own, { [RULES]: "new rules\n" }); const again = await lookToMain(own, [RULES]); assert.deepEqual(again.files, [{ path: RULES, isNew: false }]); await bringToMain(own, [RULES], { seen: again.seen, subject: "s" }); assert.equal(readFileSync(join(shop, RULES), "utf8"), "new rules\n");
}));
test("what was not committed on the factory's branch yet comes too; without a yes to the constitution its draft does not", () => room(async ({ own }) => {
  const look = await lookToMain(own, []); assert.deepEqual(look.files.map((f) => f.path), [".claude/skills/speckit-plan/SKILL.md", ".pi/prompts/speckit.plan.md", ".specify/init-options.json", ".specify/scripts/bash/setup-plan.sh"]);
}, { committed: false }));
test("a file that main has with another text stays; a file of the person's in the way is never written over", () => room(async ({ shop, own }) => {
  put(shop, { ".specify/init-options.json": '{"mine":1}\n' }); git(shop, "add", "-A"); git(shop, "commit", "-qm", "mine"); assert.deepEqual((await lookToMain(own, [RULES])).kept, [".specify/init-options.json"]);
  put(shop, { [RULES]: "written by hand\n" }); const was = git(shop, "rev-parse", "main"); await assert.rejects(bringToMain(own, [RULES], { seen: (await lookToMain(own, [RULES])).seen, subject: "s" }), (e: Error) => /files of the same name that are in no commit/.test(e.message) && e.message.includes(RULES)); assert.equal(git(shop, "rev-parse", "main"), was); assert.equal(readFileSync(join(shop, RULES), "utf8"), "written by hand\n");
}));
test("main is open in no folder: only the branch moves; a main that went another way than the code host's is left alone", () => room(async ({ shop, own }) => {
  git(shop, "checkout", "-q", "-b", "work"); const look = await lookToMain(own, [RULES]), r = await bringToMain(own, [RULES], { seen: look.seen, subject: "s" }); assert.equal(git(shop, "rev-parse", "main"), r.commit); assert.equal(existsSync(join(shop, ".specify")), false);
  // the host has another commit than the person's own main
  git(shop, "remote", "add", "origin", "https://example.invalid/x.git"); const other = git(shop, "commit-tree", "work^{tree}", "-p", "work", "-m", "theirs"); git(shop, "update-ref", "refs/remotes/origin/main", other); const l2 = await lookToMain(own, [RULES]); await assert.rejects(bringToMain(own, [RULES], { seen: l2.seen, subject: "s" }), /gone different ways/); assert.equal(git(shop, "rev-parse", "main"), r.commit);
}));
