// The bridge between a gate KEY (as the factory-log writes it: "gate0", "3-spec") and r12's flow data, which is addressed by gate ID.
// r26 (research.md R5, narrowed on review): a feature's own flow stays a plain STRING, never a FlowRef
// object through the event schema — "v1"/"v2" for a built-in, or a `kiln.config/flows/<name>.yaml` file's own stem for a custom one,
// resolved fresh against `configDir` every call (the SAME no-process-lifetime-cache discipline `roadmap/brief.ts` already follows —
// `durable` CAN import `record` directly, boundaries.json, the same seam r22 already opened). `customFlowOf` is this resolution's ONE
// implementation — exported so `walk.ts`'s own `resolveFlow` (the engine itself: gate ordering, triage, applicability, mitigation caps)
// and `full-brief.ts`'s `assembleBrief` (a settled/open gate's own stored `flow` string) both go through the SAME lookup, not a second copy.
import { GATE_KEY_OF, type FlowVersion, type GateId as FlowGateId, type MoveKind } from "#contracts/moves.ts";
import { flowOf, hasGate, moveVocabulary, noteRequired } from "#contracts/flow/index.ts";
import { readFlowFiles } from "#record/config/flow-files.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
/** `undefined` for a built-in flow version, an unresolvable name, no `configDir`, or a malformed `kiln.config/` tree (that tree's own
 * validity is `kiln check config`'s job to report, not this lookup's). */
export function customFlowOf(flow: string, configDir: string | undefined): FlowDefinition | undefined {
  if (configDir === undefined) return undefined;
  try {
    return readFlowFiles(configDir, flowOf("v2")).get(flow)?.flow;
  } catch {
    return undefined; // a malformed kiln.config/ tree is `kiln check config`'s job to report, not this lookup's
  }
}

/** The SAME resolution, keyed off a gate DOCUMENT's own stored `flow` string (`gate/move.ts`, `walk/full-brief.ts`, `needs/waiting.ts`,
 * `gate/evidence.ts` all read a gate this way) — never a second, independently-written ternary. Takes just `configDir`, not the full
 * `Services`, so a caller that only has that (not a store/hooks/etc.) can still use it. */
export function flowOfGate(services: { configDir: string | undefined }, g: { flow?: string }): FlowDefinition | undefined {
  return g.flow === "v1" || g.flow === "v2" ? flowOf(g.flow) : customFlowOf(g.flow!, services.configDir);
}

/** The move kinds the flow allows at this gate, or `undefined` when the key names no gate of that flow (an unknown key, a gate the
 * built-in flow does not have, or — for a custom flow — no `configDir` was given to resolve it against). */
export function vocabularyOf(gateKey: string, flow: string, configDir?: string): MoveKind[] | undefined {
  if (flow === "v1" || flow === "v2") {
    const id = (Object.keys(GATE_KEY_OF) as unknown as string[]).map((k) => (k === "gate0" ? "gate0" : /^\d+$/.test(k) ? Number(k) : k) as FlowGateId).find((g) => GATE_KEY_OF[g] === gateKey);
    if (id === undefined || !hasGate(id, flow as FlowVersion)) return undefined;
    return [...moveVocabulary(id, flow as FlowVersion)];
  }
  const gate = customFlowOf(flow, configDir)?.gates.find((g) => g.key === gateKey);
  return gate ? [...gate.moves] : undefined;
}

/** The kinds of this gate that need a note (GATE-5), or `undefined` when the key names no gate of that flow. v1 carries no rules, so it needs none (r14 changes nothing for it). */
export function noteRequiredOf(gateKey: string, flow: string, configDir?: string): MoveKind[] | undefined {
  if (vocabularyOf(gateKey, flow, configDir) === undefined) return undefined;
  if (flow === "v1" || flow === "v2") return noteRequired(flowOf(flow as FlowVersion), gateKey as never);
  return noteRequired(customFlowOf(flow, configDir)!, gateKey as never);
}
