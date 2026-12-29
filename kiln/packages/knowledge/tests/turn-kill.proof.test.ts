// r66 T006 (SC-004): a writer is killed at every point of its turn. The next one writes within ten seconds, and no page is half there: it is in the base, in its list and in its history, or nowhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { nameInIndex } from "#knowledge/index-lines.ts";
import { commitUnitWork, ensureVault, inTurn, writeVaultFile } from "#knowledge/vault.ts";

const half = fileURLToPath(new URL("support/half.mts", import.meta.url));
const say = (v: string, ...a: string[]): string => execFileSync("git", a, { cwd: v, encoding: "utf8" }).trim();

/** `with`: the git that it started is killed too, as when the machine ends all of a program. */
async function kill(after: number, withGit: boolean): Promise<"nothing" | "all"> {
  const dir = mkdtempSync(join(tmpdir(), "turnkill-")), v = join(dir, "base");
  try {
    await ensureVault(v); await writeVaultFile(v, "pages/common.md", "# Common\n"); await nameInIndex(v, "pages/common.md"); await commitUnitWork(v, "0", ["pages/common.md", "index.md"], "common");
    writeFileSync(join(v, "pages/theirs.md"), "# A person is writing this\n");
    const { NODE_OPTIONS: _, ...env } = process.env, c = spawn(process.execPath, [half, v, "killed"], { cwd: fileURLToPath(new URL("..", import.meta.url)), env, stdio: ["ignore", "pipe", "inherit"], detached: true });
    await once(c.stdout, "data"); await new Promise((r) => setTimeout(r, after));
    process.kill(withGit ? -c.pid! : c.pid!, "SIGKILL");
    const from = Date.now();
    await inTurn(v, async () => { await writeVaultFile(v, "pages/next.md", "# next\n"); await nameInIndex(v, "pages/next.md"); await commitUnitWork(v, "next", ["pages/next.md", "index.md"], "page next"); });
    assert.ok(Date.now() - from < 10_000, `${Date.now() - from} ms`);
    try { process.kill(-c.pid!, "SIGKILL"); } catch { /* all of it is gone */ }
    const page = existsSync(join(v, "pages/killed.md")), common = readFileSync(join(v, "pages/common.md"), "utf8"), list = readFileSync(join(v, "index.md"), "utf8"), told = say(v, "log", "--format=%s").split("\n").includes("page killed");
    assert.deepEqual([common.includes("- killed"), list.includes("[[killed]]"), told], [page, page, page], `after ${after} ms${withGit ? ", with its git" : ""}`);
    assert.match(list, /\[\[next\]\]/); assert.equal(say(v, "status", "--porcelain"), "?? pages/theirs.md");
    assert.equal(say(v, "show", "--name-only", "--format=", "HEAD"), "index.md\npages/next.md", "nothing of the killed one is in somebody else's commit");
    return page ? "all" : "nothing";
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

for (const withGit of [false, true]) test(`a writer is killed at 30 moments of its turn${withGit ? ", and its git with it" : ""}`, async () => {
  const came: string[] = [], moments = Array.from({ length: 30 }, (_, i) => i * 6);
  for (let i = 0; i < moments.length; i += 6) came.push(...(await Promise.all(moments.slice(i, i + 6).map((ms) => kill(ms, withGit)))));
  // on a busy machine 174 ms are over before the commit: then later moments are tried too, until one is after it (found 2026-12-29)
  for (let ms = 300; !came.includes("all") && ms < 10_000; ms *= 2) came.push(await kill(ms, withGit));
  assert.ok(came.includes("nothing"), "some before the commit"); assert.ok(came.includes("all"), "and some after it");
});
