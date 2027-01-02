// r61 T048 to T050, T052 (FR-011, FR-040 to FR-042): what the page Team space shows and does. Every act is one of `team-acts.ts`, which the terminal calls too. Looking changes nothing: nothing is trusted, fetched or ended by opening a page.
// The team space holds what other people wrote. What counts here is what this workshop accepted (`trust.ts`); the rest is shown as what somebody says, as text.
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { readPlainFile } from "#durable/plain-path.ts";
import { rowsInOrder } from "#director/roadmap/versions.ts";
import { listPages } from "#knowledge/find.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { restrictedIn } from "#record/config/restricted.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import type { Route } from "#server/http.ts";
import { featuresOf } from "#server/records.ts";
import { ADVISORY_EXPIRE_MS, isExpired as claimIsOver, isStale, overlapsWith, patternsOverlap, type Claim } from "#team/claims.ts";
import { isConceptProposal } from "#team/concepts.ts";
import { clone, innerRepositories, lastPublications, linksIn, pendingFiles, TeamGitError, theirsOf, unattended, unpushedFiles, type Keep } from "#team/git.ts";
import { defaultPrivateKeyPath } from "#team/keys.ts";
import { checkQuorum, defaultQuorum, PROPOSAL_EXPIRY_MS } from "#team/quorum.ts";
import { contentDigest, headProblem, isName, listProposals, listVotes, readJson, readProposal, type Proposal, type RoadmapHead, type RulesHead, type TeamRoadmapItem, type TeamRule } from "#team/repository.ts";
import { isActiveGrant, isExpired as requestIsOver, type Request, type RequestKind, type RequestResponse } from "#team/requests.ts";
import { decidersOf, isRevoked, needTrust, NotConfirmed, own, publishedState, readTrust, sameTeam, shortKey, stateCode, type TeamState, type Trust } from "#team/trust.ts";
import { digestOf } from "./bench-views.ts";
import { Fault, twice } from "./confirm.ts";
import { factoryHome } from "./factory-home.ts";
import { lines } from "./policy-words.ts";
import { actsOf, answerRequest, claimItem, dropClaim, endOldClaims, endOldRequests, fetchTeam, foundTeam, headWith, joinTeam, keyStands, narrowClaim, pageForTeam, proposeHead, publishPage, publishTeam, readyToPublish, restoreTeam, sendTeamRequest, settle, signProposal, takeBackRequest, teamItem, TeamNo, trustTeam, type Here, type Workshop } from "./team-acts.ts";
import { changeWords, fileWords, isGrant, KINDS, named, peopleOf, plain, ruleWords, saidPlainly, standingWords, wholeChange } from "./team-words.ts";
import { act, look, only, query, text, type Fields } from "./web-acts.ts";

export interface TeamDeps { hostDir: string; configDir: string; me: () => string; /** The factories of this workshop. `store`: where its record is. */ factories: () => { id: string; name: string; store: string }[]; changed: () => void; now?: () => number }
const MOST_SHOWN = 20_000, bad = (field: string, m: string): Fault => new Fault(400, m, { field }), gone = (m = "it is not there any more"): Fault => new Fault(409, m, { stale: true });
/** A password in an address would be kept in the settings and shown on this page. */
const withoutPassword = (said: string): string => said.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]*@/gi, "$1");

export class TeamService {
  private readonly d: TeamDeps;
  private turn: Promise<unknown> = Promise.resolve();
  constructor(d: TeamDeps) { this.d = d; }
  private now(): number { return (this.d.now ?? Date.now)(); }
  private workshop(): Workshop { return { hostDir: this.d.hostDir, configDir: this.d.configDir, repoPath: join(this.d.hostDir, "team-space"), by: this.d.me() }; }
  private config(): { member: string; remote: string } | null { const t = readTeamConfig(this.d.configDir); return t ? { member: String(t.memberId), remote: String(t.remote) } : null; }
  private here(): Here { const c = this.config(); if (!c) throw new Fault(409, "this workshop is in no team yet", { stale: true }); return { ...this.workshop(), ...c, tell: () => { /* the page shows what is not used, each time it is opened */ }, stores: this.d.factories().map((f) => f.store) }; }
  private there(t: Here): Here { if (!existsSync(t.repoPath)) throw new Fault(409, "there is no copy of the team space on this machine. Fetch it first", { stale: true }); return t; }

  // ── reading ──
  async page(): Promise<object> {
    const c = this.config(), w = this.workshop();
    if (!c) return { state: "none", name: this.d.me().replace(/^human@/, ""), folder: `${w.repoPath}.git`, left: existsSync(w.repoPath) };
    const base = { member: c.member, remote: plain(withoutPassword(c.remote)) }; if (!existsSync(w.repoPath)) return { state: "no copy", ...base };
    let trust: Trust | undefined; try { trust = readTrust(w.repoPath); } catch { return { state: "damaged", ...base }; }
    const p = publishedState(w.repoPath), fetched = this.fetched(w.repoPath), asSaid = "problem" in p ? { problem: saidPlainly(p.problem) } : this.said(p.state);
    if (!trust) return { state: "not trusted", ...base, fetched, says: asSaid };
    const t = this.here(), acts = actsOf(t), now = this.now(), mine = (who: string): boolean => who === c.member, claims = acts.claims.filter((x) => !x.releasedAt && !claimIsOver(x, now)), requests = acts.requests.filter((r) => !r.revokedAt), proposals = this.proposals(t, trust), asks = this.waiting(t, trust), here = await this.taken(trust.roadmap.items);
    const grants = requests.filter((r) => mine(r.from) && isActiveGrant(r, acts.responses.get(r.requestId), now));
    return {
      state: "in use", ...base, fetched, left: isRevoked(trust, c.member), decides: decidersOf(trust).includes(c.member), needs: trust.roadmap.quorum, people: peopleOf(trust).map((x) => ({ ...x, you: mine(x.id) })), code: stateCode(trust), trusted: { by: trust.confirmedBy.replace(/^human@/, ""), at: trust.confirmedAt },
      waits: { proposals: proposals.filter((x) => x.yours), requests: asks }, signed: proposals.filter((x) => !x.yours),
      roadmap: trust.roadmap.items.map((i) => { const by = claims.filter((x) => x.itemId === i.id); return { id: i.id, name: named(i.short), needs: i.deps.map((d) => named(trust.roadmap.items.find((x) => x.id === d)?.short ?? d)), deps: i.deps, owner: i.owner ? named(i.owner) : null, ownerId: i.owner ?? null, candidate: i.candidate ? changeWords({ ...trust, roadmap: { ...trust.roadmap, items: [] } }, { target: "roadmap", content: { ...trust.roadmap, items: [i] } }).says.slice(1) : null, who: by.map((x) => ({ name: named(x.workshop), you: mine(x.workshop) })), here: here.get(i.id) ?? [] }; }),
      claims: claims.map((x) => this.claim(x, claims, trust, c.member)), asked: requests.filter((r) => mine(r.from)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => this.request(r, acts.responses.get(r.requestId), c.member)),
      grants: grants.map((r) => ({ name: named(r.to), feature: named(r.feature), until: r.expiresAt ?? null })), rules: trust.rules.rules.map((r, n) => ({ n, says: ruleWords(r), seen: digestOf(JSON.stringify(r)) })), unsent: (await this.unsent(t, trust)).map((f) => f.what), notUsed: trust.notUsed.map((m) => saidPlainly(m)),
      other: "problem" in p ? { problem: asSaid } : sameTeam(p.state, trust) ? null : { says: asSaid, lines: [...wholeChange(trust, { target: "roadmap", content: p.state.roadmap }), ...wholeChange(trust, { target: "rules", content: p.state.rules })].some((l) => l.cls !== null) ? { roadmap: wholeChange(trust, { target: "roadmap", content: p.state.roadmap }), rules: wholeChange(trust, { target: "rules", content: p.state.rules }) } : null, keys: Object.keys(p.state.members).filter((id) => own(trust!.members, id) !== undefined && shortKey(p.state, id) !== shortKey(trust!, id)).map((id) => named(id)) },
      lately: (await lastPublications(w.repoPath, 5)).map((x) => ({ at: x.at, words: named(x.words) })), pages: (await listPages([{ scope: "team", path: join(w.repoPath, "knowledge") }]).catch(() => [])).length, factories: this.d.factories().map(({ id, name }) => ({ id, name })),
    };
  }
  private said(s: TeamState): object { return { people: peopleOf(s), needs: s.roadmap.quorum, of: decidersOf(s).length, features: s.roadmap.items.length, rules: s.rules.rules.map(ruleWords), concepts: Object.keys(s.concepts ?? {}).sort().map((x) => named(x)), code: stateCode(s) }; }
  private fetched(repoPath: string): number | null { for (const f of ["FETCH_HEAD", "HEAD"]) { const s = statSync(join(repoPath, ".git", f), { throwIfNoEntry: false }); if (s) return s.mtimeMs; } return null; }
  /** Which features of the team this workshop's own factories have, and how far. A record that cannot be read says nothing. */
  private async taken(items: TeamRoadmapItem[]): Promise<Map<string, { factory: string; name: string; now: string }[]>> {
    const out = new Map<string, { factory: string; name: string; now: string }[]>(); if (items.length === 0) return out;
    await Promise.all(this.d.factories().map(async (f) => { try { const rows = (await rowsInOrder(f.store)).filter((r) => (r as { teamSourceId?: string }).teamSourceId !== undefined); if (rows.length === 0) return; const at = new Map((await featuresOf(f.store, this.d.me())).map((l) => [l.feature, l.now])); for (const r of rows) { const id = (r as { teamSourceId?: string }).teamSourceId!; out.set(id, [...(out.get(id) ?? []), { factory: f.id, name: f.name, now: at.get(r.id!) ?? "is planned" }]); } } catch { /* it is not running and never ran, or its record is in use */ } }));
    return out;
  }
  private claim(c: Claim, all: Claim[], trust: Trust, me: string): object {
    const with_ = overlapsWith(all.filter((x) => x.claimId !== c.claimId && x.workshop !== c.workshop), c.paths, this.now());
    return { id: c.claimId, item: named(trust.roadmap.items.find((i) => i.id === c.itemId)?.short ?? c.itemId), by: named(c.workshop), you: c.workshop === me, paths: c.paths.map(plain), alone: c.kind === "exclusive", ends: Date.parse(c.renewedAt) + (c.kind === "exclusive" ? 48 * 3_600_000 : ADVISORY_EXPIRE_MS), quiet: isStale(c, this.now()), overlaps: c.workshop === me ? with_.map((x) => ({ by: named(x.workshop), paths: both(x.paths, c.paths) })) : [] };
  }
  private request(r: Request, a: RequestResponse | undefined, me: string): { id: string; [k: string]: unknown } {
    const over = !a && requestIsOver(r, this.now()), closed = r.expiresAt !== undefined && this.now() >= Date.parse(r.expiresAt);
    return { id: r.requestId, kind: r.kind, asks: KINDS[r.kind].ask, what: KINDS[r.kind].what, grant: isGrant(r.kind), from: named(r.from), to: named(r.to), you: r.to === me, feature: named(r.feature), gate: r.gateId ? named(r.gateId) : null, scope: r.scope ?? null, until: r.expiresAt ?? null, at: r.createdAt, ends: r.kind === "opinion" ? Date.parse(r.createdAt) + ADVISORY_EXPIRE_MS : null, over: over || closed, answer: a ? { text: plain(a.decision), yes: r.kind === "opinion" ? null : a.decision === "approve", at: a.respondedAt } : null, digest: digestOf(JSON.stringify(r)) };
  }
  private waiting(t: Here, trust: Trust): object[] { const acts = actsOf(t); return isRevoked(trust, t.member) ? [] : acts.requests.filter((r) => r.to === t.member && !r.revokedAt && !acts.responses.has(r.requestId)).map((r) => this.request(r, undefined, t.member)).filter((r) => !r.over); }
  private proposals(t: Here, trust: Trust): { id: string; title: string; by: string; at: string; signed: number; needed: number; yours: boolean; asked: string[] }[] {
    return listProposals(t.repoPath).flatMap((id) => {
      const p = readProposal(t.repoPath, id); if (!p || isConceptProposal(p)) return []; const o = checkQuorum(t.repoPath, id, () => this.now(), trust); if (o.status !== "pending") return [];
      return [{ id, title: changeWords(trust, p).title, by: named(p.proposedBy), at: p.proposedAt, signed: o.signedBy.length, needed: o.needed, yours: o.asked.includes(t.member), asked: o.asked.map((x) => named(x)) }];
    });
  }
  /** For Needs you: what waits for a signature or an answer, and where. What cannot be read asks nothing. */
  asked(): { text: string; about: string; to: string; since: number }[] {
    try {
      const c = this.config(), w = this.workshop(), trust = c && existsSync(w.repoPath) ? readTrust(w.repoPath) : undefined; if (!trust) return []; const t = this.here();
      return [...this.proposals(t, trust).filter((p) => p.yours).map((p) => ({ text: `${p.by} proposes ${p.title}`, about: `${p.signed} of ${p.needed} signatures`, to: `/team#/proposal/${encodeURIComponent(p.id)}`, since: Date.parse(p.at) || 0 })),
        ...(this.waiting(t, trust) as { id: string; from: string; asks: string; feature: string; at: string }[]).map((r) => ({ text: `${r.from} ${r.asks} ${r.feature}`, about: "A yes, a no or your opinion", to: `/team#/request/${encodeURIComponent(r.id)}`, since: Date.parse(r.at) || 0 }))];
    } catch { return []; }
  }
  /** All that a signature is over. */
  private seenOf(p: Proposal): string { return contentDigest({ id: p.id, target: p.target, base: p.base, content: p.content, proposedBy: p.proposedBy, proposedAt: p.proposedAt }); }
  private mustProposal(t: Here, id: string): Proposal { const p = isName(id) ? readProposal(t.repoPath, id) : undefined; if (!p || isConceptProposal(p)) throw new Fault(404, "there is no such proposal in the team space", { stale: true }); return p; }
  async proposal(id: string): Promise<object> {
    const t = this.there(this.here()), trust = needTrust(t.repoPath), p = this.mustProposal(t, id), o = checkQuorum(t.repoPath, id, () => this.now(), trust), votes = listVotes(t.repoPath, id), signed = "signedBy" in o ? o.signedBy : [], inForce = (p.target === "roadmap" ? trust.roadmap : trust.rules).from === id;
    const base = { id, target: p.target, by: named(p.proposedBy), you: p.proposedBy === t.member, at: p.proposedAt, lapses: Date.parse(p.proposedAt) + PROPOSAL_EXPIRY_MS, digest: this.seenOf(p), state: inForce ? "in force" : o.status, stands: inForce ? "It is in force." : plain(standingWords(o)), signatures: signed.map((m) => ({ name: named(m), you: m === t.member, at: votes.get(m)?.votedAt ?? null })), missing: o.status === "pending" ? o.asked.map((x) => named(x)) : [], needed: trust.roadmap.quorum, of: decidersOf(trust).length };
    if (inForce || o.status === "void" && headProblem(p.target as "roadmap" | "rules", p.content)) return { ...base, title: "a change of the team", says: [], lines: [], can: false };
    const { title, says } = changeWords(trust, p); return { ...base, title, says, lines: wholeChange(trust, p), can: o.status === "pending" && o.asked.includes(t.member), completes: o.status === "pending" && o.signedBy.length + 1 >= o.needed };
  }
  /** What stands here and has not reached the team. */
  private async unsent(t: Here, trust: TeamState): Promise<{ file: string; what: string; text: string; cut: boolean; /** Also of what is too long to be shown. */ whole: string }[]> {
    const all = [...new Set([...(await pendingFiles(t.repoPath)), ...(await unpushedFiles(t.repoPath))])].sort();
    return all.map((file) => { const text = readPlainFile(t.repoPath, file), what = this.fileSaid(t, trust, file); return { file: plain(file), what: text === undefined ? `${what}, which is taken away` : what, text: plain((text ?? "").slice(0, MOST_SHOWN)), cut: (text ?? "").length > MOST_SHOWN, whole: digestOf([file, text ?? null]) }; });
  }
  private fileSaid(t: Here, trust: TeamState, file: string): string {
    return fileWords(file, file.endsWith(".json") ? readJson(t.repoPath, file) : undefined, t.member, (id) => { const p = readProposal(t.repoPath, id); if (!p || isConceptProposal(p)) return p ? "a shared concept" : undefined; return headProblem(p.target as "roadmap" | "rules", p.content) ? undefined : changeWords(trust, p).title; });
  }
  /** Both sides of what cannot go on by itself. `digest`: exactly these two, so nobody chooses between others. */
  private async conflict(t: Here, files: string[]): Promise<{ files: object[]; digest: string }> {
    const trust = needTrust(t.repoPath), both = await Promise.all(files.map(async (file) => { const mine = readPlainFile(t.repoPath, file) ?? "", theirs = (await theirsOf(t.repoPath, file))?.toString("utf8") ?? ""; return { file, mine, theirs }; }));
    return { files: both.map((b) => ({ file: plain(b.file), what: this.fileSaid(t, trust, b.file), lines: lines(plain(b.mine.slice(0, MOST_SHOWN)), plain(b.theirs.slice(0, MOST_SHOWN))) })), digest: digestOf(both) };
  }
  /** The knowledge base of a factory: beside its record when `kiln init` made it, otherwise its owner says where. */
  private async vaultOf(id: string): Promise<{ store: string; name: string; vault: string }> {
    const f = this.d.factories().find((x) => x.id === id); if (!f) throw new Fault(404, "there is no such factory in this workshop", { field: "factory" });
    let vault: string | undefined; try { vault = factoryHome(f.store)?.vault; } catch { /* its copy of the code is gone; its pages may still be asked for */ }
    if (vault === undefined) { const c = await connect(channelSocketPath(f.store)).catch(() => undefined); try { const about = c && (await c.bench.about()); if (about && !("refused" in about)) vault = about.vaults.factory; } finally { c?.close(); } }
    if (vault === undefined) throw new Fault(503, `KILN only knows where the pages of ${f.name} are while it runs. Start it first`, { field: "factory" }); return { store: f.store, name: f.name, vault };
  }
  async pages(id: string): Promise<object> {
    const f = await this.vaultOf(id), closed = new Set((await restrictedIn(f.vault)).paths);
    return { pages: (await listPages([{ scope: "factory", path: f.vault }])).map((p) => ({ path: p.path, title: named(p.title), closed: closed.has(p.path) })), features: (await featuresOf(f.store, this.d.me()).catch(() => [])).map((l) => ({ id: l.feature, name: named(l.name) })) };
  }
  /** Which features and gates a request can be about, by the names a person knows. */
  async subjects(): Promise<object> {
    const all = await Promise.all(this.d.factories().map(async (f) => (await featuresOf(f.store, this.d.me()).catch(() => [])).filter((l) => l.ended === null).map((l) => ({ id: l.feature, name: named(l.name), factory: f.name, gate: l.gateId }))));
    return { features: all.flat() };
  }
  async check(): Promise<object> { const t = this.there(this.here()), inner = innerRepositories(t.repoPath), links = await linksIn(t.repoPath); return { inner: inner.map(plain), links: links.map(plain) }; }

  // ── founding, joining, trusting ──
  private name(a: Fields): string { const n = text(a, "name", 200, true, "give the name that the team shall see")!.trim(); if (!isName(n)) throw bad("name", "a name has letters without accents, digits and . _ @ + - only, and no spaces"); return n; }
  private path(said: string): string { return said.startsWith("~/") ? join(homedir(), said.slice(2)) : said; }
  private address(a: Fields): string {
    const s = this.path(text(a, "address", 1000, true, "name the address of the team’s repository")!.trim());
    if (/^-|^[A-Za-z0-9+.-]+::|[\p{Cc}\p{Cf}]/u.test(s)) throw bad("address", "this is no address that KILN fetches from"); const user = /^[a-z][a-z0-9+.-]*:\/\/([^/@]*)@/i.exec(s)?.[1] ?? ""; if (user.includes(":") || user.length > 30 || findSecretLike(user)) throw bad("address", "leave the password out of the address. Git uses the access that this machine has already");
    if (!isAbsolute(s) && !/^(?:https?|ssh|git|file):\/\//i.test(s) && !/^[^/\s:]+:[^\s]+$/.test(s)) throw bad("address", "write the whole address, or the whole path of a folder on this machine"); return s;
  }
  /** Nothing half done stays: what this attempt made is taken away again when it fails, so that the next one can begin. */
  private async afresh<T>(member: string, go: () => Promise<T>, made?: string): Promise<T> {
    if (this.config()) throw gone("this workshop is in a team already"); const { repoPath, hostDir } = this.workshop(), key = defaultPrivateKeyPath(member), shared = made !== undefined && !existsSync(made); mkdirSync(hostDir, { recursive: true });
    if (existsSync(repoPath)) throw new Fault(409, `a folder of an earlier attempt stands at ${repoPath}. Look into it, move it away, and begin again`); const stands = keyStands(this.workshop(), member); if (stands === "taken") throw bad("name", `this machine has a key for “${named(member)}” already, from another team or another workshop. Choose another name`);
    try { return await go(); } catch (e) { if (!this.config()) { rmSync(repoPath, { recursive: true, force: true }); if (stands === "none") rmSync(key, { force: true }); if (shared) rmSync(made, { recursive: true, force: true }); } throw e; }
  }
  private async found(a: Fields): Promise<object> {
    only(a, ["name", "folder"]); const member = this.name(a), w = this.workshop(), said = text(a, "folder", 1000, false)?.trim(), at = said ? resolve(this.path(said)) : `${w.repoPath}.git`; if (said && !isAbsolute(this.path(said))) throw bad("folder", "write the whole path of the folder, from the start of the disk");
    return this.afresh(member, () => twice(a, { title: "Found a team here?", says: [`The shared repository is made in ${plain(at)}. Whoever joins needs access to that folder, or to where you copy it.`, `You are “${member}” in it, and the only one who decides, until you let somebody else decide too.`, `${keyStands(w, member) === "own" ? "You sign with the key that setup made for you on this machine" : "KILN makes a key for you on this machine"}. Only its public half goes into the repository.`] }, [member, at], async () => { await foundTeam(w, member, at); return { done: "found" }; }), at);
  }
  /** What stands at an address, without joining: a copy beside the team space, taken away again. */
  private async lookAt(address: string): Promise<{ state: TeamState } | { problem: string }> {
    mkdirSync(this.d.hostDir, { recursive: true }); const dir = mkdtempSync(join(this.d.hostDir, "team-look-"));
    try { await clone(address, join(dir, "copy")); return publishedState(join(dir, "copy")); } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  private async join(a: Fields): Promise<object> {
    only(a, ["name", "address"]); const member = this.name(a), address = this.address(a), w = this.workshop();
    return this.afresh(member, async () => {
      const p = await this.lookAt(address); if ("problem" in p) throw new Fault(422, `there is no team space at this address that KILN can use: ${saidPlainly(p.problem)}`, { field: "address" }); const s = p.state; if (own(s.members, member) !== undefined || Object.keys(s.members).some((id) => id.toLowerCase() === member.toLowerCase())) throw bad("name", `somebody is called “${member}” there already. Choose another name`);
      const people = peopleOf(s).filter((x) => !x.revoked);
      return twice(a, { title: `Join as “${member}”?`, says: [`The team says it has ${people.length === 1 ? "one member" : `${people.length} members`}: ${people.map((x) => `${x.name}${x.decides ? " (decides)" : ""}`).join(", ")}.`, `What leaves now: your name “${member}” and the public half of ${keyStands(w, member) === "own" ? "your key" : "a new key"}. They can see it at once, and nobody can take it back.`, "Joining grants you nothing. Those who decide there have to let you decide too.", "Nothing of the team counts here yet. That is the next step."] }, [member, address, stateCode(s)], async () => { const { key } = await joinTeam(w, member, address); return { done: "join", key }; });
    });
  }

  // ── acts ──
  private async bring(a: Fields): Promise<object> {
    only(a, ["keep", "seen"]); const t = this.here(), keep = this.keep(a), had = existsSync(t.repoPath);
    if (keep) await this.sameConflict(t, a);
    const r = await fetchTeam(t, keep); if (r.status === "conflict") throw await this.sides(t, r.files); const saved = r.saved ? { saved: plain(r.saved) } : {}; if (r.status === "unconfirmed") return { done: had ? "fetch" : "copy", ...saved, news: [] };
    const many = (n: number, one: string, more: string): string[] => (n === 0 ? [] : [n === 1 ? `one ${one}` : `${n} ${more}`]);
    return { done: "fetch", ...saved, news: [...(r.roadmap ? ["the team roadmap changed"] : []), ...(r.rules ? ["the rules changed"] : []), ...many(r.newMembers.length, "new member", "new members"), ...many(r.claimsChanged.added.length + r.claimsChanged.updated.length, "claim", "claims"), ...many(r.requestsAdded.length, "new request", "new requests"), ...r.concepts.map(({ step }) => (step.kind === "version" ? `${named(step.concept)}, version ${step.version}, was agreed` : `${named(step.concept)} belongs to ${named(step.owner)} now`))] };
  }
  private keep(a: Fields): Keep | undefined { if (a.keep === undefined) return undefined; if (a.keep !== "mine" && a.keep !== "theirs") throw bad("keep", "say whether yours or the team’s goes on"); if (typeof a.seen !== "string") throw new Fault(400, "look at both sides first"); return a.keep; }
  private async sides(t: Here, files: string[]): Promise<Fault> { return new Fault(409, "you and the team changed the same thing. Nothing was touched", { conflict: await this.conflict(t, files) }); }
  /** A choice between two texts is about the two that were shown. */
  private async sameConflict(t: Here, a: Fields): Promise<string[]> { const r = await fetchTeam(t); if (r.status !== "conflict") return []; if ((await this.conflict(t, r.files)).digest !== a.seen) throw await this.sides(t, r.files); return r.files; }
  private notSent(t: Here) { return async (e: unknown): Promise<never> => { const r = e instanceof TeamNo && e.code === "not-published" ? (e.more as { result?: { status: string; files?: string[]; folders?: string[]; detail?: string } }).result : undefined; if (!r) throw e; if (r.status === "conflict" && r.files!.length > 0) throw await this.sides(t, r.files!); if (r.status === "inner-repository") throw new Fault(422, `${r.folders!.map(plain).join(", ")} is a git repository of its own inside the team space, so its pages cannot reach the team. Move its .git folder away first`); throw new Fault(422, r.status === "conflict" ? "the team space keeps changing, or it does not take this change. What is yours stays here. Try again in a moment" : saidPlainly(r.detail ?? "it did not arrive")); }; }
  private async publish(a: Fields): Promise<object> {
    only(a, ["keep", "seen"]); const t = this.there(this.here()), trust = needTrust(t.repoPath), keep = this.keep(a); if (isRevoked(trust, t.member)) throw new Fault(403, "you are not in this team any more, so nothing of yours goes to it");
    // a choice between two texts is no yes to whatever else would leave with it: that is shown again, as it is by now
    const both = keep ? await this.sameConflict(t, a) : [], o = both.length > 0 ? { keep } : {}, go = async (): Promise<object> => { const r = await publishTeam(t, o).catch(this.notSent(t)); return { done: "publish", count: r?.files.length ?? 0, ...(r?.saved ? { saved: plain(r.saved) } : {}) }; };
    readyToPublish(t); const files = (await this.unsent(t, trust)).filter((f) => keep !== "theirs" || !both.includes(f.file)); if (files.length === 0) return both.length > 0 ? go() : { done: "publish", count: 0 };
    return twice(a, { title: files.length === 1 ? "Publish this to the team?" : `Publish these ${files.length} things to the team?`, says: ["Every member gets it, and nobody can take it back.", "What the team published in the meantime is fetched with it.", ...(both.length > 0 ? [keep === "mine" ? "Where both changed the same, yours takes the place of the team’s." : "Where both changed the same, the team’s goes on, and yours is not sent."] : [])], files }, [o, both, files.map((f) => [f.file, f.whole])], go);
  }
  private async publishPage(a: Fields): Promise<object> {
    only(a, ["factory", "page", "feature", "keep", "seen"]); const t = this.there(this.here()), f = await this.vaultOf(text(a, "factory", 200, true, "choose a factory")!), page = text(a, "page", 500, true, "choose a page")!, feature = text(a, "feature", 200, true, "say which feature it is about")!.trim(), keep = this.keep(a);
    if (isRevoked(needTrust(t.repoPath), t.member)) throw new Fault(403, "you are not in this team any more, so nothing of yours goes to it");
    const known = (await listPages([{ scope: "factory", path: f.vault }])).find((p) => p.path === page); if (!known) throw bad("page", "there is no such page any more"); const { text: body } = await pageForTeam(t, f.vault, page), o = { vault: f.vault, page, feature }, sent = (new_: boolean): object => ({ done: "publish-page", title: named(known.title), already: !new_ });
    const file = join("knowledge", page), both = keep ? await this.sameConflict(t, a) : [], has = (await theirsOf(t.repoPath, file))?.toString("utf8") ?? null;
    // what an earlier attempt could not send goes with it, so it is named too
    const late = (await unpushedFiles(t.repoPath)).filter((x) => x !== file), others = (await this.unsent(t, needTrust(t.repoPath))).filter((x) => late.includes(x.file)); if (both.length > 0 && keep === "theirs") return sent(await publishPage(t, { ...o, keep }).catch(this.notSent(t)));
    return twice(a, { title: `Publish “${named(known.title)}” to the team?`, says: ["Every member gets the whole page, and nobody can take it back.", has === null ? "The team has no page of this name yet." : has === body ? "The team has it already, word for word." : "The team has a page of this name. Yours takes its place.", "Nothing in it is marked as restricted, and nothing looks like a password."], files: [{ file: plain(page), what: `the page “${named(known.title)}”`, text: plain(body.slice(0, MOST_SHOWN)), cut: body.length > MOST_SHOWN }, ...others] }, [page, body, feature, has, both, others.map((x) => [x.file, x.whole])], async () => sent(await publishPage(t, both.length > 0 ? { ...o, keep } : o).catch(this.notSent(t))));
  }

  /** What a person wants changed, as the whole new state that a proposal holds. */
  private next(t: Here, a: Fields): { target: "roadmap" | "rules"; content: RoadmapHead | RulesHead } {
    const trust = needTrust(t.repoPath), head = trust.roadmap, who = (n: string, missing: string): string => { const id = text(a, n, 200, true, missing)!; if (own(trust.members, id) === undefined) throw bad(n, "this is no member of the team"); return id; }, item = (): TeamRoadmapItem => { const i = head.items.find((x) => x.id === a.id); if (!i) throw gone("this feature is not on the team roadmap any more"); return i; }, rules = (rules: TeamRule[]): { target: "rules"; content: RulesHead } => ({ target: "rules", content: { ...trust.rules, rules } }), roadmap = (content: RoadmapHead): { target: "roadmap"; content: RoadmapHead } => ({ target: "roadmap", content });
    switch (a.what) {
      case "item": {
        only(a, ["what", "id", "name", "needs", "owner"]); const was = a.id === undefined ? undefined : item(), short = text(a, "name", 200, true, "give the feature a name")!.replace(/\s+/g, " ").trim(), deps = a.needs === undefined ? was?.deps ?? [] : a.needs; if (!Array.isArray(deps) || deps.some((d) => typeof d !== "string" || !head.items.some((i) => i.id === d))) throw bad("needs", "choose features that stand on the team roadmap"); if (/[\p{Cc}\p{Cf}]/u.test(short)) throw bad("name", "the name holds a sign that cannot be seen");
        const owner = a.owner === undefined || a.owner === "" ? undefined : who("owner", ""), slug = short.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "feature"; let id = was?.id ?? slug; for (let n = 2; !was && head.items.some((i) => i.id === id); n++) id = `${slug}-${n}`;
        const reaches = (from: string, seen = new Set<string>()): boolean => from === id || (!seen.has(from) && (seen.add(from), (head.items.find((i) => i.id === from)?.deps ?? []).some((d) => reaches(d, seen)))); if ((deps as string[]).some((d) => reaches(d))) throw bad("needs", "it would need itself first");
        const next: TeamRoadmapItem = { id, short, deps: deps as string[], ...(owner ? { owner } : {}), ...(was?.candidate ? { candidate: was.candidate } : {}) }; return roadmap({ ...head, items: was ? head.items.map((i) => (i.id === id ? next : i)) : [...head.items, next] });
      }
      case "drop-item": { only(a, ["what", "id"]); const i = item(), needed = head.items.filter((x) => x.deps.includes(i.id)); if (needed.length > 0) throw new Fault(422, `${needed.map((x) => `“${named(x.short)}”`).join(", ")} needs it first. Change that before`); return roadmap({ ...head, items: head.items.filter((x) => x !== i) }); }
      case "admit": case "revoke": { only(a, ["what", "member"]); return roadmap(headWith(trust, a.what, who("member", "choose somebody"))); }
      case "bring-back": { only(a, ["what", "member"]); const id = who("member", "choose somebody"), revoked = head.revoked.filter((x) => x !== id); return roadmap({ ...head, revoked, quorum: defaultQuorum(head.deciders.filter((d) => !revoked.includes(d)).length) }); }
      case "signatures": { only(a, ["what", "number"]); const n = decidersOf(trust).length, least = defaultQuorum(n); if (!Number.isInteger(a.number) || (a.number as number) < least || (a.number as number) > n) throw bad("number", `${n === 1 ? "one person decides" : `${n} people decide`} in this team, so it is ${least === n ? String(n) : `from ${least} to ${n}`} signatures`); return roadmap({ ...head, quorum: a.number as number }); }
      case "rule": {
        only(a, ["what", "kind", "paths", "concepts", "who"]); const member = a.who === undefined || a.who === "" ? undefined : who("who", ""), paths = this.paths(a, "paths", a.kind === "protected-path"), concepts = this.names(a);
        if (a.kind === "protected-path") { if (!member) throw bad("who", "say who looks after it"); return rules([...trust.rules.rules, ...paths.map((path): TeamRule => ({ kind: "protected-path", path, owner: member }))]); }
        if (a.kind === "required-review") return rules([...trust.rules.rules, { kind: "required-review", paths, ...(member ? { reviewer: member } : {}) }]); if (a.kind === "concept-review") return rules([...trust.rules.rules, { kind: "concept-review", concepts, ...(member ? { reviewer: member } : {}) }]); throw bad("kind", "choose what the rule is about");
      }
      case "drop-rule": { only(a, ["what", "n", "seen"]); const r = Number.isInteger(a.n) ? trust.rules.rules[a.n as number] : undefined; if (!r || digestOf(JSON.stringify(r)) !== a.seen) throw gone("the rules changed since you read them"); return rules(trust.rules.rules.filter((x) => x !== r)); }
      default: throw new Fault(400, "KILN does not know this change");
    }
  }
  private paths(a: Fields, field: string, needed: boolean): string[] {
    const all = (text(a, field, 2000, needed, "name at least one path") ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean); if (needed && all.length === 0) throw bad(field, "name at least one path"); if (all.length > 50) throw bad(field, "name fifty paths at most");
    for (const p of all) if (p.startsWith("/") || p.split("/").includes("..") || /[\p{Cc}\p{Cf}\\]/u.test(p)) throw bad(field, "write paths as they stand inside the repository, for example src/payments/**"); return [...new Set(all)];
  }
  private names(a: Fields): string[] { const all = (text(a, "concepts", 2000, false) ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean); if (all.some((c) => !/^[a-z0-9][a-z0-9-]{0,60}$/.test(c))) throw bad("concepts", "write concepts by the names in their addresses, for example night-shift"); return all; }
  private async propose(a: Fields): Promise<object> {
    const t = this.there(this.here()), trust = needTrust(t.repoPath); if (!decidersOf(trust).includes(t.member)) throw new Fault(403, "only those who decide in this team can propose a change");
    const { target, content } = this.next(t, a), draft = { target, content }, { title, says } = changeWords(trust, draft), whole = wholeChange(trust, draft); if (!whole.some((l) => l.cls)) return { done: "propose", nothing: true };
    return twice(a, { title: `Propose ${title}?`, says: [...says, trust.roadmap.quorum <= 1 ? "You are the only one who decides, so it is in force here at once." : `You sign it with this. It is in force when ${trust.roadmap.quorum} of ${decidersOf(trust).length} have signed.`, "The others see it when you publish."], lines: whole }, [target, content], async () => { const id = proposeHead(t, target, content), o = await settle(t, id); return { done: "propose", id, inForce: o.status === "effective" }; });
  }
  private async sign(a: Fields): Promise<object> {
    only(a, ["proposal", "digest"]); const t = this.there(this.here()), p = this.mustProposal(t, text(a, "proposal", 200, true)!); if (typeof a.digest !== "string") throw new Fault(400, "read the whole proposal first, and sign from there");
    if (this.seenOf(p) !== a.digest) throw new Fault(409, "the text was changed since you read it. Nothing was signed. Read it again", { stale: true });
    const o = checkQuorum(t.repoPath, p.id); if (o.status !== "pending") throw new Fault(409, `it does not wait for a signature any more. ${plain(standingWords(o))}`, { stale: true }); if (o.signedBy.includes(t.member)) throw new Fault(409, "you have signed it already", { stale: true });
    const now = await signProposal(t, p.target as "roadmap" | "rules", p.id, contentDigest(p.content)); return { done: "sign", inForce: now.status === "effective" };
  }
  private async ask(a: Fields): Promise<object> {
    only(a, ["kind", "to", "feature", "gate", "until"]); const t = this.there(this.here()), trust = needTrust(t.repoPath), kind = a.kind as RequestKind, to = text(a, "to", 200, true, "choose a colleague")!, feature = text(a, "feature", 200, true, "say which feature it is about")!.trim(), gateId = text(a, "gate", 300, false); if (typeof a.kind !== "string" || !Object.hasOwn(KINDS, a.kind)) throw bad("kind", "choose what you ask for");
    if (own(trust.members, to) === undefined || isRevoked(trust, to) || to === t.member) throw bad("to", "choose somebody else in the team"); if (isRevoked(trust, t.member)) throw new Fault(403, "you are not in this team any more"); if (!/^[\p{L}\p{N}][^\p{Cc}\p{Cf}]*$/u.test(feature)) throw bad("feature", "a feature has the name that stands in its record");
    let expiresAt: string | undefined; if (kind === "delegated-decider") { const until = text(a, "until", 40, true, "say until which day it holds")!, at = /^\d{4}-\d\d-\d\d$/.test(until) ? new Date(`${until}T23:59:59`).getTime() : NaN; if (!(at > this.now())) throw bad("until", "choose a day from today on"); expiresAt = new Date(at).toISOString(); } else if (a.until !== undefined && a.until !== "") throw bad("until", "only a stand-in has a last day");
    const send = async (): Promise<object> => { await endOldRequests(t); return { done: "ask", id: await sendTeamRequest(t, { kind, to, feature, gateId, scope: gateId ? "gate" : "feature", expiresAt }) }; }; if (!isGrant(kind)) return send();
    return twice(a, { title: `Let ${named(to)} decide ${gateId ? "this gate" : "the gates"} of ${named(feature)}?`, says: [`If ${named(to)} accepts, their yes at ${gateId ? "that gate" : "every gate of this feature"} counts in your workshop as yours does, also for a merge.`, expiresAt ? `It ends on ${a.until as string}.` : "It has no end of its own.", "You can take it back until they answer.", "They see it when you publish."] }, [kind, to, feature, gateId ?? null, expiresAt ?? null], send);
  }
  private async answer(a: Fields): Promise<object> {
    only(a, ["request", "digest", "yes", "text"]); const t = this.there(this.here()), acts = actsOf(t), r = acts.requests.find((x) => x.requestId === a.request); if (!r || r.to !== t.member || r.revokedAt || acts.responses.has(r.requestId)) throw gone("this request does not wait any more"); if (digestOf(JSON.stringify(r)) !== a.digest) throw gone("the request was changed since you read it. Read it again");
    if (requestIsOver(r, this.now())) throw gone("this request has lapsed"); let decision: string; if (r.kind === "opinion") decision = text(a, "text", 10_000, true, "write what you think")!; else { if (typeof a.yes !== "boolean" || a.text !== undefined) throw bad("yes", "say yes or no"); decision = a.yes ? "approve" : "decline"; }
    await endOldRequests(t); await answerRequest(t, r.requestId, decision); return { done: "answer" };
  }
  private async adopt(a: Fields): Promise<object> {
    only(a, ["item", "factory"]); const t = this.there(this.here()), item = teamItem(t, text(a, "item", 200, true)!), f = this.d.factories().find((x) => x.id === a.factory); if (!f) throw bad("factory", "choose a factory");
    const c = await connect(channelSocketPath(f.store)).catch(() => undefined); if (!c) throw new Fault(503, `${f.name} is not running. Start it first`, { field: "factory" });
    try { const r = await c.editRoadmapRow(item.id, { short: item.short, deps: item.deps, teamSourceId: item.id } as never, t.by); if (r.status === "refused") throw new Fault(422, `${f.name} did not take it: ${saidPlainly(r.detail ?? r.reason)}`); return { done: "adopt", factory: f.name, id: f.id }; } finally { c.close(); }
  }
  async act(a: Fields): Promise<object> {
    const go = async (): Promise<object> => {
      switch (a.act) {
        case "found": return this.found(a); case "join": return this.join(a); case "fetch": return this.bring(a); case "publish": return this.publish(a); case "publish-page": return this.publishPage(a); case "propose": return this.propose(a); case "sign": return this.sign(a); case "ask": return this.ask(a); case "answer": return this.answer(a); case "adopt": return this.adopt(a);
        case "trust": {
          only(a, ["code"]); const t = this.there(this.here()), code = text(a, "code", 200, true)!, had = readTrust(t.repoPath), take = async (): Promise<object> => { await trustTeam(t, code); return { done: "trust" }; }; if (!had) return take();
          return twice(a, { title: "Go by what the team space says now?", says: ["No signatures that KILN knows of agreed to it. Ask a colleague first whether it is right, and not in the team space.", "From then on it counts here: who decides, whose signatures are asked for, and the rules."] }, [code, had.confirmedAt], take);
        }
        case "restore": { only(a, []); const files = restoreTeam(this.there(this.here())); return { done: "restore", count: files.length }; }
        case "claim": { only(a, ["item"]); const t = this.there(this.here()), i = teamItem(t, text(a, "item", 200, true)!); this.stillIn(t); await endOldClaims(t); return { done: "claim", id: await claimItem(t, i.id) }; }
        case "narrow": { only(a, ["claim", "paths"]); const t = this.there(this.here()), paths = this.paths(a, "paths", true); this.stillIn(t); await endOldClaims(t); const r = await narrowClaim(t, text(a, "claim", 300, true)!, paths); return { done: "narrow", alone: r.kind === "exclusive", overlaps: r.overlaps.map((c) => ({ by: named(c.workshop), paths: both(c.paths, paths) })) }; }
        case "give-up": { only(a, ["claim"]); const t = this.there(this.here()); await endOldClaims(t); await dropClaim(t, text(a, "claim", 300, true)!); return { done: "give-up" }; }
        case "take-back": { only(a, ["request"]); const t = this.there(this.here()); await endOldRequests(t); await takeBackRequest(t, text(a, "request", 300, true)!); return { done: "take-back" }; }
        default: throw new Fault(400, "KILN does not know this here");
      }
    };
    // one after another: two of them at once would write into the same copy
    const mine = this.turn.then(() => unattended(go)); this.turn = mine.catch(() => {}); let r: object; try { r = await mine; } catch (e) { throw asFault(e); }
    if (!("seen" in r)) this.d.changed(); return r;
  }
  private stillIn(t: Here): void { if (isRevoked(needTrust(t.repoPath), t.member)) throw new Fault(403, "you are not in this team any more"); }
  routes(): Route[] {
    const see = (go: () => Promise<object>) => async (): Promise<object> => { try { return await go(); } catch (e) { throw asFault(e); } };
    return [look("/team", see(() => this.page())), look("/team/proposal", (r) => see(() => this.proposal(query(r, "id")))()), look("/team/pages", (r) => see(() => this.pages(query(r, "factory")))()), look("/team/subjects", see(() => this.subjects())), look("/team/check", see(() => this.check())), act("/team/act", (a) => this.act(a))];
  }
}

/** What git said last, without the command and the folder. It may repeat what a server sent. */
/** Of the paths of somebody else only those that are mine as well: the others are no reason to talk. */
const both = (theirs: string[], mine: string[]): string[] => theirs.filter((p) => mine.some((m) => patternsOverlap(p, m))).map(plain);
const gitSaid = (e: Error): string => { const l = e.message.split("\n").map((x) => x.trim()).filter((x) => /^(?:fatal|error|remote|ssh|git@)?.*\S/.test(x) && !/^git .* failed in /.test(x)), best = l.findLast((x) => /^(?:fatal|error|remote):/.test(x)) ?? l.at(-1) ?? "it gave no reason"; return withoutPassword(named(best.replace(/^(?:fatal|error|remote):\s*/, ""), 300)); };
export function asFault(e: unknown): unknown {
  if (e instanceof Fault) return e;
  if (e instanceof NotConfirmed) return new Fault(409, "you have not said yet whether you trust this team, so nothing of it counts here", { stale: true });
  if (e instanceof TeamGitError) return /Please tell me who you are|empty ident/.test(e.message) ? new Fault(422, "git does not know your name on this machine yet, and it puts one into every publication. Set user.name and user.email for git, and try again") : new Fault(422, `the team’s repository could not be used. Git says: ${gitSaid(e)}`);
  if (!(e instanceof TeamNo)) return e;
  const m = e.more as { refused?: string; holder?: string; folders?: string[] };
  switch (e.code) {
    case "refused": return new Fault(422, saidPlainly(m.refused ?? ""), /not the one that was shown|not the code of/.test(m.refused ?? "") ? { stale: true } : {});
    case "not-empty": return new Fault(422, "this folder is not empty. A team is founded in a folder of its own", { field: "folder" });
    case "name-taken": return new Fault(422, "somebody has this name there already. Choose another one", { field: "name" });
    case "restricted": return new Fault(422, "this page is marked as restricted, so it stays on this machine", { field: "page" });
    case "secret": return new Fault(422, "something in this page looks like a password or a key. Take it out first", { field: "page" });
    case "no-page": return new Fault(404, "there is no such page any more", { field: "page" });
    case "held": return new Fault(422, `${named(m.holder ?? "somebody")} works there alone now, because a rule of the team protects it. Talk to them, or name other paths`, { field: "paths" });
    case "not-yours": return new Fault(403, "this claim belongs to somebody else");
    case "inner": return new Fault(422, `${(m.folders ?? []).map(plain).join(", ")} is a git repository of its own inside the team space. Move its .git folder away first`);
    default: return new Fault(409, "it is not there any more", { stale: true });
  }
}
