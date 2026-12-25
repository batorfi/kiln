// r39 (US6, T046, research.md R10): the already-approved S18 "People" screen's own real data — reads
// `record/src/config/roster.ts`'s `rosterEntries()` ALONE, independent of whether a team space exists
// (FR-013): a roster is this workshop's own fact, never a team-wide one, so this screen never reaches
// `TeamApi` at all (the same separation `team-space-screen.ts`'s own header comment documents from the other
// side).
//
// `data/s18-people.js`'s own fixture shows `factories`/`host` per person as if each roster entry ran its own
// machine — real rosters (`RosterEntry`) name only a person and their roles: every entry here shares the SAME
// one workshop, so `factories`/`host` are shown once, for real, and repeated identically for every person —
// never fabricated per-person state `rosterEntries()` does not carry.
import { actorFor } from "#contracts/events/grammar.ts";
import { hostname } from "node:os";
import type { RosterEntry } from "#record/config/roster.ts";
import { WorkshopStore } from "#server/feed-store.ts";

function factoriesOf(hostDir: string): string {
  try {
    const store = new WorkshopStore(hostDir);
    try {
      return store.listFactories().filter((f) => f.status === "active").map((f) => f.factoryId).join(", ") || "none yet";
    } finally {
      store.close();
    }
  } catch {
    return "—";
  }
}

function roleLabel(entry: RosterEntry): string {
  return entry.roles.length > 0 ? entry.roles.join(", ") : "Member";
}

/** `GET /people`'s own assembly: every region the already-approved S18 static markup/fixture shows, as a
 * real projection over this workshop's own roster (`entries`, already resolved via `rosterEntries()` by the
 * caller) plus this host's own factory registry. `currentPerson` selects which entry `detail` describes —
 * the first entry when `currentPerson` names nobody on the roster. */
export function peopleScreenData(entries: RosterEntry[], hostDir: string, currentPerson: string): unknown {
  const factories = factoriesOf(hostDir);
  const host = hostname();
  const people = entries.map((e) => ({ name: e.person, factories, host, role: roleLabel(e) }));
  const selected = entries.find((e) => actorFor(e.person) === actorFor(currentPerson)) ?? entries[0];
  const detail = selected
    ? {
        name: selected.person,
        rows: [
          { label: "Factories", meta: factories },
          { label: "Host", meta: host },
          { label: "Role", meta: roleLabel(selected) },
        ],
      }
    : null;
  return { people, detail };
}
