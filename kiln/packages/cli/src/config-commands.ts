// `kiln check config --apply` (r17, T041, contracts/config-apply.md): the CLI wrapper over
// `durable/src/record/config-apply.ts`'s own `applyConfigChange` (moved there in r33 so
// `durable/src/gate/move.ts`'s gate0 admission handler can call the SAME function directly —
// research.md R2's "one seam, not two"). Re-exported here unchanged so every existing caller of
// `#cli/config-commands.ts`'s `applyConfigChange`/`ApplyResult`/`ApplyRefusal` keeps working.
export { applyConfigChange, type ApplyResult, type ApplyRefusal } from "#durable/record/config-apply.ts";
import { applyConfigChange } from "#durable/record/config-apply.ts";
import { writeFactoryFile } from "#record/config/read.ts";
import { prepareFactorySettings, type FactorySettingsPatch } from "#record/config/factory-settings.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

const usage = (why: string): number => {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
};

/** The repository's own `kiln.config/` — identical resolution to `checks/config.ts`'s/`real-workers.ts`'s own `defaultDir`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

/** Through the factory while it runs, because a second writer beside it breaks it; otherwise by itself. */
async function applyHere(store: string, dir: string, by: string): ReturnType<typeof applyConfigChange> {
  const running = await connect(channelSocketPath(store)).catch(() => null);
  if (!running) return applyConfigChange(store, dir, by);
  try { return await running.configApply(by, dir); } finally { running.close(); }
}

export async function configCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const dir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const actor = f.by ?? "system";

  const result = await applyHere(f.store, dir, actor);
  if ("refused" in result) {
    console.log(`FAIL config — ${result.refused.length} failure${result.refused.length === 1 ? "" : "s"}`);
    for (const r of result.refused) console.log(`  ${r.code}${r.file ? ` ${r.file}` : ""}: ${r.detail}`);
    if (result.applied?.length) {
      console.log(`note: ${result.applied.length} earlier file(s) in this SAME --apply already committed durably before this refusal and were NOT rolled back:`);
      for (const a of result.applied) console.log(`  committed ${a.event} for ${a.file}`);
    }
    return 1;
  }
  console.log("PASS config");
  for (const a of result.applied) console.log(`note: committed ${a.event} for ${a.file}`);
  return 0;
}

// r33 (data-model.md §3, research.md R2): "a recorded command" outside any gate — the SAME write-then-
// check-then-apply path `durable/src/gate/move.ts`'s gate0 admission handler uses (`prepareFactorySettings`,
// `writeFactoryFile`, `applyConfigChange`), so a factory's own profile/egress/budget/tierOverrides can be
// changed again later, after admission, exactly as web-front-door.md §13.2 names ("or changed later by a
// recorded command") — one seam, not two.
async function setFactorySettings(name: string | undefined, args: string[], patch: FactorySettingsPatch): Promise<number> {
  if (name === undefined) return usage("a factory name is required");
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const dir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const actor = f.by ?? "system";

  const prepared = prepareFactorySettings(dir, name, patch);
  if (!prepared.ok) {
    console.log(`FAIL factory — ${prepared.detail}`);
    return 1;
  }
  writeFactoryFile(dir, name, prepared.file);
  const result = await applyHere(f.store, dir, actor);
  if ("refused" in result) {
    console.log(`FAIL factory — ${result.refused.length} failure${result.refused.length === 1 ? "" : "s"}`);
    for (const r of result.refused) console.log(`  ${r.code}${r.file ? ` ${r.file}` : ""}: ${r.detail}`);
    return 1;
  }
  console.log(`PASS factory — ${name}`);
  for (const a of result.applied) console.log(`note: committed ${a.event} for ${a.file}`);
  return 0;
}

export async function factoryCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "set-profile") {
    const [name, profile, ...rest] = args;
    return setFactorySettings(name, rest, { profile });
  }
  return usage(`unknown "factory" action "${String(sub)}" (expected: set-profile)`);
}
