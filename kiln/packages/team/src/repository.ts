// `packages/team/src/repository.ts` (r38, data-model.md §2-§5): reads and writes the team-space repository's
// own files — `roadmap.md`/`rules.md` (a fenced ```json head, the SAME convention `specs/ROADMAP.md` and
// `record/src/roadmap.ts` already use, plus a markdown projection below it), `members/<id>.json`, and
// `proposals/<id>/proposal.json`+`votes/<id>.sig`. Plain file I/O only — no git, no signing; `git.ts`/`keys.ts`
// are the caller's own job to combine with this module, never this module's. JSON only, never YAML
// (`checks/boundaries.json`'s own `yaml-config` external seam restricts the `yaml` package to `record` alone).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";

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
}

/** A team rule (data-model.md §2, FR-037) — r38's own scope was limited to a protected-path declaration with
 * a named owner; r39 (TEAM-6, research.md R6) adds the second kind this file's own comment already
 * anticipated: a required review, scoped to the paths it names (empty means every feature, the 2026-12-22
 * clarification). Both kinds are quorum-gated exactly alike — `rules.md`'s own read/write functions below
 * handle `TeamRule` as an opaque array element either way. */
export type TeamRule = { kind: "protected-path"; path: string; owner: string } | { kind: "required-review"; paths: string[]; reviewer?: string };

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
}
/** `rules.md`'s own fenced JSON head — `deciders`/`quorum` are read from `roadmap.md` alone (above). */
export interface RulesHead {
  rules: TeamRule[];
}

export interface Proposal {
  /** `"roadmap"` content replaces `roadmap.md`'s own head in full — including, when it is itself the change,
   * `deciders`/`quorum`; `"rules"` content replaces only `rules.md`'s own `rules` list. */
  target: "roadmap" | "rules";
  content: RoadmapHead | RulesHead;
  contentDigest: string;
  proposedBy: string;
  proposedAt: string;
  /** A snapshot of `roadmap.md`'s own `deciders`/`quorum` at THE MOMENT this proposal opened — "the quorum in
   * effect before the change" (FR-031) would otherwise be impossible to recover once the proposal's own
   * content is later applied and `roadmap.md`'s current state becomes the "after", not the "before": without
   * this snapshot, a workshop verifying the SAME proposal later (`subscribe.ts`'s own `backedByQuorum`, after
   * the content has already landed on disk) has no "before" left to check against at all. Revocation is the
   * one exception checked LIVE rather than from this snapshot (a vote already cast by a member later revoked
   * must still stop counting — see `checkQuorum`). */
  eligibleDeciders: string[];
  requiredQuorum: number;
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

/** The sha256 of `content`'s own canonical JSON — what every vote actually signs (data-model.md §5); a later
 * edit to `content` changes this digest, invalidating every signature already cast on the prior one. */
export function contentDigest(content: unknown): string {
  return sha256Hex(canonicalJson(content as import("#durable/types.ts").JSON));
}

function memberPath(repoPath: string, id: string): string {
  return join(repoPath, "members", `${id}.json`);
}

export function readMember(repoPath: string, id: string): Member | undefined {
  const p = memberPath(repoPath, id);
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, "utf8")) as Member;
}

export function writeMember(repoPath: string, id: string, member: Member): string {
  const rel = join("members", `${id}.json`);
  writeFileSync(join(repoPath, rel), JSON.stringify(member, null, 2) + "\n", "utf8");
  return rel;
}

/** Every member this repository currently knows of, keyed by id — the set a signature is checked against
 * (data-model.md §6). */
export function listMembers(repoPath: string): Map<string, Member> {
  const dir = join(repoPath, "members");
  const out = new Map<string, Member>();
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    out.set(name.slice(0, -".json".length), JSON.parse(readFileSync(join(dir, name), "utf8")) as Member);
  }
  return out;
}

/** Renders `head`'s own fenced JSON plus a human-readable markdown projection below it — the SAME shape
 * `specs/ROADMAP.md` already uses (research.md R4), extracted the SAME way (`record/src/roadmap.ts`'s own
 * `extractHead`: the first ```json block). The markdown table is a non-authoritative projection only; nothing
 * ever parses it back. */
function renderHead(title: string, head: RoadmapHead | RulesHead, rows: { cols: string[]; lines: string[][] }): string {
  const table = [`| ${rows.cols.join(" | ")} |`, `|${rows.cols.map(() => "---").join("|")}|`, ...rows.lines.map((l) => `| ${l.join(" | ")} |`)].join("\n");
  return `# ${title}\n\n\`\`\`json\n${JSON.stringify(head, null, 2)}\n\`\`\`\n\n${rows.lines.length ? table : "_(none yet)_"}\n`;
}

function extractHead(md: string): unknown {
  const m = md.match(/```json\s*\n?([\s\S]*?)```/);
  if (!m) throw new Error("expected a ```json head block");
  return JSON.parse(m[1]);
}

export function readRoadmapHead(repoPath: string): RoadmapHead {
  return extractHead(readFileSync(join(repoPath, "roadmap.md"), "utf8")) as RoadmapHead;
}
export function writeRoadmapHead(repoPath: string, head: RoadmapHead): string {
  const rel = "roadmap.md";
  writeFileSync(join(repoPath, rel), renderHead("The team roadmap", head, { cols: ["id", "short", "deps", "owner"], lines: head.items.map((i) => [i.id, i.short, i.deps.join(", "), i.owner ?? ""]) }), "utf8");
  return rel;
}

export function readRulesHead(repoPath: string): RulesHead {
  return extractHead(readFileSync(join(repoPath, "rules.md"), "utf8")) as RulesHead;
}
export function writeRulesHead(repoPath: string, head: RulesHead): string {
  const rel = "rules.md";
  writeFileSync(join(repoPath, rel), renderHead("The team rules", head, { cols: ["kind", "path", "owner"], lines: head.rules.map((r) => [r.kind, r.path, r.owner]) }), "utf8");
  return rel;
}

function proposalDir(repoPath: string, proposalId: string): string {
  return join(repoPath, "proposals", proposalId);
}

export function readProposal(repoPath: string, proposalId: string): Proposal | undefined {
  const p = join(proposalDir(repoPath, proposalId), "proposal.json");
  if (!existsSync(p)) return undefined;
  return JSON.parse(readFileSync(p, "utf8")) as Proposal;
}

export function writeProposal(repoPath: string, proposalId: string, proposal: Proposal): string {
  const dir = proposalDir(repoPath, proposalId);
  mkdirSync(join(dir, "votes"), { recursive: true });
  const rel = join("proposals", proposalId, "proposal.json");
  writeFileSync(join(repoPath, rel), JSON.stringify(proposal, null, 2) + "\n", "utf8");
  return rel;
}

/** Every proposal id currently open or expired — never closed-and-applied ones, which are folded into
 * `roadmap.md`/`rules.md` themselves and have no further reason to be enumerated as "a proposal" (data-model.md
 * §5). This row never deletes a proposal's own directory once applied — it is simply no longer open; callers
 * that need "is this one still open" ask `quorum.ts`, not this module. */
export function listProposals(repoPath: string): string[] {
  const dir = join(repoPath, "proposals");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => existsSync(join(dir, name, "proposal.json")));
}

export interface Vote {
  signature: string;
  /** When this signature was cast (ISO 8601) — `quorum.ts` needs this to tell "quorum reached before the
   * fourteen-day mark" from "only reached after" (FR-033): a one-shot count of CURRENT signatures alone
   * cannot distinguish the two without knowing when each one actually arrived. */
  votedAt: string;
}

export function writeVote(repoPath: string, proposalId: string, memberId: string, vote: Vote): string {
  const rel = join("proposals", proposalId, "votes", `${memberId}.sig`);
  mkdirSync(join(repoPath, "proposals", proposalId, "votes"), { recursive: true });
  writeFileSync(join(repoPath, rel), JSON.stringify(vote), "utf8");
  return rel;
}

/** Every signature cast on `proposalId`, keyed by the signing member's own id — `quorum.ts`'s own raw
 * material; counting which ones still apply (current, non-revoked decider) is that module's job, not this
 * one's (data-model.md §5). */
export function listVotes(repoPath: string, proposalId: string): Map<string, Vote> {
  const dir = join(proposalDir(repoPath, proposalId), "votes");
  const out = new Map<string, Vote>();
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".sig")) continue;
    out.set(name.slice(0, -".sig".length), JSON.parse(readFileSync(join(dir, name), "utf8")) as Vote);
  }
  return out;
}
