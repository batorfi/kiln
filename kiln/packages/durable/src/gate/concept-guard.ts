// r59 T036 (FR-060, FR-061, FR-065, research.md R7): in a new codebase the first feature is not admitted before a person has approved what the product is. Like r29's clean-clone guard, only this one move is
// refused and the gate stays as it was. It rests on the recorded approvals; no page is read and no model asked. Without a policy document nothing is required.
import { missingParts, type Part } from "../concept/documents.ts";
import type { Services } from "../services.ts";
import type { GateDocData } from "./documents.ts";

const NAMES: Partial<Record<Part, string>> = { vision: "vision", brief: "product brief", prd: "PRD" };
const list = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export const missingConcepts = (missing: Part[]): string => `This new product has no approved ${list(missing.map((p) => NAMES[p] ?? p))} yet. Make ${missing.length === 1 ? "it" : "them"} with: ${missing.map((p) => `kiln concept start ${p}`).join(", ")}`;

export async function conceptRefusal(s: Services, g: GateDocData, moveKind: string): Promise<string | null> {
  if ((g.gateKey as string) !== "gate0" || moveKind !== "approve") return null;
  const missing = await missingParts((name, key) => s.store.snapshot(name, key));
  return missing.length > 0 ? missingConcepts(missing) : null;
}
