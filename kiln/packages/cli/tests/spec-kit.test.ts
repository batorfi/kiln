// r63 T007 (FR-005): with the scripts, templates and commands that Spec Kit put into this repository, copied into a project of their own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { installedIn, instructionOf, prepare, SpecKitProblem, type Feature } from "../src/spec-kit.ts";

const HERE = join(import.meta.dirname, "../../../.."), skip = means() === null ? "this system has no means to contain a command" : false;
async function project(fn: (p: { copy: string; own: string; dir: string }) => Promise<void>, what: string[] = [".pi/prompts", ".claude/skills"]): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kiln-speckit-"))), copy = join(dir, "copy");
  try { mkdirSync(copy); for (const w of [".specify/scripts", ".specify/templates", ".specify/integration.json", ".specify/init-options.json", ...what]) cpSync(join(HERE, w), join(copy, w), { recursive: true }); await fn({ copy, own: join(dir, "own"), dir }); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const f: Feature = { documents: "specs/008-retry", branch: "retry", words: "Try a failed payment again, at most $& times ($1)", now: new Date("2026-12-26T10:00:00Z") };

test("all three commands, one after the other, with the project's own scripts and in both forms", { skip }, async () => {
  for (const [what, source] of [[[".pi/prompts"], ".pi/prompts/speckit.specify.md"], [[".claude/skills"], ".claude/skills/speckit-specify/SKILL.md"]] as const) await project(async ({ copy, own }) => {
    assert.deepEqual((await installedIn(copy)).missing, []);
    const s = await prepare(copy, "specify", f, { own });
    assert.equal(s.source, source); assert.match(s.digest, /^[0-9a-f]{64}$/); assert.deepEqual(s.hooks, []);
    assert.ok(s.text.includes(f.words)); assert.ok(!s.text.includes("$ARGUMENTS")); assert.doesNotMatch(s.text, /^## Pre-Execution Checks|EXECUTE_COMMAND/m);
    assert.equal(readFileSync(join(copy, "specs/008-retry/spec.md"), "utf8").trim(), readFileSync(join(copy, ".specify/templates/spec-template.md"), "utf8").trim());
    assert.deepEqual(JSON.parse(readFileSync(join(copy, ".specify/feature.json"), "utf8")), { feature_directory: "specs/008-retry" });
    writeFileSync(join(copy, "specs/008-retry/spec.md"), "# Mine\n");
    assert.ok((await prepare(copy, "specify", f, { own })).done.some((d) => d.includes("from before"))); assert.equal(readFileSync(join(copy, "specs/008-retry/spec.md"), "utf8"), "# Mine\n");
    const p = await prepare(copy, "plan", f, { own }); assert.ok(existsSync(join(copy, "specs/008-retry/plan.md"))); assert.ok(p.writes.includes("specs/008-retry/contracts/"));
    writeFileSync(join(copy, "specs/008-retry/research.md"), "x");
    const t = await prepare(copy, "tasks", f, { own }); assert.match(t.text, /The template for tasks\.md/); assert.ok(t.done.some((d) => d.includes("research.md"))); assert.deepEqual(t.writes, ["specs/008-retry/tasks.md"]);
  }, [...what]);
});

test("what is missing is said in words, and nothing is written", async () => {
  await project(async ({ copy }) => { rmSync(join(copy, ".pi/prompts/speckit.plan.md")); assert.deepEqual((await installedIn(copy)).missing, ["Spec Kit's command \"plan\" is not installed in this project"]); }, [".pi/prompts"]);
  await project(async ({ copy, dir }) => {
    assert.equal((await installedIn(copy)).missing.length, 3); assert.deepEqual((await installedIn(dir)).missing, ["Spec Kit is not set up in this project"]);
    await assert.rejects(prepare(copy, "plan", f, { own: join(dir, "own") }), SpecKitProblem); assert.equal(existsSync(join(copy, "specs")), false);
  }, []);
});

test("hooks of the project are named and not run; a file of hooks that cannot be read is said", { skip }, () => project(async ({ copy, own }) => {
  const hooks = "hooks:\n  after_specify:\n    - {extension: git, command: speckit.git.commit, optional: false}\n    - {extension: x, command: off, enabled: false}\n  after_plan:\n    - {extension: y, command: other}\n";
  writeFileSync(join(copy, ".specify/extensions.yml"), hooks);
  assert.deepEqual((await prepare(copy, "specify", f, { own })).hooks, [{ when: "after_specify", command: "speckit.git.commit", extension: "git", needed: true }]);
  writeFileSync(join(copy, ".specify/extensions.yml"), "hooks: ["); assert.equal((await prepare(copy, "specify", f, { own })).hooks, null);
}));

test("a script that fails, says nothing or goes elsewhere stops the step with what it said", () => project(async ({ copy, own }) => {
  const with_ = (output: string, exit = 0) => prepare(copy, "tasks", f, { own, run: async () => ({ exit, output, ended: null }) });
  await assert.rejects(with_("ERROR: plan.md not found", 1), /plan\.md not found/); await assert.rejects(with_("hello"), /no answer/);
  mkdirSync(join(copy, "specs/001-other"), { recursive: true }); await assert.rejects(with_(JSON.stringify({ FEATURE_DIR: join(copy, "specs/001-other") })), /another folder/);
}));

test("nothing is written or read through a link that leads out of the copy", () => project(async ({ copy, own, dir }) => {
  mkdirSync(join(dir, "out")); symlinkSync(join(dir, "out"), join(copy, "specs"));
  await assert.rejects(prepare(copy, "specify", f, { own, run: async () => ({ exit: 0, output: '{"TEMPLATE_CONTENT":"x"}', ended: null }) }), /leads out/); assert.equal(existsSync(join(dir, "out/008-retry/spec.md")), false);
  await assert.rejects(prepare(copy, "specify", { ...f, documents: "specs/../../x" }, { own }), SpecKitProblem);
  rmSync(join(copy, ".pi/prompts/speckit.plan.md")); writeFileSync(join(dir, "out/secret.md"), "s"); symlinkSync(join(dir, "out/secret.md"), join(copy, ".pi/prompts/speckit.plan.md")); assert.equal((await installedIn(copy)).commands.plan, undefined);
}, [".pi/prompts"]));

test("headings within a fence do not end a part", () => {
  assert.equal(instructionOf("---\na: 1\n---\n\n## One\n\n## Pre-Execution Checks\n\n```\n## Not a heading\n```\nhook\n\n## Two\n```md\n## Pre-Execution Checks\n```\nend\n"), "## One\n\n## Two\n```md\n## Pre-Execution Checks\n```\nend");
});

test("r65: clarify is prepared with its script run, changes no file, and is never missing", { skip }, async () => {
  await project(async ({ copy, own }) => {
    assert.ok((await installedIn(copy)).commands.clarify); await assert.rejects(prepare(copy, "clarify", f, { own }), /no specification/);
    mkdirSync(join(copy, "specs/008-retry"), { recursive: true }); writeFileSync(join(copy, "specs/008-retry/spec.md"), "# Mine\n"); const p = await prepare(copy, "clarify", f, { own });
    assert.deepEqual(p.writes, []); assert.ok(p.done.some((d) => d.includes("check-prerequisites.sh was run"))); assert.match(p.text, /You change no file/); assert.match(p.text, /ambiguity/i); assert.equal(readFileSync(join(copy, "specs/008-retry/spec.md"), "utf8"), "# Mine\n");
    rmSync(join(copy, p.source)); for (const x of [".pi/prompts/speckit.clarify.md", ".claude/skills/speckit-clarify"]) rmSync(join(copy, x), { recursive: true, force: true }); const now = await installedIn(copy); assert.equal(now.commands.clarify, undefined); assert.deepEqual(now.missing, []); await assert.rejects(prepare(copy, "clarify", f, { own }), /"clarify" is not installed/);
  });
});
