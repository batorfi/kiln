// `kiln check flow` (r14, FLOW-7 for the default flow; contracts/check-flow.md): validates the standard flow's DATA — anchors, placement, roles and judges, move kinds, `returns_to`, restart and mitigate
// prerequisites, arming points, triage, cycles — all-or-nothing. It calls the pure `validateFlow` and reports EVERY fault it finds before failing. Never vacuous: a flow with no gates fails
// (`flow-vacuous`), and every run says how many gates it examined. It imports `contracts` only — it never loads the durable package or the library.
import { flowOf } from "#contracts/flow/index.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { validateFlow } from "#contracts/flow/validate.ts";
import { readFlowFiles, readGateFiles } from "#record/config/flow-files.ts";
import { ConfigParseError } from "#record/config/read.ts";
import type { CheckResult } from "./index.ts";

export interface FlowCheckOptions {
  /** The flow to check (default: the shipped v2, plus every `kiln.config/flows/*.yaml` file). Tests hand in a
   * single mutated copy to check in isolation — when given, no file is loaded (unchanged since r14). */
  flow?: FlowDefinition;
  /** Where `kiln.config/` lives, for loading added flows (r26 T016). Ignored when `flow` is given. */
  dir?: string;
}

/** Where the shipped flow's data lives, relative to kiln/. */
const DATA_FILE = "packages/contracts/src/flow/v2.ts";
const defaultDir = new URL("../kiln.config/", import.meta.url).pathname;

function checkOne(flow: FlowDefinition, file?: string): { failures: CheckResult["failures"]; gates: number } {
  const faults = validateFlow(flow);
  return {
    failures: faults.map((f) => ({ code: f.code, ...(file ? { file } : {}), detail: `${f.gate ? `${f.gate}: ` : ""}${f.detail}` })),
    gates: flow.gates?.length ?? 0,
  };
}

export function checkFlow(opts: FlowCheckOptions = {}): CheckResult {
  const shipped = opts.flow === undefined;
  const flow = opts.flow ?? flowOf("v2");
  if (flow.version === "v1") {
    return {
      name: "flow", ok: false, scanned: 0, notes: [],
      failures: [{ code: "flow-version", detail: "the check is for the default flow (v2); v1 is the first program's frozen rail, kept as data so its records stay verifiable, and is not validated here" }],
    };
  }
  if (!shipped) {
    const { failures, gates } = checkOne(flow);
    return { name: "flow", ok: failures.length === 0, failures, scanned: 1, notes: [`${gates} gates examined`] };
  }

  // r26 T016: the shipped v2, plus every configured flow file, each validated and reported with its own path.
  const dir = opts.dir ?? defaultDir;
  let knownRequiredGates;
  let configured;
  try {
    const gates = readGateFiles(dir);
    knownRequiredGates = [...gates.values()].filter((g) => g.teamRequired);
    configured = readFlowFiles(dir, flow);
  } catch (e) {
    if (e instanceof ConfigParseError) return { name: "flow", ok: false, scanned: 0, notes: [], failures: [{ code: "config-parse-error", detail: e.message }] };
    throw e;
  }

  const shippedResult = checkOne({ ...flow, knownRequiredGates }, DATA_FILE);
  const failures = [...shippedResult.failures];
  const notes = [`${shippedResult.gates} gates examined`];
  let ok = shippedResult.failures.length === 0;
  for (const [name, { flow: f, file }] of configured) {
    const r = checkOne({ ...f, knownRequiredGates }, file);
    failures.push(...r.failures);
    notes.push(`${name}: ${r.gates} gates examined`);
    ok &&= r.failures.length === 0;
  }
  return { name: "flow", ok, failures, scanned: 1 + configured.size, notes };
}
