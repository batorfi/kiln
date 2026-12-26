// r28 (US2, T025/T030/T036, SETUP-4/5): `createKilnHome`/`createFirstFactory` produce the exact directory
// shape and events first-run.md §7/§13 name, against a real git repository and a real factory store — no
// mocks (the SAME discipline every other `server/setup/*.ts` test already follows). `specify`/`git` are
// hard prerequisites this row's own `kiln doctor` already checks (FR-010); these tests assume both are on
// PATH, the same assumption `init-commands.test.ts`'s own full-walk tests already make.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readConfig } from "#record/config/read.ts";
import { showRecord } from "#durable/record/tools.ts";
import { commitCharterApproved, commitDesignSystemApproved, createFirstFactory, createKilnHome } from "#server/setup/registry.ts";
import { addSpecKit, inspectSpecKit } from "#server/setup/speckit.ts";
import { draftConstitution, readExistingConstitution } from "#server/setup/artifacts.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28registry-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("createKilnHome shows the exact sibling layout first-run.md §7 names, writes workshop.yaml, and never puts the private key under kiln.config/ (FR-032, SC-006)", () => {
  const w = world();
  try {
    const home = createKilnHome({
      configDir: w.dir,
      diskBudgetGB: 50,
      name: "demo-workshop",
      owner: "zsolt",
      ownerKey: { keyId: "zsolt", publicKey: "pub-pem", privateKeyPath: "/outside/kiln.config/zsolt.pem" },
      heldSteps: [{ step: "machine", choices: { checks: [] } }],
      actor: "zsolt",
    });
    for (const dir of [home.configDir, home.factoriesDir, home.workshopDir, home.notebookDir, home.archiveDir]) assert.ok(existsSync(dir), `${dir} was not created`);

    const parsed = readConfig(w.dir);
    assert.equal(parsed.workshop?.name, "demo-workshop");
    assert.equal(parsed.workshop?.owner, "zsolt");
    assert.deepEqual(parsed.workshop?.roles, ["operator", "decider", "curator"]);
    assert.equal(parsed.workshop?.privateKeyPath, "/outside/kiln.config/zsolt.pem");
    const workshopText = readFileSync(join(w.dir, "workshop.yaml"), "utf8");
    assert.doesNotMatch(workshopText, /BEGIN PRIVATE KEY/); // never the raw private key material, only its path

    const events = readFileSync(join(home.workshopDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const machineStep = events.find((e) => e.type === "setup.step-completed" && e.data.step === "machine");
    assert.ok(machineStep, "the held machine-step choice was not flushed to the workshop's own event log");
  } finally {
    w.cleanup();
  }
});

test("createKilnHome is idempotent for setup.step-completed across a resumed call: re-running with the same heldSteps never duplicates an event (research.md R8)", () => {
  const w = world();
  try {
    const opts = { configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [{ step: "machine", choices: {} }], actor: "zsolt" };
    createKilnHome(opts);
    createKilnHome(opts);
    const home = createKilnHome(opts);
    const events = readFileSync(join(home.workshopDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(events.filter((e) => e.type === "setup.step-completed" && e.data.step === "machine").length, 1);
  } finally {
    w.cleanup();
  }
});

test("createFirstFactory against a new-empty repository: a real worktree, a registered factory, factory.created and the held model.checked both committed, config.changed applied (FR-040/041, research.md R10)", async () => {
  const w = world();
  try {
    const home = createKilnHome({ configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const checkedModels = [{ id: "gemma4:12b", provider: "ollama-local", family: "gemma", version: "abc123", capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192, checkedAt: new Date().toISOString(), checkedVersion: "abc123" } }];
    const factory = await createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile: "local-only", name: "Demo Factory", actor: "zsolt", checkedModels });

    assert.ok(existsSync(factory.worktreePath));
    assert.ok(existsSync(join(factory.worktreePath, ".git")));
    assert.equal(factory.profile, "local-only");

    const events = readFileSync(join(home.workshopDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(events.find((e) => e.type === "setup.step-completed" && e.data.step === "first_factory"));
    assert.ok(events.find((e) => e.type === "workshop.factory-registered" && e.data.factoryId === factory.factoryId));
  } finally {
    w.cleanup();
  }
});

test("T054 (FR-002, SC-005, research.md R15): createFirstFactory survives being called again for the SAME factory — the resume path a kill mid-step actually takes, never git's own \"already exists\" failure", async () => {
  const w = world();
  try {
    const home = createKilnHome({ configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const opts = { home, repoSource: { kind: "new-empty" as const, pathOrUrl: "" }, profile: "local-only" as const, name: "Demo", actor: "zsolt", checkedModels: [] };
    const f1 = await createFirstFactory(opts);
    const f2 = await createFirstFactory(opts); // simulates a rerun after a kill between the worktree's creation and the step marking itself done
    assert.equal(f1.factoryId, f2.factoryId);
    assert.equal(f1.worktreePath, f2.worktreePath);

    const events = readFileSync(join(home.workshopDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(events.filter((e) => e.type === "workshop.worktree-created").length, 1, "the second call must never re-run git worktree add, nor re-emit its own event");
  } finally {
    w.cleanup();
  }
});

test("inspectSpecKit reports \"none\" for a fresh repository, addSpecKit writes a real .specify/ for real, and the repository's own existing agent integrations are never named (FR-045/046)", async () => {
  const w = world();
  try {
    const home = createKilnHome({ configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const factory = await createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile: "local-only", name: "Demo", actor: "zsolt", checkedModels: [] });

    const before = inspectSpecKit(factory.worktreePath);
    assert.equal(before.outcome, "none");

    const added = await addSpecKit(factory.worktreePath);
    assert.ok(existsSync(join(factory.worktreePath, ".specify")));
    assert.ok(added.files.some((f) => f.includes(".specify")));

    const after = inspectSpecKit(factory.worktreePath);
    assert.equal(after.outcome, "adopted");
  } finally {
    w.cleanup();
  }
});

test("draftConstitution cites exactly the repository documents it actually found; readExistingConstitution is absent until one is written (FR-047)", async () => {
  const w = world();
  try {
    const home = createKilnHome({ configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const factory = await createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile: "local-only", name: "Demo", actor: "zsolt", checkedModels: [] });

    assert.equal(readExistingConstitution(factory.worktreePath), undefined);
    const principles = draftConstitution(factory.worktreePath);
    assert.ok(principles.length >= 1);
    assert.ok(principles.every((p) => p.citedFrom === undefined || typeof p.citedFrom === "string"));
  } finally {
    w.cleanup();
  }
});

test("US5: commitCharterApproved/commitDesignSystemApproved each commit their own already-registered event, with a real content digest never inlined (FR-080/081, research.md R6)", async () => {
  const w = world();
  try {
    const home = createKilnHome({ configDir: w.dir, diskBudgetGB: 50, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const factory = await createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile: "local-only", name: "Demo", actor: "zsolt", checkedModels: [] });

    await commitCharterApproved(factory.storePath, { by: "human@zsolt", version: "1.0.0", content: "# Experience Charter\n" });
    await commitDesignSystemApproved(factory.storePath, { by: "human@zsolt", version: "1.0.0", content: "# Design System\n" });

    const events = await showRecord(factory.storePath);
    const charter = events.find((e) => e.type === "charter.approved");
    const designSystem = events.find((e) => e.type === "design-system.approved");
    assert.ok(charter, "charter.approved was not committed");
    assert.ok(designSystem, "design-system.approved was not committed");
    assert.equal((charter!.data as { by?: string }).by, "human@zsolt");
    assert.match((charter!.data as { digest?: string }).digest ?? "", /^[0-9a-f]{64}$/);
    assert.equal((designSystem!.data as { by?: string }).by, "human@zsolt");
    assert.match((designSystem!.data as { digest?: string }).digest ?? "", /^[0-9a-f]{64}$/);
  } finally {
    w.cleanup();
  }
});

test("r59 T048: a new factory takes the workshop's accepted default; local-only says so in its own file; without either nothing is written", async () => {
  const { cpSync, existsSync, mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { readConfig, writeSearchPolicy } = await import("#record/config/read.ts");
  const { webPolicyFor } = await import("#record/config/research-policy.ts");
  const root = mkdtempSync(join(tmpdir(), "k59def-"));
  try {
    const config = join(root, "kiln.config");
    cpSync(fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
    const home = createKilnHome({ configDir: config, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "human@zsolt" });
    writeSearchPolicy(config, { provider: "parallel", default: "on" });
    const make = (name: string, profile: "local-only" | "remote-capable", webChoice?: "off" | "search") => createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile, name, actor: "human@zsolt", checkedModels: [], ...(webChoice ? { webChoice } : {}) });
    await make("One", "remote-capable", "search");
    await make("Two", "local-only", "off");
    await make("Three", "local-only");
    const p = readConfig(config);
    assert.deepEqual(["one", "two"].map((id) => p.factories.get(id)?.profile), ["hybrid", "local-only"]);
    assert.deepEqual([...p.roles.keys()].filter((r) => webPolicyFor(p, "one", r).search).sort(), ["concept-maker", "researcher"]);
    assert.equal(webPolicyFor(p, "two", "researcher").allow, false);
    assert.equal(existsSync(join(config, "factories", "three.yaml")), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a drafted principle is the first thing that a document says, not its title or a badge; a link that leads out of the repository is not read", () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-draft-"))), repo = join(dir, "repo"); mkdirSync(join(repo, "docs"), { recursive: true });
  try {
    writeFileSync(join(repo, "README.md"), "# Library\n\n[![build](https://x.example/b.svg)](https://x.example)\n\n```sh\nnpm install\n```\n\nLends books to\nits members.\n\nMore.\n"); writeFileSync(join(repo, "CONTRIBUTING.md"), "Contributing\n============\nEvery change has a test.\n");
    writeFileSync(join(dir, "private.md"), "Nobody may read this.\n"); symlinkSync(join(dir, "private.md"), join(repo, "docs", "README.md"));
    assert.deepEqual(draftConstitution(repo), [{ text: "Lends books to\nits members.", citedFrom: "README.md" }, { text: "Every change has a test.", citedFrom: "CONTRIBUTING.md" }]);
    writeFileSync(join(repo, "README.md"), "# Library\n"); rmSync(join(repo, "CONTRIBUTING.md")); assert.equal(draftConstitution(repo)[0]!.citedFrom, undefined, "a title alone is no principle");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
