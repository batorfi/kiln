// The Verification gate's clean-clone refusal (r29, GREEN-5, research.md R9, contracts/framing-decisions-skeleton.md
// "Gate-move contract"). When the feature's PINNED flow asks for it (`verifyFromCleanClone` — the foundation
// flow), an `approve` at `7-verification` is refused unless the latest `kiln.clean-clone` result is a pass for the
// repository's CURRENT committed head. A refusal is the engine's existing `invalid-move` — the gate's state never
// changes, a person still makes every move (Principle I), and `reject`/`revise` are never touched. Everything else
// (every other gate, every flow without the key) is a no-op returning `null`.
import type { Services } from "../services.ts";
import type { CleanCloneDocData } from "../types.ts";
import { featureOfGateId, pinnedFlowOfGate } from "./flow.ts";
import type { GateDocData } from "./documents.ts";

export const CLEAN_CLONE_REFUSAL = "clean-clone verification has not passed for the current commit";

export async function cleanCloneRefusal(s: Services, g: GateDocData, gateId: string, moveKind: string): Promise<string | null> {
  if ((g.gateKey as string) !== "7-verification" || moveKind !== "approve") return null;
  const flow = await pinnedFlowOfGate(s, g, gateId);
  if (!flow?.verifyFromCleanClone) return null;
  const feature = featureOfGateId(gateId);
  const doc = feature ? await s.store.snapshot<CleanCloneDocData>("kiln.clean-clone", feature) : undefined;
  if (!doc || doc.result !== "pass") return CLEAN_CLONE_REFUSAL;
  const head = s.cleanClone ? await s.cleanClone.head() : null;
  if (head !== null && doc.commit !== head) return CLEAN_CLONE_REFUSAL;
  return null;
}
