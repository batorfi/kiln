// r61 T047 (FR-043, SC-004): giving a role and taking it back, once: `kiln roster` and the page People both call this, so both leave the same file and the same events. Taken out of roster-commands.ts.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { readWorkshopConfig, writeRoster } from "#record/config/read.ts";
import { canEditRoster, rosterEntries, type Role, type RosterEntry } from "#record/config/roster.ts";

export const ROLES: readonly Role[] = ["Decider", "Operator", "Curator", "Observer", "Auditor"];
type RosterEventType = "roster.edited" | "roster.action-refused";
async function record(hostDir: string, type: RosterEventType, subject: string, actor: string, data: unknown): Promise<void> {
  await appendEvent(join(hostDir, "events.jsonl"), { type, subject, actor, data });
}
export class RosterNo extends Error { override name = "RosterNo"; readonly code: "no-workshop" | "no-right" | "last"; constructor(code: RosterNo["code"], message: string) { super(message); this.code = code; } }

const is = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase(), deciders = (all: RosterEntry[]): number => all.filter((e) => e.roles.some((r) => is(String(r), "Decider"))).length;
/** The people as they would be. Setup writes a role in small letters: it is the same role. */
export function rosterWith(entries: RosterEntry[], person: string, role: Role, action: "grant" | "revoke"): RosterEntry[] {
  const next = entries.map((e) => ({ ...e, roles: [...e.roles] })), one = next.find((e) => e.person === person);
  if (action === "revoke") { if (one) one.roles = one.roles.filter((r) => !is(String(r), role)); }
  else if (!one) next.push({ person, roles: [role] });
  else if (!one.roles.some((r) => is(String(r), role))) one.roles.push(role);
  return next;
}
/** Whether nobody could decide any more. Then nobody could give a role back either. */
export const leavesNobody = (entries: RosterEntry[], next: RosterEntry[]): boolean => deciders(entries) > 0 && deciders(next) === 0;

export async function changeRole(o: { hostDir: string; configDir: string; /** As the events name it. */ workshop: string; by: string }, person: string, role: Role, action: "grant" | "revoke"): Promise<RosterEntry[]> {
  const workshop = readWorkshopConfig(o.configDir); if (!workshop) throw new RosterNo("no-workshop", `no workshop.yaml in ${o.configDir} — run "kiln init" first`);
  const entries = rosterEntries(workshop), refuse = (): Promise<void> => record(o.hostDir, "roster.action-refused", `workshop:${o.workshop}`, o.by, { workshop: o.workshop, actor: o.by, role, action: "roster-edit" });
  if (!canEditRoster(entries, o.by)) { await refuse(); throw new RosterNo("no-right", `roster ${action} refused: "${o.by}" does not hold the Decider role on this workshop's own roster`); }
  const next = rosterWith(entries, person, role, action);
  if (leavesNobody(entries, next)) { await refuse(); throw new RosterNo("last", `roster ${action} refused: "${person}" is the last Decider here. Give the role to somebody else first`); }
  writeRoster(o.configDir, next);
  await record(o.hostDir, "roster.edited", `person:${person}`, o.by, { workshop: o.workshop, by: o.by, person, role, action });
  return next;
}
