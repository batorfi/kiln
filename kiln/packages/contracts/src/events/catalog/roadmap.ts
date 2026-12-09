// Program and roadmap (FR-010): the Roadmap gate's decisions and amendments of the program. Rows are named by a digest, never inlined.
import { contentPair, entry, hexDigest, int, nonEmpty, obj, oneOfStr, str, type CatalogEntry } from "./builder.ts";

export const roadmapEntries: CatalogEntry[] = [
  entry("roadmap.amended", obj({ rowsDigest: hexDigest, by: nonEmpty }), false),
  entry("roadmap-gate.decided", obj({ decision: oneOfStr("approve", "revise", "reject", "edit-rows", "add-row", "drop-row"), by: nonEmpty, rowsDigest: hexDigest }, ["decision", "by"]), false),
  // r22 (data-model.md §6, contracts/shaping-session.md): a shaping session's own running log — never a
  // second, independently-tracked conversation thread; each turn is its own event, read back in order. The
  // turn's own free text lives in `kiln.roadmap-session`'s `turns` array (FR-006: facts and references only
  // on the event itself — `turnRef`/`turnDigest` is the SAME `contentPair` discipline `walk.returned`'s
  // `noteRef`/`noteDigest` already follows, never an inlined "question"/"answer"/"request" field).
  entry("roadmap.planner-asked", obj({ sessionId: nonEmpty, citesBriefEntries: { type: "array", items: str }, ...contentPair("turn"), draftId: str }, ["sessionId", "citesBriefEntries", "turnRef", "turnDigest"])),
  entry("roadmap.synthesis-answered", obj({ sessionId: nonEmpty, askedBy: nonEmpty, ...contentPair("turn") }, ["sessionId", "askedBy", "turnRef", "turnDigest"])),
  entry("roadmap.alternative-requested", obj({ sessionId: nonEmpty, requestedBy: nonEmpty, estimatedUnits: int, ...contentPair("turn") }, ["sessionId", "requestedBy", "estimatedUnits", "turnRef", "turnDigest"])),
  // r22 (data-model.md §1/§3, contracts/roadmap-brief-and-rows.md, versions-and-journey-coverage.md):
  // "everything is recorded" (constitution VII) for the two new document families this row adds — a direct
  // row edit, and every version a commit produces. `contentDigest` reuses the SAME `kiln.draft-target` ref a
  // proposal against the row already digest-checks (`targetRef: "roadmap-row:<id>"`), never a second ref.
  entry("roadmap.row-edited", obj({ rowId: nonEmpty, by: nonEmpty, pinned: { type: "boolean" }, contentRef: nonEmpty, contentDigest: hexDigest }, ["rowId", "by", "contentRef", "contentDigest"])),
  entry("roadmap.version-produced", obj({ versionId: nonEmpty, result: oneOfStr("pass", "fail"), producedByKind: oneOfStr("direct-edit", "draft", "proposal-decision"), rowsDigest: hexDigest }, ["versionId", "result", "producedByKind", "rowsDigest"])),
];
