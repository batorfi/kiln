// After the paid walk of r63 (design g10b): a success criterion that no command can show is left to a person. They can say at Verification whether it is met. It never holds up an approval, and Merge says where nobody looked.
// What they say is a part of their move, so it stands in the record of that decision and nowhere else.
import type { GateId, Look } from "../types.ts";
import type { MoveDocData } from "../gate/documents.ts";
import type { Services } from "../services.ts";
import type { RequirementStateDocData } from "./requirements.ts";

const MOST = 2000;
/** Whether the list can be read at all. */
export function looksFault(v: unknown): string | null {
  if (!Array.isArray(v) || v.length > 200) return "looked is a list of the success criteria that you looked at";
  for (const l of v as (Partial<Look> | null)[]) {
    if (!l || Object.keys(l).some((k) => k !== "id" && k !== "met" && k !== "text") || typeof l.id !== "string" || !/^SC-\d{1,5}$/.test(l.id) || typeof l.met !== "boolean") return "each entry of looked has the number of a success criterion, and whether it is met";
    if (l.text !== undefined && (typeof l.text !== "string" || l.text.length > MOST)) return `what you say to ${l.id} is a text of at most ${MOST} letters`;
    if (!l.met && !l.text?.trim()) return `say what is missing at ${l.id}`;
  }
  return new Set(v.map((l: Look) => l.id)).size === v.length ? null : "looked names a success criterion twice";
}
const judgedLast = async (s: Services, feature: string): Promise<RequirementStateDocData | undefined> => (await s.store.docs<RequirementStateDocData>("kiln.requirement-state")).map((x) => x.value).filter((x) => x.feature === feature && x.commit).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
/** Only what the verifier left to a person at this gate can be answered. Null: nothing stands against it. */
export async function looksAgainst(s: Services, gateId: GateId, looks: readonly Look[]): Promise<string | null> {
  const [, feature, gate, round] = gateId.split(":"), d = await judgedLast(s, feature!), open = d?.gate === gate && d?.round === Number(round) ? (d?.list ?? []).filter((x) => x.state === "for-person").map((x) => x.id) : [], bad = looks.filter((l) => !open.includes(l.id));
  return bad.length === 0 ? null : `${bad.map((l) => l.id).join(", ")} ${bad.length === 1 ? "is" : "are"} not left to a person at this gate`;
}
export interface LeftToPerson { id: string; asks: string; /** Why no command can show it. */ why: string; /** Null: nobody looked. */ look: (Look & { by: string }) | null }
/** What the newest judgment left to a person, and what they said. */
export async function leftToPerson(s: Services, feature: string): Promise<LeftToPerson[]> {
  const d = await judgedLast(s, feature), left = (d?.list ?? []).filter((x) => x.state === "for-person"); if (left.length === 0) return [];
  const m = (await s.store.snapshot<MoveDocData>("kiln.move", `gate:${feature}:${d!.gate}:${d!.round}`))?.record?.move;
  return left.map((x) => { const l = m?.looked?.find((y) => y.id === x.id); return { id: x.id, asks: x.asks, why: x.shows, look: l ? { ...l, by: m!.decidedBy } : null }; });
}
