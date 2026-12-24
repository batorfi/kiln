// r56 (FR-077, KNOW-4): who may change which knowledge. One rule for the terminal, the browser and the factory itself.
import { readWorkshopConfig } from "./read.ts";
import { roleFor, rosterEntries } from "./roster.ts";

export type Right = { may: true } | { may: false; why: string; who: string[] };
/** Curators write in the factory's knowledge, everybody in the workshop's. In the team's nothing is written from here. Without a workshop there are no roles yet. */
export function mayWriteKnowledge(configDir: string, scope: "factory" | "workshop" | "team", person: string): Right {
  if (scope === "team") return { may: false, why: "the team's pages are published from a factory: kiln team knowledge publish", who: [] };
  const workshop = scope === "workshop" ? null : readWorkshopConfig(configDir);
  if (!workshop) return { may: true };
  const all = rosterEntries(workshop);
  return roleFor(all, person, "Curator") ? { may: true } : { may: false, why: "only a Curator writes in this factory's knowledge", who: all.filter((e) => roleFor([e], e.person, "Curator")).map((e) => e.person.replace(/^human@/, "")) };
}
export const sayRight = (r: Right & { may: false }): string => `${r.why}${r.who.length > 0 ? `: ${r.who.join(", ")}` : ""}`;
