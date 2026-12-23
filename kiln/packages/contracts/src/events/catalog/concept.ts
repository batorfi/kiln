// r59 (data-model.md §5): the concept set's own events. Identifiers, versions, digests and counts ONLY — never a sentence of a concept, a message or a suggestion. A concept's id is a name
// a person chose. Session activity and cost are r34's events; a brief's approval is still `brief.approved` beside `concept.approved`.
import { arrayOf, bool, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const count = { type: "integer", minimum: 0 };
const part = oneOfStr("vision", "brief", "prd", "doc", "map", "vocabulary", "decisions");

export const conceptEntries: CatalogEntry[] = [
  entry("concept.session-opened", obj({ conceptId: nonEmpty, part })),
  entry("concept.draft-shared", obj({ conceptId: nonEmpty, digest: nonEmpty })),
  entry("concept.suggestion-accepted", obj({ conceptId: nonEmpty, count })),
  entry("concept.approved", obj({ conceptId: nonEmpty, part, version: int, digest: nonEmpty, commit: nonEmpty, by: nonEmpty, ideas: obj({ you: count, research: count, suggested: count, imported: count }) })),
  entry("concept.superseded", obj({ conceptId: nonEmpty, version: int, supersededBy: int })),
  entry("concept.owner-changed", obj({ conceptId: nonEmpty, from: nonEmpty, to: nonEmpty, by: nonEmpty })),
  entry("prd.approved", obj({ version: int, digest: nonEmpty, requirements: count, by: nonEmpty })),
  entry("prd.amended", obj({ version: int, digest: nonEmpty, added: arrayOf(nonEmpty), changed: arrayOf(nonEmpty), retired: arrayOf(nonEmpty), by: nonEmpty })),
  entry("prd.requirement-deferred", obj({ requirementId: nonEmpty, deferred: bool, by: nonEmpty }), false),
];
