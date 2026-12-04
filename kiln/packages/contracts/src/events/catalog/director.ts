// Director events (r18 T006, research R7, contracts/director-draft.md, director-proposal.md). Three types:
// a draft is created, a draft is checked, a proposal is decided. No `question.asked`/`question.answered` type
// exists — the record-answered Q&A surface commits nothing, under every input, including a refusal (FR-043),
// so there is nothing to catalog for it (research R7's own closing note).
//
// None of the three schemas carries an `actor` field — same universal-envelope-field convention r17's
// `config.ts` already established (`actor` lives on the event envelope, validated by `validateEvent`, never
// duplicated into `data`).
//
// `director.draft-checked` carries only short, enum-like `faultCodes` in the event itself — never the faults'
// free-text `detail` (the grammar's own `FORBIDDEN_KEYS` refuses "code" outright, and the project's own
// "text only through a locator and its hash" convention, builder.ts's `contentPair`, applies to `detail` just
// as much even though it is not literally on that list). The full `{code, detail}[]` list stays exactly where
// `director-draft.md` already says it lives — the `kiln.draft/<draftId>` document's own `checked.faults` field
// — and `faultsRef`/`faultsDigest` name that location and its content's hash, never inlining the text.
import { arrayOf, contentPair, entry, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

export const directorEntries: CatalogEntry[] = [
  entry("director.draft-created", obj({ draftId: nonEmpty, kind: oneOfStr("roadmap-proposal", "work-plan", "split"), unit: nonEmpty, tier: nonEmpty, ...contentPair("draft") })),
  entry("director.draft-checked", obj({ draftId: nonEmpty, result: oneOfStr("pass", "fail"), faultCodes: arrayOf(nonEmpty), ...contentPair("faults") })),
  entry("director.proposal-decided", obj({ proposalId: nonEmpty, draftId: nonEmpty, decision: oneOfStr("accepted", "rejected"), decidedBy: nonEmpty })),
];
