// r43 T023 (FR-062, data-model.md §7): what is recorded about an explore space. Identifiers, commits, counts and digests ONLY: never a question, an answer or the text of a correction.
// `opened` and `removed` go to the workshop's log (a space that is gone has no record of its own), `adopted` to the factory's record, the others to the space's.
// `false`: not committed yet. It is flipped with the code that commits it.
import { entry, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const count = { type: "integer", minimum: 0 };
const kept = obj({ page: nonEmpty, digest: nonEmpty, measured: count, inferred: count, fromAPerson: count, notConfirmed: count, by: nonEmpty });

export const exploreEntries: CatalogEntry[] = [
  entry("explore.opened", obj({ space: nonEmpty, commit: nonEmpty, by: nonEmpty })),
  entry("explore.removed", obj({ space: nonEmpty, commit: nonEmpty, by: nonEmpty })),
  entry("explore.model-allowed", obj({ model: nonEmpty, locality: oneOfStr("local", "private", "remote"), by: nonEmpty })),
  entry("explore.answer-kept", kept, false),
  entry("explore.trace-kept", kept, false),
  entry("explore.corrected", obj({ page: nonEmpty, correctionId: nonEmpty, by: nonEmpty }), false),
  entry("explore.adopted", obj({ space: nonEmpty, commit: nonEmpty, pages: count, digest: nonEmpty, by: nonEmpty }), false),
];
