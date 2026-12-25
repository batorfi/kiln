// r35 (FR-044): who may change a candidate that somebody else proposed: a Decider or a Curator of this workshop. Without a workshop there are no roles yet.
import { readWorkshopConfig } from "./read.ts";
import { roleFor, rosterEntries } from "./roster.ts";

export type CandidateRight = { may: true } | { may: false; who: string[] };
export function mayTendCandidates(configDir: string, person: string): CandidateRight {
  const workshop = readWorkshopConfig(configDir);
  if (!workshop) return { may: true };
  const all = rosterEntries(workshop), tends = (p: string): boolean => roleFor(all, p, "Decider") || roleFor(all, p, "Curator");
  return tends(person) ? { may: true } : { may: false, who: [...new Set(all.map((e) => String(e.person)).filter(tends).map((p) => p.replace(/^human@/, "")))] };
}
