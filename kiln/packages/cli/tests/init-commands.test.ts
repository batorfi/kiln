// r28 (Foundational checkpoint, tasks.md Phase 2, extended by US1): `kiln init --no-browser` and `kiln init`
// (browser) both walk all seven step names in order, resuming correctly after a kill; `--step` reruns one
// alone. "machine"/"models" (US1) are real; "workshop_storage"/"first_factory"/"knowledge"/"first_roadmap"
// stay placeholders until US2-US5. The full-walk tests below are gated on the SAME live-model tier
// (`tests/live-gate.ts`) `models.test.ts` already uses — "models" now does a real capability check, so a host
// with no Ollama/no capable model installed correctly skips rather than failing on missing infrastructure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { probeLiveModel, skipOption } from "../../../tests/live-gate.ts";
import { readConfig, readWorkshopConfig, writeRoster, writeSearchPolicy } from "#record/config/read.ts";
import { webPolicyFor } from "#record/config/research-policy.ts";
import { writeRawScanFact } from "#scan/pages.ts";
import type { StructureResult } from "#scan/structure.ts";
import { kiln, MAIN } from "./support/kiln.ts";

// Found during implementation (r28, US "Polish," T055, SC-006): `#team/keys.ts`'s own `defaultPrivateKeyPath`
// resolves via `os.homedir()` — NEVER `--config-dir` — so a test that spawns `kiln init` without overriding
// `HOME` writes a REAL private key to the actual machine's own `~/.config/kiln/team-keys/<owner>.pem`, never
// cleaned up by `w.cleanup()`. `home` below is a throwaway `HOME` every call in this file must pass through
// `env`, so `os.homedir()` resolves inside the test's own sandbox instead.
function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28init-"));
  const home = mkdtempSync(join(tmpdir(), "k28init-home-"));
  // A fake HOME hides the real machine's own global git config too — `seedWorkshopKnowledge`'s own wiki
  // commits (and anything else that commits without a per-repo author override) need SOME identity to read.
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n");
  return { dir, home, cleanup: () => (rmSync(dir, { recursive: true, force: true }), rmSync(home, { recursive: true, force: true })) };
}

test("kiln init --no-browser walks all seven step names in order, then marks team reachable (FR-001)", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    // r28 US4: first_roadmap now schedules a real, synchronous planner unit (research.md R13 — unlike
    // knowledge's own detached ingest) — the SAME 600s ceiling `knowledge-ingest.test.ts`'s own live test
    // already budgets for a real local model's conversation. `--constitution-approve true` satisfies FR-047's
    // own new check (first_roadmap refuses without it) — now actually reaching the step, since this test's
    // own fix threads a plain walk's top-level flags into every step (found during implementation, US4).
    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { HOME: w.home }, 600_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    const lines = r.stdout.trim().split("\n");
    // r59 T037 (FR-060): an empty repository has no first roadmap yet: setup ends by saying what comes first
    assert.deepEqual(lines.slice(0, 5), ["done: machine", "done: models", "done: workshop_storage", "done: first_factory", "done: knowledge"]);
    assert.match(lines[5], /^next: say what the product is, before its first roadmap\. Still to be approved: the vision, the product brief, the PRD/);
    const state = readFileSync(join(w.dir, "setup.yaml"), "utf8");
    assert.match(state, /team:\s*\n\s*status: reachable/);
    // US5 (FR-082): a new-empty repository has no interface — `hasInterface` finds none, so neither offer
    // fires at all. This is the SAME run proving the "never offered" half of FR-082: setup still completes.
    assert.match(state, /charter:\s*\n\s*offered: false/);
    assert.match(state, /designSystem:\s*\n\s*offered: false/);
  } finally {
    w.cleanup();
  }
});

test("US5 (FR-080/081/082): a repository WITH an interface gets both the experience charter and design system offered, discovered-confirmed, and approved for real", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  const repo = mkdtempSync(join(tmpdir(), "k28repo-"));
  try {
    mkdirSync(join(repo, "src", "components"), { recursive: true });
    writeFileSync(join(repo, "src", "components", "App.tsx"), "export default function App() { return null; }\n");
    execFileSync("git", ["init"], { cwd: repo });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repo });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: repo });
    execFileSync("git", ["add", "-A"], { cwd: repo });
    execFileSync("git", ["commit", "-m", "initial"], { cwd: repo });

    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--repo-source-kind", "local-clone", "--repo-source-path", repo, "--constitution-approve", "true", "--charter-approve", "true", "--design-system-approve", "true"], { HOME: w.home }, 600_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    const state = readFileSync(join(w.dir, "setup.yaml"), "utf8");
    assert.match(state, /charter:\s*\n\s*offered: true\s*\n\s*origin: discovered-confirmed\s*\n\s*approved: true/);
    assert.match(state, /designSystem:\s*\n\s*offered: true\s*\n\s*origin: discovered-confirmed\s*\n\s*approved: true/);
  } finally {
    w.cleanup();
    rmSync(repo, { recursive: true, force: true });
  }
});

test("US4/T040 (FR-050/051, SC-007): once a scan has already run for this factory, the discovered draft names its real signals, not the placeholder's bare marker-directory list — approval still lands through the unchanged settleCharter/settleDesignSystem + registry.ts commit path", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  const repo = mkdtempSync(join(tmpdir(), "k28repo-"));
  try {
    mkdirSync(join(repo, "src", "components"), { recursive: true });
    writeFileSync(join(repo, "src", "components", "Button.tsx"), "export default function Button() { return null; }\n");
    execFileSync("git", ["init"], { cwd: repo });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repo });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: repo });
    execFileSync("git", ["add", "-A"], { cwd: repo });
    execFileSync("git", ["commit", "-m", "initial"], { cwd: repo });

    // `factoryId` (`registry.ts`'s own `createFirstFactory`) is a deterministic slug of `--factory-name`
    // (default "factory"), and `wikiPath` is `<config-dir>/factories/<factoryId>/wiki` — both fully known
    // from this test's own flags, before `kiln init` ever runs. Seeding the raw scan fact here simulates a
    // `kiln scan start` that already ran for this factory, exactly as `findScannedStructure` expects to find.
    const wikiPath = join(w.dir, "factories", "factory", "wiki");
    const structure: StructureResult = { modules: [{ name: "src", files: ["src/components/Button.tsx"], entryPoints: [], dependsOn: [] }], dependencyGraph: { src: [] }, interfaces: [], configFiles: [], schemaFiles: [], migrationFiles: [], thirdPartyDependencies: [] };
    await writeRawScanFact(wikiPath, "deadbeef", "structure", JSON.stringify(structure));

    // Stepped through `machine`/`models`/`workshop_storage`/`first_factory` ONE AT A TIME (`--step`, the SAME
    // chaining the "kiln init --step models..." test below already uses) rather than the full `--no-browser`
    // walk — `knowledge`/`first_roadmap` need a real planner conversation this sandbox's own local model
    // cannot reliably finish inside its tier timeout (observed directly: both the unmodified pre-existing US5
    // test above and this one failed there, never in `first_factory` itself, before this fix). This row's
    // own code under test (`findScannedStructure`/`discoverSignals`) runs entirely inside `first_factory`, so
    // stopping right after it proves exactly what T040 asks without depending on those later, flakier steps.
    await kiln(["init", "--step", "machine", "--config-dir", w.dir], { HOME: w.home }, 30_000);
    await kiln(["init", "--step", "models", "--config-dir", w.dir], { HOME: w.home }, 60_000);
    await kiln(["init", "--step", "workshop_storage", "--config-dir", w.dir], { HOME: w.home }, 30_000);
    const r = await kiln(["init", "--step", "first_factory", "--config-dir", w.dir, "--repo-source-kind", "local-clone", "--repo-source-path", repo, "--constitution-approve", "true", "--charter-approve", "true", "--design-system-approve", "true"], { HOME: w.home }, 60_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    const state = readFileSync(join(w.dir, "setup.yaml"), "utf8");
    assert.match(state, /charter:\s*\n\s*offered: true\s*\n\s*origin: discovered-confirmed\s*\n\s*approved: true/);

    const charter = readFileSync(join(w.dir, "factories", "factory", "worktree", ".specify", "memory", "experience-charter.md"), "utf8");
    assert.match(charter, /component: Button \(measured\)/, "the real signal from the scan's own structure fact, not the placeholder's bare directory name");
    assert.doesNotMatch(charter, /- src\/components\s*$/m, "the placeholder's own bare marker-directory line is gone once a real scan signal exists");

    const designSystem = readFileSync(join(w.dir, "factories", "factory", "worktree", ".specify", "memory", "design-system", "design-system.md"), "utf8");
    assert.match(designSystem, /component: Button \(measured\)/);
  } finally {
    w.cleanup();
    rmSync(repo, { recursive: true, force: true });
  }
});

test("r29 (FR-007/FR-008, T020), r70: --constitution-approve, --charter-approve and --design-system-approve true are REFUSED for an owner who no longer holds the Decider role — no event is committed, the refusal is recorded in setup.yaml", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  const repo = mkdtempSync(join(tmpdir(), "k29repo-"));
  try {
    mkdirSync(join(repo, "src", "components"), { recursive: true });
    writeFileSync(join(repo, "src", "components", "Button.tsx"), "export default function Button() { return null; }\n");
    for (const args of [["init"], ["config", "user.email", "test@example.com"], ["config", "user.name", "Test"], ["add", "-A"], ["commit", "-m", "initial"]]) execFileSync("git", args, { cwd: repo });
    await kiln(["init", "--step", "machine", "--config-dir", w.dir], { HOME: w.home }, 30_000);
    await kiln(["init", "--step", "models", "--config-dir", w.dir], { HOME: w.home }, 60_000);
    await kiln(["init", "--step", "workshop_storage", "--config-dir", w.dir], { HOME: w.home }, 30_000);
    // the owner is demoted to Operator only, so no one on the roster is a Decider
    writeRoster(w.dir, [{ person: String(readWorkshopConfig(w.dir)!.owner), roles: ["Operator"] }]);
    const r = await kiln(["init", "--step", "first_factory", "--config-dir", w.dir, "--repo-source-kind", "local-clone", "--repo-source-path", repo, "--constitution-approve", "true", "--charter-approve", "true", "--design-system-approve", "true"], { HOME: w.home }, 60_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    const state = readFileSync(join(w.dir, "setup.yaml"), "utf8");
    assert.match(state, /charter:[\s\S]*approved: false[\s\S]*refused:[^\n]*Decider/);
    assert.match(state, /designSystem:[\s\S]*approved: false[\s\S]*refused:[^\n]*Decider/);
    assert.match(state, /constitution:\s+origin: \w+\s+approved: false\s+refused:[^\n]*Decider/); assert.doesNotMatch(state, /approved: true/);
  } finally {
    w.cleanup();
    rmSync(repo, { recursive: true, force: true });
  }
});

test("T054 (FR-002, SC-005): killing kiln init --no-browser mid-step, then rerunning with the same flags, resumes cleanly — no duplicate worktree/factory, no thrown error", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    const proc = spawn(process.execPath, [MAIN, "init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, HOME: w.home } });
    let out = "";
    proc.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    // Kills as soon as "workshop_storage" is done — landing the kill squarely inside "first_factory," the
    // exact step `createFactoryWorktree`/`resolveRepoRoot` were found NOT to survive a resume from (research.md
    // R15): a REAL git worktree/branch is created, then the process dies before the step marks itself done.
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`workshop_storage never completed before the timeout\n${out}`)), 120_000);
      proc.stdout.on("data", () => {
        if (/^done: workshop_storage$/m.test(out)) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    const exited = new Promise<number | null>((resolve) => proc.once("exit", (code) => resolve(code)));
    proc.kill("SIGKILL");
    await exited;
    assert.ok(!/^done: first_factory$/m.test(out), "the kill landed too late to exercise a mid-first_factory resume");

    const r2 = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { HOME: w.home }, 600_000);
    assert.equal(r2.code, 0, `resuming after the kill failed:\n${r2.stdout}${r2.stderr}`);
    const lines = r2.stdout.trim().split("\n");
    // machine/models/workshop_storage already completed before the kill, so the resumed run correctly SKIPS
    // them (the SAME "already done" wording the other resume test below already asserts) — only first_factory
    // onward, interrupted by the kill, actually reruns and prints "done:".
    assert.deepEqual(lines.slice(0, 5), ["skip: machine (already done)", "skip: models (already done)", "skip: workshop_storage (already done)", "done: first_factory", "done: knowledge"]);
    assert.match(lines[5], /^next: say what the product is, before its first roadmap\. Still to be approved: the vision, the product brief, the PRD/);
  } finally {
    w.cleanup();
  }
});

test("a second kiln init --no-browser resumes: every step is already done, so every step is skipped (FR-001)", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    await kiln(["init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { HOME: w.home }, 600_000);
    const r2 = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--constitution-approve", "true"], { HOME: w.home }, 60_000);
    assert.equal(r2.code, 0, `${r2.stdout}${r2.stderr}`);
    const lines = r2.stdout.trim().split("\n");
    assert.ok(lines.slice(0, 5).every((l) => l.includes("already done")));
    assert.match(lines[5], /^next: /);
  } finally {
    w.cleanup();
  }
});

test("kiln init --step <name> reruns exactly that one step, regardless of its recorded status (FR-003)", async () => {
  const w = world();
  try {
    await kiln(["init", "--step", "machine", "--config-dir", w.dir], { HOME: w.home });
    const r = await kiln(["init", "--step", "machine", "--config-dir", w.dir], { HOME: w.home });
    assert.equal(r.code, 0);
    assert.equal(r.stdout.trim(), "done: machine");
  } finally {
    w.cleanup();
  }
});

test("kiln init --step <unknown> is refused by name, never silently ignored", async () => {
  const w = world();
  try {
    const r = await kiln(["init", "--step", "not-a-real-step", "--config-dir", w.dir], { HOME: w.home });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /not one of this row's own seven setup steps/);
  } finally {
    w.cleanup();
  }
});

test("kiln init --step models checks and binds a judge on the strongest tier, from real capabilities (FR-022/FR-023/FR-024)", async (t) => {
  const skip = skipOption(await probeLiveModel()).skip;
  if (skip) {
    t.skip(skip);
    return;
  }
  const w = world();
  try {
    await kiln(["init", "--step", "machine", "--config-dir", w.dir], { HOME: w.home }, 30_000);
    const r = await kiln(["init", "--step", "models", "--config-dir", w.dir], { HOME: w.home }, 60_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    assert.equal(r.stdout.trim(), "done: models");
    const tiers = readFileSync(join(w.dir, "tiers.yaml"), "utf8");
    assert.match(tiers, /code-reviewer: strongest/);
  } finally {
    w.cleanup();
  }
});

test("kiln init --step models refuses by name when no installed model passes the needed capabilities, and writes nothing (FR-022/FR-023)", async () => {
  const w = world();
  try {
    // no Ollama reachable at all under this made-up port — every candidate (there are none, `listInstalledModels`
    // shells to the real `ollama` binary regardless) fails to check out, so the strongest tier never gets a
    // binding; a host with Ollama installed but zero capable models behaves identically (models.test.ts's own
    // `checkCapabilityForRole` unit test already proves the per-model refusal half of this).
    const r = await kiln(["init", "--step", "models", "--config-dir", w.dir], { HOME: w.home, PATH: "/nonexistent" });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /no role is bound to the "strongest" tier/);
  } finally {
    w.cleanup();
  }
});

test("kiln init (browser mode) prints a one-time URL, then ready, and stops cleanly on SIGTERM", async () => {
  const w = world();
  const proc = spawn(process.execPath, [MAIN, "init", "--config-dir", w.dir, "--host-dir", join(w.home, "kiln.host")], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, HOME: w.home } });
  let out = "";
  proc.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`init was not ready in time\n${out}`)), 10_000);
      proc.stdout.on("data", () => {
        if (/^ready$/m.test(out)) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    assert.match(out, /open http:\/\/127\.0\.0\.1:\d+\/setup\?secret=[0-9a-f]+ in your browser/);
    const exited = new Promise<number | null>((resolve) => proc.once("exit", (code) => resolve(code)));
    proc.kill("SIGTERM");
    assert.equal(await exited, 0);
  } finally {
    proc.kill("SIGKILL");
    w.cleanup();
  }
});

test("r59 T048 (FR-053, R18): with public search accepted for the workshop, a new factory starts with it and says so; --profile local-only does not", async () => {
  for (const [more, profile, says] of [[[], "hybrid", true], [["--profile", "local-only"], "local-only", false]] as [string[], string, boolean][]) {
    const w = world();
    try {
      cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), w.dir, { recursive: true });
      const step = async (...args: string[]) => { const r = await kiln(["init", "--config-dir", w.dir, "--step", ...args], { HOME: w.home }); assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
      await step("workshop_storage", "--owner", "zsolt");
      writeSearchPolicy(w.dir, { provider: "parallel", default: "on" });
      const made = await step("first_factory", "--owner", "zsolt", "--factory-name", "one", ...more);
      assert.equal(/may read and search the public web/.test(made.stdout), says);
      const p = readConfig(w.dir);
      assert.equal(p.factories.get("one")!.profile, profile);
      assert.equal(webPolicyFor(p, "one", "researcher").search, says);
    } finally { w.cleanup(); }
  }
});
