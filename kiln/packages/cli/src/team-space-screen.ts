// r39 (US6, T045, data-model.md §12 precedent, research.md R10): the already-approved S10 "Team space"
// screen's own real data — read directly from the team-space working copy's own real files (`team/src/*`),
// the SAME "a data-source module, read directly in-process" convention `models-and-policy-screen.ts` already
// established for S9, never a second routing/build mechanism.
//
// `data/s10-team-space.js`'s own fixture shows richer per-workshop state (which factories a workshop runs,
// its host) than the real team-space repository models at all — `Member` (`repository.ts`) carries only a
// public key and a join time, deliberately no host/factory list for OTHER workshops (data-model.md §2's own
// comment: a team roadmap item/member carries no per-workshop operational state). This module's own reasoned
// simplification: `factories`/`host` are shown as real values for THIS workshop alone (the one running this
// screen), "—" for every other member — never fabricated.
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { hostname } from "node:os";
import { acceptedActs } from "#team/acts.ts";
import { isExpired as isClaimExpired } from "#team/claims.ts";
import { checkQuorum, defaultQuorum } from "#team/quorum.ts";
import { isExpired as isRequestExpired } from "#team/requests.ts";
import { listProposals, readProposal, type TeamRule } from "#team/repository.ts";
import { decidersOf, readTrust } from "#team/trust.ts";
import { WorkshopStore } from "#server/feed-store.ts";

function ruleSentence(rule: TeamRule): string {
  if (rule.kind === "protected-path") return `${rule.path} (owner: ${rule.owner})`;
  if (rule.kind === "concept-review") return `review of ${rule.concepts.length > 0 ? `the shared concept ${rule.concepts.join(", ")}` : "every shared concept"} by ${rule.reviewer ?? "another member"}`;
  return `required review${rule.paths.length > 0 ? ` for ${rule.paths.join(", ")}` : " for every feature"}${rule.reviewer ? ` (${rule.reviewer})` : ""}`;
}

function recentPublishes(repoPath: string): string[] {
  try {
    const out = execFileSync("git", ["log", "--format=%s", "-n", "5"], { cwd: repoPath, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return out.split("\n").filter((line) => line.trim().length > 0 && !/^founds team space$/.test(line.trim()));
  } catch {
    return [];
  }
}

function thisWorkshopFactories(hostDir: string): string {
  try {
    const store = new WorkshopStore(hostDir);
    try {
      return store.listFactories().filter((f) => f.status === "active").map((f) => f.factoryId).join(", ") || "none yet";
    } finally {
      store.close();
    }
  } catch {
    return "—";
  }
}

/** `GET /team-space`'s own assembly: every region the already-approved S10 static markup/fixture shows, as a
 * real projection over the team-space repository `repoPath` (`join(hostDir, "team-space")`) plus this host's
 * own factory registry — never a cross-workshop aggregation (no other workshop's own factories/host are
 * reachable from here at all, per this file's own header comment). */
export function teamSpaceScreenData(repoPath: string, memberId: string, hostDir: string): unknown {
  // r60 stage 3 (R23): what this workshop has accepted, never what the repository happens to say
  const trust = readTrust(repoPath);
  if (!trust) {
    return { headerPills: [{ kind: "warning", glyph: "?", word: "Not confirmed: run kiln team trust" }], workshops: [], teamRoadmap: [], proposal: null, requestsNote: null, published: [], teamRulesNote: "nothing from the team space is used until its deciders are confirmed here", claims: [], defaultQuorum: 1 };
  }
  const { roadmap, rules } = trust;
  const acts = acceptedActs(repoPath, trust);
  const claims = acts.claims.filter((c) => !c.releasedAt && !isClaimExpired(c, Date.now()));
  const requests = acts.requests.filter((r) => !r.revokedAt && !isRequestExpired(r, Date.now()));

  const headerPills = [
    existsSyncQuiet(repoPath) ? { kind: "ok", glyph: "✓", word: "Subscribed" } : { kind: "warning", glyph: "?", word: "Not yet subscribed" },
    ...(trust.notUsed.length > 0 ? [{ kind: "warning", glyph: "!", word: `${trust.notUsed.length} not accepted: run kiln team subscribe` }] : []),
  ];

  const workshops = Object.keys(trust.members).map((id) => ({
    name: id,
    factories: id === memberId ? thisWorkshopFactories(hostDir) : "—",
    host: id === memberId ? hostname() : "—",
  }));

  const teamRoadmap = roadmap.items.map((item) => ({
    title: item.short,
    tag: item.owner ? `owner: ${item.owner}` : "unclaimed",
    kind: item.owner ? "info" : "neutral",
    glyph: item.owner ? "ⓘ" : "–",
    word: item.owner ? "Owned" : "Unclaimed",
  }));

  const openProposalId = listProposals(repoPath).find((id) => {
    const outcome = checkQuorum(repoPath, id), target = readProposal(repoPath, id)?.target;
    return outcome.status === "pending" && (target === "roadmap" || target === "rules"); // a shared concept's belong to the Concepts screen
  });
  const proposal = (() => {
    if (!openProposalId) return null;
    const p = readProposal(repoPath, openProposalId)!;
    const outcome = checkQuorum(repoPath, openProposalId);
    if (outcome.status !== "pending") return null;
    return { title: `Proposed ${p.target} change — proposed by ${p.proposedBy}`, note: `${outcome.signedBy.length} of ${outcome.needed} needed` };
  })();

  const myOpenRequest = requests.find((r) => r.to === memberId && r.kind === "opinion");
  const requestsNote = myOpenRequest
    ? `${myOpenRequest.from} asks your opinion on "${myOpenRequest.feature}". Your answer is their evidence — never a decision for them.`
    : null;

  const published = recentPublishes(repoPath);

  const teamRulesNote = rules.rules.length > 0
    ? rules.rules.map(ruleSentence).join(" · ")
    : "no team rules set yet";

  return {
    headerPills,
    workshops,
    teamRoadmap,
    proposal,
    requestsNote,
    published,
    teamRulesNote,
    claims: claims.map((c) => ({
      path: c.paths.join(", "),
      owner: `${c.workshop} · ${c.kind}`,
      kind: c.kind === "exclusive" ? "info" : "neutral",
      glyph: c.kind === "exclusive" ? "ⓘ" : "–",
      word: c.kind === "exclusive" ? "Exclusive" : "Advisory",
    })),
    defaultQuorum: defaultQuorum(decidersOf(trust).length),
  };
}

function existsSyncQuiet(path: string): boolean {
  try {
    readdirSync(path);
    return true;
  } catch {
    return false;
  }
}
