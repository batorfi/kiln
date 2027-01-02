// The steps of setup (r28, SETUP-1), out of `init-commands.ts` (r61 T056): what each one does. The terminal walks them, and the page *Setup* does the same ones after a person has seen what each would do.
import { researchPolicy } from "#record/config/research-policy.ts";
import { readConfig, readSetupState, readWorkshopConfig, writeSetupState, type SetupStateFile } from "#record/config/read.ts";
import { missingParts, type Part } from "#durable/concept/documents.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { requireDecider } from "#server/setup/approver.ts";
import { measureMachine, type MachineReport } from "#server/setup/machine.ts";
import {
  checkCapabilityForRole,
  checkModel,
  ensureOllamaProvider,
  installedWithSize,
  listInstalledModels,
  pullModel,
  recommendModels,
  registerRemoteProvider,
  requireJudgeOnStrongest,
  writeModelBindings,
  type Binding,
  type CheckedModel,
  withRoom,
} from "#server/setup/models.ts";
import {
  commitCharterApproved,
  commitConstitutionApproved,
  commitDesignSystemApproved,
  commitSpecKitOutcome,
  createFirstFactory,
  createKilnHome,
  type FirstFactory,
  type KilnHome,
  type RepoSource,
} from "#server/setup/registry.ts";
import { addSpecKit, commitSpecKitAddition, inspectSpecKit } from "#server/setup/speckit.ts";
import {
  discoverCharterSignals,
  draftConstitution,
  hasInterface,
  readExistingCharter,
  readExistingConstitution,
  readExistingDesignSystem,
  settleCharter,
  settleConstitution,
  settleDesignSystem,
  type ArtifactOrigin,
} from "#server/setup/artifacts.ts";
import { proposeSources } from "#server/setup/knowledge.ts";
import { ensureRoles, newsInWords, roleNews, SAME_MODEL } from "#server/setup/roles.ts";
import { discoverSignals, findScannedStructure, formatSignal } from "#scan/discovery.ts";
import { defaultPrivateKeyPath, generateKeyPair, publicOf, readPrivateKey, writePrivateKey } from "#team/keys.ts";
import type { FirstRoadmapInput } from "#director/roadmap/first-draft.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { adopt, assertReady, assertSameRepository, spacesFor, type Adopted } from "#explore/adopt.ts";
import { ExploreError } from "#explore/clone.ts";
import { factoryIdOf } from "#explore/serve.ts";
import { BenchStore } from "#bench/store.ts";
import { NEWER } from "#scan/pages.ts";
import { printable } from "#scan/secrets.ts";
import { findSpace, homeOf, type Home, type Space } from "#explore/space.ts";
import { existsSync } from "node:fs";
import { seedWorkshopKnowledge, startKnowledgeIngest } from "./knowledge-ingest.ts";
import { openFirstRoadmapGate, proposeAndAcceptFirstRoadmap } from "./roadmap-draft.ts";

export const SETUP_STEPS = ["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap"] as const;

/** Found during implementation (r28, US3): `contracts/events/grammar.ts`'s own `ACTOR_PATTERN` needs
 * `<token>@<token>` (or one of a fixed keyword list) — a bare `--owner` name (this row's own convention
 * throughout, e.g. the default `"owner"`) never matches, so every real event this file commits with it as
 * `actor`/`by` was being silently refused by `appendEvent`'s own validation (`model.checked`,
 * `factory.created`, `speckit.adopted`, `constitution.approved`, `wiki.ingest-started`/`-completed` — none of
 * these outcomes are checked at the call site, so the refusal was never surfaced until `kiln record verify`
 * was run against a real `kiln init` tree and found the factory record empty). `setup.step-completed`
 * (simple-log, never actor-validated) and display-only uses of `owner` (a key's own id, the workshop's own
 * `owner:` field) are untouched — only the value actually handed to a real record commit needs this shape. */
function actorOf(owner: string): string {
  return owner.includes("@") || owner.includes(":") ? owner : `human@${owner}`;
}
export type SetupStep = (typeof SETUP_STEPS)[number];

export interface StepContext {
  configDir: string;
  /** The in-progress walk's own state — already-run earlier steps are visible here (e.g. "models" reads
   * "machine"'s held report), mutated in place across the walk, never re-read from disk mid-walk. */
  state: { steps: Record<string, unknown> };
  /** This invocation's own `--name value` flags, beyond `--step`/`--config-dir`/`--no-browser` (already
   * consumed by `initCommand` itself) — e.g. the models step's own `--remote-provider-*` flags (FR-025/026).
   * Empty for every step run as part of a plain `--no-browser` walk (no per-step flags make sense there). */
  flags: Record<string, string>;
  /** r61 T056: what the first half of a step has found and a person has chosen in the browser. In the terminal the step looks and chooses itself. */
  chosen?: { report?: MachineReport; judge?: string; worker?: string; /** Git asks nobody for a password: there is no terminal to ask in. */ unattended?: boolean; /** The settings of the workshop that are there already stay. */ keep?: boolean };
  /** Where a line for the person goes. Left out: to the terminal. */
  say?: (line: string) => void;
}
const tell = (ctx: Pick<StepContext, "say">, line: string): void => (ctx.say ?? console.log)(line);
export type StepFn = (ctx: StepContext) => Promise<Record<string, unknown>>;

/** US1 (FR-010/011/012): measures the machine and holds the full report — no store exists yet to commit
 * `setup.step-completed` into (research.md R8); US2's `registry.ts` commits it once one does. */
async function runMachineStep(ctx: StepContext): Promise<Record<string, unknown>> {
  const report = ctx.chosen?.report ?? measureMachine();
  return { report };
}

/** US1 (FR-020…024, research.md R10): recommends from the measured hardware (installed models first),
 * background-pulls anything missing, checks and binds whatever IS already installed, and refuses to finish
 * (throws `ModelStepError`) without a checked judge on the strongest tier — exactly SETUP-3's own words.
 *
 * FR-022's refusal is PER MODEL, not per step (its own words: "a model failing... MUST be refused for that
 * role, by name" — not "setup stops"): a host with several installed models tries each, in preference order,
 * until one actually checks out for that role, rather than hard-failing on the first miss. */
async function runModelsStep(ctx: StepContext): Promise<Record<string, unknown>> {
  ensureOllamaProvider(ctx.configDir);
  const machineChoices = ctx.state.steps.machine as { choices?: { report?: MachineReport } } | undefined;
  const report = machineChoices?.choices?.report ?? measureMachine();
  const installed = ctx.chosen ? listInstalledModels() : withRoom(await installedWithSize(), report); // KILN itself picks none that could never be loaded; a person may
  const recommendation = recommendModels(report, installed);

  const { judge: ownJudge, worker: ownWorker } = ctx.chosen ?? {};
  if (!ctx.chosen) { // in the browser nothing is downloaded before a person has seen name, source and size (FR-054)
    if (!installed.includes(recommendation.strongest)) pullModel(recommendation.strongest);
    if (!installed.includes(recommendation.standard)) pullModel(recommendation.standard);
  }

  const checked: CheckedModel[] = [];
  const bindings: Binding[] = [];
  const refused: { id: string; role: string; reason: string }[] = [];

  async function tryBind(role: "worker" | "judge", tier: "standard" | "strongest", preferred: string, exclude?: string, own?: string): Promise<void> {
    // a model that a person chose is tried, and no other one in its place
    const candidates = own !== undefined ? [own] : [preferred, ...installed.filter((m) => m !== preferred)].filter((m) => m !== exclude);
    for (const id of candidates) {
      if (!installed.includes(id)) continue; // still downloading in the background — not ready to check yet
      try {
        const checkedModel = await checkModel({ id, provider: { name: "ollama-local", type: "ollama" } });
        checkCapabilityForRole(role, checkedModel.capabilities);
        checked.push(checkedModel);
        bindings.push({ role, modelId: id, tier });
        return;
      } catch (e) {
        refused.push({ id, role, reason: (e as Error).message });
      }
    }
  }

  // FR-025/026, Clarification 2026-12-19: the remote-capable path, picked only by explicit flags — never a
  // default, matching FR-025's "two equally-weighted choices" (neither path is assumed). The remote model
  // takes the judge/strongest binding; the worker binding still tries local candidates below either way.
  const remoteName = ctx.flags["remote-provider-name"];
  if (remoteName !== undefined) {
    const remoteType = ctx.flags["remote-provider-type"];
    if (remoteType !== "anthropic" && remoteType !== "openrouter") throw new Error(`--remote-provider-type must be "anthropic" or "openrouter", got ${JSON.stringify(remoteType)}`);
    const credentials = ctx.flags["remote-credentials"];
    const modelId = ctx.flags["remote-model-id"];
    if (!credentials || !modelId) throw new Error("--remote-provider-name requires --remote-credentials and --remote-model-id");
    registerRemoteProvider(ctx.configDir, {
      name: remoteName,
      type: remoteType,
      credentials,
      dataHandling: { training: ctx.flags["remote-data-training"] === "true", retentionDays: Number(ctx.flags["remote-data-retention-days"] ?? "0"), region: ctx.flags["remote-data-region"] ?? "" },
    });
    try {
      const checkedModel = await checkModel({ id: modelId, provider: { name: remoteName, type: remoteType, hosts: ctx.flags["remote-hosts"]?.split(","), zdr: ctx.flags["remote-zdr"] === "true" } });
      checkCapabilityForRole("judge", checkedModel.capabilities);
      checked.push(checkedModel);
      bindings.push({ role: "judge", modelId, tier: "strongest" });
    } catch (e) {
      refused.push({ id: modelId, role: "judge", reason: (e as Error).message });
    }
  } else {
    await tryBind("judge", "strongest", recommendation.strongest, undefined, ownJudge);
  }
  const judge = bindings.find((b) => b.role === "judge")?.modelId;
  if (ownWorker !== undefined && ownWorker === judge) bindings.push({ role: "worker", modelId: ownWorker, tier: "strongest" }); // one model for both: it has one entry, and one tier
  else await tryBind("worker", "standard", recommendation.standard, judge, ownWorker);
  if (ctx.chosen && refused.length > 0) throw new Error(refused.map((r) => `${r.id} cannot be the ${r.role === "judge" ? "judge" : "worker"}: ${r.reason}`).join(". "));

  requireJudgeOnStrongest(checked, bindings);
  writeModelBindings(ctx.configDir, checked, bindings);
  if (bindings.length > 1 && new Set(bindings.map((b) => b.modelId)).size === 1) tell(ctx, `note: ${SAME_MODEL}`);
  // `checked` (each model's own measured capabilities) is held here too, not just `bindings` — US2's
  // registry.ts commits one `model.checked` per entry once the first factory's store exists (research.md
  // R10: "from the capabilities already measured and held in SetupState — never re-probed").
  return { recommendation, bindings, refused, checked };
}

/** US2 (FR-030…034, SETUP-4): names the workshop, confirms its owner, generates (or reuses) the owner's own
 * signing key via `#team/keys.ts` as-is — `server` cannot import `team` itself (research.md R1's own
 * asymmetry, mirrored here), so this step generates it and hands `registry.ts` only the already-computed
 * pointer, never a raw private key path `server` would need `team` to produce. Disk budget/backups/retention
 * are confirmed by the engineer's own flags, never defaulted silently past FR-033. */
async function runWorkshopStorageStep(ctx: StepContext): Promise<Record<string, unknown>> {
  const name = ctx.flags["workshop-name"] ?? "workshop";
  const owner = ctx.flags["owner"] ?? "owner";
  const keyPath = defaultPrivateKeyPath(owner);
  let keyId: string;
  let publicKey: string;
  if (existsSync(keyPath)) {
    keyId = owner;
    publicKey = ctx.flags["owner-public-key"] ?? publicOf(readPrivateKey(keyPath)); // r61: before, an existing key left the public half empty
  } else {
    const pair = generateKeyPair();
    writePrivateKey(keyPath, pair.privateKeyPem);
    keyId = owner;
    publicKey = pair.publicKeyPem;
  }

  const heldSteps = (["machine", "models", "workshop_storage"] as const)
    .map((step) => ({ step, choices: (ctx.state.steps[step] as { choices?: unknown } | undefined)?.choices }))
    .filter((s): s is { step: string; choices: unknown } => s.choices !== undefined);

  const home = createKilnHome({
    configDir: ctx.configDir,
    diskBudgetGB: Number(ctx.flags["disk-budget-gb"] ?? "100"),
    backupsEnabled: ctx.flags["backups-enabled"] === "true",
    backupLocation: ctx.flags["backup-location"],
    name,
    owner,
    ownerKey: { keyId, publicKey, privateKeyPath: keyPath },
    heldSteps,
    actor: owner,
    ...(ctx.chosen?.keep ? { keepSettings: true } : {}),
  });
  return { kilnHome: home };
}

/** r43 T051 (FR-050, contracts/explore.md): where spaces are, as `kiln explore` finds them. */
export const spacesHome = (f: Record<string, string>): Home => homeOf(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH, f.home);
export const giverOf = (ctx: Pick<StepContext, "configDir" | "flags">): string => { const o = ctx.flags.owner ?? readWorkshopConfig(ctx.configDir)?.owner; return actorOf(typeof o === "string" && o !== "" ? o : "owner"); };
/** The repository is the space's own unless another copy of it is named. Everything that can be refused is refused before a factory is made. */
export async function repositoryOf(space: Space, f: Record<string, string>): Promise<RepoSource> {
  await assertReady(space);
  const kind = (f["repo-source-kind"] as RepoSource["kind"] | undefined) ?? "local-clone", pathOrUrl = f["repo-source-path"] ?? (kind === "local-clone" ? space.repository : "");
  if (kind === "new-empty") throw new ExploreError(`"${space.name}" is about ${space.repository}. A factory for a new, empty repository cannot start from it`);
  if (kind === "local-clone") {
    if (!existsSync(pathOrUrl)) throw new ExploreError(`${pathOrUrl} is no longer there. Say where the repository is now: --repo-source-kind local-clone --repo-source-path <folder>`);
    await assertSameRepository(space, pathOrUrl);
  }
  return { kind, pathOrUrl };
}
export async function startFrom(space: Space, factory: FirstFactory, configDir: string, by: string, hostDir: string, say: (line: string) => void = console.log): Promise<Adopted> {
  const a = await adopt(space, { store: factory.storePath, vault: factory.wikiPath, repository: factory.worktreePath }, { by }), n = (k: number, one: string): string => `${k} ${one}${k === 1 ? "" : "s"}`;
  const list = (title: string, lines: string[]): string => (lines.length === 0 ? "" : `\n${title}\n${lines.slice(0, 20).map((l) => `  ${l}`).join("\n")}${lines.length > 20 ? `\n  and ${lines.length - 20} more` : ""}`);
  const whole = a.drifted.filter((d) => d.why === NEWER), exact = a.drifted.filter((d) => d.why !== NEWER);
  say(printable(`from the space "${a.space}", as it read commit ${a.commit.slice(0, 8)}: ${n(a.pages, "page")}, ${a.answers} of them kept answers and traces; ${n(a.corrections, "correction")}; ${n(a.facts, "fact")} of its scans${a.baseline === "copied" ? "; the results of its test run" : a.baseline === "none" ? "" : ". The factory has a test run of its own, which stays"}.${list("Not copied, because this factory's knowledge has something else under the name:", a.inUse)}${list("Marked as drifted, because the code has changed since:", [...exact.map((d) => `${d.page}: ${d.why}`), ...(whole.length ? [`${n(whole.length, "page")} about the whole repository, which has newer commits`] : [])])}
The scan counts as done at that commit.${a.drifted.length ? ` To read the code as it is now: kiln scan start --store ${factory.storePath} --repo-path ${factory.worktreePath} --vault-path ${factory.wikiPath} --config-dir ${configDir} --factory-id ${factory.factoryId} --model <model>` : ""}
${draftsFrom(space, factory, hostDir)}The space stays as it is. What setup and the gates ask of a person is still to be decided.`));
  return a;
}
/** r60 (R10): drafts about how the code is, begun in the space by whoever has this bench. */
function draftsFrom(space: Space, factory: FirstFactory, hostDir: string): string {
  if (!existsSync(`${hostDir}/bench/bench.db`)) return "";
  const store = new BenchStore(hostDir);
  try {
    const { moved, stayed } = store.moveConcepts(factoryIdOf(space), factory.factoryId);
    return `${moved.length > 0 ? `Your drafts go on in the factory: ${moved.join(", ")}. See one: kiln concept show ${moved[0]} --store ${factory.storePath}\n` : ""}${stayed.length > 0 ? `These stay in the space, because you have a draft of the same name here: ${stayed.join(", ")}\n` : ""}`;
  } finally { store.close(); }
}
/** FR-050: said once, when a factory has been made without it. It never stops setup. */
async function offerSpaces(factory: FirstFactory, ctx: StepContext): Promise<void> {
  const found = await spacesFor(spacesHome(ctx.flags), factory.worktreePath).catch(() => []);
  const same = ["home", "host-dir"].map((k) => (ctx.flags[k] === undefined ? "" : ` --${k} ${ctx.flags[k]}`)).join("");
  for (const s of found) tell(ctx, `note: the explore space "${s.name}" is about this repository, scanned at commit ${s.commit.slice(0, 8)}. This factory can start with its pages, corrections, kept answers and scan: kiln init --config-dir ${ctx.configDir} --from-space ${s.name}${same}`);
}

/** US2 (FR-040…048, SETUP-5/10/11): the first factory, created from a local clone, a remote to clone, or a
 * new empty repository (FR-040); Spec Kit adopted (committed at once, FR-043 names no approval gate for an
 * unchanged adopt) or added (written for real, committed only once `--speckit-add-approve true`, FR-045);
 * the constitution adopted or drafted, committed only once `--constitution-approve true` (FR-047) — a
 * factory still exists either way (FR-044's own "MAY still be created read-only in the meantime").
 *
 * US5 (FR-080…082, SETUP-11) rounds this step out: the experience charter and design system, offered only
 * when `hasInterface` finds one, each committed only once `--charter-approve true`/`--design-system-approve
 * true` — declining either (or never being offered one at all) leaves the factory fully usable (FR-082). */
async function runFirstFactoryStep(ctx: StepContext): Promise<Record<string, unknown>> {
  const home = (ctx.state.steps.workshop_storage as { choices?: { kilnHome?: KilnHome } } | undefined)?.choices?.kilnHome;
  if (!home) throw new Error("the workshop-and-storage step must complete before the first factory can be created");
  ensureRoles(ctx.configDir); // before the settings are recorded, or a page would call them changed
  for (const n of roleNews(ctx.configDir)) if (n.newer) tell(ctx, `note: ${newsInWords(n)}`);
  const checked = ((ctx.state.steps.models as { choices?: { checked?: CheckedModel[] } } | undefined)?.choices?.checked) ?? [];

  const space = ctx.flags["from-space"] === undefined ? undefined : await findSpace(spacesHome(ctx.flags), ctx.flags["from-space"]);
  const repoSource: RepoSource = space ? await repositoryOf(space, ctx.flags) : { kind: (ctx.flags["repo-source-kind"] as RepoSource["kind"]) ?? "new-empty", pathOrUrl: ctx.flags["repo-source-path"] ?? "" };
  // r59 T048 (R18): without --profile the workshop's own default decides, once a person has accepted public search for it
  const asked = ctx.flags["profile"] as "local-only" | "remote-capable" | undefined;
  const search = asked !== "local-only" && researchPolicy(readConfig(ctx.configDir)).searchByDefault;
  const profile = asked ?? (search ? "remote-capable" : "local-only");
  const owner = ctx.flags["owner"] ?? "owner";
  const name = ctx.flags["factory-name"] ?? "factory";

  const beyond = checked.filter((m) => m.pinning).map((m) => m.id);
  if (beyond.length > 0 && asked !== "remote-capable") throw new Error(`the judge you chose, ${beyond.join(", ")}, is not on this machine, so this factory would send it parts of the code. Say so with --profile remote-capable, or choose a local judge: kiln init --step models without --remote-provider-name`);
  if (beyond.length > 0) tell(ctx, `note: this factory may send its code, specifications and designs to ${beyond.join(", ")}. Text that looks like a secret is stopped. The rules are in factories/ of this configuration.`);
  const factory = await createFirstFactory({ home, repoSource, profile, ...(beyond.length > 0 ? { cloudModels: true } : {}), ...(ctx.chosen?.unattended ? { unattended: true } : {}), providerRef: ctx.flags["provider-ref"], name, actor: actorOf(owner), checkedModels: checked, ...(search ? { webChoice: "search" as const } : asked === "local-only" ? { webChoice: "off" as const } : {}) });
  if (search) tell(ctx, "note: this factory may read and search the public web, for the concept-maker and the researcher only: the default of this workshop. Every research shows its plan first. To create one without: --profile local-only");

  const adopted = space ? await startFrom(space, factory, ctx.configDir, giverOf(ctx), spacesHome(ctx.flags).hostDir, ctx.say) : undefined; // before the drafts below, which read what a scan has found
  if (!space) await offerSpaces(factory, ctx);

  const speckit = inspectSpecKit(factory.worktreePath);
  let speckitOutcome: string = speckit.outcome;
  if (speckit.outcome === "adopted") {
    await commitSpecKitOutcome(factory.storePath, "adopted", { specifyVersion: speckit.specifyVersion, integration: "pi" }, actorOf(owner));
  } else if (speckit.outcome === "none") {
    const added = await addSpecKit(factory.worktreePath);
    if (ctx.flags["speckit-add-approve"] === "true") {
      await commitSpecKitAddition(factory.worktreePath, ctx.configDir, actorOf(owner));
      await commitSpecKitOutcome(factory.storePath, "initialized", { specifyVersion: added.specifyVersion, integration: "pi" }, actorOf(owner));
      speckitOutcome = "initialized";
    } else {
      speckitOutcome = "prepared-not-approved";
    }
  } // "upgrade-pending": the gap is reported via `speckit` itself; nothing written, nothing approved here

  const existing = readExistingConstitution(factory.worktreePath);
  const origin: "adopted" | "drafted" = existing !== undefined ? "adopted" : "drafted";
  const principles = existing !== undefined ? [{ text: existing }] : draftConstitution(factory.worktreePath);
  settleConstitution(factory.worktreePath, origin, principles, existing);
  // r29 (FR-007/FR-008 as clarified 2026-12-22), and r70 for the constitution: approving one of the three needs a person holding the
  // workshop's own `decider` role. A solo owner holds it by default (`createKilnHome` writes it), so this never
  // blocks the common case; what somebody else approves is refused here, not silently committed.
  const decider = requireDecider(ctx.configDir, actorOf(owner));
  let constitutionApproved = false;
  const constitutionRefused = ctx.flags["constitution-approve"] === "true" && !decider.ok ? decider.detail : undefined;
  if (ctx.flags["constitution-approve"] === "true" && decider.ok) {
    await commitConstitutionApproved(factory.storePath, { by: actorOf(owner), origin, version: "1.0.0" }, Date.now);
    constitutionApproved = true;
  }

  // US5 (FR-080/081, SETUP-11): offered only when the repository has an interface (FR-082's own "never
  // forced" — `hasInterface` false simply skips both, leaving the factory fully usable either way).
  let charter: { offered: boolean; origin?: ArtifactOrigin; approved: boolean; refused?: string } = { offered: false, approved: false };
  let designSystem: { offered: boolean; origin?: ArtifactOrigin; approved: boolean; refused?: string } = { offered: false, approved: false };
  if (hasInterface(factory.worktreePath)) {
    const existingCharter = readExistingCharter(factory.worktreePath);
    const charterOrigin: ArtifactOrigin = existingCharter !== undefined ? "adopted" : "discovered-confirmed";
    // FR-050/051 (US4, r30): once a scan has already run for this factory, its own real structure fact
    // supersedes the placeholder marker-directory list — `discoverCharterSignals` stays as the fallback for
    // every factory that has not run a scan yet (research.md R4; zero change to `artifacts.ts` itself).
    const scannedStructure = await findScannedStructure(factory.wikiPath);
    const scannedSignals = scannedStructure ? discoverSignals(scannedStructure).map(formatSignal) : [];
    const charterSignals = scannedSignals.length > 0 ? scannedSignals : discoverCharterSignals(factory.worktreePath);
    const settledCharter = settleCharter(factory.worktreePath, charterOrigin, charterSignals, existingCharter);
    let charterApproved = false;
    let charterRefused: string | undefined;
    if (ctx.flags["charter-approve"] === "true" && !decider.ok) charterRefused = decider.detail;
    else if (ctx.flags["charter-approve"] === "true") {
      const content = readExistingCharter(factory.worktreePath) ?? "";
      await commitCharterApproved(factory.storePath, { by: actorOf(owner), version: "1.0.0", content }, Date.now);
      charterApproved = true;
    }
    charter = { offered: true, origin: settledCharter.origin, approved: charterApproved, ...(charterRefused ? { refused: charterRefused } : {}) };

    // FR-081: the design system is offered only after the charter step (this `if` block is that ordering).
    const existingDesignSystem = readExistingDesignSystem(factory.worktreePath);
    const designSystemOrigin: ArtifactOrigin = existingDesignSystem !== undefined ? "adopted" : "discovered-confirmed";
    const settledDesignSystem = settleDesignSystem(factory.worktreePath, designSystemOrigin, charterSignals, existingDesignSystem);
    let designSystemApproved = false;
    let designSystemRefused: string | undefined;
    if (ctx.flags["design-system-approve"] === "true" && !decider.ok) designSystemRefused = decider.detail;
    else if (ctx.flags["design-system-approve"] === "true") {
      const content = readExistingDesignSystem(factory.worktreePath) ?? "";
      await commitDesignSystemApproved(factory.storePath, { by: actorOf(owner), version: "1.0.0", content }, Date.now);
      designSystemApproved = true;
    }
    designSystem = { offered: true, origin: settledDesignSystem.origin, approved: designSystemApproved, ...(designSystemRefused ? { refused: designSystemRefused } : {}) };
  }

  return { factory, ...(adopted ? { adopted } : {}), speckit: { ...speckit, resolvedOutcome: speckitOutcome }, constitution: { origin, approved: constitutionApproved, ...(constitutionRefused ? { refused: constitutionRefused } : {}) }, charter, designSystem };
}

/** US3 (FR-060…063, SETUP-6): proposes real documentation already in the repository, ticks every proposed
 * source by default (`--knowledge-sources` names a comma-separated subset instead — US3 Scenario 1's own
 * "the engineer can tick or skip each independently," a sensible `--no-browser` default never built for the
 * browser path since T040/041 are deferred, same precedent as T020-022/T032-034), seeds the workshop's own
 * wiki with the measured machine/models (deterministic, no model involved), then fires the ticked sources'
 * own real ingest on the lane without waiting for it to finish (FR-061) — the step itself returns as soon as
 * ingest is SCHEDULED, letting `first_roadmap` run next while it is still working in the background. */
async function runKnowledgeStep(ctx: StepContext): Promise<Record<string, unknown>> {
  const factory = (ctx.state.steps.first_factory as { choices?: { factory?: FirstFactory } } | undefined)?.choices?.factory;
  if (!factory) throw new Error("the first-factory step must complete before knowledge can be bootstrapped");
  const home = (ctx.state.steps.workshop_storage as { choices?: { kilnHome?: KilnHome } } | undefined)?.choices?.kilnHome;
  if (!home) throw new Error("the workshop-and-storage step must complete before knowledge can be bootstrapped");
  const report = (ctx.state.steps.machine as { choices?: { report?: MachineReport } } | undefined)?.choices?.report;
  const checked = ((ctx.state.steps.models as { choices?: { checked?: CheckedModel[] } } | undefined)?.choices?.checked) ?? [];
  const owner = ctx.flags["owner"] ?? "owner";

  ensureRoles(ctx.configDir); // a setup that an older KILN began
  const proposed = proposeSources(factory.worktreePath);
  const tickedPaths = ctx.flags["knowledge-sources"] !== undefined
    ? new Set(ctx.flags["knowledge-sources"].split(",").map((s) => s.trim()).filter((s) => s.length > 0))
    : undefined;
  const ticked = tickedPaths ? proposed.filter((s) => tickedPaths.has(s.path)) : proposed;

  const workshopSeed = report ? await seedWorkshopKnowledge(home.workshopWikiPath, report, checked) : { commit: null, pages: [] };

  const kickoff = await startKnowledgeIngest({ wikiPath: factory.wikiPath, storePath: factory.storePath, configDir: ctx.configDir, factoryId: factory.factoryId, repoPath: factory.worktreePath, ticked, by: actorOf(owner) });

  return { proposed, ticked: ticked.map((s) => s.path), workshopSeed, ingestWorkerPid: kickoff.pid };
}

/** US4 (FR-070…073, SETUP-7): a goal (`--goal`, with optional `--must-haves`/`--constraints`/`--order-
 * preferences`, each comma-separated) or, with no `--goal` at all, "propose from this repository's own open
 * issues and TODOs" (the `--no-browser` default — no person input required, SC's own "under an hour, hands-
 * off" promise). FR-047's own "Constitution.approvedBy must be set" is checked here explicitly (the
 * constitution step itself completes either way, approved or not — `first_roadmap` is the one that actually
 * refuses to run ahead of it, resumable via `--step first_roadmap` once approval lands). A malformed planner
 * reply (research.md R10/R12's own acknowledged, inherited risk) throws — same "stop the walk here, retry via
 * --step" precedent `requireJudgeOnStrongest` already set for the models step. */
/** r59 T037 (FR-060, research.md R7): nothing went wrong; a person has something to do before this step can run. */
export class NotYet extends Error { override name = "NotYet"; }
function whatComesNext(factory: FirstFactory, configDir: string, missing: Part[]): string {
  const at = `--store ${factory.storePath} --config-dir ${configDir} --factory ${factory.factoryId} --vault-path ${factory.wikiPath}`;
  return [
    `next: say what the product is, before its first roadmap. Still to be approved: ${missing.map((p) => (p === "prd" ? "the PRD (its requirements)" : p === "brief" ? "the product brief" : `the ${p}`)).join(", ")}.`,
    ...missing.map((p) => `  kiln concept start ${p} ${at}`),
    ...(missing.includes("vision") && missing.includes("brief") ? ["  (for something small, one page holds the vision and the brief: kiln concept start vision --with-brief …)"] : []),
    `Then draft and approve the constitution (kiln constitution draft, kiln constitution approve), and the first roadmap: kiln init --config-dir ${configDir} --step first_roadmap`,
  ].join("\n");
}
async function runFirstRoadmapStep(ctx: StepContext): Promise<Record<string, unknown>> {
  const firstFactory = (ctx.state.steps.first_factory as { choices?: { factory?: FirstFactory; constitution?: { approved?: boolean } } } | undefined)?.choices;
  if (!firstFactory?.factory) throw new Error("the first-factory step must complete before the first roadmap can be drafted");
  const missing = await withReader(firstFactory.factory.storePath, (r) => missingParts((name, key) => r.snapshot(name, key)));
  if (missing.length > 0) throw new NotYet(whatComesNext(firstFactory.factory, ctx.configDir, missing));
  // approved in setup, or since then with `kiln constitution approve`
  if (!firstFactory.constitution?.approved && !(await showRecord(firstFactory.factory.storePath)).some((e) => e.type === "constitution.approved")) throw new Error("the constitution must be approved before the first roadmap can be drafted (FR-047)");
  const bindings = ((ctx.state.steps.models as { choices?: { bindings?: Binding[] } } | undefined)?.choices?.bindings) ?? [];
  const judgeModel = bindings.find((b) => b.role === "judge")?.modelId;
  if (!judgeModel) throw new Error("a checked judge model must be bound before the first roadmap can be drafted");
  const owner = ctx.flags["owner"] ?? "owner";
  const factory = firstFactory.factory;

  ensureRoles(ctx.configDir);
  const split = (s: string | undefined): string[] | undefined => s?.split(",").map((x) => x.trim()).filter((x) => x.length > 0);
  const input: FirstRoadmapInput = ctx.flags["goal"] !== undefined
    ? { goal: ctx.flags["goal"], mustHaves: split(ctx.flags["must-haves"]), constraints: split(ctx.flags["constraints"]), orderPreferences: split(ctx.flags["order-preferences"]) }
    : { fromOpenIssues: true };

  const result = await proposeAndAcceptFirstRoadmap({ store: factory.storePath, configDir: ctx.configDir, factoryId: factory.factoryId, workspace: factory.worktreePath, model: judgeModel, by: actorOf(owner), input, vault: factory.wikiPath });
  if (result.refused) throw new Error(`the first roadmap could not be drafted: ${result.detail}`);
  if (result.draft.leftOut) tell(ctx, `note: the planner did not read all of the approved concept set; there was no room for ${result.draft.leftOut.join("; ")}`);

  const gate = await openFirstRoadmapGate({ store: factory.storePath, configDir: ctx.configDir, factoryId: factory.factoryId });
  return { input, draft: result.draft, versionId: result.versionId, rowIds: result.rowIds, gateOpened: gate.opened };
}

const STEP_FNS: Record<SetupStep, StepFn> = {
  machine: runMachineStep,
  models: runModelsStep,
  workshop_storage: runWorkshopStorageStep,
  first_factory: runFirstFactoryStep,
  knowledge: runKnowledgeStep,
  first_roadmap: runFirstRoadmapStep,
};

export function loadState(configDir: string): SetupState {
  const existing: SetupStateFile | undefined = readSetupState(configDir);
  return existing ? { version: Number(existing.version) || 1, steps: { ...existing.steps } } : { version: 1, steps: {} };
}

/** Runs one step, records its own choices in `setup.yaml` (research.md R8: committing the real
 * `setup.step-completed` event is each step's own US to wire, once a store exists for it to commit into). */
export interface SetupState { version: number; steps: Record<string, unknown> }
export async function runStep(configDir: string, name: SetupStep, state: SetupState, stepFlags: Record<string, string> = {}, more: Pick<StepContext, "chosen" | "say"> = {}): Promise<void> {
  const choices = await STEP_FNS[name]({ configDir, state, flags: stepFlags, ...more });
  state.steps[name] = { status: "done", choices };
  writeSetupState(configDir, state);
}

