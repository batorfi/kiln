// `packages/record/src/config/roster.ts` (r39, PPL-1, data-model.md §4, research.md R3): a pure checker over
// `workshop.yaml`'s own, optional `roster` field — never a second, parallel "roles" concept. `ParsedConfig.roles`
// (`readRoles`, `kiln.config/agents/*.md`) names AI-worker roles (code-reviewer, verifier, worker, ...) and is a
// completely different thing from the five HUMAN roles named here (Decider/Operator/Curator/Observer/Auditor) —
// confirmed by direct fixture reads during planning that the two never collide. No I/O here: `durable ->
// [contracts, record]` already permits reaching this file directly, no new port needed (unlike every
// team-space-sourced fact this row otherwise reads through `TeamApi`).
import type { WorkshopConfigFile } from "./read.ts";

export type Role = "Decider" | "Operator" | "Curator" | "Observer" | "Auditor";

export interface RosterEntry {
  person: string;
  roles: string[];
}

/** FR-015: a workshop with no roster configured yet derives a single synthetic entry from `workshop.yaml`'s
 * own EXISTING `owner`/`roles` fields — zero migration for every solo workshop already configured before this
 * row. Once a real `roster` exists, it is used as-is, never merged with the synthetic entry. */
export function rosterEntries(workshop: WorkshopConfigFile | undefined): RosterEntry[] {
  if (!workshop) return [];
  if (Array.isArray(workshop.roster)) return workshop.roster as RosterEntry[];
  return [{ person: String(workshop.owner), roles: Array.isArray(workshop.roles) ? (workshop.roles as unknown[]).map(String) : [] }];
}

const bare = (person: string): string => person.replace(/^human@/, "");
/** Whether `actor` holds `role` among `entries`. r59 T040: setup writes the owner as `zsolt` with the role `decider`, and a gate move is made by `human@zsolt`: the same person and role, so a new
 * workshop's owner could approve nothing. Compared as `server/setup/approver.ts` does; any other kind of actor (`script:zsolt`) is still somebody else. */
export function roleFor(entries: RosterEntry[], actor: string, role: Role): boolean {
  return entries.some((e) => bare(String(e.person)) === bare(actor) && e.roles.some((r) => String(r).toLowerCase() === role.toLowerCase()));
}

/** FR-010/011: who may edit the roster itself — a current Decider, or the sole named person when `entries`
 * is still a single-entry roster (the synthetic owner-derived shape `rosterEntries` returns before any real
 * roster is set, or an equally small real one-person roster — operationally the same case either way: there
 * is exactly one person to ask, so only they can grant anyone else a role). */
export function canEditRoster(entries: RosterEntry[], actor: string): boolean {
  if (roleFor(entries, actor, "Decider")) return true;
  return entries.length === 1 && bare(String(entries[0].person)) === bare(actor); // r61: `anna` in the settings is `human@anna` here too
}
