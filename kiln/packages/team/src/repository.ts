// `packages/team/src/repository.ts` (r38, data-model.md §2-§5): reads and writes the team-space repository's
// own files — `roadmap.md`/`rules.md` (a fenced ```json head, the SAME convention `specs/ROADMAP.md` and
// `record/src/roadmap.ts` already use, plus a markdown projection below it), `members/<id>.json`, and
// `proposals/<id>/proposal.json`+`votes/<id>.sig`. Plain file I/O only — no git, no signing; `git.ts`/`keys.ts`
// are the caller's own job to combine with this module, never this module's. JSON only, never YAML
// (`checks/boundaries.json`'s own `yaml-config` external seam restricts the `yaml` package to `record` alone).
//
// r60 stage 3 (R23): every member can write here, so what is read here is only what the team space SAYS. What a workshop goes by is `trust.ts`'s accepted state. A file that is not an ordinary one, or
// does not have the expected shape, is left out, never an error that stops the workshop.
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { plainKind, readPlainFile, writePlainFile } from "#durable/plain-path.ts";

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.@+-]{0,199}$/;
/** A member, a claim, a request or a proposal is a file name here, so its name is held to what is safe as one. */
export const isName = (id: unknown): id is string => typeof id === "string" && NAME.test(id);
export const isText = (v: unknown): v is string => typeof v === "string";
export const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The names of the files `<dir>/<name><ending>`, only those that are safe names. */
export function namesIn(repoPath: string, dir: string, ending: string): string[] {
  if (plainKind(repoPath, dir) !== "folder") return [];
  return readdirSync(join(repoPath, dir)).filter((n) => n.endsWith(ending)).map((n) => n.slice(0, -ending.length)).filter(isName).sort();
}
/** The file as JSON; `undefined` when there is none, it is no ordinary file, or it is no JSON object. */
export function readJson(repoPath: string, rel: string): Record<string, unknown> | undefined {
  try {
    const v: unknown = JSON.parse(readPlainFile(repoPath, rel) ?? "null");
    return isObject(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** A member's own identity record — written once, at `init`/`join` time, never mutated afterward. Whether
 * a member is a CURRENT decider, or has been revoked, is never read from here: both are quorum-gated facts
 * that live on `roadmap.md`'s own head instead (`deciders`/`revoked`, below) — keeping a member's own
 * immutable identity and the team's own, quorum-changeable governance state as two separate things, rather
 * than two independently-writable copies of "is this member still in good standing" that could drift. */
export interface Member {
  publicKeyPem: string;
  joinedAt: string;
}

/** One item on the team roadmap (data-model.md §2) — deliberately NOT a reuse of `roadmap.schema.json`'s own
 * `RoadmapRow` shape (research.md R4): a team roadmap item carries no `status`/`gate`/`spec` at all — those
 * are a single factory's own concepts, not the team's. */
export interface TeamRoadmapItem {
  id: string;
  short: string;
  deps: string[];
  owner?: string;
  /** r35 (FR-073): the candidate of a factory it was proposed from, as it stood then. Its pages may be ones that only that factory has, so what they say goes along. */
  candidate?: { sentence: string; by: string; readiness: string; assumptions: { text: string; proven: boolean }[]; evidence: { ref: string; title: string; labels: string; says: string; answer?: string; why?: string }[] };
}

/** A team rule (data-model.md §2, FR-037) — r38's own scope was limited to a protected-path declaration with
 * a named owner; r39 (TEAM-6, research.md R6) adds the second kind this file's own comment already
 * anticipated: a required review, scoped to the paths it names (empty means every feature, the 2026-12-22
 * clarification). Both kinds are quorum-gated exactly alike — `rules.md`'s own read/write functions below
 * handle `TeamRule` as an opaque array element either way. */
export type TeamRule = { kind: "protected-path"; path: string; owner: string } | { kind: "required-review"; paths: string[]; reviewer?: string }
  /** r60 stage 3 (FR-071): a version of these shared concepts (none named: of every one) needs somebody else's review beside its owner. */
  | { kind: "concept-review"; concepts: string[]; reviewer?: string };

/** `roadmap.md`'s own fenced JSON head (data-model.md §5) — the ONE place every quorum-gated governance fact
 * lives: `deciders`, `revoked`, and `quorum` itself. A rules change is held to the EXACT same quorum as a
 * roadmap change (FR-037), so `rules.md` names no decider list of its own — two independently-maintained
 * lists for "the team's current deciders" would risk exactly the drift FR-037's own "the SAME mechanism"
 * wording forbids. `revoked` lives here rather than on `members/<id>.json` for the identical reason
 * (`Member`'s own comment above) — FR-013's own "revocable by the team's current quorum" means a revocation
 * is itself a quorum-gated roadmap-head change, not a member's own direct write. */
export interface RoadmapHead {
  deciders: string[];
  revoked: string[];
  quorum: number;
  items: TeamRoadmapItem[];
  /** r60 stage 3: the fingerprint of each decider's key, agreed together with the decider. A key exchanged in `members/` before a workshop first saw it is found out by this. */
  keys?: Record<string, string>;
  /** r60 stage 3 (R20): how far each shared concept had come (`headOf`) when this was proposed. A signature does not say when it was given; this is how the deciders say which changes of somebody they revoke had come before. */
  concepts?: Record<string, string>;
  /** r60 stage 3: the proposal that put this in force. It makes each state different from every earlier one, also when a later change takes one back, so no old proposal fits again. */
  from?: string;
}
/** `rules.md`'s own fenced JSON head — `deciders`/`quorum` are read from `roadmap.md` alone (above). */
export interface RulesHead {
  rules: TeamRule[];
  from?: string;
}

/** r60 stage 3: a version of a shared concept. The page comes with the proposal, so that whoever signs it, signs what they read. */
export interface ConceptContent { concept: string; version: number; /** Of what the page says, as the concept set counts it. */ digest: string; text: string }
export interface OwnerContent { concept: string; to: string }

export interface Proposal {
  /** r60 stage 3 (R23). A proposal of the first form carried its own list of deciders and its own quorum, and its votes signed only a digest it stated itself: it counts for nothing any more. */
  form: 2;
  id: string;
  /** `"roadmap"` replaces the whole of `roadmap.md`'s head, the deciders and the quorum among it; `"rules"` replaces the rules. */
  target: "roadmap" | "rules" | "concept" | "concept-owner";
  /** The digest of the head it replaces; for a concept, of the step it follows: a proposal fits one state only. */
  base: string;
  content: RoadmapHead | RulesHead | ConceptContent | OwnerContent;
  proposedBy: string;
  proposedAt: string;
}

const RESERVED_DIRS = ["claims", "knowledge", "digests", "requests"];

/** Creates every directory a team space needs — including the four FR-004 reserves for r39, left empty —
 * idempotent (a second call against an already-initialized repository changes nothing). Never touches
 * `roadmap.md`/`rules.md`/`members/`: the genesis act (`quorum.ts`'s caller) writes those, since what they
 * should contain depends on who is founding, never on this generic scaffold alone. */
export function ensureSkeleton(repoPath: string): void {
  mkdirSync(join(repoPath, "members"), { recursive: true });
  mkdirSync(join(repoPath, "proposals"), { recursive: true });
  for (const dir of RESERVED_DIRS) mkdirSync(join(repoPath, dir), { recursive: true });
}

/** The sha256 of `content`'s own canonical JSON (data-model.md §5). */
export function contentDigest(content: unknown): string {
  return sha256Hex(canonicalJson(content as import("#durable/types.ts").JSON));
}

export function readMember(repoPath: string, id: string): Member | undefined {
  const m = isName(id) ? readJson(repoPath, `members/${id}.json`) : undefined;
  return m && isText(m.publicKeyPem) ? { publicKeyPem: m.publicKeyPem, joinedAt: isText(m.joinedAt) ? m.joinedAt : "" } : undefined;
}

export function writeMember(repoPath: string, id: string, member: Member): string {
  if (!isName(id)) throw new Error(`"${id}" cannot be a member's name: use letters, digits and . _ @ + -`);
  const rel = `members/${id}.json`;
  writePlainFile(repoPath, rel, JSON.stringify(member, null, 2) + "\n");
  return rel;
}

/** Every member the repository names now. Whose key counts is `trust.ts`'s to say. */
export function listMembers(repoPath: string): Map<string, Member> {
  return new Map(namesIn(repoPath, "members", ".json").flatMap((id) => { const m = readMember(repoPath, id); return m ? [[id, m] as const] : []; }));
}

/** Renders `head`'s own fenced JSON plus a human-readable markdown projection below it — the SAME shape
 * `specs/ROADMAP.md` already uses (research.md R4), extracted the SAME way (`record/src/roadmap.ts`'s own
 * `extractHead`: the first ```json block). The markdown table is a non-authoritative projection only; nothing
 * ever parses it back. */
function renderHead(title: string, head: RoadmapHead | RulesHead, rows: { cols: string[]; lines: string[][] }): string {
  const table = [`| ${rows.cols.join(" | ")} |`, `|${rows.cols.map(() => "---").join("|")}|`, ...rows.lines.map((l) => `| ${l.join(" | ")} |`)].join("\n");
  return `# ${title}\n\n\`\`\`json\n${JSON.stringify(head, null, 2).replace(/`/g, "\\u0060")}\n\`\`\`\n\n${rows.lines.length ? table : "_(none yet)_"}\n`;
}

function extractHead(md: string): unknown {
  const m = md.match(/```json\s*\n?([\s\S]*?)```/);
  if (!m) throw new Error("expected a ```json head block");
  return JSON.parse(m[1]);
}

const isRule = (r: unknown): boolean => isObject(r) && (r.kind === "protected-path" ? isText(r.path) && isText(r.owner) : r.kind === "required-review" && isTexts(r.paths) && (r.reviewer === undefined || isText(r.reviewer)) || r.kind === "concept-review" && isTexts(r.concepts) && (r.reviewer === undefined || isText(r.reviewer)));
const isTold = (c: unknown): boolean => isObject(c) && isText(c.sentence) && isText(c.by) && isText(c.readiness) && Array.isArray(c.assumptions) && c.assumptions.every((a) => isObject(a) && isText(a.text) && typeof a.proven === "boolean")
  && Array.isArray(c.evidence) && c.evidence.every((e) => isObject(e) && isText(e.ref) && isText(e.title) && isText(e.labels) && isText(e.says) && (e.answer === undefined || isText(e.answer)) && (e.why === undefined || isText(e.why)));
const isItem = (i: unknown): boolean => isObject(i) && isText(i.id) && isText(i.short) && isTexts(i.deps) && (i.owner === undefined || isText(i.owner)) && (i.candidate === undefined || isTold(i.candidate));
/** Why `head` is no usable head, or `undefined` when it is one. */
export function headProblem(target: "roadmap" | "rules", head: unknown): string | undefined {
  if (!isObject(head)) return "it is no object";
  if (head.from !== undefined && !isName(head.from)) return `"from" names no proposal`;
  if (target === "rules") return Array.isArray(head.rules) && head.rules.every(isRule) ? undefined : "its rules are not all of a known kind";
  if (!isTexts(head.deciders) || !head.deciders.every(isName) || new Set(head.deciders).size !== head.deciders.length) return "its deciders are not a list of members";
  if (!isTexts(head.revoked)) return "its revoked members are not a list";
  if (!Array.isArray(head.items) || !head.items.every(isItem)) return "its items are not all roadmap items";
  if (head.keys !== undefined && !(isObject(head.keys) && Object.values(head.keys).every(isText))) return "its keys are not fingerprints";
  if (head.concepts !== undefined && !(isObject(head.concepts) && Object.values(head.concepts).every(isText))) return "its concepts are not digests";
  const { revoked, quorum } = head;
  const counted = head.deciders.filter((d) => !revoked.includes(d)).length;
  // FR-032: a majority is the least; more than there are deciders could never be met again
  if (!Number.isInteger(quorum) || (quorum as number) < Math.ceil((counted + 1) / 2) || (quorum as number) > counted) return `a quorum of ${JSON.stringify(quorum)} does not fit ${counted} decider(s): it is at least a majority, and at most all`;
  return undefined;
}

/** The longest page that is shared: what a proposal holds, every member keeps. */
export const MOST_PAGE = 500_000;
export function conceptProblem(target: "concept" | "concept-owner", c: unknown): string | undefined {
  if (!isObject(c) || !isText(c.concept) || !/^[a-z0-9][a-z0-9-]{0,60}$/.test(c.concept)) return "it names no concept";
  if (target === "concept-owner") return isName(c.to) ? undefined : "it names no new owner";
  if (!Number.isInteger(c.version) || (c.version as number) < 1 || !isText(c.digest) || !isText(c.text)) return "it holds no version of a page";
  return c.text.length > MOST_PAGE ? "its page is longer than a page may be" : undefined;
}

function readHead(repoPath: string, rel: string): unknown {
  const text = readPlainFile(repoPath, rel);
  if (text === undefined) throw new Error(`${rel} is missing in the team space, or is no ordinary file`);
  return extractHead(text);
}
/** `roadmap.md` as the team space has it now, which is not yet what was agreed. */
export function readRoadmapHead(repoPath: string): RoadmapHead {
  return readHead(repoPath, "roadmap.md") as RoadmapHead;
}
export function writeRoadmapHead(repoPath: string, head: RoadmapHead): string {
  const rel = "roadmap.md";
  writePlainFile(repoPath, rel, renderHead("The team roadmap", head, { cols: ["id", "short", "deps", "owner"], lines: head.items.map((i) => [i.id, i.short, i.deps.join(", "), i.owner ?? ""]) }));
  return rel;
}

export function readRulesHead(repoPath: string): RulesHead {
  return readHead(repoPath, "rules.md") as RulesHead;
}
export function writeRulesHead(repoPath: string, head: RulesHead): string {
  const rel = "rules.md";
  writePlainFile(repoPath, rel, renderHead("The team rules", head, { cols: ["kind", "path", "who"], lines: head.rules.map((r) => (r.kind === "protected-path" ? [r.kind, r.path, r.owner] : r.kind === "concept-review" ? [r.kind, r.concepts.join(", ") || "every concept", r.reviewer ?? "any other member"] : [r.kind, r.paths.join(", ") || "every feature", r.reviewer ?? ""])) }));
  return rel;
}

/** The proposal as written; one of the first form comes back too, so that it can be named. */
export function readProposal(repoPath: string, proposalId: string): Proposal | undefined {
  const p = isName(proposalId) ? readJson(repoPath, `proposals/${proposalId}/proposal.json`) : undefined;
  return p && (["roadmap", "rules"].includes(p.target as string) || (["concept", "concept-owner"].includes(p.target as string) && conceptProblem(p.target as "concept", p.content) === undefined)) && isObject(p.content) && isText(p.proposedBy) && isText(p.proposedAt) ? (p as unknown as Proposal) : undefined;
}

export function writeProposal(repoPath: string, proposal: Proposal): string {
  if (!isName(proposal.id)) throw new Error(`"${proposal.id}" cannot be a proposal's id`);
  const rel = `proposals/${proposal.id}/proposal.json`;
  writePlainFile(repoPath, rel, JSON.stringify(proposal, null, 2) + "\n");
  return rel;
}

/** Every proposal that can be read, the ones already in force among them: `quorum.ts` says how each one stands. */
export function listProposals(repoPath: string): string[] {
  if (plainKind(repoPath, "proposals") !== "folder") return [];
  return readdirSync(join(repoPath, "proposals")).filter((id) => readProposal(repoPath, id)).sort();
}

export interface Vote {
  signature: string;
  /** When it was cast (ISO 8601), and signed with it: `quorum.ts` tells by this whether the quorum was reached within fourteen days (FR-033). */
  votedAt: string;
}

export function writeVote(repoPath: string, proposalId: string, memberId: string, vote: Vote): string {
  const rel = `proposals/${proposalId}/votes/${memberId}.sig`;
  writePlainFile(repoPath, rel, JSON.stringify(vote));
  return rel;
}

/** Every vote on `proposalId` by the name it was filed under. Which ones count is `quorum.ts`'s job. */
export function listVotes(repoPath: string, proposalId: string): Map<string, Vote> {
  const dir = `proposals/${proposalId}/votes`;
  return new Map(namesIn(repoPath, dir, ".sig").flatMap((id) => { const v = readJson(repoPath, `${dir}/${id}.sig`); return v && isText(v.signature) && isText(v.votedAt) ? [[id, v as unknown as Vote] as const] : []; }));
}
