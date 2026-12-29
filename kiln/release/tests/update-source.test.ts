// r32 T015 (FR-023): KILN that runs from its source folder takes the newest commits of the main branch: only forward, only on `main`, and never over anything of the person. GitHub is a folder beside it.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { programAt, removed } from "./support/installed.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32so-")), home = join(dir, "me"), code = join(dir, "code"), hub = join(dir, "hub.git"), other = join(dir, "other"); after(() => removed(dir));
const env = { HOME: home, PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "Mara", GIT_AUTHOR_EMAIL: "mara@example.org", GIT_COMMITTER_NAME: "Mara", GIT_COMMITTER_EMAIL: "mara@example.org" };
const git = (at: string, ...a: string[]): string => execFileSync("git", ["-C", at, ...a], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(), kiln = (...a: string[]) => spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", join(code, "kiln/packages/cli/src/main.ts"), "update", ...a, ], { cwd: code, env, encoding: "utf8" });
const theirs = (what: string): void => { writeFileSync(join(other, "news.md"), what); git(other, "add", "-A"); git(other, "commit", "-qm", what); git(other, "push", "-q", "origin", "main"); };
test("only forward on main, with a yes, and never over changes or commits of the person", async () => {
  mkdirSync(home); await programAt(code, "1.0.0", { writable: true }); rmSync(join(code, "release.json")); writeFileSync(join(code, ".gitignore"), "node_modules/\nkiln.host/\n"); writeFileSync(join(code, "kiln/package-lock.json"), "{}\n");
  git(code, "init", "-qb", "main"); git(code, "config", "gc.auto", "0"); git(code, "config", "maintenance.auto", "false"); // git would tidy up beside the clone
  git(code, "add", "-A"); git(code, "commit", "-qm", "first"); git(dir, "clone", "-q", "--bare", code, hub); git(code, "remote", "add", "origin", hub); git(dir, "clone", "-q", hub, other); const head = (): string => git(code, "rev-parse", "HEAD"), first = head();
  assert.match(kiln().stdout, /has everything of the main branch on GitHub/); theirs("one"); theirs("two");
  const no = kiln(); assert.equal(no.status, 1); assert.match(no.stdout, /KILN runs from its folder .+, 2 commits behind the main branch on GitHub\./); assert.match(no.stderr, /Nobody can be asked here/); assert.equal(head(), first); assert.equal(kiln("--look").status, 0); assert.equal(head(), first);
  writeFileSync(join(code, "kiln.config/tiers.yaml"), "# mine\n"); const mine = kiln("--yes"); assert.equal(mine.status, 1); assert.match(mine.stderr, /1 file is changed by you: tiers\.yaml\. KILN does not touch this folder\. Commit them or put them aside, then try again\./); assert.equal(readFileSync(join(code, "kiln.config/tiers.yaml"), "utf8"), "# mine\n"); assert.equal(head(), first); git(code, "checkout", "--", ".");
  git(code, "checkout", "-qb", "try"); assert.match(kiln("--yes").stderr, /stands on the branch try, and not on main/); git(code, "checkout", "-q", "main"); const yes = kiln("--yes"); assert.equal(yes.status, 0, yes.stderr); assert.match(yes.stdout, /KILN is at [0-9a-f]+ now\. What runs has to be started again\./); assert.equal(head(), git(other, "rev-parse", "HEAD")); assert.equal(readFileSync(join(code, "news.md"), "utf8"), "two");
  theirs("three"); writeFileSync(join(code, "own.md"), "x"); git(code, "add", "-A"); git(code, "commit", "-qm", "own"); const at = head(); assert.match(kiln("--yes").stderr, /1 commit of your own/); assert.equal(head(), at); assert.match(kiln("--to", "1.0.0").stderr, /runs from its source folder/);
  rmSync(hub, { recursive: true }); assert.match(kiln().stderr, /GitHub could not be reached, so KILN does not know/);
});
