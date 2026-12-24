// `kiln team *` (r38, data-model.md §9, contracts/team-space-part-1.md): none of these touches a factory's
// own `--store` — a team space is a WORKSHOP-level fact, shared by every factory this workshop runs, so every
// committed `team.*` event lands in the SAME host-level `events.jsonl` `workshop.*`/`host.*` events already
// use (`durable/src/record/simple-log.ts`, `--host-dir`, same default as `kiln workshop`/`kiln health`) —
// never `durable/src/admin.ts`'s per-factory writer. Every act here is a person's own signed one; none of it
// needs a live `kiln owner` channel (only `kiln team adopt`, a later task, does — it edits ONE factory's own
// roadmap row).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { channelSocketPath } from "#durable/channel/path.ts";
import { connect } from "#durable/channel/client.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { plainKind, writePlainFile } from "#durable/plain-path.ts";
import { appendEvent } from "#durable/record/simple-log.ts";
import { DEFAULT_FACTORY_VAULT_PATH } from "#knowledge/paths.ts";
import { readTeamConfig, writeTeamConfig } from "#record/config/read.ts";
import { acceptedActs } from "#team/acts.ts";
import { isExpired as isClaimExpired, makeClaim, overlapsWith, patternsOverlap, refineClaim, releaseClaim } from "#team/claims.ts";
import { TeamGitError, clone, init, innerRepositories, linksIn, type Keep } from "#team/git.ts";
import { defaultPrivateKeyPath, fingerprint, generateKeyPair, readPrivateKey, writePrivateKey } from "#team/keys.ts";
import { publish, type PublishResult } from "#team/publish.ts";
import { apply, checkQuorum, defaultQuorum, propose, vote } from "#team/quorum.ts";
import { contentDigest, ensureSkeleton, isName, readProposal, writeMember, writeRoadmapHead, writeRulesHead, type Proposal, type RoadmapHead, type RulesHead, type TeamRule } from "#team/repository.ts";
import { isExpired as isRequestExpired, respond as respondToRequest, revoke as revokeRequest, sendRequest, type RequestKind } from "#team/requests.ts";
import { accept, confirm, mayStillPublish, subscribe, type Found } from "#team/subscribe.ts";
import { decidersOf, isRevoked, needTrust, own, publishedState, putBack, readTrust, shortKey, stateCode, type TeamState } from "#team/trust.ts";
import { flags, need } from "./cli-flags.ts";

// Same literal name `workshop/src/registry.ts`'s own `EVENTS_LOG_NAME` uses — `cli` may import `durable` but
// not `workshop` (`checks/boundaries.json`), so this is the one host-level events file named twice, not two
// different files.
const EVENTS_LOG_NAME = "events.jsonl";
/** The repository's own `kiln.config/` — identical resolution to every other CLI command's own `DEFAULT_CONFIG_DIR`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

const USAGE = `usage: kiln team init --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team join <remote> --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust confirm <code> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust restore --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team subscribe --by <actor> [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team publish --by <actor> [--message <msg>] [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members admit <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members revoke <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team roadmap propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team roadmap vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team rules propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team rules vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team hand-over <gateId> --to <person> --by <actor> --store <factory-store> [--key <key>]
       kiln team claim make <team-roadmap-item-id> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor> [--path <dir>] [--host-dir <dir>]
       kiln team claim release <claimId> --by <actor> [--path <dir>] [--host-dir <dir>]
       kiln team claim list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team request send --kind <opinion|required-review|delegated-decider|hand-over> --to <memberId> --feature <id> [--gate <gateId>] [--scope gate|feature] [--expires <ISO>] --by <actor> [--path <dir>] [--host-dir <dir>]
       kiln team request respond <requestId> --decision <text> --by <actor> [--path <dir>] [--host-dir <dir>]
       kiln team request revoke <requestId> --by <actor> [--path <dir>] [--host-dir <dir>]
       kiln team request list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team knowledge publish --feature <id> --page <pageName> --by <actor> [--vault-path <dir>] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team knowledge check [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

function teamSpacePath(f: Record<string, string>, hostDir: string): string {
  return f.path ?? join(hostDir, "team-space");
}

// This row's own seven real `team.*` events (data-model.md §8) — named here, not just at each call site, so
// `checks/record.ts`'s own static "is every emitted catalog type actually committed somewhere" scan can see
// them through `record`'s own indirection (its own comment: "a helper that takes the type as a parameter
// declares what it may be given").
type TeamEventType =
  | "team.trust-confirmed"
  | "team.subscribed"
  | "team.published"
  | "team.roadmap-vote"
  | "team.roadmap-changed"
  | "team.rules-changed"
  | "team.member-joined"
  | "team.key-revoked"
  | "team.claim-made"
  | "team.claim-refined"
  | "team.claim-released"
  | "team.claim-expired"
  | "team.overlap-detected"
  | "team.request-sent"
  | "team.request-received"
  | "team.response-signed"
  | "team.request-expired"
  | "team.request-revoked"
  | "team.knowledge-published";

async function record(hostDir: string, type: TeamEventType, subject: string, actor: string, data: unknown): Promise<void> {
  await appendEvent(join(hostDir, EVENTS_LOG_NAME), { type, subject, actor, data });
}

/** `propose`+ the proposer's own immediate vote — proposing a change already means supporting it; every
 * CLI entry point below that opens a proposal casts this same first vote so a solo decider's own proposal
 * can take effect without a separate, redundant `vote` call. */
function proposeAndSelfVote(repoPath: string, target: "roadmap" | "rules", content: RoadmapHead | RulesHead, memberId: string): { proposalId: string } | { refused: string } {
  const result = propose(repoPath, target, content, memberId);
  if ("refused" in result) return result;
  const privateKeyPem = readPrivateKey(defaultPrivateKeyPath(memberId));
  vote(repoPath, result.proposalId, memberId, privateKeyPem);
  return result;
}

/** The lines a person compares with their teammates before they confirm. */
function stateLines(s: TeamState): string[] {
  const counted = decidersOf(s);
  const others = Object.keys(s.members).filter((id) => !counted.includes(id)).sort();
  return [
    `deciders (${s.roadmap.quorum} of ${counted.length} must agree to a change):`,
    ...counted.map((id) => `  ${id}  key ${shortKey(s, id)}`),
    ...(others.length > 0 ? ["other members:", ...others.map((id) => `  ${id}  key ${shortKey(s, id)}${isRevoked(s, id) ? "  (revoked)" : ""}`)] : []),
    `roadmap items: ${s.roadmap.items.length}, rules: ${s.rules.rules.length}`,
  ];
}
/** What a proposal changes, so that nobody signs what they have not seen. JSON, because the text is somebody else's. */
function proposalLines(s: TeamState, p: Proposal): string[] {
  const [now, next] = [(p.target === "roadmap" ? s.roadmap : s.rules) as unknown as Record<string, unknown>, p.content as unknown as Record<string, unknown>];
  const changed = [...new Set([...Object.keys(now), ...Object.keys(next)])].filter((k) => k !== "from" && JSON.stringify(now[k]) !== JSON.stringify(next[k]));
  return [`proposed by ${JSON.stringify(p.proposedBy)}, a change of the team ${p.target}:`, ...changed.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(now[k]) ?? "nothing"} → ${JSON.stringify(next[k]) ?? "nothing"}`)];
}
function askToConfirm(repoPath: string): string {
  const p = publishedState(repoPath);
  if ("problem" in p) return p.problem;
  return ["This is what the team space says. It cannot vouch for itself: compare the keys with a teammate, by phone or in person.", ...stateLines(p.state), `If it is right: kiln team trust confirm ${stateCode(p.state)} --by <actor>`].join("\n");
}
// a file name comes from whoever published it: it must not steer the terminal
const conflictText = (files: string[]): string => `changed here and by the team: ${files.map((n) => n.replace(/[\x00-\x1f\x7f]/g, "?")).join(", ")}\nnothing was touched. Say which version goes on: --keep mine or --keep theirs. Yours is saved beside the team space either way.`;
const innerText = (repoPath: string, folders: string[]): string => folders.map((d) => `${d}/ is a git repository of its own (an earlier KILN made one there), so its pages cannot reach the team. Move ${join(repoPath, d, ".git")} to a place outside the team space, then publish again.`).join("\n");

/** Says why a publication did not arrive; `null` when it did. */
function notPublished(repoPath: string, result: PublishResult): string | null {
  if (result.status === "refused") return `publish refused by policy: ${result.disallowed.join(", ")}`;
  if (result.status === "inner-repository") return innerText(repoPath, result.folders);
  if (result.status === "conflict") return `publish conflict: ${result.files.length > 0 ? conflictText(result.files) : result.detail}`;
  if (result.status === "stopped") return result.detail;
  return null;
}

/** Records what a fetch brought, as this workshop accepted it. */
async function recordFound(hostDir: string, repoPath: string, by: string, found: Found): Promise<void> {
  const trust = needTrust(repoPath);
  for (const mismatch of found.mismatches) await record(hostDir, "team.subscribed", "team", by, { mismatch });
  for (const c of found.followed) await record(hostDir, c.target === "roadmap" ? "team.roadmap-changed" : "team.rules-changed", "team", by, { proposalId: c.proposalId, contentDigest: c.contentDigest, signedBy: c.signedBy });
  for (const id of found.newlyRevoked) await record(hostDir, "team.key-revoked", `member:${id}`, by, { memberId: id });
  for (const id of found.newMembers) await record(hostDir, "team.member-joined", `member:${id}`, by, { memberId: id, decider: decidersOf(trust).includes(id) });
  // r39 (TEAM-4/TEAM-5): each workshop's log is its own, so this is the one place a workshop records having seen another's claim or request
  for (const claim of found.claimsChanged.added) await record(hostDir, "team.claim-made", `claim:${claim.claimId}`, by, { claimId: claim.claimId, itemId: claim.itemId, by: claim.workshop });
  for (const claim of found.claimsChanged.updated) await record(hostDir, claim.releasedAt ? "team.claim-released" : "team.claim-refined", `claim:${claim.claimId}`, by, { claimId: claim.claimId, by: claim.workshop, kind: claim.kind, paths: claim.paths });
  for (const req of found.requestsAdded) await record(hostDir, "team.request-received", `request:${req.requestId}`, by, { requestId: req.requestId, kind: req.kind, from: req.from, to: req.to });
}
const mismatchText = (found: Found): string => [...found.mismatches.map((m) => `mismatch: ${m}`), ...(found.mismatches.some((m) => /stays in use$/.test(m)) ? [`a decider can put the agreed version back with "kiln team trust restore" and "kiln team publish"; "kiln team trust" shows both`] : [])].join("\n");

export async function teamCommand(sub: string | undefined, args: string[]): Promise<number> {
  // Positionals come before `--flags` (the SAME convention `roadmap-commands.ts`'s own `row`/`version`
  // dispatch already follows) — peeled off per-subcommand BEFORE `flags()` ever sees the rest, since `flags()`
  // itself only understands `--name value` pairs and would misparse a leading bare token.
  let positional1: string | undefined;
  let positional2: string | undefined;
  let flagArgs = args;
  if (sub === "join" || sub === "roadmap" || sub === "rules" || sub === "adopt" || sub === "hand-over" || (sub === "trust" && args[0] !== undefined && !args[0].startsWith("--"))) [positional1, ...flagArgs] = args;
  if ((sub === "roadmap" || sub === "rules") && positional1 === "vote") [positional2, ...flagArgs] = flagArgs;
  if (sub === "trust" && positional1 === "confirm") [positional2, ...flagArgs] = flagArgs;
  if (sub === "members") [positional1, positional2, ...flagArgs] = args;
  if (sub === "claim" || sub === "request" || sub === "knowledge") [positional1, ...flagArgs] = args;
  if (sub === "claim" && (positional1 === "make" || positional1 === "refine" || positional1 === "release")) [positional2, ...flagArgs] = flagArgs;
  if (sub === "request" && (positional1 === "respond" || positional1 === "revoke")) [positional2, ...flagArgs] = flagArgs;

  const f = flags(flagArgs);
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const repoPath = teamSpacePath(f, hostDir);
  if (f.keep !== undefined && f.keep !== "mine" && f.keep !== "theirs") return usage("--keep is mine or theirs");
  const keep = f.keep as Keep | undefined;

  try {
    if (sub === "init") {
      const bad = need(f, ["member", "by"]);
      if (bad) return usage(bad);
      const memberId = f.member;
      if (!isName(memberId)) return usage(`"${memberId}" cannot be a member's name: use letters, digits and . _ @ + -`);
      // The shared remote is a BARE repo — the founder reaches it the exact same way any later joiner does
      // (team-space.md §3 C6), by cloning a real working copy from it, never by writing straight into a bare
      // repo's own non-existent working tree.
      const remotePath = f["remote-path"] ?? join(hostDir, "team-space.git");
      await init(remotePath);
      await clone(remotePath, repoPath);
      ensureSkeleton(repoPath);
      const { publicKeyPem, privateKeyPem } = generateKeyPair();
      writePrivateKey(defaultPrivateKeyPath(memberId), privateKeyPem);
      writeMember(repoPath, memberId, { publicKeyPem, joinedAt: new Date().toISOString() });
      // FR-030's own genesis exception: the FOUNDER's first decider list needs no quorum — there is none yet.
      writeRoadmapHead(repoPath, { deciders: [memberId], revoked: [], quorum: defaultQuorum(1), items: [], keys: { [memberId]: fingerprint(publicKeyPem)! } });
      writeRulesHead(repoPath, { rules: [] });
      const failed = notPublished(repoPath, await publish(repoPath, `genesis: ${memberId} founds the team space`));
      if (failed) {
        console.error(`team init: ${failed}`);
        return 1;
      }
      // the founder made this state a moment ago on this machine: there is nothing to compare it with
      const p = publishedState(repoPath);
      const trust = "problem" in p ? { refused: p.problem } : confirm(repoPath, stateCode(p.state), f.by);
      if ("refused" in trust) throw new Error(trust.refused);
      writeTeamConfig(configDir, remotePath, memberId);
      await record(hostDir, "team.member-joined", `member:${memberId}`, f.by, { memberId, decider: true });
      await record(hostDir, "team.trust-confirmed", "team", f.by, { deciders: [memberId], quorum: 1, keys: [shortKey(trust, memberId)] });
      console.log(`founded team space "${remotePath}" (working copy at ${repoPath}) as decider "${memberId}"`);
      return 0;
    }

    if (sub === "join") {
      const remote = positional1;
      const bad = need(f, ["member", "by"]);
      if (!remote) return usage(`kiln team join <remote> --member <id> --by <actor>\n${USAGE}`);
      if (bad) return usage(bad);
      const memberId = f.member;
      if (!isName(memberId)) return usage(`"${memberId}" cannot be a member's name: use letters, digits and . _ @ + -`);
      await clone(remote, repoPath);
      if (plainKind(repoPath, `members/${memberId}.json`) !== "nothing") {
        console.error(`team join: the team space already has a member "${memberId}": join under another name (the copy at ${repoPath} can be deleted)`);
        return 1;
      }
      const { publicKeyPem, privateKeyPem } = generateKeyPair();
      writePrivateKey(defaultPrivateKeyPath(memberId), privateKeyPem);
      writeMember(repoPath, memberId, { publicKeyPem, joinedAt: new Date().toISOString() });
      // FR-012: a join request is recorded even though it grants nothing on its own — this pushes the
      // member file immediately rather than waiting on a separate `kiln team publish`, since a join with
      // nobody ever seeing it would never be admittable.
      const failed = notPublished(repoPath, await publish(repoPath, `${memberId} requests to join the team space`, { only: [`members/${memberId}.json`] }));
      if (failed) {
        console.error(`team join: ${failed}`);
        return 1;
      }
      writeTeamConfig(configDir, remote, memberId);
      await record(hostDir, "team.member-joined", `member:${memberId}`, f.by, { memberId, decider: false });
      console.log(`joined team space "${remote}" as "${memberId}" (not yet a decider — awaiting admission); your key is ${shortKey({ members: { [memberId]: publicKeyPem } } as unknown as TeamState, memberId)}\n${askToConfirm(repoPath)}`);
      return 0;
    }

    // every remaining subcommand needs this workshop's own already-established team identity.
    const looksOnly = (sub === "trust" && positional1 === undefined) || (sub === "knowledge" && positional1 === "check");
    const bad = looksOnly ? undefined : need(f, ["by"]);
    if (bad) return usage(bad);
    const team = readTeamConfig(configDir);
    if (!team) {
      console.error(`no team space configured in ${configDir} — run "kiln team init" or "kiln team join" first`);
      return 1;
    }
    const memberId = String(team.memberId);
    const remoteConfigured = String(team.remote);

    if (sub === "subscribe") {
      const result = await subscribe(remoteConfigured, repoPath, memberId, keep);
      if (result.status === "conflict") {
        console.error(conflictText(result.files));
        return 1;
      }
      if (result.saved) console.log(`your version is kept in ${result.saved}`);
      if (result.status === "unconfirmed") {
        console.error(`fetched, but nothing of it is used yet: nobody here has confirmed who decides in this team\n${askToConfirm(repoPath)}`);
        return 1;
      }
      await recordFound(hostDir, repoPath, f.by, result);
      const changed = (target: string): boolean => result.followed.some((c) => c.target === target);
      await record(hostDir, "team.subscribed", "team", f.by, { changed: { roadmap: changed("roadmap"), rules: changed("rules"), members: result.newMembers, claims: result.claimsChanged.added.length + result.claimsChanged.updated.length, requests: result.requestsAdded.length } });
      console.log(`subscribed to ${remoteConfigured}: roadmap ${changed("roadmap") ? "changed" : "unchanged"}, rules ${changed("rules") ? "changed" : "unchanged"}, ${result.newMembers.length} new member(s)`);
      if (result.mismatches.length > 0) console.error(mismatchText(result));
      return 0;
    }

    if (sub === "trust") {
      if (plainKind(hostDir, "team-space") === "nothing" && !existsSync(repoPath)) {
        console.error(`there is no copy of the team space at ${repoPath}: run "kiln team subscribe"`);
        return 1;
      }
      if (positional1 === undefined) {
        const trust = readTrust(repoPath);
        if (!trust) {
          console.log(askToConfirm(repoPath));
          return 0;
        }
        console.log([`in use here, confirmed by ${trust.confirmedBy} on ${trust.confirmedAt.slice(0, 10)} and followed since:`, ...stateLines(trust)].join("\n"));
        const p = publishedState(repoPath);
        if ("problem" in p) console.log(`\n${p.problem}`);
        else if (stateCode(p.state) !== stateCode(trust)) console.log(`\nThe team space says something else, which is not used:\n${stateLines(p.state).join("\n")}\nTo put back what was agreed: kiln team trust restore --by <actor>\nTo go by the team space instead, after asking your teammates: kiln team trust confirm ${stateCode(p.state)} --by <actor>`);
        return 0;
      }
      if (positional1 === "confirm") {
        if (!positional2) return usage("kiln team trust confirm <code>: the code stands at the end of \"kiln team trust\"");
        const trust = confirm(repoPath, positional2, f.by);
        if ("refused" in trust) {
          console.error(`not confirmed: ${trust.refused}`);
          return 1;
        }
        const deciders = decidersOf(trust);
        await record(hostDir, "team.trust-confirmed", "team", f.by, { deciders, quorum: trust.roadmap.quorum, keys: deciders.map((id) => shortKey(trust, id)) });
        console.log(`confirmed. From here on a change counts only when these deciders agree to it: ${deciders.join(", ")}`);
        if (trust.notUsed.length > 0) console.error(trust.notUsed.map((m) => `mismatch: ${m}`).join("\n"));
        return 0;
      }
      if (positional1 === "restore") {
        const files = putBack(repoPath);
        console.log(files.length > 0 ? `put back as agreed: ${files.join(", ")}\nit reaches the team with "kiln team publish"` : "the team space already says what was agreed");
        return 0;
      }
      return usage(`kiln team trust [confirm <code> | restore]\n${USAGE}`);
    }

    /** Fetching for a publication is a fetch like any other: what it brings is checked and recorded, and somebody revoked meanwhile publishes nothing. */
    const check = async (): Promise<string | undefined> => {
      const found = await accept(repoPath, memberId);
      await recordFound(hostDir, repoPath, f.by, found);
      if (found.mismatches.length > 0) console.error(mismatchText(found));
      return mayStillPublish(repoPath, memberId);
    };

    if (sub === "publish") {
      needTrust(repoPath);
      const result = await publish(repoPath, f.message ?? `${memberId} publishes`, { keep, check });
      const failed = notPublished(repoPath, result);
      if (failed) {
        console.error(failed);
        return 1;
      }
      if (result.status !== "pushed") {
        console.log("nothing pending to publish");
        return 0;
      }
      await record(hostDir, "team.published", "team", f.by, { published: result.files });
      console.log(`published: ${result.files.join(", ")}${result.saved ? `\nyour version is kept in ${result.saved}` : ""}`);
      return 0;
    }

    if (sub === "knowledge") {
      const action = positional1;
      if (action === "check") {
        const inner = innerRepositories(repoPath);
        const links = await linksIn(repoPath);
        if (inner.length + links.length === 0) {
          console.log("the team space holds ordinary files only");
          return 0;
        }
        console.error([...(inner.length > 0 ? [innerText(repoPath, inner)] : []), ...links.map((l) => `${JSON.stringify(l)} is a link: KILN never follows it; ask who put it there`)].join("\n"));
        return 1;
      }
      if (action === "publish") {
        needTrust(repoPath);
        // r39 (TEAM-7, FR-040/FR-042, research.md R9): "editable by any member" (FR-040) — this is a person's
        // own explicit choice (never automatic), the SAME `publish()` push `kiln team publish` already uses,
        // called here directly so one command both writes and pushes the page in one atomic act. `page` names
        // a file already in the factory wiki's own vault (`knowledge/factory/`) — `storyPage`/`pages` in a
        // Merge-gate brief's own `addsToKnowledge` evidence name exactly what may be offered here.
        const bad = need(f, ["feature", "page"]);
        if (bad) return usage(bad);
        // `--vault-path` overrides the real `DEFAULT_FACTORY_VAULT_PATH` default — the SAME "testable,
        // defaults to the real conventional path" shape `--host-dir`/`--config-dir` already follow here.
        const sourcePath = join(f["vault-path"] ?? DEFAULT_FACTORY_VAULT_PATH, f.page);
        if (!existsSync(sourcePath)) {
          console.error(`knowledge publish: no such page "${f.page}" in the factory wiki`);
          return 1;
        }
        const file = join("knowledge", f.page);
        // looked at before the page is written: a page inside an inner repository would only look published (R21)
        const inner = innerRepositories(repoPath).filter((d) => file.startsWith(`${d}/`));
        if (inner.length > 0) {
          console.error(innerText(repoPath, inner));
          return 1;
        }
        writePlainFile(repoPath, file, readFileSync(sourcePath, "utf8"));
        const result = await publish(repoPath, `${memberId} publishes "${f.page}" (feature "${f.feature}") to team knowledge`, { only: [file], keep, check });
        const failed = notPublished(repoPath, result);
        if (failed) {
          console.error(`knowledge ${failed}`);
          return 1;
        }
        if (result.status === "nothing-pending") {
          console.log(`"${f.page}" is in team knowledge already, word for word`);
          return 0;
        }
        await record(hostDir, "team.knowledge-published", "team", f.by, { feature: f.feature, page: f.page });
        console.log(`published "${f.page}" to team knowledge`);
        return 0;
      }
      return usage(`kiln team knowledge publish …\n${USAGE}`);
    }

    if (sub === "members") {
      const subAction = positional1;
      const targetId = positional2;
      if ((subAction !== "admit" && subAction !== "revoke") || !targetId) return usage(`kiln team members admit|revoke <memberId> --by <actor>\n${USAGE}`);
      const trust = needTrust(repoPath);
      if (!own(trust.members, targetId)) {
        console.error(`"${targetId}" is not known here: they "kiln team join" first, and you "kiln team subscribe"`);
        return 1;
      }
      const head = trust.roadmap;
      if (subAction === "admit") console.log(`the key of "${targetId}" is ${shortKey(trust, targetId)}: ask them whether it is theirs`);
      // `revoked` alone excludes a signer (`quorum.ts`'s own checks) — `deciders` stays the full ever-admitted
      // list, never pruned, so a later un-revoke needs no separate re-admission to `deciders`.
      const nextDeciders = subAction === "admit" ? [...new Set([...head.deciders, targetId])] : head.deciders;
      const nextRevoked = subAction === "revoke" ? [...new Set([...head.revoked, targetId])] : head.revoked;
      // FR-032's own default — a team wanting a non-default threshold uses `roadmap propose --file` with its
      // own explicit content instead of this convenience command, which always recomputes the plain majority
      // against the CURRENTLY-counted (non-revoked) decider count.
      const currentlyCounted = nextDeciders.filter((id) => !nextRevoked.includes(id)).length;
      const content: RoadmapHead = { ...head, deciders: nextDeciders, revoked: nextRevoked, quorum: defaultQuorum(currentlyCounted) };
      const result = proposeAndSelfVote(repoPath, "roadmap", content, memberId);
      if ("refused" in result) {
        console.error(`members ${subAction} refused: ${result.refused}`);
        return 1;
      }
      const outcome = checkQuorum(repoPath, result.proposalId);
      if (outcome.status === "effective") {
        apply(repoPath, outcome);
        await record(hostDir, "team.roadmap-changed", "team", f.by, { proposalId: result.proposalId, contentDigest: contentDigest(outcome.proposal.content), signedBy: outcome.signedBy });
        if (subAction === "revoke") await record(hostDir, "team.key-revoked", `member:${targetId}`, f.by, { memberId: targetId });
        console.log(`${subAction} of "${targetId}" took effect immediately (quorum already met by this vote alone)`);
      } else {
        console.log(`proposal ${result.proposalId} recorded — ${outcome.status === "void" ? outcome.why : outcome.status === "pending" ? `${outcome.signedBy.length} of ${outcome.needed} signatures so far` : outcome.status}`);
      }
      return 0;
    }

    if (sub === "roadmap" || sub === "rules") {
      const action = positional1;
      const target = sub;
      if (action === "propose") {
        const bad2 = need(f, ["file"]);
        if (bad2) return usage(bad2);
        const content = JSON.parse(readFileSync(f.file, "utf8")) as RoadmapHead | RulesHead;
        const result = proposeAndSelfVote(repoPath, target, content, memberId);
        if ("refused" in result) {
          console.error(`propose refused: ${result.refused}`);
          return 1;
        }
        console.log(`proposal ${result.proposalId} recorded`);
        return 0;
      }
      if (action === "vote") {
        const proposalId = positional2;
        if (!proposalId) return usage(`kiln team ${target} vote <proposalId> --by <actor>\n${USAGE}`);
        const proposal = readProposal(repoPath, proposalId);
        if (!proposal || proposal.target !== target) {
          console.error(`no open ${target} proposal "${proposalId}" in ${repoPath}`);
          return 1;
        }
        console.log(proposalLines(needTrust(repoPath), proposal).join("\n"));
        const privateKeyPem = readPrivateKey(defaultPrivateKeyPath(memberId));
        const voted = vote(repoPath, proposalId, memberId, privateKeyPem);
        if ("refused" in voted) {
          console.error(`vote refused: ${voted.refused}`);
          return 1;
        }
        const revokedBefore = needTrust(repoPath).roadmap.revoked;
        const outcome = checkQuorum(repoPath, proposalId);
        if (outcome.status === "effective") {
          apply(repoPath, outcome);
          const eventType = target === "roadmap" ? "team.roadmap-changed" : "team.rules-changed";
          await record(hostDir, eventType, "team", f.by, { proposalId, contentDigest: contentDigest(outcome.proposal.content), signedBy: outcome.signedBy });
          if (target === "roadmap") {
            const newlyRevoked = needTrust(repoPath).roadmap.revoked.filter((id) => !revokedBefore.includes(id));
            for (const id of newlyRevoked) await record(hostDir, "team.key-revoked", `member:${id}`, f.by, { memberId: id });
          }
          console.log(`vote recorded — proposal ${proposalId} took effect`);
        } else {
          await record(hostDir, "team.roadmap-vote", `proposal:${proposalId}`, f.by, { proposalId, by: memberId });
          console.log(`vote recorded — proposal ${proposalId} is ${outcome.status === "void" ? `void: ${outcome.why}` : outcome.status}${outcome.status === "pending" ? ` (${outcome.signedBy.length} of ${outcome.needed})` : ""}`);
        }
        return 0;
      }
      return usage(`kiln team ${target} propose|vote …\n${USAGE}`);
    }

    if (sub === "adopt") {
      const itemId = positional1;
      const badAdopt = need(f, ["store"]);
      if (!itemId) return usage(`kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor>\n${USAGE}`);
      if (badAdopt) return usage(badAdopt);
      const item = needTrust(repoPath).roadmap.items.find((i) => i.id === itemId);
      if (!item) {
        console.error(`no team-roadmap item "${itemId}" in ${repoPath}`);
        return 1;
      }
      // FR-036: the EXISTING `editRoadmapRow` command, unmodified, over the live owner channel — an ordinary
      // person-authored roadmap-row edit that happens to also name its team-roadmap source; never a second,
      // parallel adoption mechanism.
      let client;
      try {
        client = await connect(channelSocketPath(f.store));
      } catch (e) {
        console.error(`unreachable: ${(e as Error).message}`);
        return 3;
      }
      try {
        const result = await client.editRoadmapRow(item.id, { short: item.short, deps: item.deps, teamSourceId: item.id }, f.by);
        console.log(JSON.stringify(result));
        return typeof result === "object" && result !== null && "status" in result && result.status === "refused" ? 1 : 0;
      } finally {
        client.close();
      }
    }

    if (sub === "hand-over") {
      // r39 (PPL-1/HITL-4, research.md R5): the IN-workshop hand-over alone — routing a currently-waiting
      // gate to a different listed Decider on THIS SAME workshop's own roster, over the live owner channel
      // (`Factory.handOver`), the SAME "reach a running factory by its own `--store`" convention `adopt`
      // above already uses. The cross-workshop case is `kiln team request send --kind hand-over` instead.
      const gateId = positional1;
      const bad = need(f, ["store", "to", "by"]);
      if (!gateId) return usage(`kiln team hand-over <gateId> --to <person> --by <actor> --store <factory-store> [--key <key>]\n${USAGE}`);
      if (bad) return usage(bad);
      let client;
      try {
        client = await connect(channelSocketPath(f.store));
      } catch (e) {
        console.error(`unreachable: ${(e as Error).message}`);
        return 3;
      }
      try {
        const result = await client.handOver(gateId, f.key ?? `hand-over:${gateId}:${f.to}`, f.by, f.to);
        console.log(JSON.stringify(result));
        return "refused" in result ? 1 : 0;
      } finally {
        client.close();
      }
    }

    if (sub === "claim") {
      // r39 (TEAM-4, FR-004, research.md R1a): the first time THIS workshop's own command notices one of its
      // own claims has aged past its own expiry, release it (what expiry always does) and commit
      // `team.claim-expired` rather than `team.claim-released`, distinguishing cause from an explicit release.
      // Only ever acts on claims this workshop itself owns — releasing needs its own private key to re-sign.
      const privateKeyPem = readPrivateKey(defaultPrivateKeyPath(memberId));
      const now = Date.now();
      const claims = () => acceptedActs(repoPath, needTrust(repoPath)).claims;
      for (const claim of claims()) {
        if (claim.workshop !== memberId || claim.releasedAt || !isClaimExpired(claim, now)) continue;
        releaseClaim(repoPath, claim.claimId, privateKeyPem);
        await record(hostDir, "team.claim-expired", `claim:${claim.claimId}`, f.by, { claimId: claim.claimId });
      }

      const action = positional1;
      if (action === "list") {
        console.log(JSON.stringify(claims()));
        return 0;
      }
      if (action === "make") {
        const itemId = positional2;
        if (!itemId) return usage(`kiln team claim make <team-roadmap-item-id> --by <actor>\n${USAGE}`);
        const claimId = f["claim-id"] ?? `${itemId}-${memberId}-${now}`;
        const result = makeClaim(repoPath, claimId, itemId, memberId, privateKeyPem, Date.now, claims());
        if ("refused" in result) {
          console.error(`claim make refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.claim-made", `claim:${result.claimId}`, f.by, { claimId: result.claimId, itemId, by: memberId });
        console.log(`claim "${result.claimId}" made for "${itemId}"`);
        return 0;
      }
      if (action === "refine") {
        const claimId = positional2;
        const badRefine = need(f, ["paths"]);
        if (!claimId) return usage(`kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor>\n${USAGE}`);
        if (badRefine) return usage(badRefine);
        const paths = f.paths.split(",").map((p) => p.trim()).filter(Boolean);
        const existing = claims().find((c) => c.claimId === claimId);
        if (!existing || existing.workshop !== memberId) {
          console.error(existing ? `claim "${claimId}" is ${existing.workshop}'s: only they can change it` : `no claim "${claimId}" in ${repoPath}`);
          return 1;
        }
        // FR-005: a path the team's own rules name protected forces THIS claim exclusive; an exclusive claim
        // another, DIFFERENT workshop already holds on an intersecting path refuses this refine outright.
        const protectedPaths = needTrust(repoPath).rules.rules.filter((r): r is Extract<TeamRule, { kind: "protected-path" }> => r.kind === "protected-path").map((r) => r.path);
        const protectedHit = paths.some((p) => protectedPaths.some((pp) => patternsOverlap(p, pp)));
        const kind: "advisory" | "exclusive" = protectedHit ? "exclusive" : "advisory";
        const others = claims().filter((c) => c.claimId !== claimId && c.workshop !== memberId);
        if (protectedHit) {
          // The collision that matters is "both sides touch the SAME protected pattern," never a direct
          // concrete-path-vs-concrete-path comparison — two sibling files ("shared/a.ts"/"shared/b.ts") are
          // each exclusive on their own, but neither is a path-prefix of the other, so `patternsOverlap`
          // itself would never catch this comparing them directly.
          const myProtectedPatterns = protectedPaths.filter((pp) => paths.some((p) => patternsOverlap(p, pp)));
          const blocker = others.find((c) => c.kind === "exclusive" && !c.releasedAt && !isClaimExpired(c, now) && c.paths.some((cp) => myProtectedPatterns.some((pp) => patternsOverlap(cp, pp))));
          if (blocker) {
            console.error(`claim refine refused: path already held exclusively by workshop "${blocker.workshop}"'s own claim "${blocker.claimId}"`);
            return 1;
          }
        }
        const result = refineClaim(repoPath, claimId, paths, kind, privateKeyPem);
        if ("refused" in result) {
          console.error(`claim refine refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.claim-refined", `claim:${claimId}`, f.by, { claimId, by: memberId, kind, paths });
        // FR-006: an ADVISORY overlap (both sides merely advisory, or a non-protected path) is never refused —
        // only named, so each side can see the other and coordinate themselves.
        const advisoryOverlap = overlapsWith(others, paths, now);
        if (advisoryOverlap.length > 0) await record(hostDir, "team.overlap-detected", `item:${existing.itemId}`, f.by, { itemId: existing.itemId, claimIds: [claimId, ...advisoryOverlap.map((c) => c.claimId)] });
        console.log(`claim "${claimId}" refined: ${kind}, paths ${paths.join(", ")}`);
        return 0;
      }
      if (action === "release") {
        const claimId = positional2;
        if (!claimId) return usage(`kiln team claim release <claimId> --by <actor>\n${USAGE}`);
        const holder = claims().find((c) => c.claimId === claimId)?.workshop;
        if (holder !== undefined && holder !== memberId) {
          console.error(`claim "${claimId}" is ${holder}'s: only they can release it`);
          return 1;
        }
        const result = holder === undefined ? { refused: `no claim "${claimId}"` } : releaseClaim(repoPath, claimId, privateKeyPem);
        if ("refused" in result) {
          console.error(`claim release refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.claim-released", `claim:${claimId}`, f.by, { claimId, by: memberId });
        console.log(`claim "${claimId}" released`);
        return 0;
      }
      return usage(`kiln team claim make|refine|release|list …\n${USAGE}`);
    }

    if (sub === "request") {
      const privateKeyPem = readPrivateKey(defaultPrivateKeyPath(memberId));
      // r39 (TEAM-5, FR-020, research.md R1a): the same "the next command to look notices and records it"
      // discipline `claim` above follows — only for an `opinion` request THIS workshop itself SENT. Unlike a
      // claim's own expiry (which releases it), an opinion request's expiry has no terminal state of its own
      // to write — it reuses `revoke`'s own `revokedAt` field purely so a later run never re-detects and
      // re-commits the SAME expiry (`isExpired`'s own guard already skips a revoked request); the event name
      // (`team.request-expired`, never `team.request-revoked`) is what tells the two apart.
      const acts = () => acceptedActs(repoPath, needTrust(repoPath));
      for (const request of acts().requests) {
        if (request.from !== memberId || request.kind !== "opinion") continue;
        if (isRequestExpired(request, Date.now()) && !acts().responses.has(request.requestId)) {
          revokeRequest(repoPath, request.requestId, memberId, privateKeyPem, Date.now, false);
          await record(hostDir, "team.request-expired", `request:${request.requestId}`, f.by, { requestId: request.requestId });
        }
      }

      const action = positional1;
      if (action === "list") {
        console.log(JSON.stringify(acts().requests));
        return 0;
      }
      if (action === "send") {
        const badSend = need(f, ["kind", "to", "feature"]);
        if (badSend) return usage(badSend);
        const kind = f.kind as RequestKind;
        const requestId = f["request-id"] ?? `${kind}-${f.feature}-${f.to}-${Date.now()}`;
        // Optional fields are OMITTED entirely when their flag is absent, never set to a literal `undefined`
        // — `canonicalJson` (what every signature here is computed over) refuses any value that is not
        // actually representable as JSON, `undefined` included.
        const input = { requestId, kind, from: memberId, to: f.to, feature: f.feature, ...(f.gate ? { gateId: f.gate } : {}), ...(f.scope ? { scope: f.scope as "gate" | "feature" } : {}), ...(f.expires ? { expiresAt: f.expires } : {}) };
        const result = sendRequest(repoPath, input, privateKeyPem);
        if ("refused" in result) {
          console.error(`request send refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.request-sent", `request:${result.requestId}`, f.by, { requestId: result.requestId, kind, from: memberId, to: f.to });
        // `team.request-received` is committed by the RECEIVING workshop's own subscribe pull (the "subscribe"
        // branch above), never fabricated here on the sender's own log for an actor who has not actually
        // seen anything yet — the SAME "member-joined" split every other cross-workshop fact already follows.
        console.log(`request "${result.requestId}" sent to "${f.to}"`);
        return 0;
      }
      if (action === "respond") {
        const requestId = positional2;
        const badRespond = need(f, ["decision"]);
        if (!requestId) return usage(`kiln team request respond <requestId> --decision <text> --by <actor>\n${USAGE}`);
        if (badRespond) return usage(badRespond);
        const result = acts().requests.some((r) => r.requestId === requestId) ? respondToRequest(repoPath, requestId, memberId, f.decision, privateKeyPem) : { refused: `no request "${requestId}" that its sender signed` };
        if ("refused" in result) {
          console.error(`request respond refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.response-signed", `request:${requestId}`, f.by, { requestId, by: memberId, decision: f.decision });
        console.log(`request "${requestId}" answered: ${f.decision}`);
        return 0;
      }
      if (action === "revoke") {
        const requestId = positional2;
        if (!requestId) return usage(`kiln team request revoke <requestId> --by <actor>\n${USAGE}`);
        const result = revokeRequest(repoPath, requestId, memberId, privateKeyPem, Date.now, acts().responses.has(requestId));
        if ("refused" in result) {
          console.error(`request revoke refused: ${result.refused}`);
          return 1;
        }
        await record(hostDir, "team.request-revoked", `request:${requestId}`, f.by, { requestId, by: memberId });
        console.log(`request "${requestId}" revoked`);
        return 0;
      }
      return usage(`kiln team request send|respond|revoke|list …\n${USAGE}`);
    }

    return usage(`unknown "kiln team ${sub ?? ""}"\n${USAGE}`);
  } catch (e) {
    console.error((e as TeamGitError | Error).message);
    return 1;
  }
}
