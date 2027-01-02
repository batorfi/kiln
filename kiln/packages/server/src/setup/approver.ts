// `server/src/setup/approver.ts` (r29, research.md R5, spec FR-007/FR-008 as clarified 2026-12-22): the
// experience charter and the design system may be approved or amended only by a person holding the workshop's
// own `decider` role, and since r70 the constitution too (the constitution's "Experience Charter" section: "the named experience owner, or a
// Decider"). This is the SAME check `durable/src/gate/move.ts` makes on every gate move (`roleFor(...,
// "Decider")` over `rosterEntries`), made tolerant of the two spellings a workshop actually carries:
// `createKilnHome` writes the lowercase role `"decider"` and the owner's bare name, while a person acts as
// `human@<name>` — so a solo owner (who holds all three roles) is never refused. A no-op when no
// `workshop.yaml` exists (the "absent degrades to never acting" discipline every optional config check follows).
import { readWorkshopConfig } from "#record/config/read.ts";
import { rosterEntries } from "#record/config/roster.ts";

export type DeciderCheck = { ok: true } | { ok: false; detail: string };

const bare = (actor: string): string => (actor.startsWith("human@") ? actor.slice("human@".length) : actor);

export function requireDecider(configDir: string, actor: string): DeciderCheck {
  const workshop = readWorkshopConfig(configDir);
  if (!workshop) return { ok: true };
  const holds = rosterEntries(workshop).some((e) => (e.person === actor || bare(e.person) === bare(actor)) && e.roles.some((r) => String(r).toLowerCase() === "decider"));
  return holds ? { ok: true } : { ok: false, detail: `"${actor}" does not hold the Decider role on this workshop's own roster — a decider's approval is needed` };
}
