// r59 (data-model.md §5): the concept set's own events. Identifiers, versions, digests and counts ONLY — never a sentence of a concept, a message or a suggestion. A concept's id is a name
// a person chose. Session activity and cost are r34's events; a brief's approval is still `brief.approved` beside `concept.approved`.
import { arrayOf, bool, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const count = { type: "integer", minimum: 0 };
const pinned = obj({ id: nonEmpty, version: int, /* r60 stage 3: absent means the factory's own set */ source: oneOfStr("team") }, ["id", "version"]);
const part = oneOfStr("vision", "brief", "prd", "doc", "map", "vocabulary", "decisions");

export const conceptEntries: CatalogEntry[] = [
  entry("concept.session-opened", obj({ conceptId: nonEmpty, part })),
  entry("concept.draft-shared", obj({ conceptId: nonEmpty, digest: nonEmpty })),
  entry("concept.suggestion-accepted", obj({ conceptId: nonEmpty, count })),
  entry("concept.approved", obj({ conceptId: nonEmpty, part, version: int, digest: nonEmpty, commit: nonEmpty, by: nonEmpty, ideas: obj({ you: count, research: count, suggested: count, imported: count, readFromCode: count }, ["you", "research", "suggested", "imported"]), linkOnly: bool }, ["conceptId", "part", "version", "digest", "commit", "by", "ideas"])),
  // r67 (FR-025, FR-028): a line that would lead from a concept to a research, and that a person did not want it, or wants to see it again. A yes is `concept.approved` with `linkOnly`
  entry("concept.link-suggested", obj({ conceptId: nonEmpty, page: nonEmpty })),
  entry("concept.link-decided", obj({ conceptId: nonEmpty, page: nonEmpty, what: oneOfStr("turned-down", "brought-back"), by: nonEmpty })),
  entry("concept.superseded", obj({ conceptId: nonEmpty, version: int, supersededBy: int })),
  entry("concept.owner-changed", obj({ conceptId: nonEmpty, from: nonEmpty, to: nonEmpty, by: nonEmpty })),
  entry("prd.approved", obj({ version: int, digest: nonEmpty, requirements: count, by: nonEmpty })),
  entry("prd.amended", obj({ version: int, digest: nonEmpty, added: arrayOf(nonEmpty), changed: arrayOf(nonEmpty), retired: arrayOf(nonEmpty), by: nonEmpty })),
  // r60 (data-model.md §9): which versions a feature is built from, and where the concept and the code disagree. Places in the code, quotations and reasons are never here.
  entry("concept.pinned", obj({ feature: nonEmpty, versions: arrayOf(pinned) })),
  entry("concept.version-adopted", obj({ feature: nonEmpty, conceptId: nonEmpty, from: count, to: int, by: nonEmpty })),
  entry("concept.visual-added", obj({ conceptId: nonEmpty, version: int, kind: oneOfStr("system", "flow", "mockup", "infographic") })),
  entry("concept.compared", obj({ feature: nonEmpty, commit: nonEmpty, concepts: count, found: count, dropped: count })),
  entry("concept.drift-found", obj({ differenceId: nonEmpty, feature: nonEmpty, commit: nonEmpty, concepts: arrayOf(pinned) })),
  entry("concept.drift-resolved", obj({ differenceId: nonEmpty, how: oneOfStr("revise", "propose", "accept"), by: nonEmpty })),
  // r60 stage 3 (R20): which set the factory reads from here on
  entry("concept.source-chosen", obj({ source: oneOfStr("own", "team"), by: nonEmpty })),
  entry("prd.requirement-deferred", obj({ requirementId: nonEmpty, deferred: bool, by: nonEmpty })),
];
