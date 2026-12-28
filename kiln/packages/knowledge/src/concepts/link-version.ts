// r67 T027 (R9, FR-026): a new version of a concept that has one line more under "Related", which leads to a research. KILN makes the page from the version in force, and a person approves it like any other.
import { inForce, partOf, readConcept, readSource, type ConceptRecord } from "#durable/concept/documents.ts";
import type { RelationPhrase } from "#durable/types.ts";
import { conceptPage } from "#record/config/concept-paths.ts";
import { lineText, readRelated, withLine } from "../related/section.ts";
import { applied, commitSet, ConceptError, day, mayChange, secretIn, type Approved, type Person, type SetDeps } from "./approve.ts";
import { contentDigest, parsePage, renderPage, type ConceptPage, type OriginKind } from "./page.ts";
import { asSetPage, loadSet, versionText } from "./set.ts";

export interface LinkLine { conceptId: string; /** Of the workshop. */ page: string; link: string; phrase: RelationPhrase; reason: string }
export interface LinkReview { conceptId: string; title: string; from: number; version: number; /** The one line, as it would stand there. */ line: string; digest: string; text: string; /** The version in force has it already. */ there: boolean }
interface Made extends LinkReview { page: ConceptPage; path: string; record: ConceptRecord }

async function made(d: SetDeps, l: LinkLine, by: string): Promise<Made> {
  const read = d.writer.snapshot, record = await readConcept(read, l.conceptId), last = inForce(record);
  if (!record || !last) throw new ConceptError(`there is no approved concept "${l.conceptId}"`);
  if ((await readSource(read)).source === "team") throw new ConceptError("this factory reads the team's set: what changes there is agreed in the team");
  if (record.view === "as-is") throw new ConceptError("a page of how the product is comes from the code: KILN adds nothing to it");
  if (last.page) throw new ConceptError(`the ${l.conceptId} stands on the ${last.page}'s page`);
  if (record.sharedDraft) throw new ConceptError(`a draft of "${l.conceptId}" is shared: approve it first, or give it up`);
  const path = conceptPage(l.conceptId, partOf(l.conceptId)), text = await versionText(d.vault, path, last.commit), was = text === null ? null : parsePage(text);
  if (!was) throw new ConceptError(`version ${last.version} of "${l.conceptId}" cannot be read as a page of KILN: begin a draft of it, and add the line there`);
  const line = lineText(l), there = readRelated(was.body).lines.some((x) => x.link === l.link && x.phrase === l.phrase), body = there ? was.body : withLine(was.body, l)?.text.trim();
  if (body === undefined) throw new ConceptError("the page ends within code that is not closed, so no line can stand there");
  const page: ConceptPage = { ...was, body, status: "approved", owner: record.owner, version: last.version + 1, approvedBy: by, approvedAt: day((d.now ?? Date.now)()) };
  return { conceptId: l.conceptId, title: was.title, from: last.version, version: there ? last.version : last.version + 1, line, digest: there ? last.digest : contentDigest(page), text: renderPage(page), there, page, path, record };
}
/** What a person sees before they decide. Changes nothing. */
export async function reviewLink(d: SetDeps, l: LinkLine, by: string): Promise<LinkReview> { const { page: _page, path: _path, record: _record, ...r } = await made(d, l, by); return r; }
/** `digest`: of the version the person was shown. Doing it again after a kill finishes the same version. */
export async function approveLink(d: SetDeps, l: LinkLine, who: Person, digest: string): Promise<Approved> {
  const m = await made(d, l, who.by);
  mayChange(m.record, who, "approve");
  if (digest.length < 8 || !m.digest.startsWith(digest)) throw new ConceptError("the version is not the one you were shown");
  const count = (kind: OriginKind): number => m.page.ideas.filter((i) => i.origins.some((o) => o.kind === kind)).length;
  let commit = m.record.versions.at(-1)!.commit;
  if (!m.there) {
    const secret = secretIn(m.text); if (secret) throw new ConceptError(`it holds what looks like a secret (${secret})`);
    const set = [...(await loadSet(d.vault, d.writer.snapshot)).filter((p) => p.conceptId !== l.conceptId), asSetPage(m.page, partOf(l.conceptId), m.path, "approved")];
    commit = await commitSet(d, `concept-${l.conceptId}-v${m.version}-${m.digest.slice(0, 16)}`, { path: m.path, text: m.text }, set, [], `${m.page.title}: version ${m.version}, with a link to a research, approved by ${who.by}`);
  }
  applied(await d.writer.record(`concept-link-approved:${l.conceptId}:${m.version}:${m.digest}:${l.page}${m.there ? ":there" : ""}`, {
    kind: "approve", conceptId: l.conceptId, digest: m.digest, commit, openQuestions: m.record.openQuestions, owner: m.record.owner, baseVersion: m.from, linkOnly: { page: l.page },
    ideas: { you: count("you"), research: count("research"), suggested: count("suggested"), imported: count("imported") },
  }, who.by), "the approval was not recorded");
  await d.at?.("recorded");
  return { version: m.version, repeated: m.there, path: m.path, commit, digest: m.digest };
}
