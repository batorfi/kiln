// `kiln check config --apply` (r17, T041, contracts/config-apply.md): the CLI wrapper over
// `durable/src/record/config-apply.ts`'s own `applyConfigChange` (moved there in r33 so
// `durable/src/gate/move.ts`'s gate0 admission handler can call the SAME function directly —
// research.md R2's "one seam, not two"). Re-exported here unchanged so every existing caller of
// `#cli/config-commands.ts`'s `applyConfigChange`/`ApplyResult`/`ApplyRefusal` keeps working.
export { applyConfigChange, type ApplyResult, type ApplyRefusal } from "#durable/record/config-apply.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { prepareFactorySettings, type FactorySettingsPatch } from "#record/config/factory-settings.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";
import { applyHere, changeSettings } from "./policy-service.ts";

const PROFILE_USAGE = "usage: kiln factory set-profile <factory> local-only|hybrid|remote-first --store <dir> [--config-dir <dir>]     where its models may run";
const usage = (why: string): number => {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
};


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
  const result = await changeSettings(f.store, dir, name, patch, actor); // r61: what is refused leaves the file as it was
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
  if (sub === "spec-kit") return import("./to-main.ts").then((m) => m.specKitCommand(args));
  console.error(`unknown "factory" action "${String(sub)}" (expected: set-profile, spec-kit)\n${PROFILE_USAGE}`); return 2;
}
