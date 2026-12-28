// r23 T026: `lintMechanical` against a real, throwaway vault — the deterministic half of the vault contract
// (FR-030-035), no model call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { commitUnitWork, ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { checkCodeGroundedClaims, checkDrift, checkWorkshopCopyEdited, lintInputs, lintLinks, lintMechanical } from "#knowledge/lint.ts";
import { withGitFixture } from "./support/git-fixture.ts";

const run = promisify(execFile);

async function withVault(run: (vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k23-lint-"));
  const vaultPath = join(dir, "vault");
  try {
    await ensureVault(vaultPath);
    await run(vaultPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

async function withFactoryAndVault(workers: WorkersApi, run_: (f: Factory, vaultPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k24-lint-claims-"));
  const vaultPath = join(dir, "vault");
  const f = await openFactory({ store: join(dir, "s"), lane: fakeLane(), workers });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run_(f, vaultPath);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a freshly scaffolded vault has no mechanical findings", () => withVault(async (vaultPath) => {
  assert.deepEqual(await lintMechanical(vaultPath), []);
}));

test("a CRLF page is flagged", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/a.md", "# a\r\nsomething\r\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("CRLF") && f.page === "pages/a.md"));
}));

test("a BOM-prefixed page is flagged", () => withVault(async (vaultPath) => {
  await writeFile(join(vaultPath, "pages", "b.md"), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("# b\n")]));
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("BOM") && f.page === "pages/b.md"));
}));

test("front-matter with a nested mapping is flagged", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "pages/c.md", "---\nname: c\nnested:\n  deep: value\n---\n# c\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes("front-matter") && f.page === "pages/c.md"));
}));

test("a name reused across raw/ and pages/ is flagged as non-unique", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/dup.md", "# raw dup\n");
  await writeVaultFile(vaultPath, "pages/dup.md", "# page dup\n");
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.text.includes('"dup.md"') && f.text.includes("globally unique")));
}));

test("a raw/ file committed a second time (rewritten after it first landed) is flagged (FR-011/T021)", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/s1.md", "first\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "ingest: s1"], { cwd: vaultPath });
  await writeVaultFile(vaultPath, "raw/s1.md", "rewritten\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "curator: rewrite s1"], { cwd: vaultPath });
  const findings = await lintMechanical(vaultPath);
  assert.ok(findings.some((f) => f.page === "raw/s1.md" && f.text.includes("never rewritten")));
}));

test("a raw/ file committed exactly once is never flagged as rewritten", () => withVault(async (vaultPath) => {
  await writeVaultFile(vaultPath, "raw/s2.md", "only once\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "ingest: s2"], { cwd: vaultPath });
  const findings = await lintMechanical(vaultPath);
  assert.ok(!findings.some((f) => f.page === "raw/s2.md"));
}));

test("a direct edit to the pinned workshop/ copy is flagged, the pin commit itself is not (r24 T025, FR-045)", () => withVault(async (vaultPath) => {
  await mkdir(join(vaultPath, "workshop", "pages"), { recursive: true });
  await writeVaultFile(vaultPath, "workshop/pages/index.md", "# workshop\n");
  await commitUnitWork(vaultPath, "workshop-pin:gate:feat1:gate0:1", ["workshop"], "wiki: pin the workshop wiki");
  assert.deepEqual(await checkWorkshopCopyEdited(vaultPath), []);
  await writeVaultFile(vaultPath, "workshop/pages/index.md", "# hand-edited\n");
  await run("git", ["add", "-A"], { cwd: vaultPath });
  await run("git", ["commit", "-q", "-m", "a direct, un-trailered edit"], { cwd: vaultPath });
  const findings = await checkWorkshopCopyEdited(vaultPath);
  assert.ok(findings.some((f) => f.page === "workshop/pages/index.md" && f.text.includes("edited only in the workshop wiki itself")));
}));

test("checkDrift flags a page whose cited code changed since, and never edits the page itself (T035/T039)", () =>
  withGitFixture((fx) => withVault(async (vaultPath) => {
    const before = `---\ncode: ["${fx.path}@${fx.firstCommit}"]\n---\n# an explainer\n\nThe function returns 1.\n`;
    await writeVaultFile(vaultPath, "pages/feat1-explainer-lane.md", before);
    await run("git", ["add", "-A"], { cwd: vaultPath });
    await run("git", ["commit", "-q", "-m", "ingest: explainer"], { cwd: vaultPath });
    const findings = await checkDrift(vaultPath, fx.root);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].page, "pages/feat1-explainer-lane.md");
    assert.equal(findings[0].citedCommit, fx.firstCommit);
    assert.equal(findings[0].currentCommit, fx.secondCommit);
    const stillThere = await readVaultFile(vaultPath, "pages/feat1-explainer-lane.md");
    assert.equal(stillThere, before, "the cited page itself is left unmodified by the drift check");
  })));

test("checkDrift compares content, not just commit hashes: an unrelated commit after the cited one never drifts a page whose path never actually changed", () =>
  withGitFixture(async (fx) => {
    // a THIRD commit, touching an unrelated file, after fx's own two commits to fx.path
    await writeFile(join(fx.root, "README.md"), "unrelated\n", "utf8");
    await run("git", ["add", "README.md"], { cwd: fx.root });
    await run("git", ["commit", "-q", "-m", "unrelated change"], { cwd: fx.root });
    await withVault(async (vaultPath) => {
      const text = `---\ncode: ["${fx.path}@${fx.secondCommit}"]\n---\n# a page\n`;
      await writeVaultFile(vaultPath, "pages/p.md", text);
      await run("git", ["add", "-A"], { cwd: vaultPath });
      await run("git", ["commit", "-q", "-m", "ingest: p"], { cwd: vaultPath });
      const findings = await checkDrift(vaultPath, fx.root);
      assert.deepEqual(findings, [], "the cited path's own content never changed since the citation, even though HEAD moved on");
    });
  }));

test("checkCodeGroundedClaims flags an explainer page's claim that its own cited excerpt does not support (T037/T040)", () =>
  withFactoryAndVault(fakeWorkers(() => ({
    kind: "done",
    result: { label: "wiki-lint", results: [JSON.stringify({ findings: [{ page: "pages/feat1-explainer-lane.md", text: "claims the function returns 2, but the cited excerpt shows it returns 1" }] })] },
  })), async (f, vaultPath) => {
    await writeVaultFile(vaultPath, "pages/feat1-explainer-lane.md", "---\ncode: [\"src/lane.ts@deadbeef\"]\n---\n# an explainer\n\nThe function returns 2.\n");
    const findings = await checkCodeGroundedClaims(f, vaultPath, "a-model");
    assert.equal(findings.length, 1);
    assert.equal(findings[0].page, "pages/feat1-explainer-lane.md");
    assert.match(findings[0].text, /cited excerpt/);
    assert.equal(await readVaultFile(vaultPath, "pages/feat1-explainer-lane.md"), "---\ncode: [\"src/lane.ts@deadbeef\"]\n---\n# an explainer\n\nThe function returns 2.\n", "the page itself is left unmodified by the claims check");
  }));

test("checkCodeGroundedClaims never schedules anything when no model resolves for wiki-lint", () =>
  withFactoryAndVault(fakeWorkers(() => ({ kind: "done", result: { label: "x", results: ["{}"] } })), async (f, vaultPath) => {
    await writeVaultFile(vaultPath, "pages/feat1-howto.md", "# a how-to\n");
    assert.deepEqual(await checkCodeGroundedClaims(f, vaultPath, null), []);
  }));

test("checkCodeGroundedClaims never calls a page outside the explainer/how-to naming convention", () =>
  withFactoryAndVault(fakeWorkers(() => { throw new Error("should never be called — no explainer/howto page exists"); }), async (f, vaultPath) => {
    await writeVaultFile(vaultPath, "pages/feat1-story.md", "# a story\n");
    assert.deepEqual(await checkCodeGroundedClaims(f, vaultPath, "a-model"), []);
  }));

test("a page that a model elsewhere may not see is not given to it to check (r56)", async () => {
  const vault = mkdtempSync(join(tmpdir(), "k56-lint-")), asked: string[] = [];
  try {
    await ensureVault(vault);
    await writeVaultFile(vault, "pages/f-howto.md", "# open\n\n```ts\n1;\n```\n"); await writeVaultFile(vault, "pages/h-howto.md", "# without any code\n");
    await writeVaultFile(vault, "pages/g-howto.md", "---\nrestricted: true\ncode: [\"a@1\"]\n---\n# closed\n");
    const f = { tasks: { create: async (key: string) => { asked.push(key.split(":")[1]); return { status: "refused" }; } } } as never;
    await checkCodeGroundedClaims(f, vault, "x:cloud");
    assert.deepEqual(asked, ["f-howto.md"]);
    await checkCodeGroundedClaims(f, vault, "here");
    assert.deepEqual(asked.slice(1).sort(), ["f-howto.md", "g-howto.md"]);
  } finally { rmSync(vault, { recursive: true, force: true }); }
});

test("links that lead nowhere and pages that the index does not name are found without a model", () => withVault(async (v) => {
  assert.deepEqual(await lintLinks(v), []);
  await writeVaultFile(v, "index.md", "# Index\n\n- [[a]]: A\n- [b](pages/b.md)\n- [[gone|words]]\n");
  await writeVaultFile(v, "pages/a.md", "# A\n\nSee [[b#part|the other]], [[raw/s.md]], [[S]], [[nowhere]] and `[[only-code]]`.\n\n```\n[[also-code]]\n```\n");
  await writeVaultFile(v, "pages/b.md", "# B\n\n[[index]]\n"); await writeVaultFile(v, "pages/c.md", "# C\n\n[[c]]\n"); await writeVaultFile(v, "raw/s.md", "# S\n\n[[raw-links-are-not-ours]]\n");
  await mkdir(join(v, "pages/codebase"), { recursive: true }); await writeVaultFile(v, "pages/codebase/profile.md", "# Profile\n");
  assert.deepEqual((await lintLinks(v)).map((x) => [x.page, x.text]), [
    ["index.md", "index.md links to [[gone]], and there is no such page"], ["pages/a.md", "pages/a.md links to [[nowhere]], and there is no such page"],
    ["pages/c.md", "pages/c.md is not named in index.md, so nobody finds it from there"]]);
}));

test("the model is told its job, every path and what stands open; one elsewhere hears nothing of what is restricted", () => withVault(async (v) => {
  await writeVaultFile(v, "pages/a.md", "# A\n"); await writeVaultFile(v, "raw/s.md", "s\n");
  await writeVaultFile(v, "pages/pay.md", "---\nrestricted: true\nsources: [raw/wages.md]\n---\n# Who earns what\n"); await writeVaultFile(v, "raw/wages.md", "w\n");
  const open = [{ page: "pages/a.md", text: "says 1,\nraw/s.md says 2", kind: "outdated" }, { page: "pages/a.md", text: "denies [[pay]]", kind: "contradiction" }, { page: "pages/pay.md", text: "old", kind: "outdated" }, { page: "pages/a.md", text: "is due", kind: "due" }, { page: "pages/a.md", text: "says too much", kind: "claim" }] as never;
  assert.deepEqual(await lintInputs(v, "here", open), ["Job: the whole knowledge base", "The pages: pages/a.md, pages/pay.md", "The sources: raw/s.md, raw/wages.md", "Findings that stand open already: pages/a.md: says 1, raw/s.md says 2 | pages/a.md: denies [[pay]] | pages/pay.md: old | pages/a.md: says too much"]);
  assert.deepEqual(await lintInputs(v, "x:cloud", open), ["Job: the whole knowledge base", "The pages: pages/a.md", "The sources: raw/s.md", "Findings that stand open already: pages/a.md: says 1, raw/s.md says 2 | pages/a.md: says too much"]);
  assert.equal((await lintInputs(v, "here", [])).at(-1), "Findings that stand open already: none");
}));
