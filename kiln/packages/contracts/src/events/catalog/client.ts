// r44 T017 (FR-036, data-model.md): what this workshop allows other agents to ask, and what each one was given. By name, place and number: no field holds words of a question or of an answer. What an agent typed itself, such as a path that is nowhere, is
// in none of them either.
import { arrayOf, bool, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry, type JsonSchema } from "./builder.ts";

/** Letters, digits and few signs, at most 40: a name, and no sentence. */
export const CLIENT_NAME = "^[\\p{L}\\p{N}][\\p{L}\\p{N} ._'’-]{0,39}$";
export const CLIENT_TOOLS = ["kiln_who_builds", "kiln_search", "kiln_module", "kiln_calls", "kiln_territory", "kiln_status", "kiln_ask"] as const;
export const CLIENT_REFUSALS = ["not allowed", "not this one", "rules", "busy", "no model", "not known"] as const;

const name = nonEmpty, where = oneOfStr("here", "elsewhere"), tool = oneOfStr(...CLIENT_TOOLS), about: JsonSchema = { type: "string", pattern: "^(factory|space):.+$" };
export const clientEntries: CatalogEntry[] = [
  entry("client.allowed", obj({ name, where, about: arrayOf(about) })),
  entry("client.changed", obj({ name, where, about: arrayOf(about) })),
  entry("client.ended", obj({ name })),
  entry("client.answered", obj({
    name, tool, about, held: bool, model: nonEmpty, seconds: int,
    served: obj({ pages: arrayOf(nonEmpty), files: arrayOf(obj({ file: nonEmpty, from: int, to: int, commit: nonEmpty }, ["file", "from", "to"])), claims: arrayOf(nonEmpty), features: arrayOf(nonEmpty) }, []),
  }, ["name", "tool", "about", "held", "served"])),
  // `more`: how often it had asked since the last time this was noted, for one that nobody allowed
  entry("client.refused", obj({ name, tool, why: oneOfStr(...CLIENT_REFUSALS), about, more: int }, ["name", "tool", "why"])),
];
