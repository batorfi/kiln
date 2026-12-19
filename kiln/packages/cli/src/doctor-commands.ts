// `kiln doctor` (r28, contracts/first-run.md, FR-010…014): measures this machine and reports plainly. Never
// installs anything (FR-013); `--json` emits the exact `MachineReport` shape `kiln init`'s own browser and
// terminal paths both reuse for step 1.
import { measureMachine, type Check, type MachineReport } from "#server/setup/machine.ts";
import { flags } from "./cli-flags.ts";

const USAGE = `usage: kiln doctor [--json] [--profile <local-only|remote-capable>]`;

function renderCheck(c: Check): string {
  const word = c.status === "pass" ? "PASS" : c.status === "fail" ? "FAIL" : "note:";
  const line = c.status === "info" ? `note: ${c.name} — ${c.detail}` : `${word}  ${c.name} — ${c.detail}`;
  return c.fixHint ? `${line}\n  fix: ${c.fixHint}` : line;
}

function render(report: MachineReport): string {
  const lines = report.checks.map(renderCheck);
  const r = report.recommendation;
  lines.push(`note: measured — up to ${r.maxFactories} factor${r.maxFactories === 1 ? "y" : "ies"}, ${r.modelSizeHint}, ${r.memoryBudgetGB} GB budget, concurrency ${r.concurrency}`);
  return lines.join("\n");
}

export async function doctorCommand(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const rest = args.filter((a) => a !== "--json");
  const f = flags(rest);
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const localOnly = f.profile !== "remote-capable";
  const report = measureMachine({ localOnly });
  if (json) {
    console.log(JSON.stringify(report));
  } else {
    console.log(render(report));
  }
  // FR-013: `kiln doctor` itself never blocks — it only reports. Blocking past a failed check is `kiln init`'s
  // own job (FR-014), since `kiln doctor` alone is also a standalone, any-time health check (first-run.md §12).
  return report.checks.some((c) => c.status === "fail") ? 1 : 0;
}
