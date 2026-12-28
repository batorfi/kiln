// r59 T021 (FR-003, FR-008, FR-016, FR-030–FR-034, research.md R5, R20): what a person does to the concept set — share a draft, approve a version, hand a concept on. The page, its line in the index and
// the map are one commit; then the record and its events are one transaction. Both are named after the version and the text, so doing it again after a kill finishes the same version.
import { kindOf } from "./picture/source.ts";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ConceptWriter } from "#durable/concept/commands.ts";
import { inForce, partOf, readConcept, viewOf, readPrd, type ConceptRecord, type Snapshot } from "#durable/concept/documents.ts";
import type { CommandOutcome } from "#durable/types.ts";
import { conceptPage, draftPage } from "#record/config/concept-paths.ts";
import { frontmatterField } from "#record/config/frontmatter.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { markRestricted } from "../labels.ts";
import { commitUnitWork, committedVaultFile, ensureVault, listVaultFiles, inTurn, removeVaultFile } from "../vault.ts";
import { openQuestions, parseBlocks, withoutIds } from "./blocks.ts";
import { checkConcept, stopping, type Finding } from "./checks.ts";
import { linkedFrom, type SetPage } from "./links.ts";
import { contentDigest, MAKER, renderPage, splitDraft, type ConceptPage, type IdeaRow, type OriginKind } from "./page.ts";
import { checkPrd, compareRequirements, readRequirements, type RequirementChange } from "./prd.ts";
import { asSetPage, loadSet, namesInVault, writeOverview, writePage } from "./set.ts";

export class ConceptError extends Error {
  override name = "ConceptError";
  readonly findings: Finding[];
  constructor(message: string, findings: Finding[] = []) { super(message); this.findings = findings; }
}
export interface SetDeps {
  vault: string;
  writer: ConceptWriter;
  /** r67: the workshop's knowledge base. A concept may lead to its pages. */
  workshop?: string;
  now?(): number;
  /** Named steps a test can end the process at. */
  at?(step: "page-written" | "committed" | "recorded"): void | Promise<void>;
}
export interface Draft {
  conceptId: string;
  markdown: string;
  ideas: (IdeaRow & { removed?: boolean })[];
  lastIdea: number;
  /** The approved version it was made from; 0 for a new concept. */
  baseVersion: number;
  suggestions: number[];
  /** A vision whose page holds the brief as well: both are approved with it. */
  also?: "brief"[];
  /** A brief: whether the product has an interface. A person says so. */
  interface?: boolean;
  /** r60, an as-is draft: the commit that was read. The page has its first 12 characters: the whole of it looks like a secret to the check. */
  commit?: string;
  /** r60: the as-is concept this one means to change. */
  departsFrom?: string;
  /** r60: about how the product feels to use. */
  experience?: true;
}
/** Who wrote a brief that `kiln brief draft` made. */
export const PLANNER = "planner";
export interface Person { by: string; decider: boolean }
export interface Review {
  digest: string;
  findings: Finding[];
  /** The page as it would be. */
  page: ConceptPage;
  set: SetPage[];
  /** Pages that link to the version this would replace. */
  linkedFrom: string[];
  /** A PRD: the requirements this version adds, changes and retires. */
  requirements?: RequirementChange;
  /** The version in force, when the draft was made from another one. */
  movedTo?: number;
}

export const day = (ms: number): string => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const now = (d: SetDeps): number => (d.now ?? Date.now)();
const readerOf = (d: SetDeps): Snapshot => (name, key) => d.writer.snapshot(name, key);

function pageOf(draft: Draft, status: ConceptPage["status"], owner: string, version: number, view: "as-is" | undefined, approved?: { by: string; at: string }): ConceptPage {
  const { title, body, oneSentence } = splitDraft(draft.markdown);
  const here = new Set(parseBlocks(draft.markdown).blocks.filter((b) => b.idea).map((b) => b.id));
  const ideas = draft.ideas.filter((i) => !i.removed && here.has(i.id)).map(({ id, origins, assumption, wording, citations }) => ({ id, origins, assumption, wording, citations }));
  return { concept: draft.conceptId, status, owner, version, ...(approved ? { approvedBy: approved.by, approvedAt: approved.at } : {}), lastIdea: draft.lastIdea, ...(view ? { view } : {}), ...(view && draft.commit ? { commit: draft.commit.slice(0, 12) } : {}), ...(draft.departsFrom ? { departsFrom: draft.departsFrom } : {}), ...(draft.experience ? { experience: draft.experience } : {}), ...(draft.interface === undefined ? {} : { interface: draft.interface }), title, body, ideas, oneSentence };
}

/** What `kiln concept check` shows, and what an approval checks again. Changes nothing. */
export async function reviewDraft(d: SetDeps, draft: Draft, by: string): Promise<Review> {
  const read = readerOf(d);
  const part = partOf(draft.conceptId);
  const withBrief = draft.also?.includes("brief") ?? false;
  const record = await readConcept(read, draft.conceptId), view = viewOf(draft.conceptId, record);
  const [set, names] = await Promise.all([loadSet(d.vault, read), namesInVault(d.vault, draft.conceptId, part, view)]);
  const far = d.workshop ? (await listVaultFiles(d.workshop)).pages.map((p) => p.split("/").at(-1)!.replace(/\.md$/, "")) : [];
  const others = set.filter((p) => p.conceptId !== draft.conceptId);
  const page = pageOf(draft, "approved", record?.owner ?? by, (record?.version ?? 0) + 1, view, { by, at: day(now(d)) });
  const known = new Set(set.map((p) => p.path.split("/").at(-1)!.replace(/\.md$/, "")));
  const findings = checkConcept({ conceptId: draft.conceptId, part, also: draft.also, markdown: draft.markdown, ideas: draft.ideas, ...(view ? { view } : {}), ...(draft.departsFrom ? { departsFrom: draft.departsFrom } : {}), suggestions: draft.suggestions, others, otherPages: [...names.names.filter((n) => !known.has(n)), ...far], ...(names.takenBy ? { nameTaken: names.takenBy } : {}) });
  const brief = part === "vision" || part === "brief" ? inForce(await readConcept(read, "brief")) : undefined;
  if (withBrief && brief && !brief.page) findings.unshift({ code: "own-page", stops: true, text: "the brief is approved on a page of its own: begin the vision without --with-brief" });
  if (part === "brief" && brief?.page) findings.unshift({ code: "own-page", stops: true, text: `the brief stands on the ${brief.page}'s page: change it there (kiln concept start ${brief.page})` });
  if ((part === "brief" || withBrief) && draft.interface === undefined) findings.unshift({ code: "interface", stops: true, text: "say whether the product has an interface that people see: --interface true or false" });
  const inSet = set.find((p) => p.conceptId === draft.conceptId && p.status === "approved");
  const secret = secretIn(renderPage(page)); // r59 T060: as r34 does for a promoted note. The page is committed, and git keeps what was in it
  if (secret) findings.unshift({ code: "secret", stops: true, text: `it holds what looks like a secret (${secret}): take it out before others can read the page` });
  if (part === "prd") findings.push(...checkPrd(draft.markdown, await readPrd(read), others));
  return {
    ...(part === "prd" ? { requirements: compareRequirements(inSet ? readRequirements(inSet.body) : [], readRequirements(draft.markdown)) } : {}),
    digest: contentDigest(page), findings, page, set, linkedFrom: linkedFrom(set, draft.conceptId), ...((record?.version ?? 0) !== draft.baseVersion ? { movedTo: record?.version ?? 0 } : {}),
  };
}

/** A page is prose: "Password: people choose their own" is a sentence about one. */
export const secretIn = (text: string): string | null => secretAt(text)?.pattern ?? null;
/** And in which line, counted from 1. */
export function secretAt(text: string): { pattern: string; line: number } | null {
  for (const [i, line] of withoutIds(text).split("\n").entries()) { const m = findSecretLike(line.trimEnd()); if (m && !(m.pattern === "secret-key" && /:\s*\S+\s+\S/.test(line))) return { pattern: m.pattern, line: i + 1 }; }
  return null;
}
export function mayChange(record: ConceptRecord | undefined, who: Person, what: string): void {
  if (record && record.owner !== who.by && !who.decider) throw new ConceptError(`only its owner (${record.owner}) or a Decider can ${what} "${record.conceptId}"`);
}
export function applied<T>(out: CommandOutcome<T>, what: string): T {
  if (out.status === "refused") throw new ConceptError(`${what}: ${out.detail ?? out.reason}`);
  return out.result;
}
/** Writes one page and what is made from the set, and commits exactly these files. */
export async function commitSet(d: SetDeps, unit: string, page: { path: string; text: string }, set: SetPage[], gone: string[], summary: string, approvedAt = page.path): Promise<string> {
  await ensureVault(d.vault);
  return inTurn(d.vault, async () => {
    // r60 T108: a person's mark is theirs to take away, and a new version does not
    const before = await Promise.all([page.path, approvedAt, ...gone].map((p) => readFile(join(d.vault, p), "utf8").catch(() => "")));
    await writePage(d.vault, page.path, before.some((x) => frontmatterField(x, "restricted") === "true") ? markRestricted(page.text) : page.text);
    const removed: string[] = [];
    for (const path of gone) {
      if (existsSync(join(d.vault, path))) await removeVaultFile(d.vault, path);
      if ((await committedVaultFile(d.vault, path)) !== null) removed.push(path);
    }
    await writeOverview(d.vault, set);
    await d.at?.("page-written");
    const commit = await commitUnitWork(d.vault, unit, [page.path, "index.md", "pages/concept/concept-map.md", ...removed], summary);
    if (!commit) throw new ConceptError("the knowledge base did not take the page");
    await d.at?.("committed");
    return commit;
  });
}

export interface Approved { version: number; repeated: boolean; path: string; commit: string; digest: string }
/** `digest`: of the text the person was shown. Any other text is refused. */
export async function approveConcept(d: SetDeps, draft: Draft, who: Person, digest: string): Promise<Approved> {
  const part = partOf(draft.conceptId);
  const review = await reviewDraft(d, draft, who.by);
  const path = conceptPage(draft.conceptId, part, review.page.view);
  if (digest.length < 8 || !review.digest.startsWith(digest)) throw new ConceptError("the text is not the one you were shown", review.findings);
  const record = await readConcept(readerOf(d), draft.conceptId);
  mayChange(record, who, "approve");
  const last = inForce(record);
  if (last?.digest === review.digest) return { version: last.version, repeated: true, path, commit: last.commit, digest: review.digest };
  if (review.movedTo !== undefined) throw new ConceptError(`"${draft.conceptId}" is at version ${review.movedTo} now, and this draft was made from version ${draft.baseVersion}: compare them first (kiln concept diff ${draft.conceptId})`);
  if (stopping(review.findings).length > 0) throw new ConceptError("it cannot be approved yet", review.findings);

  const { page } = review;
  const { version } = page;
  const set = [...review.set.filter((p) => p.conceptId !== draft.conceptId), asSetPage(page, part, path, "approved")];
  const commit = await commitSet(d, `concept-${draft.conceptId}-v${version}-${review.digest.slice(0, 16)}`, { path, text: renderPage(page) }, set, [draftPage(draft.conceptId, false), draftPage(draft.conceptId, true)], `${page.title}: version ${version} approved by ${who.by}`);

  const conceptOf = (link: string | null): string | null => (link === null ? null : (review.set.find((p) => p.path.split("/").at(-1) === `${link}.md`)?.conceptId ?? null));
  const count = (kind: OriginKind): number => page.ideas.filter((i) => i.origins.some((o) => o.kind === kind)).length;
  const had = new Set(parseBlocks(review.set.find((p) => p.conceptId === draft.conceptId && p.status === "approved")?.body ?? "").blocks.filter((b) => b.picture).map((b) => b.id));
  const pictures = parseBlocks(draft.markdown).blocks.flatMap((b) => (b.picture && !had.has(b.id) ? [kindOf(b.picture.fence, b.picture.source)] : []));
  const key = `concept-approved:${draft.conceptId}:${version}:${review.digest}`;
  const out = await d.writer.record(key, {
    kind: "approve", conceptId: draft.conceptId, ...(page.view ? { view: page.view } : {}), ...(page.departsFrom ? { departsFrom: page.departsFrom } : {}), ...(page.experience ? { experience: page.experience } : {}), digest: review.digest, commit, openQuestions: openQuestions(parseBlocks(draft.markdown)).length, owner: page.owner, baseVersion: draft.baseVersion,
    ideas: { you: count("you"), research: count("research"), suggested: count("suggested"), imported: count("imported"), ...(page.view ? { readFromCode: count("code") } : {}) },
    ...(pictures.length > 0 ? { pictures } : {}),
    ...(part === "brief" || draft.also?.includes("brief") ? { brief: { ...(part === "brief" ? {} : { sharedFrom: (await readConcept(readerOf(d), "brief"))?.version ?? 0 }), pagePath: path, origin: page.ideas.some((i) => i.wording.by === MAKER || i.wording.by === PLANNER) ? "drafted" as const : "written" as const, hasInterface: draft.interface! } } : {}),
    ...(part === "prd" ? { prd: { requirements: readRequirements(draft.markdown).map((r) => ({ id: r.id, priority: r.priority, conceptId: conceptOf(r.link) })), changed: review.requirements!.changed } } : {}),
  }, who.by);
  applied(out, "the approval was not recorded");
  await d.at?.("recorded");
  return { version, repeated: false, path, commit, digest: review.digest };
}

/** FR-016: an unfinished draft, put in the set on purpose. It is not in force, and the version that is stays as it was. */
export async function shareDraft(d: SetDeps, draft: Draft, who: Person): Promise<{ path: string; commit: string; digest: string }> {
  const review = await reviewDraft(d, draft, who.by);
  const record = await readConcept(readerOf(d), draft.conceptId);
  mayChange(record, who, "share a draft of");
  const no = review.findings.filter((f) => ["name-taken", "empty", "no-title", "no-origin", "secret"].includes(f.code));
  if (no.length > 0) throw new ConceptError("it cannot be shared yet", no);
  const page = pageOf(draft, "draft", record?.owner ?? who.by, record?.version ?? 0, viewOf(draft.conceptId, record));
  const digest = contentDigest(page);
  const path = draftPage(draft.conceptId, inForce(record) !== undefined);
  if (record?.sharedDraft?.digest === digest) return { path, commit: record.sharedDraft.commit, digest };
  const unit = `concept-${draft.conceptId}-draft-${digest.slice(0, 16)}-after-${record?.sharedDraft?.commit.slice(0, 12) ?? `v${record?.version ?? 0}`}`;
  const set = [...review.set.filter((p) => !(p.conceptId === draft.conceptId && p.status === "draft")), asSetPage(page, partOf(draft.conceptId), path, "draft")];
  const commit = await commitSet(d, unit, { path, text: renderPage(page) }, set, [], `${page.title}: a draft shared by ${who.by}`, conceptPage(draft.conceptId, partOf(draft.conceptId), page.view));
  const key = `concept-shared:${unit}`;
  applied(await d.writer.record(key, { kind: "share", conceptId: draft.conceptId, digest, commit, openQuestions: openQuestions(parseBlocks(draft.markdown)).length, owner: page.owner }, who.by), "the draft was not recorded");
  await d.at?.("recorded");
  return { path, commit, digest };
}

/** FR-003. The page keeps the name it was approved under; the record says whose it is now. */
export async function handOver(d: SetDeps, conceptId: string, to: string, who: Person): Promise<{ from: string; to: string }> {
  const record = await readConcept(readerOf(d), conceptId);
  if (!record) throw new ConceptError(`there is no shared concept "${conceptId}"`);
  mayChange(record, who, "hand on");
  if (record.owner === to) return { from: to, to };
  const key = `concept-owner:${conceptId}:${record.owner}:${to}:${now(d)}`;
  const { from = record.owner } = applied(await d.writer.record(key, { kind: "owner", conceptId, to }, who.by), "the new owner was not recorded");
  return { from, to };
}
