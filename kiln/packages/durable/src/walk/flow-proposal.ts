// r26 (T021/T022, FLOW-6 step 1, FR-020/FR-021): the flow PROPOSAL shown at the Roadmap gate — the factory's
// default, plus every configured custom flow whose own added gate's `appliesWhen` the feature's admission
// facts actually call for, each with a stated reason. Reuses the SAME `applicability` evaluation a gate's own
// rule already gets at admission (contracts/flow/applies.ts) — a flow is proposed only when it would do
// something DIFFERENT for this feature, never merely because the file exists (research.md R6).
//
// Narrowed scope (decided with the user, mirroring the T020/T026 findings elsewhere in this row): this is
// INFORMATION shown in the admission brief, not a new decision point — `Admit` gains no `flow` field, and the
// decided flow (still just `walk.flow`, supplied the same way `walk.facts` already is) is recorded on
// `walk.admitted` by name only, never a version. Genuinely pinning gate VERSIONS, immune to a later edit of
// the underlying file, would need a version field gate/flow files do not have today, and would mean
// `resolveFlow` (walk.ts) stopped reading fresh every call — a second rearchitecture of what T020 just
// shipped. Left as a documented, deferred gap (tasks.md), not built here.
import { applicability, flowOf } from "#contracts/flow/index.ts";
import { readFlowFiles } from "#record/config/flow-files.ts";
import type { AdmissionFacts } from "#contracts/flow/types.ts";

export interface FlowProposal {
  /** The flow's own name: `"v2"` for the factory default, or a custom flow's own file stem. */
  flow: string;
  reason: string;
  default: boolean;
}

/** The factory default is always proposed first; a custom flow is proposed alongside it only when one of its
 * own ADDED gates' `appliesWhen` matches these facts (one reason is enough — `kiln check flow` is where every
 * gate's own rule is reported in full). Absent `configDir`, or a malformed `kiln.config/` tree: the default
 * alone (the same "absent means off" discipline `tasks/steer.ts`'s own `allJudges` already follows) — a
 * broken tree is `kiln check config`'s job to report, not this proposal's. */
export function proposeFlow(facts: AdmissionFacts, configDir: string | undefined): FlowProposal[] {
  const proposals: FlowProposal[] = [{ flow: "v2", reason: "the factory's default", default: true }];
  if (configDir === undefined) return proposals;
  let customs: Map<string, { flow: import("#contracts/flow/types.ts").FlowDefinition }>;
  try {
    customs = readFlowFiles(configDir, flowOf("v2"));
  } catch {
    return proposals;
  }
  for (const [name, { flow }] of customs) {
    for (const g of flow.gates) {
      if (g.origin !== "added" || !g.appliesWhen) continue;
      const a = applicability(g, facts, []);
      if (a.applies) {
        proposals.push({ flow: name, reason: `adds "${g.name}" (${g.key}): ${a.reason?.text ?? "applies"}`, default: false });
        break;
      }
    }
  }
  return proposals;
}
