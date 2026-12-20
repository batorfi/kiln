// `kiln init` (r28, SETUP-1, contracts/first-run.md): guided setup, in the browser (default) or fully in the
// terminal (`--no-browser`) — both walk the SAME seven steps, writing the SAME `kiln.config/setup.yaml`
// (`record/config/read.ts`'s `readSetupState`/`writeSetupState`), so either path resumes the other (FR-001).
// `--step <name>` reruns one step alone, regardless of its recorded status (FR-003). Each step function here
// is a placeholder — US1 through US5 each replace their own entry with real behavior; this file only ever
// owns the walk, the resumability, and the terminal/browser dispatch, never a step's own logic.
import { readSetupState, writeSetupState, type SetupStateFile } from "#record/config/read.ts";
import { measureMachine, type MachineReport } from "#server/setup/machine.ts";
import {
  checkCapabilityForRole,
  checkModel,
  ensureOllamaProvider,
  listInstalledModels,
  pullModel,
  recommendModels,
  registerRemoteProvider,
  requireJudgeOnStrongest,
  writeModelBindings,
  type Binding,
  type CheckedModel,
} from "#server/setup/models.ts";
import { startSetupListener } from "#server/setup/listener.ts";
import { flags } from "./cli-flags.ts";

export const SETUP_STEPS = ["machine", "models", "workshop_storage", "first_factory", "knowledge", "first_roadmap"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const USAGE = `usage: kiln init [--no-browser] [--step <name>] [--config-dir <path>]
       steps: ${SETUP_STEPS.join(", ")}`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

/** The repository's own `kiln.config/`, sibling of `kiln/` — identical resolution to every other command's
 * own `DEFAULT_CONFIG_DIR`. `kiln init` itself is the one command that may need this to not exist yet (FR-004:
 * one KILN home shown before creation) — a later task wires that confirmation; for now the directory is
 * created on first write, the same as every other `kiln.config/*.yaml` writer already does. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export interface StepContext {
  configDir: string;
  /** The in-progress walk's own state — already-run earlier steps are visible here (e.g. "models" reads
   * "machine"'s held report), mutated in place across the walk, never re-read from disk mid-walk. */
  state: { steps: Record<string, unknown> };
  /** This invocation's own `--name value` flags, beyond `--step`/`--config-dir`/`--no-browser` (already
   * consumed by `initCommand` itself) — e.g. the models step's own `--remote-provider-*` flags (FR-025/026).
   * Empty for every step run as part of a plain `--no-browser` walk (no per-step flags make sense there). */
  flags: Record<string, string>;
}
export type StepFn = (ctx: StepContext) => Promise<Record<string, unknown>>;

/** US1 (FR-010/011/012): measures the machine and holds the full report — no store exists yet to commit
 * `setup.step-completed` into (research.md R8); US2's `registry.ts` commits it once one does. */
async function runMachineStep(): Promise<Record<string, unknown>> {
  const report = measureMachine();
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
  const installed = listInstalledModels();
  const machineChoices = ctx.state.steps.machine as { choices?: { report?: MachineReport } } | undefined;
  const report = machineChoices?.choices?.report ?? measureMachine();
  const recommendation = recommendModels(report, installed);

  if (!installed.includes(recommendation.strongest)) pullModel(recommendation.strongest);
  if (!installed.includes(recommendation.standard)) pullModel(recommendation.standard);

  const checked: CheckedModel[] = [];
  const bindings: Binding[] = [];
  const refused: { id: string; role: string; reason: string }[] = [];

  async function tryBind(role: "worker" | "judge", tier: "standard" | "strongest", preferred: string, exclude?: string): Promise<void> {
    const candidates = [preferred, ...installed.filter((m) => m !== preferred)].filter((m) => m !== exclude);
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
      const checkedModel = await checkModel({ id: modelId, provider: { name: remoteName, type: remoteType } });
      checkCapabilityForRole("judge", checkedModel.capabilities);
      checked.push(checkedModel);
      bindings.push({ role: "judge", modelId, tier: "strongest" });
    } catch (e) {
      refused.push({ id: modelId, role: "judge", reason: (e as Error).message });
    }
  } else {
    await tryBind("judge", "strongest", recommendation.strongest);
  }
  await tryBind("worker", "standard", recommendation.standard, bindings.find((b) => b.role === "judge")?.modelId);

  requireJudgeOnStrongest(checked, bindings);
  writeModelBindings(ctx.configDir, checked, bindings);
  return { recommendation, bindings, refused };
}

// Placeholder for every step not yet wired to real behavior. US2 replaces "workshop_storage"/"first_factory",
// US3 "knowledge", US4 "first_roadmap".
const STEP_FNS: Record<SetupStep, StepFn> = {
  machine: runMachineStep,
  models: runModelsStep,
  workshop_storage: async () => ({}),
  first_factory: async () => ({}),
  knowledge: async () => ({}),
  first_roadmap: async () => ({}),
};

function loadState(configDir: string): { version: number; steps: Record<string, unknown> } {
  const existing: SetupStateFile | undefined = readSetupState(configDir);
  return existing ? { version: Number(existing.version) || 1, steps: { ...existing.steps } } : { version: 1, steps: {} };
}

/** Runs one step, records its own choices in `setup.yaml` (research.md R8: committing the real
 * `setup.step-completed` event is each step's own US to wire, once a store exists for it to commit into). */
async function runStep(configDir: string, name: SetupStep, state: { version: number; steps: Record<string, unknown> }, stepFlags: Record<string, string> = {}): Promise<void> {
  const choices = await STEP_FNS[name]({ configDir, state, flags: stepFlags });
  state.steps[name] = { status: "done", choices };
  writeSetupState(configDir, state);
}

export async function initCommand(args: string[]): Promise<number> {
  const noBrowser = args.includes("--no-browser");
  const rest = args.filter((a) => a !== "--no-browser");
  const f = flags(rest);
  if ("error" in f) return usage(f.error);
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;

  if (f.step !== undefined) {
    if (!(SETUP_STEPS as readonly string[]).includes(f.step)) return usage(`"${f.step}" is not one of this row's own seven setup steps`);
    const state = loadState(configDir);
    try {
      await runStep(configDir, f.step as SetupStep, state, f);
    } catch (e) {
      console.error(`${(e as Error).name}: ${(e as Error).message}`);
      return 1;
    }
    console.log(`done: ${f.step}`);
    return 0;
  }

  if (noBrowser) {
    const state = loadState(configDir);
    for (const name of SETUP_STEPS) {
      if ((state.steps[name] as { status?: string } | undefined)?.status === "done") {
        console.log(`skip: ${name} (already done)`);
        continue;
      }
      try {
        await runStep(configDir, name, state);
      } catch (e) {
        // a step's own refusal (e.g. FR-023: no checked judge yet) stops the whole walk here — later steps
        // never run ahead of an earlier one that did not actually finish (FR-001's own resumability means
        // re-running `kiln init --no-browser` later retries from exactly this step, not past it).
        console.error(`${(e as Error).name}: ${(e as Error).message}`);
        return 1;
      }
      console.log(`done: ${name}`);
    }
    state.steps.team = { status: "reachable" };
    writeSetupState(configDir, state);
    console.log("setup complete — run `kiln team` any time to add a team space");
    return 0;
  }

  const listener = await startSetupListener({ configDir });
  console.log(`open ${listener.url} in your browser`);
  const stopped = new Promise<void>((resolve) => {
    const stop = (): void => void listener.stop().finally(resolve);
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  });
  console.log("ready");
  await stopped;
  return 0;
}
