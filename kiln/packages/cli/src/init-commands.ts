// `kiln init` (r28, SETUP-1; r61 T056): guided setup, in the browser (`setup-door.ts`) or, with `--no-browser`, in the terminal. Both do the steps of `setup-steps.ts` and write the same `setup.yaml`, so either goes on where the other stopped (FR-001). `--step <name>` does one step again, whatever is noted about it (FR-003). Here is only the walk in the terminal and its flags.
import { mkdirSync } from "node:fs";
import { writeSetupState } from "#record/config/read.ts";
import type { FirstFactory } from "#server/setup/registry.ts";
import { downloadDemoFactory } from "#server/setup/roadmap.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { ExploreError } from "#explore/clone.ts";
import { findSpace } from "#explore/space.ts";
import { flags } from "./cli-flags.ts";
import { giverOf, loadState, NotYet, repositoryOf, runStep, SETUP_STEPS, spacesHome, startFrom, type SetupStep } from "./setup-steps.ts";
import { setupInBrowser } from "./setup-door.ts";

const USAGE = `usage: kiln init [--no-browser] [--step <name>] [--config-dir <path>] [--host-dir <folder>] [--web-port <n>]   opens setup in the browser, and runs the workshop and its first factory until it is ended; --no-browser does setup here
       kiln init --from-space <name> [--step first_factory] [--home <folder>] [--host-dir <folder>]   in the terminal; the factory starts with what an explore space has learned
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

export async function initCommand(args: string[]): Promise<number> {
  const noBrowser = args.includes("--no-browser");
  const rest = args.filter((a) => a !== "--no-browser");
  const f = flags(rest);
  if ("error" in f) return usage(f.error);
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  // found during implementation: `writeSetupState` (like every other `kiln.config/*.yaml` writer) assumes
  // `configDir` already exists — true for every other command (setup already ran), never true the very
  // first time `kiln init` itself runs against a fresh `--config-dir`/default home. This is the one place
  // responsible for that first creation (FR-004's own "one KILN home shown before creation").
  mkdirSync(configDir, { recursive: true });

  // FR-074: a read-only demo factory, downloaded only on explicit request, available before — and
  // independent of — the engineer's own first real decision; never part of the ordinary step walk (`kiln
  // init --download-demo <dest>` alone, any time, including before "first_roadmap" has ever run).
  if (f["download-demo"] !== undefined) {
    const result = downloadDemoFactory(f["download-demo"]);
    console.log(JSON.stringify(result));
    return 0;
  }

  if (f["from-space"] !== undefined && f.step !== undefined && f.step !== "first_factory") return usage("--from-space goes with the step first_factory");
  if (f.step !== undefined) {
    if (!(SETUP_STEPS as readonly string[]).includes(f.step)) return usage(`"${f.step}" is not one of this row's own seven setup steps`);
    const state = loadState(configDir);
    try {
      await runStep(configDir, f.step as SetupStep, state, f);
    } catch (e) {
      console.error(e instanceof NotYet || e instanceof ExploreError ? e.message : `${(e as Error).name}: ${(e as Error).message}`);
      return 1;
    }
    console.log(`done: ${f.step}`);
    return 0;
  }

  if (noBrowser || f["from-space"] !== undefined) {
    const state = loadState(configDir);
    if (f["from-space"] !== undefined) {
      try {
        const space = await findSpace(spacesHome(f), f["from-space"]), made = state.steps.first_factory as { status?: string; choices?: Record<string, unknown> & { factory?: FirstFactory } } | undefined;
        if (made?.status === "done" && made.choices?.factory) { // the factory is there already: it is given what the space has
          made.choices.adopted = await startFrom(space, made.choices.factory, configDir, giverOf({ configDir, flags: f }), spacesHome(f).hostDir);
          writeSetupState(configDir, state);
        } else await repositoryOf(space, f);
      } catch (e) {
        console.error((e as Error).message);
        return 1;
      }
    }
    for (const name of SETUP_STEPS) {
      if ((state.steps[name] as { status?: string } | undefined)?.status === "done") {
        console.log(`skip: ${name} (already done)`);
        continue;
      }
      try {
        // found during implementation (r28, US4): a plain `--no-browser` walk used to call `runStep` with no
        // flags at all, so every per-step flag (`--constitution-approve`, `--goal`, `--knowledge-sources`,
        // `--remote-provider-*`, ...) silently never reached its own step outside a single `--step` rerun —
        // FR-047's own new check below would have refused forever, on every ordinary walk, with no way to
        // ever satisfy it inline. `f` (this invocation's own top-level flags, already parsed above) is the
        // SAME object `--step` mode already threads through; a plain walk must thread it too.
        await runStep(configDir, name, state, f);
      } catch (e) {
        if (e instanceof NotYet) { // setup itself is done; the first roadmap waits for the person
          state.steps.team = { status: "reachable" };
          writeSetupState(configDir, state);
          console.log(e.message);
          return 0;
        }
        // a step's own refusal (e.g. FR-023: no checked judge yet) stops the whole walk here — later steps
        // never run ahead of an earlier one that did not actually finish (FR-001's own resumability means
        // re-running `kiln init --no-browser` later retries from exactly this step, not past it).
        console.error(e instanceof ExploreError ? e.message : `${(e as Error).name}: ${(e as Error).message}`);
        return 1;
      }
      console.log(`done: ${name}`);
    }
    state.steps.team = { status: "reachable" };
    writeSetupState(configDir, state);
    console.log("setup complete — run `kiln team` any time to add a team space");
    return 0;
  }

  const port = f["web-port"] === undefined ? undefined : Number(f["web-port"]);
  if (port !== undefined && !(Number.isInteger(port) && port >= 1024 && port <= 65535)) return usage("--web-port is a number from 1024 to 65535");
  return setupInBrowser({ configDir, hostDir: f["host-dir"] ?? DEFAULT_HOST_STORE_PATH, ...(port === undefined ? {} : { port }) });
}
