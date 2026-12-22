// Roster events (r39, PPL-1, data-model.md §7, research.md R3/R4): the workshop-local roster `workshop.yaml`
// gains (`record/src/config/roster.ts`) is not a team-space fact, so these two events live in their own file
// rather than inside `team.ts` — the same "bundle by feature area" precedent `process-fit.ts` already set.
//
// Both entries start `false` until their own real commit sites land during implementation — `kiln check
// record`'s own catalog-dead-type scanner refuses an `emitted: true` type with no commit site anywhere in the
// tree, the same discipline every other deferred-commit entry in this catalog already follows.
import { entry, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const rosterEntries: CatalogEntry[] = [
  // FR-015: a successful roster edit (grant or revoke). Real commit site: `cli/src/roster-commands.ts`.
  entry("roster.edited", obj({ workshop: nonEmpty, by: nonEmpty, person: nonEmpty, role: nonEmpty, action: nonEmpty })),
  // FR-011/FR-015: a role-gated action or a roster edit refused for an actor not named on the roster for the
  // role it needs. `action` names which kind was refused — today only `"roster-edit"` actually commits this
  // (`cli/src/roster-commands.ts`); `move.ts`/`delegation.ts`/the wiki-edit path's own role-gated refusals
  // (`"gate-move"`/`"delegation-arm"`/`"wiki-edit"`) surface through their own `Refusal`'s `reason:
  // "not-authorized"` instead, never duplicated here as a second event — a smaller, reasoned scope than this
  // entry's own comment first anticipated.
  entry("roster.action-refused", obj({ workshop: nonEmpty, actor: nonEmpty, role: nonEmpty, action: nonEmpty })),
];
