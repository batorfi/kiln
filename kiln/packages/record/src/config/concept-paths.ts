// r59 (research.md R5, R6): where the concept set is in a factory's vault, and which files only a person's approval changes. Pure. In `record`, so that `workers` (its file tool) and `knowledge` agree.
export const CONCEPT_FOLDER = "pages/concept/";
export const CONCEPT_MAP = "pages/concept/concept-map.md";
export const BRIEF_PAGE = "pages/product-brief.md";
export const DRAFT_FOLDER = "pages/concept/drafts/";

/** The name a link uses: the file's own. Every concept is linked by its id, except the brief, which keeps r29's page. */
export const linkName = (conceptId: string): string => (conceptId === "brief" ? "product-brief" : conceptId);
export const conceptPage = (conceptId: string, part: string): string => (part === "brief" ? BRIEF_PAGE : part === "doc" ? `${CONCEPT_FOLDER}docs/${conceptId}.md` : `${CONCEPT_FOLDER}${part}.md`);
/** A draft of a concept that is also approved has a name of its own: one name never means two pages. */
export const draftPage = (conceptId: string, approved: boolean): string => `${DRAFT_FOLDER}${linkName(conceptId)}${approved ? "-draft" : ""}.md`;

/** A path inside a vault that only KILN writes, after a person's act. Case is ignored: some disks do. */
export function isConceptPath(path: string): boolean {
  const parts: string[] = [];
  for (const p of path.replaceAll("\\", "/").split("/")) { if (p === "" || p === ".") continue; if (p === "..") parts.pop(); else parts.push(p); }
  const clean = parts.join("/").toLowerCase();
  return clean === BRIEF_PAGE || clean === CONCEPT_FOLDER.slice(0, -1) || clean.startsWith(CONCEPT_FOLDER);
}
