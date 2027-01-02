// `kiln team *` (r38, data-model.md §9, contracts/team-space-part-1.md): none of these touches a factory's
// own `--store` — a team space is a WORKSHOP-level fact, shared by every factory this workshop runs, so every
// committed `team.*` event lands in the SAME host-level `events.jsonl` `workshop.*`/`host.*` events already
// use (`durable/src/record/simple-log.ts`, `--host-dir`, same default as `kiln workshop`/`kiln health`) —
// never `durable/src/admin.ts`'s per-factory writer. Every act here is a person's own signed one; none of it
// needs a live `kiln owner` channel (only `kiln team adopt`, a later task, does — it edits ONE factory's own
// roadmap row).
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { inPlain } from "#bench/spike/command.ts";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { channelSocketPath } from "#durable/channel/path.ts";
import { connect } from "#durable/channel/client.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { plainKind } from "#durable/plain-path.ts";
import { DEFAULT_FACTORY_VAULT_PATH } from "#knowledge/paths.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { lastStep } from "#team/concepts.ts";
import { innerRepositories, linksIn, type Keep } from "#team/git.ts";
import { isName, readProposal, type Proposal, type RoadmapHead, type RulesHead } from "#team/repository.ts";
import type { RequestKind } from "#team/requests.ts";
import { decidersOf, isRevoked, needTrust, publishedState, readTrust, sameTeam, shortKey, stateCode, type TeamState } from "#team/trust.ts";
import { flags, need } from "./cli-flags.ts";
import { actsOf, answerRequest, changeMember, claimItem, dropClaim, endOldClaims, endOldRequests, fetchTeam, foundTeam, joinTeam, narrowClaim, proposeHead, publishPage, publishTeam, restoreTeam, sendTeamRequest, signProposal, takeBackRequest, teamItem, trustTeam, type Here } from "./team-acts.ts";
import { conflictText, innerText, mismatchText } from "./team-record.ts";


const USAGE = `usage: kiln team init --member <id> [--remote <address>] [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team join <remote> --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust confirm <code> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team trust restore --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team subscribe --by <actor> [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team publish --by <actor> [--message <msg>] [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members admit <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team members revoke <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team roadmap propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
       kiln team roadmap show <proposalId> [--path <dir>]    what a vote would sign; signs nothing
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
       kiln team knowledge check [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
       kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared [<id>]    from your bench (kiln team share --help)`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

function teamSpacePath(f: Record<string, string>, hostDir: string): string {
  return f.path ?? join(hostDir, "team-space");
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
    ...(Object.keys(s.concepts ?? {}).length > 0 ? [`shared concepts: ${Object.keys(s.concepts!).sort().map((c) => { const x = lastStep(s, c)!; return `${c} ${x.version} (${x.owner})`; }).join(", ")}`] : []),
  ];
}
/** What a proposal changes, so that nobody signs what they have not seen. JSON, because the text is somebody else's. */
function proposalLines(s: TeamState, p: Proposal): string[] {
  const [now, next] = [(p.target === "roadmap" ? s.roadmap : s.rules) as unknown as Record<string, unknown>, p.content as unknown as Record<string, unknown>];
  const changed = [...new Set([...Object.keys(now), ...Object.keys(next)])].filter((k) => k !== "from" && k !== "concepts" && JSON.stringify(now[k]) !== JSON.stringify(next[k]));
  const said = (t: string): string => JSON.stringify(t), had = new Set(s.roadmap.items.map((i) => i.id)), fresh = p.target === "roadmap" ? (p.content as RoadmapHead).items.flatMap((i) => (i.candidate && !had.has(i.id) ? [{ ...i, candidate: i.candidate }] : [])) : [];
  const candidates = fresh.flatMap(({ short, candidate: c }) => [`the candidate ${said(short)}: ${said(c.sentence)}`, `  ${said(c.readiness)}`, ...c.evidence.map((e) => `  evidence ${said(e.title)} (${said(e.labels)}): ${said(e.says)}${e.why ? `; it did not count: ${said(e.why)}` : ""}`), ...c.assumptions.map((a) => `  assumes ${said(a.text)}${a.proven ? "" : " (unproven)"}`)]);
  return [`proposed by ${JSON.stringify(p.proposedBy)}, a change of the team ${p.target}:`, ...candidates, ...changed.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(now[k]) ?? "nothing"} → ${JSON.stringify(next[k]) ?? "nothing"}`), ...(next.concepts !== undefined && JSON.stringify(now.concepts) !== JSON.stringify(next.concepts) ? [`  it also confirms how far these shared concepts have come: ${Object.keys(next.concepts as object).map((c) => JSON.stringify(c)).join(", ")}`] : [])].map((l) => inPlain(l).text); // JSON leaves marks in place that turn or hide what follows
}
function askToConfirm(repoPath: string): string {
  const p = publishedState(repoPath);
  if ("problem" in p) return p.problem;
  return ["This is what the team space says. It cannot vouch for itself: compare the keys with a teammate, by phone or in person.", ...stateLines(p.state), `If it is right: kiln team trust confirm ${stateCode(p.state)} --by <actor>`].join("\n");
}
export async function teamCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "research" || sub === "share" || sub === "shared") return import("./bench-team-commands.ts").then((m) => m.benchTeamCommand([sub, ...args])); // r35
  // Positionals come before `--flags` (the SAME convention `roadmap-commands.ts`'s own `row`/`version`
  // dispatch already follows) — peeled off per-subcommand BEFORE `flags()` ever sees the rest, since `flags()`
  // itself only understands `--name value` pairs and would misparse a leading bare token.
  let positional1: string | undefined;
  let positional2: string | undefined;
  let flagArgs = args;
  if (sub === "join" || sub === "roadmap" || sub === "rules" || sub === "adopt" || sub === "hand-over" || (sub === "trust" && args[0] !== undefined && !args[0].startsWith("--"))) [positional1, ...flagArgs] = args;
  if ((sub === "roadmap" || sub === "rules") && (positional1 === "vote" || positional1 === "show")) [positional2, ...flagArgs] = flagArgs;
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
      if (f.remote !== undefined && f["remote-path"] !== undefined) return usage("--remote is a repository that is there, --remote-path a folder for a new one: give one of them");
      const remotePath = f.remote ?? f["remote-path"] ?? join(hostDir, "team-space.git");
      await foundTeam({ hostDir, configDir, repoPath, by: f.by }, memberId, remotePath, f.remote !== undefined);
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
      const { key } = await joinTeam({ hostDir, configDir, repoPath, by: f.by }, memberId, remote);
      console.log(`joined team space "${remote}" as "${memberId}" (not yet a decider — awaiting admission); your key is ${key}\n${askToConfirm(repoPath)}`);
      return 0;
    }

    // every remaining subcommand needs this workshop's own already-established team identity.
    const looksOnly = (sub === "trust" && positional1 === undefined) || (sub === "knowledge" && positional1 === "check") || ((sub === "roadmap" || sub === "rules") && positional1 === "show");
    const bad = looksOnly ? undefined : need(f, ["by"]);
    if (bad) return usage(bad);
    const team = readTeamConfig(configDir);
    if (!team) {
      console.error(`no team space configured in ${configDir} — run "kiln team init" or "kiln team join" first`);
      return 1;
    }
    const memberId = String(team.memberId);
    const remoteConfigured = String(team.remote);
    const t: Here = { hostDir, configDir, repoPath, by: f.by, member: memberId, remote: remoteConfigured, tell: (line) => console.error(line), stores: f.store ? [f.store] : [] };

    if (sub === "subscribe") {
      const result = await fetchTeam(t, keep);
      if (result.status === "conflict") {
        console.error(conflictText(result.files));
        return 1;
      }
      if (result.saved) console.log(`your version is kept in ${result.saved}`);
      if (result.status === "unconfirmed") {
        console.error(`fetched, but nothing of it is used yet: nobody here has confirmed who decides in this team\n${askToConfirm(repoPath)}`);
        return 1;
      }
      console.log(`subscribed to ${remoteConfigured}: roadmap ${result.roadmap ? "changed" : "unchanged"}, rules ${result.rules ? "changed" : "unchanged"}, ${result.newMembers.length} new member(s)`);
      for (const { step } of result.concepts) console.log(step.kind === "version" ? `agreed: "${step.concept}" version ${step.version}` : `"${step.concept}" is ${step.owner}'s now`);
      for (const line of result.took) console.log(line);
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
        else if (!sameTeam(p.state, trust)) console.log(`\nThe team space says something else, which is not used:\n${stateLines(p.state).join("\n")}\nTo put back what was agreed: kiln team trust restore --by <actor>\nTo go by the team space instead, after asking your teammates: kiln team trust confirm ${stateCode(p.state)} --by <actor>`);
        return 0;
      }
      if (positional1 === "confirm") {
        if (!positional2) return usage("kiln team trust confirm <code>: the code stands at the end of \"kiln team trust\"");
        const trust = await trustTeam(t, positional2);
        console.log(`confirmed. From here on a change counts only when these deciders agree to it: ${decidersOf(trust).join(", ")}`);
        if (trust.notUsed.length > 0) console.error(trust.notUsed.map((m) => `mismatch: ${m}`).join("\n"));
        return 0;
      }
      if (positional1 === "restore") {
        const files = restoreTeam(t);
        console.log(files.length > 0 ? `put back as agreed: ${files.join(", ")}\nit reaches the team with "kiln team publish"` : "the team space already says what was agreed");
        return 0;
      }
      return usage(`kiln team trust [confirm <code> | restore]\n${USAGE}`);
    }

    if (sub === "publish") {
      const result = await publishTeam(t, { message: f.message, keep });
      if (!result) {
        console.log("nothing pending to publish");
        return 0;
      }
      for (const line of result.took) console.log(line);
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
        // r39 (TEAM-7, FR-040, research.md R9): a person's own explicit choice, never automatic. `page` names a file in the factory's knowledge base; one command writes it into the team space and publishes it.
        const bad = need(f, ["feature", "page"]);
        if (bad) return usage(bad);
        const sent = await publishPage(t, { vault: f["vault-path"] ?? DEFAULT_FACTORY_VAULT_PATH, page: f.page, feature: f.feature, keep });
        console.log(sent ? `published "${f.page}" to team knowledge` : `"${f.page}" is in team knowledge already, word for word`);
        return 0;
      }
      return usage(`kiln team knowledge publish …\n${USAGE}`);
    }

    if (sub === "members") {
      const subAction = positional1;
      const targetId = positional2;
      if ((subAction !== "admit" && subAction !== "revoke") || !targetId) return usage(`kiln team members admit|revoke <memberId> --by <actor>\n${USAGE}`);
      if (subAction === "admit" && needTrust(repoPath).members[targetId]) console.log(`the key of "${targetId}" is ${shortKey(needTrust(repoPath), targetId)}: ask them whether it is theirs`);
      const { proposalId, outcome } = await changeMember(t, subAction, targetId);
      if (outcome.status === "effective") console.log(`${subAction} of "${targetId}" took effect immediately (quorum already met by this vote alone)`);
      else console.log(`proposal ${proposalId} recorded — ${outcome.status === "void" ? outcome.why : outcome.status === "pending" ? `${outcome.signedBy.length} of ${outcome.needed} signatures so far` : outcome.status}`);
      return 0;
    }

    if (sub === "roadmap" || sub === "rules") {
      const action = positional1;
      const target = sub;
      if (action === "propose") {
        const bad2 = need(f, ["file"]);
        if (bad2) return usage(bad2);
        const content = JSON.parse(readFileSync(f.file, "utf8")) as RoadmapHead | RulesHead;
        console.log(`proposal ${proposeHead(t, target, content)} recorded`);
        return 0;
      }
      if (action === "show") { // r35: a person reads it before they sign it
        const proposal = positional2 ? readProposal(repoPath, positional2) : undefined;
        if (!proposal || proposal.target !== target) { console.error(`no open ${target} proposal "${positional2 ?? ""}" in ${repoPath}`); return 1; }
        console.log(proposalLines(needTrust(repoPath), proposal).join("\n"));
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
        const outcome = await signProposal(t, target, proposalId);
        console.log(outcome.status === "effective" ? `vote recorded — proposal ${proposalId} took effect` : `vote recorded — proposal ${proposalId} is ${outcome.status === "void" ? `void: ${outcome.why}` : outcome.status}${outcome.status === "pending" ? ` (${outcome.signedBy.length} of ${outcome.needed})` : ""}`);
        return 0;
      }
      return usage(`kiln team ${target} propose|vote …\n${USAGE}`);
    }

    if (sub === "adopt") {
      const itemId = positional1;
      const badAdopt = need(f, ["store"]);
      if (!itemId) return usage(`kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor>\n${USAGE}`);
      if (badAdopt) return usage(badAdopt);
      const item = teamItem(t, itemId);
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
        return result.status === "refused" ? 1 : 0;
      } finally {
        client.close();
      }
    }

    if (sub === "claim") {
      await endOldClaims(t);
      const action = positional1;
      if (action === "list") {
        console.log(JSON.stringify(actsOf(t).claims));
        return 0;
      }
      if (action === "make") {
        const itemId = positional2;
        if (!itemId) return usage(`kiln team claim make <team-roadmap-item-id> --by <actor>\n${USAGE}`);
        console.log(`claim "${await claimItem(t, itemId, f["claim-id"])}" made for "${itemId}"`);
        return 0;
      }
      if (action === "refine") {
        const claimId = positional2;
        const badRefine = need(f, ["paths"]);
        if (!claimId) return usage(`kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor>\n${USAGE}`);
        if (badRefine) return usage(badRefine);
        const paths = f.paths.split(",").map((p) => p.trim()).filter(Boolean);
        const { kind } = await narrowClaim(t, claimId, paths);
        console.log(`claim "${claimId}" refined: ${kind}, paths ${paths.join(", ")}`);
        return 0;
      }
      if (action === "release") {
        const claimId = positional2;
        if (!claimId) return usage(`kiln team claim release <claimId> --by <actor>\n${USAGE}`);
        await dropClaim(t, claimId);
        console.log(`claim "${claimId}" released`);
        return 0;
      }
      return usage(`kiln team claim make|refine|release|list …\n${USAGE}`);
    }

    if (sub === "request") {
      await endOldRequests(t);
      const action = positional1;
      if (action === "list") {
        console.log(JSON.stringify(actsOf(t).requests));
        return 0;
      }
      if (action === "send") {
        const badSend = need(f, ["kind", "to", "feature"]);
        if (badSend) return usage(badSend);
        const requestId = await sendTeamRequest(t, { kind: f.kind as RequestKind, to: f.to, feature: f.feature, gateId: f.gate, scope: f.scope as "gate" | "feature" | undefined, expiresAt: f.expires, requestId: f["request-id"] });
        console.log(`request "${requestId}" sent to "${f.to}"`);
        return 0;
      }
      if (action === "respond") {
        const requestId = positional2;
        const badRespond = need(f, ["decision"]);
        if (!requestId) return usage(`kiln team request respond <requestId> --decision <text> --by <actor>\n${USAGE}`);
        if (badRespond) return usage(badRespond);
        await answerRequest(t, requestId, f.decision);
        console.log(`request "${requestId}" answered: ${f.decision}`);
        return 0;
      }
      if (action === "revoke") {
        const requestId = positional2;
        if (!requestId) return usage(`kiln team request revoke <requestId> --by <actor>\n${USAGE}`);
        await takeBackRequest(t, requestId);
        console.log(`request "${requestId}" revoked`);
        return 0;
      }
      return usage(`kiln team request send|respond|revoke|list …\n${USAGE}`);
    }

    return usage(`unknown "kiln team ${sub ?? ""}"\n${USAGE}`);
  } catch (e) {
    console.error((e as Error).message);
    return 1;
  }
}
