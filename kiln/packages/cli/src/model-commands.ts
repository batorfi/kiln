// `kiln check model <id>` (r17, T033, contracts/model-check.md): the model catalog's real round trip. Resolves
// `id` against `kiln.config/models.yaml` (the same parser `kiln check config` uses, `record/src/config`'s
// `readConfig` — NOT `checkConfig`: this command only needs the parsed tree, never the full shape/judge-tier/
// locality validation pass), refuses a non-`ollama` provider and a `:cloud`/`-cloud` id under local-only
// BEFORE any network call (R9's `localityOf`), then makes a real round trip through `lane`'s own
// `residency.probe()` and commits exactly one `model.checked` event through `durable/src/admin.ts`'s
// ownerless writer (R17) — the same `runCommand` mechanism `gate open`/`feature admit` use, just reached
// without needing a live `kiln owner` process to broker it. r61: the check itself is `model-check.ts`, which the page Models & policy uses too; while an owner runs, that owner records it.
import { checkModel, ModelCheckError } from "./model-check.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

const usage = (why: string): number => {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
};

/** The repository's own `kiln.config/` — identical resolution to `checks/config.ts`'s/`real-workers.ts`'s own `defaultDir`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export { ModelCheckError };

export async function modelCheckCommand(args: string[]): Promise<number> {
  const [id, ...rest] = args;
  if (typeof id !== "string" || id === "") return usage(`kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]\n${GATE_USAGE}`);
  const f = flags(rest);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const dir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const actor = f.by ?? "system";

  try {
    const { capabilities } = await checkModel(f.store, dir, id, actor);
    console.log(`PASS model ${id} — toolCalling: ${capabilities.toolCalling}, streaming: ${capabilities.streaming}, usageAccounting: ${capabilities.usageAccounting}, contextWindow: ${capabilities.contextWindow}`);
    return 0;
  } catch (e) {
    if (e instanceof ModelCheckError) {
      console.log(`FAIL model — ${e.code}: ${e.message}`);
      return 1;
    }
    console.error(`${(e as Error).name}: ${(e as Error).message}`);
    return 1;
  }
}
