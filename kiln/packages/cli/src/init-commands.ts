// `kiln init` (r28, SETUP-1, contracts/first-run.md): guided setup, in the browser (default) or fully in the
// terminal (`--no-browser`) — both walk the SAME seven steps, writing the SAME `kiln.config/setup.yaml`
// (`record/config/read.ts`'s `readSetupState`/`writeSetupState`), so either path resumes the other (FR-001).
// `--step <name>` reruns one step alone, regardless of its recorded status (FR-003). Each step function here
// is a placeholder — US1 through US5 each replace their own entry with real behavior; this file only ever
// owns the walk, the resumability, and the terminal/browser dispatch, never a step's own logic.
import { readSetupState, writeSetupState, type SetupStateFile } from "#record/config/read.ts";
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
}
export type StepFn = (ctx: StepContext) => Promise<Record<string, unknown>>;

// Placeholder for every step — each returns the empty choices a no-op setup records. US1 replaces "machine"
// and "models", US2 "workshop_storage", US3 "first_factory", US4 "knowledge", US5 "first_roadmap".
const STEP_FNS: Record<SetupStep, StepFn> = {
  machine: async () => ({}),
  models: async () => ({}),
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
async function runStep(configDir: string, name: SetupStep, state: { version: number; steps: Record<string, unknown> }): Promise<void> {
  const choices = await STEP_FNS[name]({ configDir });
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
    await runStep(configDir, f.step as SetupStep, state);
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
      await runStep(configDir, name, state);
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
