// `kiln team *` (r38, data-model.md §9, contracts/team-space-part-1.md): none of these touches a factory's
// own `--store` — a team space is a WORKSHOP-level fact, shared by every factory this workshop runs, so every
// committed `team.*` event lands in the SAME host-level `events.jsonl` `workshop.*`/`host.*` events already
// use (`durable/src/record/simple-log.ts`, `--host-dir`, same default as `kiln workshop`/`kiln health`) —
// never `durable/src/admin.ts`'s per-factory writer. Every act here is a person's own signed one; none of it
// needs a live `kiln owner` channel (only `kiln team adopt`, a later task, does — it edits ONE factory's own
// roadmap row).
import { join } from "node:path";
import { channelSocketPath } from "#durable/channel/path.ts";
import { connect } from "#durable/channel/client.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { appendEvent } from "#durable/record/simple-log.ts";
import { readTeamConfig, writeTeamConfig } from "#record/config/read.ts";
import { clone, commitAndPush, init, type TeamGitError } from "#team/git.ts";
import { defaultPrivateKeyPath, generateKeyPair, readPrivateKey, writePrivateKey } from "#team/keys.ts";
import { publish } from "#team/publish.ts";
import { apply, checkQuorum, defaultQuorum, propose, vote } from "#team/quorum.ts";
import { contentDigest, ensureSkeleton, listMembers, readProposal, readRoadmapHead, readRulesHead, writeMember, writeRoadmapHead, writeRulesHead, type RoadmapHead, type RulesHead } from "#team/repository.ts";
import { subscribe } from "#team/subscribe.ts";
import { flags, need } from "./cli-flags.ts";

// Same literal name `workshop/src/registry.ts`'s own `EVENTS_LOG_NAME` uses — `cli` may import `durable` but
// not `workshop` (`checks/boundaries.json`), so this is the one host-level events file named twice, not two
// different files.
const EVENTS_LOG_NAME = "events.jsonl";
/** The repository's own `kiln.config/` — identical resolution to every other CLI command's own `DEFAULT_CONFIG_DIR`. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

const USAGE = `usage: kiln team init --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team join <remote> --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team subscribe --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team publish --by <actor> [--message <msg>] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members admit <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members revoke <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team roadmap propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team roadmap vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team rules propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team rules vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor> [--path <dir>] [--config-dir <dir>]`;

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
type TeamEventType = "team.subscribed" | "team.published" | "team.roadmap-vote" | "team.roadmap-changed" | "team.rules-changed" | "team.member-joined" | "team.key-revoked";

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

export async function teamCommand(sub: string | undefined, args: string[]): Promise<number> {
  // Positionals come before `--flags` (the SAME convention `roadmap-commands.ts`'s own `row`/`version`
  // dispatch already follows) — peeled off per-subcommand BEFORE `flags()` ever sees the rest, since `flags()`
  // itself only understands `--name value` pairs and would misparse a leading bare token.
  let positional1: string | undefined;
  let positional2: string | undefined;
  let flagArgs = args;
  if (sub === "join" || sub === "roadmap" || sub === "rules" || sub === "adopt") [positional1, ...flagArgs] = args;
  if ((sub === "roadmap" || sub === "rules") && positional1 === "vote") [positional2, ...flagArgs] = flagArgs;
  if (sub === "members") [positional1, positional2, ...flagArgs] = args;

  const f = flags(flagArgs);
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const repoPath = teamSpacePath(f, hostDir);

  try {
    if (sub === "init") {
      const bad = need(f, ["member", "by"]);
      if (bad) return usage(bad);
      const memberId = f.member;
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
      writeRoadmapHead(repoPath, { deciders: [memberId], revoked: [], quorum: defaultQuorum(1), items: [] });
      writeRulesHead(repoPath, { rules: [] });
      const push = await commitAndPush(repoPath, ["members", "roadmap.md", "rules.md"], `genesis: ${memberId} founds the team space`);
      if (push.status === "conflict") {
        console.error(`team init: ${push.detail}`);
        return 1;
      }
      writeTeamConfig(configDir, remotePath, memberId);
      await record(hostDir, "team.member-joined", `member:${memberId}`, f.by, { memberId, decider: true });
      console.log(`founded team space "${remotePath}" (working copy at ${repoPath}) as decider "${memberId}"`);
      return 0;
    }

    if (sub === "join") {
      const remote = positional1;
      const bad = need(f, ["member", "by"]);
      if (!remote) return usage(`kiln team join <remote> --member <id> --by <actor>\n${USAGE}`);
      if (bad) return usage(bad);
      const memberId = f.member;
      await clone(remote, repoPath);
      const { publicKeyPem, privateKeyPem } = generateKeyPair();
      writePrivateKey(defaultPrivateKeyPath(memberId), privateKeyPem);
      writeMember(repoPath, memberId, { publicKeyPem, joinedAt: new Date().toISOString() });
      // FR-012: a join request is recorded even though it grants nothing on its own — this pushes the
      // member file immediately rather than waiting on a separate `kiln team publish`, since a join with
      // nobody ever seeing it would never be admittable.
      const push = await commitAndPush(repoPath, ["members"], `${memberId} requests to join the team space`);
      if (push.status === "conflict") {
        console.error(`team join: ${push.detail}`);
        return 1;
      }
      writeTeamConfig(configDir, remote, memberId);
      await record(hostDir, "team.member-joined", `member:${memberId}`, f.by, { memberId, decider: false });
      console.log(`joined team space "${remote}" as "${memberId}" (not yet a decider — awaiting admission)`);
      return 0;
    }

    // every remaining subcommand needs this workshop's own already-established team identity.
    const bad = need(f, ["by"]);
    if (bad) return usage(bad);
    const team = readTeamConfig(configDir);
    if (!team) {
      console.error(`no team space configured in ${configDir} — run "kiln team init" or "kiln team join" first`);
      return 1;
    }
    const memberId = String(team.memberId);
    const remoteConfigured = String(team.remote);

    if (sub === "subscribe") {
      const result = await subscribe(remoteConfigured, repoPath);
      for (const mismatch of result.mismatches) await record(hostDir, "team.subscribed", "team", f.by, { mismatch });
      if (result.roadmapChanged) {
        const head = readRoadmapHead(repoPath);
        await record(hostDir, "team.roadmap-changed", "team", f.by, { contentDigest: contentDigest(head), signedBy: head.deciders });
        for (const id of result.newlyRevoked) await record(hostDir, "team.key-revoked", `member:${id}`, f.by, { memberId: id });
      }
      if (result.rulesChanged) await record(hostDir, "team.rules-changed", "team", f.by, { contentDigest: contentDigest(readRulesHead(repoPath)), signedBy: readRoadmapHead(repoPath).deciders });
      for (const id of result.newMembers) await record(hostDir, "team.member-joined", `member:${id}`, f.by, { memberId: id, decider: readRoadmapHead(repoPath).deciders.includes(id) });
      await record(hostDir, "team.subscribed", "team", f.by, { changed: { roadmap: result.roadmapChanged, rules: result.rulesChanged, members: result.newMembers } });
      console.log(result.firstSubscribe ? `subscribed (first time) to ${remoteConfigured}` : `subscribed to ${remoteConfigured}: roadmap ${result.roadmapChanged ? "changed" : "unchanged"}, rules ${result.rulesChanged ? "changed" : "unchanged"}, ${result.newMembers.length} new member(s)`);
      if (result.mismatches.length > 0) console.error(result.mismatches.map((m) => `mismatch: ${m}`).join("\n"));
      return 0;
    }

    if (sub === "publish") {
      const result = await publish(repoPath, f.message ?? `${memberId} publishes`);
      if (result.status === "refused") {
        console.error(`publish refused by policy: ${result.disallowed.join(", ")}`);
        return 1;
      }
      if (result.status === "conflict") {
        console.error(`publish conflict: ${result.detail}`);
        return 1;
      }
      if (result.status === "nothing-pending") {
        console.log("nothing pending to publish");
        return 0;
      }
      await record(hostDir, "team.published", "team", f.by, { published: result.files });
      console.log(`published: ${result.files.join(", ")}`);
      return 0;
    }

    if (sub === "members") {
      const subAction = positional1;
      const targetId = positional2;
      if ((subAction !== "admit" && subAction !== "revoke") || !targetId) return usage(`kiln team members admit|revoke <memberId> --by <actor>\n${USAGE}`);
      if (!listMembers(repoPath).has(targetId)) {
        console.error(`"${targetId}" has no member record in ${repoPath} — they must "kiln team join" first`);
        return 1;
      }
      const head = readRoadmapHead(repoPath);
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
        await record(hostDir, "team.roadmap-changed", "team", f.by, { proposalId: result.proposalId, contentDigest: outcome.proposal.contentDigest, signedBy: outcome.signedBy });
        if (subAction === "revoke") await record(hostDir, "team.key-revoked", `member:${targetId}`, f.by, { memberId: targetId });
        console.log(`${subAction} of "${targetId}" took effect immediately (quorum already met by this vote alone)`);
      } else {
        console.log(`proposal ${result.proposalId} recorded — ${outcome.status === "pending" ? `${outcome.signedBy.length} of ${outcome.needed} signatures so far` : outcome.status}`);
      }
      return 0;
    }

    if (sub === "roadmap" || sub === "rules") {
      const action = positional1;
      const target = sub;
      if (action === "propose") {
        const bad2 = need(f, ["file"]);
        if (bad2) return usage(bad2);
        const { readFileSync } = await import("node:fs");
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
        if (!proposal) {
          console.error(`no open proposal "${proposalId}" in ${repoPath}`);
          return 1;
        }
        const privateKeyPem = readPrivateKey(defaultPrivateKeyPath(memberId));
        const voted = vote(repoPath, proposalId, memberId, privateKeyPem);
        if ("refused" in voted) {
          console.error(`vote refused: ${voted.refused}`);
          return 1;
        }
        const revokedBefore = target === "roadmap" ? readRoadmapHead(repoPath).revoked : [];
        const outcome = checkQuorum(repoPath, proposalId);
        if (outcome.status === "effective") {
          apply(repoPath, outcome);
          const eventType = target === "roadmap" ? "team.roadmap-changed" : "team.rules-changed";
          await record(hostDir, eventType, "team", f.by, { proposalId, contentDigest: outcome.proposal.contentDigest, signedBy: outcome.signedBy });
          if (target === "roadmap") {
            const newlyRevoked = readRoadmapHead(repoPath).revoked.filter((id) => !revokedBefore.includes(id));
            for (const id of newlyRevoked) await record(hostDir, "team.key-revoked", `member:${id}`, f.by, { memberId: id });
          }
          console.log(`vote recorded — proposal ${proposalId} took effect`);
        } else {
          await record(hostDir, "team.roadmap-vote", `proposal:${proposalId}`, f.by, { proposalId, by: memberId });
          console.log(`vote recorded — proposal ${proposalId} is ${outcome.status}${outcome.status === "pending" ? ` (${outcome.signedBy.length} of ${outcome.needed})` : ""}`);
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
      const item = readRoadmapHead(repoPath).items.find((i) => i.id === itemId);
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

    return usage(`unknown "kiln team ${sub ?? ""}"\n${USAGE}`);
  } catch (e) {
    console.error((e as TeamGitError | Error).message);
    return 1;
  }
}
