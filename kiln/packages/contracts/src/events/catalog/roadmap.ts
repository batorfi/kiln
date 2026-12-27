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
  // A person moves a planned feature, takes it off the roadmap or puts it back. Why it was dropped is in the row.
  entry("roadmap.row-moved", obj({ rowId: nonEmpty, by: nonEmpty, from: int, to: int })),
  entry("roadmap.row-dropped", obj({ rowId: nonEmpty, by: nonEmpty, neededBy: { type: "array", items: str } })),
  entry("roadmap.row-put-back", obj({ rowId: nonEmpty, by: nonEmpty, neededBy: { type: "array", items: str } })),
  entry("roadmap.version-produced", obj({ versionId: nonEmpty, result: oneOfStr("pass", "fail"), producedByKind: oneOfStr("direct-edit", "draft", "proposal-decision"), rowsDigest: hexDigest }, ["versionId", "result", "producedByKind", "rowsDigest"])),
  // r28 (US4, FR-070/071, data-model.md §11): the first roadmap a workshop ever drafts — a goal or "propose
  // from open issues/TODOs" becomes a real planner unit, its settled reply parsed defensively (never
  // inlined: `featuresDigest` names the SAME canonical-JSON content the `kiln.first-roadmap-draft` document
  // holds in full, research.md R10's own "rows are named by a digest" precedent).
  entry("roadmap.first-draft-proposed", obj({ draftId: nonEmpty, inputKind: oneOfStr("goal", "open-issues"), featureCount: int, featuresDigest: hexDigest }, ["draftId", "inputKind", "featureCount", "featuresDigest"])),
  // FR-073: each feature becomes a real `kiln.roadmap-row` (`origin: "planner"`) in the SAME transaction a
  // `roadmap.version-produced` event already names — this event is the first-roadmap-specific fact on top.
  // r60 (FR-006, FR-033): a change to one row that a planner or a difference proposes, and what a person made of it. What it says is in `kiln.row-proposal`.
  entry("roadmap.row-proposed", obj({ proposalId: nonEmpty, op: oneOfStr("add", "edit"), from: oneOfStr("planner", "difference", "candidate") })),
  entry("roadmap.row-proposal-decided", obj({ proposalId: nonEmpty, decision: oneOfStr("accept", "decline"), by: nonEmpty })),
  // r35 (FR-054): a finding that speaks against a planned feature, and that it no longer does. Its words are in `kiln.roadmap-correction`.
  entry("roadmap.correction-flagged", obj({ correctionId: nonEmpty, rowId: nonEmpty, by: nonEmpty })),
  entry("roadmap.correction-settled", obj({ correctionId: nonEmpty, rowId: nonEmpty, by: nonEmpty })),
  entry("roadmap.first-draft-accepted", obj({ draftId: nonEmpty, versionId: nonEmpty, rowIds: { type: "array", items: str }, by: nonEmpty }, ["draftId", "versionId", "rowIds", "by"])),
];
