// `kiln init`'s own workshop-and-storage and first-factory steps (r28, SETUP-4/SETUP-5, US2, research.md
// R1/R8/R10): creates the KILN home's own directory layout, the owner's signing key, and the workshop's own
// event log (`createKilnHome`, step 3) — then, pointing at an existing clone, a remote to clone, or a new
// empty repository, creates the KILN-managed worktree and registers the first factory (`createFirstFactory`,
// step 4), which is also the moment a store first exists to commit into: the held `setup.step-completed`
// events for steps 1-3 flush to the workshop's own log (research.md R8), and the models step's own already-
// measured `model.checked` facts plus every `kiln.config/*.yaml` file written so far (`applyConfigChange`)
// commit as the first factory's own opening entries (research.md R10) — nothing here is EVER re-probed; only
// real choices already made, committed to the record the moment a record exists to commit them into.
//
// `#team/keys.ts` (the owner's signing key) is deliberately NOT imported here: `checks/boundaries.json`
// grants `cli` that import but not `server` (the SAME asymmetry research.md R1 found for `workshop`) — so
// `init-commands.ts` generates/reads the key itself and hands this module the already-computed pointer,
// never a raw private key path this module would need `team` to produce.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { openAdminWriter } from "#durable/admin.ts";
import { setPolicy } from "#durable/concept/documents.ts";
import { appendEvent } from "#durable/record/append.ts";
import { appendEvent as appendWorkshopEvent, readEvents } from "#durable/record/simple-log.ts";
import { applyConfigChange } from "#durable/record/config-apply.ts";
import { digestOf } from "#record/config/blob.ts";
import { readConfig, writeFactoryFile, writeWorkshopConfig } from "#record/config/read.ts";
import { withWebChoice } from "#record/config/research-policy.ts";
import { ensureBenchRoles } from "./knowledge.ts";
import { createFactoryWorktree } from "#workshop/worktree.ts";
import { registerFactory } from "#workshop/registry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import type { CommandApi, CommandOutcome } from "#durable/types.ts";
import type { CheckedModel } from "./models.ts";

const run = promisify(execFile);

export class RepoSourceError extends Error {
  override name = "RepoSourceError";
}

export interface KilnHome {
  rootPath: string;
  configDir: string;
  factoriesDir: string;
  workshopDir: string;
  notebookDir: string;
  archiveDir: string;
  /** US3 (FR-062, first-run.md §7's own "workshop/{store.sqlite, wiki/}"): the workshop's OWN wiki — a
   * second, separate vault from any factory's own, seeded with what setup itself measured (the machine, the
   * checked models), never a factory's ingested sources. */
  workshopWikiPath: string;
  diskBudgetGB: number;
  backupsEnabled: boolean;
  backupLocation?: string;
  retentionDefaults: { record: "permanent"; telemetryDays: number; archivedTranscripts: "until removed" };
}

/** The fixed sub-layout first-run.md §7 names, as siblings of `configDir` itself — `configDir`'s OWN path is
 * never chosen here (steps 1-2 already wrote into it, research.md R8); this only derives the rest from it,
 * one level up (found during implementation: data-model.md's own `KilnHome.rootPath` and the already-fixed
 * `configDir` used throughout steps 1-2 are the same directory's parent, not two independently-chosen paths —
 * reconciling them as one is simpler than asking the engineer to confirm a root that steps 1-2 already acted on). */
// found during implementation: `dirname(configDir)` is first-run.md §7's own literal reading ("kiln.config/"
// as one sibling among others under one root) and is exactly right for the real default (`configDir`'s own
// parent is a stable, dedicated KILN home) — but every test and manual run so far already passes a bare,
// uniquely-generated temp directory AS `configDir` itself (`mkdtempSync`'s own result, not a "kiln.config"
// subdirectory of it), the SAME convention every other `server/setup/*.ts` step already relies on. Taking
// `dirname` of THAT collapses every concurrent test onto the SAME shared `/tmp` — a real collision, caught by
// a resumability test reusing a prior run's now-occupied worktree path. `configDir` is already guaranteed
// unique by construction (whoever calls `kiln init` chose it, or it is one process's own default); nesting
// the rest of the layout inside it, rather than beside it, keeps that same guarantee without asking every
// caller to adopt a new "configDir's parent is the real root" convention this row's own first two steps
// never established.
function layoutFor(configDir: string): Pick<KilnHome, "rootPath" | "configDir" | "factoriesDir" | "workshopDir" | "notebookDir" | "archiveDir" | "workshopWikiPath"> {
  const workshopDir = join(configDir, "workshop");
  return { rootPath: configDir, configDir, factoriesDir: join(configDir, "factories"), workshopDir, notebookDir: join(configDir, "notebook"), archiveDir: join(configDir, "archive"), workshopWikiPath: join(workshopDir, "wiki") };
}

export interface SetupStepChoice {
  step: string;
  choices: unknown;
}

/** research.md R8: the moment the workshop's own event log exists, every held `setup.step-completed` for a
 * step already done (machine, models, workshop_storage — steps 1-3) flushes in their true original order,
 * each carrying a digest of what `setup.yaml` already recorded for that step (never the raw choices
 * themselves, R5's own `contentPair` discipline) — never re-committed on a later call (`readEvents` is
 * checked first; a step already flushed is skipped, making this idempotent across a resumed `kiln init`). */
function flushSetupSteps(workshopDir: string, steps: SetupStepChoice[], actor: string, now: () => number = Date.now): void {
  const logPath = join(workshopDir, "events.jsonl");
  const already = new Set(readEvents(logPath).filter((e) => e.type === "setup.step-completed").map((e) => (e.data as { step?: unknown }).step));
  for (const { step, choices } of steps) {
    if (already.has(step)) continue;
    const content = JSON.stringify(choices ?? {});
    appendWorkshopEvent(logPath, { type: "setup.step-completed", subject: "workshop", actor, data: { step, choicesRef: "kiln.config/setup.yaml", choicesDigest: digestOf(content) } }, now);
  }
}

/** FR-030…034, SETUP-4 (step 3): shows nothing itself (that is `init-commands.ts`'s own job, having already
 * confirmed every field with the engineer) — creates the full KILN home layout around the already-existing
 * `configDir`, writes `workshop.yaml` (name/owner/roles/signing-key pointer — never the private key itself,
 * SC-006), and flushes steps 1-3's own held `setup.step-completed` events the moment the workshop's event log
 * exists (research.md R8). Never auto-deletes anything (FR-034) — there is nothing here to delete in the
 * first place, only directories created fresh. */
export function createKilnHome(opts: {
  configDir: string;
  diskBudgetGB: number;
  backupsEnabled?: boolean;
  backupLocation?: string;
  name: string;
  owner: string;
  ownerKey: { keyId: string; publicKey: string; privateKeyPath: string };
  heldSteps: SetupStepChoice[];
  actor: string;
  /** r61: there are settings of a workshop here already, with its people in them. They stay as they are. */
  keepSettings?: boolean;
}): KilnHome {
  const layout = layoutFor(opts.configDir);
  for (const dir of [layout.configDir, layout.factoriesDir, layout.workshopDir, layout.notebookDir, layout.archiveDir]) mkdirSync(dir, { recursive: true });
  if (!opts.keepSettings) writeWorkshopConfig(layout.configDir, { name: opts.name, owner: opts.owner, roles: ["operator", "decider", "curator"], keyId: opts.ownerKey.keyId, publicKey: opts.ownerKey.publicKey, privateKeyPath: opts.ownerKey.privateKeyPath });
  flushSetupSteps(layout.workshopDir, opts.heldSteps, opts.actor);
  return { ...layout, diskBudgetGB: opts.diskBudgetGB, backupsEnabled: opts.backupsEnabled ?? false, backupLocation: opts.backupLocation, retentionDefaults: { record: "permanent", telemetryDays: 90, archivedTranscripts: "until removed" } };
}

export type RepoSourceKind = "local-clone" | "remote-clone" | "new-empty";
export interface RepoSource {
  kind: RepoSourceKind;
  pathOrUrl: string;
}

/** Resolves `source` to a real, local git repository root — cloning or initializing one when needed — and
 * returns that root. FR-040: this is the ONLY place setup ever runs `git clone`/`git init`; everything past
 * this point (the worktree) is the SAME `#workshop/worktree.ts` every other factory already uses, never a
 * second worktree mechanism. A `local-clone` is used exactly as given — never checked out, never written to
 * (worktree add from it is a read of its refs, not a write to its own working tree). */
async function resolveRepoRoot(source: RepoSource, factoriesDir: string, factoryId: string, unattended = false): Promise<string> {
  if (source.kind === "local-clone") {
    if (!existsSync(source.pathOrUrl)) throw new RepoSourceError(`local-clone "${source.pathOrUrl}" does not exist`);
    return source.pathOrUrl;
  }
  const localPath = join(factoriesDir, `${factoryId}-origin`);
  // Found during implementation (r28, US "Polish," FR-002/SC-005): a `remote-clone`/`new-empty` source
  // already prepared by an EARLIER, killed-partway-through run leaves `localPath` with a real `.git` —
  // `git clone`/`git init` would otherwise fail outright on a resumed run ("destination path already
  // exists"); skipping when one is already there makes this step safely rerunnable, the same reasoning
  // `createFactoryWorktree`'s own idempotency fix just applied one step later in this same chain.
  if (existsSync(join(localPath, ".git"))) return localPath;
  try {
    if (source.kind === "remote-clone") { // r61: beside its place first, so that a copy that was cut off is never taken for a whole one
      const part = `${localPath}.part`; rmSync(part, { recursive: true, force: true });
      await run("git", ["clone", "--", source.pathOrUrl, part], unattended ? { timeout: 30 * 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -oBatchMode=yes" } } : {});
      renameSync(part, localPath);
    } else await run("git", ["init", localPath]); // new-empty
  } catch (e) {
    throw new RepoSourceError(`preparing the "${source.kind}" repository failed: ${(e as Error).message}`);
  }
  return localPath;
}

export interface FirstFactory {
  factoryId: string;
  repoSource: RepoSource;
  worktreePath: string;
  profile: "local-only" | "remote-capable";
  providerRef?: string;
  flow: "standard";
  storePath: string;
  /** US3 (FR-060…063, first-run.md §7's own "factories/<name>/{store.sqlite, factory-log.jsonl, wiki/}"):
   * this factory's OWN wiki — never created here (US2's own scope was the worktree/store only); the
   * knowledge step (US3) calls `ensureVault` against this path the first time it runs. */
  wikiPath: string;
}

/** FR-040…042, SETUP-5 (step 4): the first factory, created entirely in-process (research.md R1 — `server`
 * calls `#workshop/worktree.ts`/`#workshop/registry.ts` directly, never a `kiln workshop start` supervisor,
 * which setup has no use for). The moment this opens the factory's own store, it is also the first point a
 * record exists to commit into (research.md R8/R10): one `model.checked` per model step 2 already measured,
 * `factory.created`, then `applyConfigChange` for every `kiln.config/*.yaml` file steps 1-3 already wrote. */
export async function createFirstFactory(opts: {
  home: KilnHome;
  repoSource: RepoSource;
  profile: "local-only" | "remote-capable";
  providerRef?: string;
  name: string;
  actor: string;
  checkedModels: CheckedModel[];
  /** r59: written as the factory's own settings. Left out: none are written, and it is local-only until somebody chooses. */
  webChoice?: "off" | "search";
  /** The person asked for a model beyond this machine and said that this factory may use it: written as its own settings, or the check refuses the judge that setup has just bound. */
  cloudModels?: boolean;
  /** r61: nobody sits at a terminal, so git must not ask there for a password. */
  unattended?: boolean;
  now?: () => number;
}): Promise<FirstFactory> {
  const now = opts.now ?? Date.now;
  const factoryId = opts.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "factory";
  const worktreePath = join(opts.home.factoriesDir, factoryId, "worktree");
  const storePath = join(opts.home.factoriesDir, factoryId, "store");
  const wikiPath = join(opts.home.factoriesDir, factoryId, "wiki");
  const store = new WorkshopStore(opts.home.workshopDir);
  try {
    const repoRoot = await resolveRepoRoot(opts.repoSource, opts.home.factoriesDir, factoryId, opts.unattended);
    await createFactoryWorktree(repoRoot, opts.home.workshopDir, store, factoryId, worktreePath, now);
    registerFactory(opts.home.workshopDir, store, factoryId, storePath, opts.name, now);
  } finally {
    store.close();
  }

  const writer = await openAdminWriter(storePath);
  try {
    for (const m of opts.checkedModels) {
      await writer.run(`model-check:${m.id}:${m.version}`, "model.check", { modelId: m.id, version: m.version }, async (tx) => {
        await appendEvent(tx, { type: "model.checked", subject: "factory", at: now(), actor: opts.actor, data: { modelId: m.id, provider: m.provider, version: m.version, capabilities: m.capabilities } });
        return { modelId: m.id };
      });
    }
    await writer.run(`factory-created:${factoryId}`, "factory.create", { factoryId }, async (tx) => {
      await appendEvent(tx, { type: "factory.created", subject: "factory", at: now(), actor: opts.actor, data: { factoryId, name: opts.name, profile: opts.profile, providerRef: opts.providerRef ?? null } });
      if (opts.repoSource.kind === "new-empty") await setPolicy(tx, { required: true }); // r59 (FR-060): what the product is, before its first feature
      return { factoryId };
    });
  } finally {
    await writer.close();
  }

  if (opts.webChoice || opts.cloudModels) { // r59 T048 (FR-053, R18): what the workshop's default, or `--profile local-only`, decides for it; a file that is there already is a person's
    const parsed = readConfig(opts.home.configDir);
    if (!parsed.factories.has(factoryId)) {
      if (opts.webChoice === "search") ensureBenchRoles(opts.home.configDir);
      const web = opts.webChoice ? withWebChoice(parsed, undefined, opts.webChoice) : { budget: undefined, tierOverrides: undefined };
      const kept = (web as { egress?: { rules?: unknown[] } }).egress ?? {};
      const rules = ["diff", "spec", "design", "source"].map((category) => ({ category, locality: "remote", allow: true }));
      writeFactoryFile(opts.home.configDir, factoryId, opts.cloudModels ? { ...web, profile: "hybrid", egress: { ...kept, rules: [...(kept.rules ?? []), ...rules] } } : (web as ReturnType<typeof withWebChoice>));
    }
  }
  const applied = await applyConfigChange(storePath, opts.home.configDir, opts.actor);
  if ((opts.webChoice || opts.cloudModels) && "refused" in applied) throw new Error(`the new factory's settings could not be recorded: ${applied.refused.map((r) => r.detail).join("; ")}`);

  // this step's own `setup.step-completed` commits live from here on (research.md R8: the store already exists)
  flushSetupSteps(opts.home.workshopDir, [{ step: "first_factory", choices: { factoryId, worktreePath, profile: opts.profile } }], opts.actor, now);

  return { factoryId, repoSource: opts.repoSource, worktreePath, profile: opts.profile, providerRef: opts.providerRef, flow: "standard", storePath, wikiPath };
}

/** FR-043/045, SETUP-10: `speckit.adopted` (the repository already had a supported `.specify/`) or
 * `speckit.initialized` (setup just added it, FR-045's own commit) — committed through the SAME factory
 * admin writer every other opening fact above already uses, never a second commit mechanism. */
export async function commitSpecKitOutcome(storePath: string, outcome: "adopted" | "initialized", record: { specifyVersion: string; integration: "pi" }, actor: string, now: () => number = Date.now): Promise<void> {
  const writer = await openAdminWriter(storePath);
  try {
    await writer.run(`speckit-${outcome}:${record.specifyVersion}`, "speckit.record", { specifyVersion: record.specifyVersion }, async (tx) => {
      // literal types below (never a computed `type` variable — `kiln check record`'s own catalog-dead-type
      // scanner only recognizes a literal `type: "<string>"` text pattern, found during implementation)
      if (outcome === "adopted") await appendEvent(tx, { type: "speckit.adopted", subject: "factory", at: now(), actor, data: { specifyVersion: record.specifyVersion, integration: record.integration } });
      else await appendEvent(tx, { type: "speckit.initialized", subject: "factory", at: now(), actor, data: { specifyVersion: record.specifyVersion, integration: record.integration } });
      return { specifyVersion: record.specifyVersion };
    });
  } finally {
    await writer.close();
  }
}

/** Whoever has the store open writes the entry: a running owner hands in its own commands (r61), and setup and the terminal name the store. */
export type Writes = string | CommandApi["run"];
async function written(where: Writes, go: (commit: CommandApi["run"]) => Promise<CommandOutcome<{ version: string }>>): Promise<CommandOutcome<{ version: string }>> {
  if (typeof where !== "string") return go(where);
  const writer = await openAdminWriter(where);
  try {
    return await go(writer.run as CommandApi["run"]);
  } finally {
    await writer.close();
  }
}

/** US5 (FR-080/081): `charter.approved`/`design-system.approved` — the two already-registered `experience.ts`
 * catalog entries this row finally wires for real (research.md R6). Shape is `{version, digest, by}`, not
 * `{by, origin, version}` like `constitution.approved` — `experience.ts`'s own catalog entry was already
 * locked before this row (an earlier row's own placeholder), so `origin` stays out of the committed event;
 * `digest` is computed over the file's own real content, never inlined, same convention as every other
 * digest-not-inlined event in this catalog. */
export async function commitCharterApproved(where: Writes, record: { by: string; version: string; content: string }, now: () => number = Date.now): Promise<CommandOutcome<{ version: string }>> {
  return written(where, (commit) => commit(`charter-approved:${record.version}`, "charter.approve", { version: record.version }, async (tx) => {
    await appendEvent(tx, { type: "charter.approved", subject: "factory", at: now(), actor: record.by, data: { version: record.version, digest: digestOf(record.content), by: record.by } });
    return { version: record.version };
  }));
}

export async function commitDesignSystemApproved(where: Writes, record: { by: string; version: string; content: string }, now: () => number = Date.now): Promise<CommandOutcome<{ version: string }>> {
  return written(where, (commit) => commit(`design-system-approved:${record.version}`, "design-system.approve", { version: record.version }, async (tx) => {
    await appendEvent(tx, { type: "design-system.approved", subject: "factory", at: now(), actor: record.by, data: { version: record.version, digest: digestOf(record.content), by: record.by } });
    return { version: record.version };
  }));
}

/** FR-047, SETUP-11: `constitution.approved` — committed once the engineer has edited and approved it
 * (`artifacts.ts`'s `settleConstitution` never commits this itself; `server` cannot assume every caller of
 * that function also holds a factory store, so the commit stays here beside every other opening fact). */
export async function commitConstitutionApproved(where: Writes, record: { by: string; origin: "adopted" | "drafted"; version: string }, now: () => number = Date.now): Promise<CommandOutcome<{ version: string }>> {
  return written(where, (commit) => commit(`constitution-approved:${record.version}`, "constitution.approve", { version: record.version }, async (tx) => {
    await appendEvent(tx, { type: "constitution.approved", subject: "factory", at: now(), actor: record.by, data: { by: record.by, origin: record.origin, version: record.version } });
    return { version: record.version };
  }));
}
