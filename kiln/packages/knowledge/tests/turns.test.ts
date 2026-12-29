// r66 T002, T004, T005 (SC-003, FR-016 to FR-019): several processes write to one knowledge base.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { takeTurn } from "#durable/turns.ts";
import { completeIndex, nameInIndex } from "#knowledge/index-lines.ts";
import { commitUnitWork, ensureVault, inTurn, removeVaultFile, whoWrites, willReplace, writeVaultFile } from "#knowledge/vault.ts";

const writer = fileURLToPath(new URL("support/writer.mts", import.meta.url)), packages = fileURLToPath(new URL("../..", import.meta.url));
const withBase = async (run: (v: string) => Promise<void>): Promise<void> => { const dir = mkdtempSync(join(tmpdir(), "turns-")), v = join(dir, "base"); try { await run(v); } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); } };
const say = (v: string, ...a: string[]): string => execFileSync("git", a, { cwd: v, encoding: "utf8" }).trim();
const text = (v: string, p: string): string => readFileSync(join(v, p), "utf8");
const at = (v: string): string => join(v, ".git", "kiln-turn");
/** As a kill leaves it: what the turn noted is there, and nobody has the lock. */
async function killed(v: string, work: () => Promise<void>): Promise<void> {
  const { cpSync } = await import("node:fs"), kept = `${v}-kept`;
  await inTurn(v, async () => { await work(); cpSync(at(v), kept, { recursive: true }); });
  cpSync(kept, at(v), { recursive: true }); rmSync(kept, { recursive: true });
}

test("SC-003: four processes write 60 pages at once, and all of them are in the base, in its list and in its history", () => withBase(async (v) => {
  mkdirSync(v, { recursive: true });
  const { NODE_OPTIONS: _, ...env } = process.env;
  const said = await Promise.all(["a", "b", "c", "d"].map((me) => promisify(execFile)(process.execPath, [writer, v, me, "15"], { cwd: packages, env })));
  assert.deepEqual(said.map((s) => JSON.parse(s.stdout)), [[], [], [], []]);
  const list = text(v, "index.md"), subjects = say(v, "log", "--format=%s").split("\n");
  for (const me of ["a", "b", "c", "d"]) for (let i = 0; i < 15; i++) {
    assert.equal(text(v, `pages/${me}-${i}.md`), `# ${me} ${i}\n`);
    assert.equal(list.split(`[[${me}-${i}]]`).length, 2, `${me}-${i} once in the list`);
    assert.equal(subjects.filter((s) => s === `page ${me}-${i}`).length, 1);
  }
  assert.equal(subjects.length, 61, "and the first commit, once");
  assert.equal(say(v, "status", "--porcelain"), "");
  assert.equal(existsSync(at(v)), false);
}));

test("FR-018: what a killed turn left half written is taken back, and what a person changed stays", () => withBase(async (v) => {
  await ensureVault(v);
  await writeVaultFile(v, "pages/old.md", "# old\n"); await writeVaultFile(v, "pages/goes.md", "# goes\n"); await commitUnitWork(v, "1", ["pages/old.md", "pages/goes.md"], "two");
  writeFileSync(join(v, "pages/theirs.md"), "# a person's\n");
  await killed(v, async () => {
    await writeVaultFile(v, "pages/new.md", "# new\n"); await nameInIndex(v, "pages/new.md");
    await writeVaultFile(v, "pages/old.md", "# once\n"); await writeVaultFile(v, "pages/old.md", "# twice\n");
    await writeVaultFile(v, "pages/touched.md", "# KILN\n"); await removeVaultFile(v, "pages/goes.md");
    say(v, "add", "pages/new.md", "index.md");
  });
  writeFileSync(join(v, "pages/touched.md"), "# KILN, and a person since\n");
  await inTurn(v, async () => {
    assert.equal(existsSync(join(v, "pages/new.md")), false); assert.doesNotMatch(text(v, "index.md"), /new/);
    assert.equal(text(v, "pages/old.md"), "# old\n"); assert.equal(text(v, "pages/goes.md"), "# goes\n");
    assert.equal(text(v, "pages/touched.md"), "# KILN, and a person since\n");
  });
  assert.equal(say(v, "status", "--porcelain"), "?? pages/theirs.md\n?? pages/touched.md");
}));

test("what got as far as the commit stays, though the turn was killed right after", () => withBase(async (v) => {
  await ensureVault(v);
  await killed(v, async () => { await writeVaultFile(v, "pages/new.md", "# new\n"); await nameInIndex(v, "pages/new.md"); await commitUnitWork(v, "2", ["pages/new.md", "index.md"], "new"); });
  await inTurn(v, async () => {});
  assert.equal(text(v, "pages/new.md"), "# new\n"); assert.match(text(v, "index.md"), /\[\[new\]\]/); assert.equal(say(v, "status", "--porcelain"), "");
}));

test("a folder that is written anew as a whole is as it was in the last commit, and the part that is not touched stays", () => withBase(async (v) => {
  await ensureVault(v);
  await writeVaultFile(v, "team/a.md", "a\n"); await commitUnitWork(v, "3", ["team"], "team"); await writeVaultFile(v, "team/concept/mine.md", "stays\n");
  await killed(v, async () => { willReplace(v, "team", "team/concept"); rmSync(join(v, "team/a.md")); writeFileSync(join(v, "team/b.md"), "half"); });
  await inTurn(v, async () => {});
  assert.deepEqual(readdirSync(join(v, "team")).sort(), ["a.md", "concept"]); assert.equal(text(v, "team/concept/mine.md"), "stays\n");
}));

test("the work throws: its files are as before, and the next turn begins clean", () => withBase(async (v) => {
  await ensureVault(v);
  await assert.rejects(inTurn(v, async () => { await writeVaultFile(v, "pages/x.md", "# x\n"); await nameInIndex(v, "pages/x.md"); throw new Error("no"); }), /no/);
  assert.equal(say(v, "status", "--porcelain"), "");
}));

test("git's own lock: of a killed turn it is taken away, of another program it is waited for", () => withBase(async (v) => {
  await ensureVault(v);
  await killed(v, async () => {}); writeFileSync(join(v, ".git/index.lock"), "");
  await writeVaultFile(v, "pages/a.md", "# a\n"); assert.ok(await commitUnitWork(v, "4", ["pages/a.md"], "a"));
  writeFileSync(join(v, ".git/index.lock"), ""); setTimeout(() => rmSync(join(v, ".git/index.lock")), 400);
  await writeVaultFile(v, "pages/b.md", "# b\n"); assert.ok(await commitUnitWork(v, "5", ["pages/b.md"], "b"));
}));

test("who writes now can be read, and nobody afterwards", () => withBase(async (v) => {
  await ensureVault(v); assert.equal(whoWrites(v), null);
  await takeTurn(at(v), async () => { assert.equal(whoWrites(v)?.who, "The factory shop-web"); }, { who: "The factory shop-web" });
  assert.equal(whoWrites(v), null); assert.equal(whoWrites(join(v, "nothing")), null);
}));

test("FR-016: every place that commits to a knowledge base does so in a turn, with the writing before it", async () => {
  const inTheirs = new Set(["finalizeKeeperWork", "commitWhatIsNew", "finish", "renamed", "write"]); // called in a turn, and only there
  const seen: string[] = [], out: string[] = [];
  for (const pkg of ["knowledge", "scan", "explore", "cli", "bench", "server", "durable"]) for (const f of (await readdir(join(packages, pkg, "src"), { recursive: true })).filter((n) => n.endsWith(".ts") && !(pkg === "knowledge" && n === "vault.ts"))) {
    const code = await readFile(join(packages, pkg, "src", f), "utf8");
    for (const m of code.matchAll(/(?<!function )\b(?:commitUnitWork|commitPersonsPage|commitRelations|finalizeKeeperWork|commitWhatIsNew)\(/g)) {
      const before = code.slice(0, m.index), start = Math.max(...[...before.matchAll(/^(?:export )?(?:async )?(?:function|const) (\w+)/gm)].map((x) => x.index), 0), name = /(?:function|const) (\w+)/.exec(code.slice(start))![1];
      seen.push(name);
      if (!/\binTurn\(/.test(before.slice(start)) && !inTheirs.has(name) && name !== "bring") out.push(`${pkg}/${f}: ${name}`);
    }
  }
  assert.ok(seen.length >= 15, `${seen.length} places`);
  assert.deepEqual(out, []);
});

test("FR-020: pages that KILN wrote and that the list lost are added once; what a person took out or wrote themselves is not", () => withBase(async (v) => {
  await ensureVault(v);
  const commit = (unit: string | null, ...paths: string[]): void => { say(v, "add", "--", ...paths); say(v, "commit", "-q", "-m", unit ? `x\n\nkiln-unit: ${unit}` : "x"); };
  for (const n of ["lost", "never", "out", "kept"]) writeFileSync(join(v, `pages/${n}.md`), `# The ${n}\n`);
  mkdirSync(join(v, "pages/codebase")); writeFileSync(join(v, "pages/codebase/scanned.md"), "# s\n");
  const first = text(v, "index.md");
  writeFileSync(join(v, "index.md"), `${first}\n- [[lost]]: The lost\n- [[out]]: The out\n- [[kept]]: The kept\n`); commit("1", "pages", "index.md");
  writeFileSync(join(v, "index.md"), `${first}\n- [[out]]: The out\n- [[kept]]: The kept\n`); commit("2", "index.md"); // the other factory had read the list before
  writeFileSync(join(v, "index.md"), `${first}\n- [[kept]]: The kept\n`); writeFileSync(join(v, "pages/theirs.md"), "# Theirs\n"); commit(null, "index.md", "pages/theirs.md");
  writeFileSync(join(v, "index.md"), `${text(v, "index.md")}half a line`);
  assert.deepEqual((await completeIndex(v)).added, [], "a person is at it");
  say(v, "checkout", "-q", "index.md");
  const done = await completeIndex(v);
  assert.deepEqual(done.added, ["pages/lost.md", "pages/never.md"]); assert.ok(done.commit);
  assert.match(text(v, "index.md"), /- \[\[kept\]\]: The kept\n- \[\[lost\]\]: The lost\n- \[\[never\]\]: The never\n$/);
  assert.deepEqual(await completeIndex(v), { added: [], commit: null });
}));
