// r61 T046 (FR-040, SC-004): what a person does with their team, once. `kiln team` and the page Team space both call these, so both leave the same files and the same events. Taken out of team-commands.ts, step by step.
// A team space belongs to the workshop and not to a factory, so its events go to the workshop's own log. What cannot be done is a `TeamNo`, in the words of the terminal; `code` lets a page say it in its own.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { plainKind, readPlainFile, writePlainFile } from "#durable/plain-path.ts";
import { pageIsRestricted } from "#knowledge/lint.ts";
import { readWorkshopConfig, writeTeamConfig } from "#record/config/read.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { acceptedActs, type Acts } from "#team/acts.ts";
import { isExpired as isClaimExpired, makeClaim, overlapsWith, patternsOverlap, refineClaim, releaseClaim, type Claim } from "#team/claims.ts";
import { writeSteps } from "#team/concepts.ts";
import { clone, init, innerRepositories, isEmpty, type Keep } from "#team/git.ts";
import { defaultPrivateKeyPath, fingerprint, generateKeyPair, publicOf, readPrivateKey, writePrivateKey, type KeyPair } from "#team/keys.ts";
import { publish, type PublishResult } from "#team/publish.ts";
import { apply, checkQuorum, defaultQuorum, propose, vote, type QuorumOutcome } from "#team/quorum.ts";
import { contentDigest, ensureSkeleton, isName, readProposal, writeMember, writeRoadmapHead, writeRulesHead, type RoadmapHead, type RulesHead, type TeamRoadmapItem, type TeamRule } from "#team/repository.ts";
import { isExpired as isRequestExpired, respond, revoke, sendRequest, type RequestKind, type SendRequestInput } from "#team/requests.ts";
import { accept, confirm, mayStillPublish, subscribe, type SubscribeResult } from "#team/subscribe.ts";
import { decidersOf, needTrust, own, publishedState, putBack, shortKey, stateCode, type TeamState, type Trust } from "#team/trust.ts";
import { checkPage, factoriesOf, takeInAt } from "./concept-team.ts";
import { innerText, mismatchText, notPublished, ownNameBefore, record, recordFound } from "./team-record.ts";

export class TeamNo extends Error { override name = "TeamNo"; readonly code: string; readonly more: object; constructor(code: string, message: string, more: object = {}) { super(message); this.code = code; this.more = more; } }
export interface Workshop { hostDir: string; configDir: string; repoPath: string; /** Who acts, for the events. */ by: string }
/** `tell`: what a fetch brought that is not used. `stores`: factories to take in what was agreed, beside those that `kiln init` made. */
export interface Here extends Workshop { member: string; remote: string; tell: (line: string) => void; stores?: string[] }

const keyOf = (t: Here): string => readPrivateKey(defaultPrivateKeyPath(t.member));
const mustName = (id: string): void => { if (!isName(id)) throw new TeamNo("name", `"${id}" cannot be a member's name: use letters, digits and . _ @ + -`); };
const take = <T extends object>(r: T | { refused: string }, before: string): T => { if ("refused" in r) throw new TeamNo("refused", `${before}: ${r.refused as string}`, { refused: r.refused }); return r as T; };

// ── founding, joining, trusting ──
/** r70: which key somebody signs with who founds or joins under this name. `own`: the one that setup made for the owner of this workshop, in the first team they belong to. Before, it stood in the way, and nobody who had gone through setup could be in a team under their own name. `taken`: any other key that is there already. One that signed in another team is never used again, because what was signed with it there would hold here too. */
export function keyStands(w: Pick<Workshop, "configDir" | "hostDir">, member: string): "none" | "own" | "taken" {
  const path = defaultPrivateKeyPath(member); if (!existsSync(path)) return "none";
  const owner = readWorkshopConfig(w.configDir); if (owner?.keyId !== member || owner.privateKeyPath !== path || ownNameBefore(w.hostDir, member)) return "taken";
  try { return fingerprint(publicOf(readPrivateKey(path))) === fingerprint(String(owner.publicKey)) ? "own" : "taken"; } catch { return "taken"; }
}
/** Asked before anything is made, so that nothing half done stays. */
function keyFor(w: Workshop, member: string): { pair: KeyPair; keep: () => void } {
  const path = defaultPrivateKeyPath(member), stands = keyStands(w, member); if (stands === "taken") throw new TeamNo("key-taken", `this machine has a key for "${member}" already, and it belongs to another team or another workshop. Choose another name`);
  if (stands === "own") { const privateKeyPem = readPrivateKey(path); return { pair: { privateKeyPem, publicKeyPem: publicOf(privateKeyPem) }, keep: () => {} }; }
  const pair = generateKeyPair(); return { pair, keep: () => writePrivateKey(path, pair.privateKeyPem) };
}
/** The shared repository is a bare one: the founder reaches it as everyone who joins later does, by a clone. `there`: it stands at an address already, empty, where all can reach it (r70). Before, a team could only begin in a folder of the founder's own machine. */
export async function foundTeam(w: Workshop, member: string, remote: string, there = false): Promise<Trust> {
  mustName(member);
  if (there && (remote.startsWith("-") || /^[A-Za-z0-9+.-]+::/.test(remote))) throw new TeamNo("address", "team init: this is no address that KILN fetches from");
  if (there && /:\/\/[^/@]*:[^/@]*@/.test(remote)) throw new TeamNo("address", "team init: leave the password out of the address. Git uses the access that this machine has already");
  if (there && existsSync(w.repoPath)) throw new TeamNo("not-empty", `team init: a folder of an earlier attempt stands at ${w.repoPath}. Look into it, move it away, and begin again`);
  if (!there && existsSync(remote) && readdirSync(remote).length > 0) throw new TeamNo("not-empty", `team init: ${remote} is not empty: a team is founded in a folder of its own`);
  const { pair: { publicKeyPem }, keep } = keyFor(w, member);
  if (!there) await init(remote);
  await clone(remote, w.repoPath);
  if (there && !(await isEmpty(w.repoPath))) { rmSync(w.repoPath, { recursive: true, force: true }); throw new TeamNo("not-empty", `team init: the repository at ${remote} is not empty. A team is founded in a repository of its own. If it is a team space already, join it: kiln team join`); }
  ensureSkeleton(w.repoPath);
  keep();
  writeMember(w.repoPath, member, { publicKeyPem, joinedAt: new Date().toISOString() });
  // r38 FR-030: the founder's first list of deciders needs no signatures, because nobody could give one yet
  writeRoadmapHead(w.repoPath, { deciders: [member], revoked: [], quorum: defaultQuorum(1), items: [], keys: { [member]: fingerprint(publicKeyPem)! } });
  writeRulesHead(w.repoPath, { rules: [] });
  const sent = await publish(w.repoPath, `genesis: ${member} founds the team space`), failed = notPublished(w.repoPath, sent);
  if (failed) throw new TeamNo("not-published", `team init: ${failed}`, { result: sent });
  // the founder made this state a moment ago on this machine: there is nothing to compare it with
  const p = publishedState(w.repoPath), trust = "problem" in p ? { refused: p.problem } : confirm(w.repoPath, stateCode(p.state), w.by);
  if ("refused" in trust) throw new Error(trust.refused);
  writeTeamConfig(w.configDir, remote, member);
  await record(w.hostDir, "team.member-joined", `member:${member}`, w.by, { memberId: member, decider: true });
  await record(w.hostDir, "team.trust-confirmed", "team", w.by, { deciders: [member], quorum: 1, keys: [shortKey(trust, member)] });
  return trust;
}
/** r38 FR-012: it grants nothing. The member's own file goes to the team at once, because nobody could admit somebody they cannot see; nothing else does, and nothing of the team counts here yet. */
export async function joinTeam(w: Workshop, member: string, remote: string): Promise<{ key: string }> {
  mustName(member);
  const { pair: { publicKeyPem }, keep } = keyFor(w, member);
  await clone(remote, w.repoPath);
  if (plainKind(w.repoPath, `members/${member}.json`) !== "nothing") throw new TeamNo("name-taken", `team join: the team space already has a member "${member}": join under another name (the copy at ${w.repoPath} can be deleted)`);
  keep();
  writeMember(w.repoPath, member, { publicKeyPem, joinedAt: new Date().toISOString() });
  const sent = await publish(w.repoPath, `${member} requests to join the team space`, { only: [`members/${member}.json`] }), failed = notPublished(w.repoPath, sent);
  if (failed) throw new TeamNo("not-published", `team join: ${failed}`, { result: sent });
  writeTeamConfig(w.configDir, remote, member);
  await record(w.hostDir, "team.member-joined", `member:${member}`, w.by, { memberId: member, decider: false });
  return { key: shortKey({ members: { [member]: publicKeyPem } } as unknown as TeamState, member) };
}
/** Takes the state shown as `code` as the one to go by, and no other. */
export async function trustTeam(t: Workshop, code: string): Promise<Trust> {
  const trust = take(confirm(t.repoPath, code, t.by), "not confirmed"), deciders = decidersOf(trust);
  await record(t.hostDir, "team.trust-confirmed", "team", t.by, { deciders, quorum: trust.roadmap.quorum, keys: deciders.map((id) => shortKey(trust, id)) });
  return trust;
}
/** What was agreed, back over what stands in the copy. It reaches the team with the next publication. */
export const restoreTeam = (t: Workshop): string[] => putBack(t.repoPath);

// ── fetching and publishing ──
export type Fetched = Exclude<SubscribeResult, { status: "accepted" }> | (Extract<SubscribeResult, { status: "accepted" }> & { roadmap: boolean; rules: boolean; /** What the factories took in, in words. */ took: string[] });
export async function fetchTeam(t: Here, keep?: Keep): Promise<Fetched> {
  const r = await subscribe(t.remote, t.repoPath, t.member, keep, checkPage);
  if (r.status !== "accepted") return r;
  await recordFound(t.hostDir, t.repoPath, t.by, r);
  const changed = (target: string): boolean => r.followed.some((c) => c.target === target);
  await record(t.hostDir, "team.subscribed", "team", t.by, { changed: { roadmap: changed("roadmap"), rules: changed("rules"), members: r.newMembers, claims: r.claimsChanged.added.length + r.claimsChanged.updated.length, requests: r.requestsAdded.length } });
  return { ...r, roadmap: changed("roadmap"), rules: changed("rules"), took: await takeInAt([...factoriesOf(t.configDir), ...(t.stores ?? [])], t.repoPath, t.by) };
}
/** Fetching for a publication is a fetch like any other: what it brings is checked and recorded, and somebody revoked meanwhile publishes nothing. */
const checking = (t: Here) => async (): Promise<string | undefined> => {
  const found = await accept(t.repoPath, t.member, checkPage);
  await recordFound(t.hostDir, t.repoPath, t.by, found);
  if (found.mismatches.length > 0) t.tell(mismatchText(found));
  return mayStillPublish(t.repoPath, t.member);
};
export interface Published { files: string[]; saved?: string; took: string[] }
/** Agreed by votes that came together here: no file of it stands in the team space yet. */
export const readyToPublish = (t: Here): void => { writeSteps(t.repoPath, needTrust(t.repoPath)); };
/** `null`: nothing was there to publish. */
export async function publishTeam(t: Here, o: { message?: string; keep?: Keep } = {}): Promise<Published | null> {
  readyToPublish(t);
  const check = checking(t), result = await publish(t.repoPath, o.message ?? `${t.member} publishes`, { keep: o.keep, check }), failed = notPublished(t.repoPath, result);
  if (failed) throw new TeamNo("not-published", failed, { result });
  if (result.status !== "pushed") return null;
  await record(t.hostDir, "team.published", "team", t.by, { published: result.files });
  // what was signed here and had not arrived is in force from now on
  const late = await accept(t.repoPath, t.member, checkPage), took: string[] = [];
  if (late.concepts.length > 0) {
    await recordFound(t.hostDir, t.repoPath, t.by, { ...late, mismatches: [] });
    if (writeSteps(t.repoPath, needTrust(t.repoPath)).length > 0) await publish(t.repoPath, `${t.member} publishes what was agreed`, { keep: o.keep, check });
    took.push(...(await takeInAt([...factoriesOf(t.configDir), ...(t.stores ?? [])], t.repoPath, t.by)));
  }
  return { files: result.files, ...(result.saved ? { saved: result.saved } : {}), took };
}

// ── knowledge ──
/** A page of a factory's knowledge base, as it would go to the team, or why it may not. */
export async function pageForTeam(t: Here, vault: string, page: string): Promise<{ file: string; text: string }> {
  needTrust(t.repoPath);
  const text = existsSync(join(vault, page)) ? readPlainFile(vault, page) : undefined, file = join("knowledge", page);
  if (text === undefined) throw new TeamNo("no-page", `knowledge publish: no such page "${page}" in the factory wiki`);
  // r61: what the bench and the concepts refuse to send, this one sent
  if (await pageIsRestricted(vault, page)) throw new TeamNo("restricted", `knowledge publish: "${page}" is restricted, so what it says cannot go to the team`);
  const secret = findSecretLike(text); if (secret) throw new TeamNo("secret", `knowledge publish: "${page}" holds what looks like a secret (${secret.pattern})`);
  // looked at before the page is written: a page inside an inner repository would only look published (R21)
  const inner = innerRepositories(t.repoPath).filter((d) => file.startsWith(`${d}/`)); if (inner.length > 0) throw new TeamNo("inner", innerText(t.repoPath, inner), { folders: inner });
  return { file, text };
}
/** One act: the page is written into the team space and published, and nothing else that is pending goes along. `false`: the team has it already, word for word. */
export async function publishPage(t: Here, o: { vault: string; page: string; feature: string; keep?: Keep }): Promise<boolean> {
  const { file, text } = await pageForTeam(t, o.vault, o.page);
  writePlainFile(t.repoPath, file, text);
  const result = await publish(t.repoPath, `${t.member} publishes "${o.page}" (feature "${o.feature}") to team knowledge`, { only: [file], keep: o.keep, check: checking(t) }), failed = notPublished(t.repoPath, result);
  if (failed) throw new TeamNo("not-published", `knowledge ${failed}`, { result });
  if (result.status === "nothing-pending") return false;
  await record(t.hostDir, "team.knowledge-published", "team", t.by, { feature: o.feature, page: o.page });
  return true;
}

// ── proposals and signatures ──
/** Whoever proposes a change supports it: their signature is given with it. */
export function proposeHead(t: Here, target: "roadmap" | "rules", content: RoadmapHead | RulesHead, before = "propose refused"): string {
  const { proposalId } = take(propose(t.repoPath, target, content, t.member), before);
  take(vote(t.repoPath, proposalId, t.member, keyOf(t)), before);
  return proposalId;
}
/** Puts a proposal in force that enough deciders have signed, and says how it stands. */
export async function settle(t: Here, proposalId: string): Promise<QuorumOutcome> {
  const outcome = checkQuorum(t.repoPath, proposalId); if (outcome.status !== "effective") return outcome;
  const before = needTrust(t.repoPath).roadmap.revoked, roadmap = outcome.proposal.target === "roadmap";
  apply(t.repoPath, outcome);
  await record(t.hostDir, roadmap ? "team.roadmap-changed" : "team.rules-changed", "team", t.by, { proposalId, contentDigest: contentDigest(outcome.proposal.content), signedBy: outcome.signedBy });
  if (roadmap) for (const id of needTrust(t.repoPath).roadmap.revoked.filter((x) => !before.includes(x))) await record(t.hostDir, "team.key-revoked", `member:${id}`, t.by, { memberId: id });
  return outcome;
}
/** `shown`: the digest of the content that the person read. */
export async function signProposal(t: Here, target: "roadmap" | "rules", proposalId: string, shown?: string): Promise<QuorumOutcome> {
  const p = readProposal(t.repoPath, proposalId); if (!p || p.target !== target) throw new TeamNo("no-proposal", `no open ${target} proposal "${proposalId}" in ${t.repoPath}`);
  take(vote(t.repoPath, proposalId, t.member, keyOf(t), Date.now, shown), "vote refused");
  const outcome = await settle(t, proposalId);
  if (outcome.status !== "effective") await record(t.hostDir, "team.roadmap-vote", `proposal:${proposalId}`, t.by, { proposalId, by: t.member });
  return outcome;
}
/** The roadmap as it would be with somebody made a decider, or with their key no longer counting. The majority is counted anew; who wants another number proposes that. */
export function headWith(trust: TeamState, action: "admit" | "revoke", member: string): RoadmapHead {
  if (!own(trust.members, member)) throw new TeamNo("no-member", `"${member}" is not known here: they "kiln team join" first, and you "kiln team subscribe"`);
  const head = trust.roadmap, deciders = action === "admit" ? [...new Set([...head.deciders, member])] : head.deciders, revoked = action === "revoke" ? [...new Set([...head.revoked, member])] : head.revoked; // a revoked decider stays on the list: only `revoked` counts
  return { ...head, deciders, revoked, quorum: defaultQuorum(deciders.filter((id) => !revoked.includes(id)).length) };
}
export async function changeMember(t: Here, action: "admit" | "revoke", member: string): Promise<{ proposalId: string; outcome: QuorumOutcome }> {
  const proposalId = proposeHead(t, "roadmap", headWith(needTrust(t.repoPath), action, member), `members ${action} refused`);
  return { proposalId, outcome: await settle(t, proposalId) };
}

// ── claims ──
export const actsOf = (t: Pick<Here, "repoPath">): Acts => acceptedActs(t.repoPath, needTrust(t.repoPath));
/** What ran out while nobody looked. A workshop can end only its own, because it has to sign for it; the event says that nobody gave it up. */
export async function endOldClaims(t: Here): Promise<void> {
  for (const c of actsOf(t).claims) if (c.workshop === t.member && !c.releasedAt && isClaimExpired(c, Date.now())) { releaseClaim(t.repoPath, c.claimId, keyOf(t)); await record(t.hostDir, "team.claim-expired", `claim:${c.claimId}`, t.by, { claimId: c.claimId }); }
}
export async function claimItem(t: Here, itemId: string, claimId = `${itemId}-${t.member}-${Date.now()}`): Promise<string> {
  const r = take(makeClaim(t.repoPath, claimId, itemId, t.member, keyOf(t), Date.now, actsOf(t).claims), "claim make refused");
  await record(t.hostDir, "team.claim-made", `claim:${r.claimId}`, t.by, { claimId: r.claimId, itemId, by: t.member });
  return r.claimId;
}
/** A path that the rules protect makes the claim exclusive, and is refused when somebody else has an exclusive claim under the same rule. Any other overlap is only named: the two talk to each other. */
export async function narrowClaim(t: Here, claimId: string, paths: string[]): Promise<{ kind: Claim["kind"]; overlaps: Claim[] }> {
  const claims = actsOf(t).claims, mine = claims.find((c) => c.claimId === claimId), now = Date.now();
  if (!mine) throw new TeamNo("no-claim", `no claim "${claimId}" in ${t.repoPath}`);
  if (mine.workshop !== t.member) throw new TeamNo("not-yours", `claim "${claimId}" is ${mine.workshop}'s: only they can change it`);
  // two files beside each other are no overlap by themselves; what counts is that both fall under the same rule
  const rules = needTrust(t.repoPath).rules.rules.filter((r): r is Extract<TeamRule, { kind: "protected-path" }> => r.kind === "protected-path").map((r) => r.path).filter((p) => paths.some((x) => patternsOverlap(x, p)));
  const kind = rules.length > 0 ? "exclusive" as const : "advisory" as const, others = claims.filter((c) => c.claimId !== claimId && c.workshop !== t.member);
  const holder = others.find((c) => c.kind === "exclusive" && !c.releasedAt && !isClaimExpired(c, now) && c.paths.some((x) => rules.some((p) => patternsOverlap(x, p))));
  if (holder) throw new TeamNo("held", `claim refine refused: path already held exclusively by workshop "${holder.workshop}"'s own claim "${holder.claimId}"`, { holder: holder.workshop });
  take(refineClaim(t.repoPath, claimId, paths, kind, keyOf(t)), "claim refine refused");
  await record(t.hostDir, "team.claim-refined", `claim:${claimId}`, t.by, { claimId, by: t.member, kind, paths });
  const overlaps = overlapsWith(others, paths, now);
  if (overlaps.length > 0) await record(t.hostDir, "team.overlap-detected", `item:${mine.itemId}`, t.by, { itemId: mine.itemId, claimIds: [claimId, ...overlaps.map((c) => c.claimId)] });
  return { kind, overlaps };
}
export async function dropClaim(t: Here, claimId: string): Promise<void> {
  const holder = actsOf(t).claims.find((c) => c.claimId === claimId)?.workshop;
  if (holder === undefined) throw new TeamNo("no-claim", `claim release refused: no claim "${claimId}"`);
  if (holder !== t.member) throw new TeamNo("not-yours", `claim "${claimId}" is ${holder}'s: only they can release it`);
  take(releaseClaim(t.repoPath, claimId, keyOf(t)), "claim release refused");
  await record(t.hostDir, "team.claim-released", `claim:${claimId}`, t.by, { claimId, by: t.member });
}

// ── requests ──
/** An opinion that was asked for and never given. It is closed as a revoked one is, so that it is found only once; the event says which of the two it was. */
export async function endOldRequests(t: Here): Promise<void> {
  const acts = actsOf(t);
  for (const r of acts.requests) if (r.from === t.member && r.kind === "opinion" && isRequestExpired(r, Date.now()) && !acts.responses.has(r.requestId)) { revoke(t.repoPath, r.requestId, t.member, keyOf(t), Date.now, false); await record(t.hostDir, "team.request-expired", `request:${r.requestId}`, t.by, { requestId: r.requestId }); }
}
/** That it was received is recorded by the workshop that receives it, with its own fetch. */
export async function sendTeamRequest(t: Here, o: { kind: RequestKind; to: string; feature: string; gateId?: string; scope?: "gate" | "feature"; expiresAt?: string; requestId?: string }): Promise<string> {
  // what is not said is left out: a signature is over JSON, which knows no `undefined`
  const input: SendRequestInput = { requestId: o.requestId ?? `${o.kind}-${o.feature}-${o.to}-${Date.now()}`, kind: o.kind, from: t.member, to: o.to, feature: o.feature, ...(o.gateId ? { gateId: o.gateId } : {}), ...(o.scope ? { scope: o.scope } : {}), ...(o.expiresAt ? { expiresAt: o.expiresAt } : {}) };
  const r = take(sendRequest(t.repoPath, input, keyOf(t)), "request send refused");
  await record(t.hostDir, "team.request-sent", `request:${r.requestId}`, t.by, { requestId: r.requestId, kind: o.kind, from: t.member, to: o.to });
  return r.requestId;
}
export async function answerRequest(t: Here, requestId: string, decision: string): Promise<void> {
  if (!actsOf(t).requests.some((r) => r.requestId === requestId)) throw new TeamNo("no-request", `request respond refused: no request "${requestId}" that its sender signed`);
  take(respond(t.repoPath, requestId, t.member, decision, keyOf(t)), "request respond refused");
  await record(t.hostDir, "team.response-signed", `request:${requestId}`, t.by, { requestId, by: t.member, decision });
}
export async function takeBackRequest(t: Here, requestId: string): Promise<void> {
  take(revoke(t.repoPath, requestId, t.member, keyOf(t), Date.now, actsOf(t).responses.has(requestId)), "request revoke refused");
  await record(t.hostDir, "team.request-revoked", `request:${requestId}`, t.by, { requestId, by: t.member });
}

export const teamItem = (t: Pick<Here, "repoPath">, id: string): TeamRoadmapItem => { const i = needTrust(t.repoPath).roadmap.items.find((x) => x.id === id); if (!i) throw new TeamNo("no-item", `no team-roadmap item "${id}" in ${t.repoPath}`); return i; };
export type { PublishResult };
