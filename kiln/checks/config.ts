// `kiln check config` (r17, T016) — a thin wrapper, parallel to `checks/record.ts`'s relationship to
// `record/src/replay.ts`: all the real work lives in `record/src/config/check.ts`, pure and offline (research
// R2) so it stays reachable from this file's static, durable-free import path.
import { checkConfig as checkConfigImpl } from "#record/config/check.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { CheckResult } from "./index.ts";

const defaultDir = new URL("../../kiln.config/", import.meta.url).pathname;

export function checkConfig(dir: string = defaultDir): CheckResult {
  const r = checkConfigImpl(dir, v2.roster);
  return { name: r.name, ok: r.ok, failures: r.failures, scanned: r.scanned, notes: r.notes };
}
