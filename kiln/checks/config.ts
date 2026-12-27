// `kiln check config` (r17, T016) — a thin wrapper, parallel to `checks/record.ts`'s relationship to
// `record/src/replay.ts`: all the real work lives in `record/src/config/check.ts`, pure and offline (research
// R2) so it stays reachable from this file's static, durable-free import path.
import { checkConfig as checkConfigImpl } from "#record/config/check.ts";
import { readFlowFiles } from "#record/config/flow-files.ts";
import { ConfigParseError } from "#record/config/read.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { CheckResult } from "./index.ts";

const defaultDir = new URL("../../kiln.config/", import.meta.url).pathname;

export function checkConfig(dir: string = defaultDir): CheckResult {
  // r26 T014: the judge-tier roster widens to every custom flow's own added-gate judges too, not only v2's —
  // `readFlowFiles` already unions each flow's judges onto `builtin.roster.judges` (flow-files.ts), so
  // unioning across every loaded flow is enough; `v2.roster` alone was the whole roster before this row.
  const judges = new Set(v2.roster.judges);
  let judgeAuthors: Record<string, string> = { ...v2.roster.judgeAuthors }; // r63: who writes for which judge, so that this check refuses what KILN refuses at its start
  try {
    for (const { flow } of readFlowFiles(dir, v2).values()) { for (const j of flow.roster.judges) judges.add(j); judgeAuthors = { ...flow.roster.judgeAuthors, ...judgeAuthors }; }
  } catch (e) {
    if (e instanceof ConfigParseError) return { name: "config", ok: false, failures: [{ code: "config-parse-error", detail: e.message }], notes: [] };
    throw e;
  }
  const r = checkConfigImpl(dir, { judges: [...judges], judgeAuthors });
  return { name: r.name, ok: r.ok, failures: r.failures, scanned: r.scanned, notes: r.notes };
}
