// r60 T095–T097 (R20; FR-070–FR-075): the team's concept set, for a factory and for a person. The team space holds what was agreed (`packages/team/src/concepts.ts`); a factory that reads the team's set takes each
// version in once — its page a commit of the factory's own knowledge base, its facts in the factory's record. Nothing here settles a gate, admits a feature or changes one in progress. Sessions and drafts stay private:
// what goes to the team is a page its person was shown and sent, and, while they work on one, their name.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openConceptWriter, type ConceptWriter } from "#durable/concept/commands.ts";
import { inForce, readConcept, readConcepts, readSource, type ConceptRecord, type Snapshot } from "#durable/concept/documents.ts";
import { withReader } from "#durable/record/tools.ts";
import { secretIn, ConceptError, type Review } from "#knowledge/concepts/approve.ts";
import { stopping, UNSEEN } from "#knowledge/concepts/checks.ts";
import { openQuestions, parseBlocks, withoutIds } from "#knowledge/concepts/blocks.ts";
import { readLinks, VIEW_WORDS } from "#knowledge/concepts/links.ts";
import { bare, contentDigest, originText, parsePage, renderPage, wordingText, type ConceptPage } from "#knowledge/concepts/page.ts";
import { compareRequirements, readRequirements } from "#knowledge/concepts/prd.ts";
import { loadSet, versionText, writeOverview, writePage } from "#knowledge/concepts/set.ts";
import { pageIsRestricted } from "#knowledge/lint.ts";
import { commitUnitWork, ensureVault, findCommitForUnit, inTurn } from "#knowledge/vault.ts";
import { linkName, pageOfConcept } from "#record/config/concept-paths.ts";
import { frontmatterField } from "#record/config/frontmatter.ts";
import { printable } from "#scan/secrets.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { aboutOf, announceRevision, byDeciders, endRevision, isConceptProposal, isMyKey, lastStep, pageText, revisionsNow, stepsOf, writeSteps, type PageCheck, type Revision } from "#team/concepts.ts";
import { TeamGitError } from "#team/git.ts";
import { defaultPrivateKeyPath, readPrivateKey } from "#team/keys.ts";
import { publish } from "#team/publish.ts";
import { checkQuorum, proposeConcept, vote } from "#team/quorum.ts";
import { contentDigest as digestOfContent, listProposals, MOST_PAGE, readProposal, type ConceptContent, type OwnerContent, type Proposal } from "#team/repository.ts";
import { accept, mayStillPublish, subscribe, type Found } from "#team/subscribe.ts";
import { needTrust, own, readTrust, type Trust } from "#team/trust.ts";
import { readDraft, type OpenDraft } from "#bench/concept/draft.ts";
import { Usage } from "./bench-client.ts";
import type { Place } from "./concept-port.ts";
import type { Ctx } from "./concept-service.ts";
import { factoryHome } from "./factory-home.ts";
import { conflictText, mismatchText, notPublished, record, recordFound } from "./team-record.ts";

// ── a page of the team ──
/** Refuses what is no concept page, what is marked restricted, and what looks like a secret; and a page that says more than its digest covers, so that nobody signs a text they were not shown. */
export const checkPage: PageCheck = (c, about) => {
  if (["doc", "index", "concept-map", linkName("brief")].includes(c.concept)) return `"${c.concept}" is the name of another page of KILN`;
  const page = parsePage(c.text);
  if (!page) return "it is not a concept page";
  if (page.concept !== c.concept || page.version !== c.version || page.status !== "approved") return `it says it is ${page.status} version ${page.version} of "${page.concept}"`;
  // the digest leaves these two out, and whoever signs is not shown them
  if (page.approvedBy !== actorFor(about.by)) return `it says it was approved by ${page.approvedBy ?? "nobody"}, and ${about.by} brings it`;
  if (page.owner !== actorFor(about.owner)) return `it names ${page.owner || "nobody"} as its owner, who is ${about.owner}`;
  if (page.interface !== undefined && c.concept !== "vision" && c.concept !== "brief") return "it speaks for the product brief, which only the vision and the brief can";
  if (UNSEEN.test(c.text)) return "it holds a character that cannot be seen: what it says is not what a person reads";
  if (contentDigest(page) !== c.digest) return "its text is not the one its digest names";
  if (/^restricted:\s*true\s*$/m.test(/^---\n([\s\S]*?)\n---/.exec(c.text)?.[1] ?? "")) return "it is marked restricted";
  const secret = secretIn(c.text);
  if (secret) return `it holds what looks like a secret (${secret})`;
  return renderPage(page) === c.text ? undefined : "it holds more than a concept page has";
};
/** The names in it, as the page shows them: who an idea came from, and who accepted or changed its words; never how much (FR-074). */
export const contributorsOf = (p: ConceptPage): string[] => [...new Set(p.ideas.flatMap((i) => [...i.origins.map((o) => o.by), i.wording.acceptedBy ?? "", i.wording.changedBy ?? ""]).filter(Boolean).map(bare))].sort();
const conceptOfLink = (name: string): string => (name === linkName("brief") ? "brief" : name);

// ── what a factory takes in ──
export interface Target { vault: string; writer: ConceptWriter }
export interface Taken { concept: string; version: number; title: string }
/** Each agreed version this factory does not have yet, in order. Doing it again after a stop finishes the same version: the commit is named after it, and so is the record. */
export async function takeIn(t: Target, repoPath: string, trust: Trust, by: string): Promise<{ taken: Taken[]; problems: string[] }> {
  const read = t.writer.snapshot, taken: Taken[] = [], problems: string[] = [];
  const vision = own(trust.concepts, "vision")?.findLast((x) => x.kind === "version"), withBrief = vision && parsePage(pageText(repoPath, vision) ?? "")?.interface !== undefined;
  // the PRD last: its requirements point at the others
  for (const [concept, steps] of Object.entries(trust.concepts ?? {}).sort(([a], [b]) => Number(a === "prd") - Number(b === "prd") || a.localeCompare(b))) {
    let before: string | undefined, stopped = false;
    /** What the factory refuses of one concept holds up no other. */
    const took = async (out: ReturnType<ConceptWriter["record"]>, what: string): Promise<boolean> => { const r = await out; if (r.status === "refused") { problems.push(`${what} was not taken in: ${r.detail ?? r.reason}`); stopped = true; } return r.status !== "refused"; };
    for (const x of steps.filter((s) => s.kind === "version")) {
      const have = (await readConcept(read, concept, "team"))?.versions.find((v) => v.version === x.version);
      const text = have ? undefined : pageText(repoPath, x);
      if (!have && concept === "brief" && withBrief) { problems.push(`version ${x.version} of "brief" was not taken in: the deciders agreed a vision that holds the brief`); break; }
      if (have) {
        if (have.digest === x.digest) continue;
        problems.push(`this factory took in another version ${x.version} of "${concept}" from a team before: it keeps that one, and takes in nothing newer of it`);
        break;
      }
      const why = text === undefined ? "its page is not in the team space" : checkPage({ concept, version: x.version, digest: x.digest, text }, { by: x.by, owner: x.owner });
      if (why || text === undefined) { problems.push(`version ${x.version} of "${concept}" was not taken in: ${why}`); break; }
      const page = parsePage(text)!, path = pageOfConcept({ id: concept, part: "doc", source: "team" }), unit = `team-concept-${concept}-v${x.version}-${x.digest.slice(0, 16)}`;
      await ensureVault(t.vault);
      const commit = await inTurn(t.vault, async () => { const there = await findCommitForUnit(t.vault, unit); if (there) return there; await writePage(t.vault, path, text); return commitUnitWork(t.vault, unit, [path], `${page.title}: version ${x.version}, agreed by the team`, { evenIfSame: true }); });
      if (!commit) throw new Error("the knowledge base did not take the team's page");
      if (concept === "prd") { const old = (await readConcept(read, "prd", "team"))?.versions.at(-1); before = old ? (await versionText(t.vault, path, old.commit)) ?? undefined : undefined; }
      const wanted = concept === "prd" ? readRequirements(page.body) : [], holdsBrief = page.interface !== undefined;
      if (!(await took(t.writer.record(`team-concept:${concept}:${x.version}:${x.digest}`, {
        kind: "team-version", conceptId: concept, version: x.version, digest: x.digest, commit, approvedBy: actorFor(x.by), agreedAt: Date.parse(x.at) || 0, owner: actorFor(x.owner), signedBy: own(trust.signed, x.proposal) ?? [x.by], openQuestions: openQuestions(parseBlocks(page.body)).length,
        ...(page.view ? { view: page.view } : {}), ...(page.experience ? { experience: page.experience } : {}), ...(page.departsFrom ? { departsFrom: page.departsFrom } : {}),
        ...(concept === "prd" ? { prd: { requirements: wanted.map((r) => ({ id: r.id, priority: r.priority, conceptId: r.link === null ? null : conceptOfLink(r.link) })), changed: compareRequirements(before ? readRequirements(parsePage(before)?.body ?? "") : [], wanted).changed } } : {}),
        ...(holdsBrief ? { brief: { hasInterface: page.interface!, pagePath: path, onPage: concept !== "brief" } } : {}),
      }, by), `version ${x.version} of "${concept}"`))) break;
      taken.push({ concept, version: x.version, title: page.title });
    }
    const now = await readConcept(read, concept, "team"), last = steps.at(-1)!;
    if (!stopped && now && now.version === last.version && now.owner !== actorFor(last.owner)) await took(t.writer.record(`team-concept-owner:${concept}:${last.proposal}`, { kind: "team-owner", conceptId: concept, to: actorFor(last.owner) }, by), `the new owner of "${concept}"`);
  }
  return { taken, problems };
}
/** The map and the index say which pages are in force: those of the set in use. */
export async function overviewNow(t: Target): Promise<void> {
  await ensureVault(t.vault);
  await inTurn(t.vault, async () => {
    const changed = await writeOverview(t.vault, await loadSet(t.vault, t.writer.snapshot));
    if (changed.length > 0) await commitUnitWork(t.vault, `concept-overview-${sha256Hex(`${Date.now()}:${changed.join()}`).slice(0, 16)}`, changed, "The concept map: the set in use");
  });
}
const said = (r: { taken: Taken[]; problems: string[] }): string[] => [...(r.taken.length > 0 ? [`Taken in from the team: ${r.taken.map((x) => `${x.concept} ${x.version}`).join(", ")}. Features in progress keep the versions they have.`] : []), ...r.problems];

/** The stores of the factories that `kiln init` made beside these settings. */
export const factoriesOf = (configDir: string): string[] => {
  const all = join(configDir, "factories");
  return existsSync(all) ? readdirSync(all, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(all, e.name, "store"))).map((e) => join(all, e.name, "store")) : [];
};
/** With a fetch: what is new goes to the factories that read the team's set. One that cannot take it in now says so, and does with its next `kiln concept` command. */
export async function takeInAt(stores: string[], repoPath: string, by: string): Promise<string[]> {
  const out: string[] = [];
  for (const store of [...new Set(stores)]) {
    try {
      if ((await withReader(store, (r) => readSource((name, key) => r.snapshot(name, key)))).source !== "team") continue;
      const client = await connect(channelSocketPath(store)).catch(() => undefined);
      try {
        const about = client && (await client.bench.about()), vault = about && !("refused" in about) ? about.vaults.factory : factoryHome(store)?.vault;
        if (!vault) { out.push(`${store} takes it in with its next kiln concept command`); continue; }
        const writer = await openConceptWriter(store, client);
        try {
          const r = await takeIn({ vault, writer }, repoPath, needTrust(repoPath), by);
          if (r.taken.length > 0) await overviewNow({ vault, writer });
          out.push(...said(r).map((l) => printable(`${store}: ${l}`)));
        } finally { await writer.close(); }
      } finally { client?.close(); }
    } catch (e) { out.push(printable(`${store} did not take it in: ${(e as Error).message}`)); }
  }
  return out;
}

// ── this person's team ──
export interface Team { member: string; remote: string; repoPath: string; hostDir: string; by: string; key(): string }
export function teamOf(c: Ctx): Team {
  if (c.place.space) throw new Error("an explore space has no team: make a factory from it first");
  const t = readTeamConfig(c.place.configDir);
  if (!t) throw new Error(`no team space is set up in ${c.place.configDir}: run "kiln team init" or "kiln team join" first`);
  const member = String(t.memberId);
  return { member, remote: String(t.remote), repoPath: join(c.desk.hostDir, "team-space"), hostDir: c.desk.hostDir, by: actorFor(c.desk.owner), key: () => readPrivateKey(defaultPrivateKeyPath(member)) };
}
export const readsTeam = async (c: Ctx): Promise<boolean> => !c.place.space && (await readSource(c.place.writer.snapshot)).source === "team";

export const why = (e: unknown): string => (e as Error).message.split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "git gave no reason";
/** Fetches and accepts. A team space that cannot be reached is no error: the last accepted state stays, and its age is said. */
export async function latest(t: Team): Promise<{ found?: Found; unreachable?: string }> {
  try {
    const r = await subscribe(t.remote, t.repoPath, t.member, undefined, checkPage);
    if (r.status === "conflict") throw new Error(conflictText(r.files) + `\nrun: kiln team subscribe --keep mine|theirs --by ${t.by}`);
    if (r.status === "unconfirmed") needTrust(t.repoPath);
    const found = r as Found;
    await recordFound(t.hostDir, t.repoPath, t.by, found);
    return { found };
  } catch (e) {
    if (!(e instanceof TeamGitError)) throw e;
    if (!readTrust(t.repoPath)) throw e;
    return { unreachable: why(e) };
  }
}
/** Publishes these files. `arrived`: the team has them, and what they agree is in force here as well. */
export async function send(t: Team, files: string[], message: string): Promise<{ arrived: true; found: Found } | { arrived: false; why: string }> {
  const check = async (): Promise<string | undefined> => { await recordFound(t.hostDir, t.repoPath, t.by, await accept(t.repoPath, t.member, checkPage)); return mayStillPublish(t.repoPath, t.member); };
  try {
    const r = await publish(t.repoPath, message, { only: files, check }), failed = notPublished(t.repoPath, r);
    if (failed) return { arrived: false, why: failed };
    const found = await accept(t.repoPath, t.member, checkPage);
    await recordFound(t.hostDir, t.repoPath, t.by, { ...found, mismatches: [] });
    // the agreed steps, for who joins later; if this does not arrive, the next publication brings it
    const steps = writeSteps(t.repoPath, needTrust(t.repoPath));
    if (steps.length > 0) await publish(t.repoPath, `${t.member} publishes what was agreed`, { only: steps, check }).catch((e) => { if (!(e instanceof TeamGitError)) throw e; });
    return { arrived: true, found };
  } catch (e) {
    if (e instanceof TeamGitError) return { arrived: false, why: why(e) };
    throw e;
  }
}
const proposalFiles = (id: string, member: string): string[] => [`proposals/${id}/proposal.json`, `proposals/${id}/votes/${member}.sig`];
const refused = <T extends object>(r: T | { refused: string }): T => { if ("refused" in r) throw new Error(r.refused as string); return r as T; };
function propose(t: Team, target: "concept" | "concept-owner", content: ConceptContent | OwnerContent): string {
  if (!isMyKey(needTrust(t.repoPath), t.member, t.key())) throw new Error(`the key on this machine is not the one the team knows for "${t.member}"`);
  const { proposalId } = refused(proposeConcept(t.repoPath, target, content, t.member));
  refused(vote(t.repoPath, proposalId, t.member, t.key()));
  return proposalId;
}
/** How a proposal stands, in words. */
function standing(t: Team, id: string): { inForce: boolean; text: string; asked: string[] } {
  const p = readProposal(t.repoPath, id), trust = needTrust(t.repoPath);
  if (p && stepsOf(trust, (p.content as ConceptContent).concept).some((x) => x.proposal === id)) return { inForce: true, text: "it is in force in the team", asked: [] };
  const o = checkQuorum(t.repoPath, id);
  if (o.status === "pending") return { inForce: false, text: `it waits for ${o.asked.join(", ")}; until then ${lastStep(trust, (p!.content as ConceptContent).concept) ? "what was agreed before stays in force" : "the team has no version of it"}`, asked: o.asked };
  if (o.status === "effective") return { inForce: false, text: "it is signed by all who were asked, and in force once it has reached the team", asked: [] };
  return { inForce: false, text: o.status === "expired" ? "it was not agreed within fourteen days: propose it again" : `it cannot come into force: ${o.why}`, asked: [] };
}

// ── a factory that reads the team's set ──
/** Before a command: what was accepted from the team and is not here yet. No network. A draft whose text the team has agreed since is done. */
export async function catchUp(c: Ctx): Promise<string[]> {
  if (!(await readsTeam(c))) return [];
  const t = teamOf(c), trust = existsSync(t.repoPath) ? readTrust(t.repoPath) : undefined;
  if (!trust) return ["This factory reads the team's set, and this workshop has not confirmed who decides in the team: run \"kiln team trust\". The versions it has stay in use."];
  const r = await takeIn(c.place, t.repoPath, trust, t.by);
  if (r.taken.length > 0) await overviewNow(c.place);
  const done: string[] = [];
  for (const d of c.desk.store.conceptDrafts(c.place.factoryId, "open")) {
    const sent = JSON.parse(c.desk.store.setting(`concept-team:${d.id}`) ?? "null") as { proposal: string; digest: string } | null;
    const step = sent && stepsOf(trust, d.name).find((x) => x.proposal === sent.proposal);
    if (!step || c.desk.store.setting(`concept-team-text:${d.id}`) !== textMark(c, d.id)) continue;
    c.desk.store.setConceptState(d.id, "approved");
    done.push(`The team agreed your version ${step.version} of "${d.name}".`);
  }
  return [...said(r), ...done];
}
/** The draft as it stands: one that was changed after its text was signed is work on the next version, and stays open. */
const textMark = (c: Ctx, id: string): string => sha256Hex(readDraft(c.author, id).text);

const others = (t: Team, concept: string): Revision[] => revisionsNow(t.repoPath).filter((r) => r.concept === concept && r.member !== t.member);
const saidOf = (r: Revision): string => `${r.member} is revising "${r.concept}" too, since ${r.since.slice(0, 10)}${r.base > 0 ? `, from version ${r.base}` : ""}. Talk to them: whoever is second has to take in the other's change first.`;
/** FR-072: a person began a revision of a page the team has. Their name goes to the team, and nothing of the draft. */
export async function announce(c: Ctx, name: string): Promise<string[]> {
  if (!(await readsTeam(c))) return [];
  const t = teamOf(c), base = lastStep(needTrust(t.repoPath), name)?.version ?? 0;
  if (base === 0) return [];
  const file = announceRevision(t.repoPath, { concept: name, member: t.member, base }, t.key()), sent = await send(t, [file], `${t.member} revises "${name}"`);
  await record(t.hostDir, "team.concept-revision-announced", `concept:${name}`, t.by, { conceptId: name, version: base, member: t.member });
  return [...others(t, name).map(saidOf), sent.arrived ? "The team sees that you are revising it, and nothing of your draft." : `The team was not told that you are revising it (${sent.why}). It goes out with the next publication.`];
}
export async function endAnnounced(c: Ctx, name: string): Promise<void> {
  if (!(await readsTeam(c))) return;
  const t = teamOf(c), file = existsSync(t.repoPath) ? endRevision(t.repoPath, name, t.member) : undefined;
  if (file) await send(t, [file], `${t.member} no longer revises "${name}"`);
}
/** Beside a check: who else is at it. From the last fetch. */
export const alsoRevising = async (c: Ctx, name: string): Promise<string[]> => { if (!(await readsTeam(c))) return []; const t = teamOf(c); return readTrust(t.repoPath) ? others(t, name).map(saidOf) : []; };

export interface Signed { proposal: string; version: number; inForce: boolean; arrived: boolean; asked: string[]; text: string }
/** Brings the team's set up to date before a draft is begun or a text is approved: both are held against the newest version there is. Where the factory reads its own set, nothing. */
export async function refresh(c: Ctx): Promise<boolean> {
  if (!(await readsTeam(c))) return false;
  const { unreachable } = await latest(teamOf(c)), news = [...(unreachable ? [`The team space cannot be reached (${unreachable}): ${age(needTrust(teamOf(c).repoPath))}.`] : []), ...(await catchUp(c))];
  if (news.length > 0 && !c.json) c.say(`${news.join("\n")}\n`, null);
  return true;
}
/** Where a command changes the shared set in another way in a team. */
export async function notInTeam(c: Ctx, instead: string): Promise<void> { if (await readsTeam(c)) throw new Error(`this factory reads the team's concept set: ${instead}`); }
/** FR-071: this member signs the version and sends it. Their own word is enough where they own the page and no rule asks for a review. */
export async function approveForTeam(c: Ctx, o: OpenDraft, review: Review): Promise<Signed> {
  const t = teamOf(c), name = o.draft.name, trust = needTrust(t.repoPath);
  if (review.movedTo !== undefined) throw new ConceptError(`"${name}" is at version ${review.movedTo} in the team now, and this draft was made from version ${o.draft.baseVersion}: compare them first (kiln concept diff ${name})`);
  if (stopping(review.findings).length > 0) throw new ConceptError("it cannot be approved yet", review.findings);
  const last = lastStep(trust, name), page = { ...review.page, owner: actorFor(last?.owner ?? t.member), approvedBy: actorFor(t.member) }, text = renderPage(page), content: ConceptContent = { concept: name, version: page.version, digest: review.digest, text };
  const bad = checkPage(content, { by: t.member, owner: last?.owner ?? t.member }) ?? (text.length > MOST_PAGE ? "it is longer than a shared page may be" : undefined);
  if (bad) throw new ConceptError(`it cannot go to the team: ${bad}`);
  const mine = listProposals(t.repoPath).find((id) => { const p = readProposal(t.repoPath, id)!; return p.target === "concept" && p.proposedBy === t.member && (p.content as ConceptContent).concept === name && (p.content as ConceptContent).digest === review.digest && ["pending", "effective"].includes(checkQuorum(t.repoPath, id).status); });
  const proposal = mine ?? propose(t, "concept", content), ended = endRevision(t.repoPath, name, t.member);
  c.desk.store.setSetting(`concept-team:${o.draft.id}`, JSON.stringify({ proposal, digest: review.digest }));
  c.desk.store.setSetting(`concept-team-text:${o.draft.id}`, textMark(c, o.draft.id));
  if (!mine) await record(t.hostDir, "team.concept-shared", `concept:${name}`, t.by, { conceptId: name, version: page.version, digest: review.digest, by: t.member });
  const sent = await send(t, [...proposalFiles(proposal, t.member), ...(ended ? [ended] : [])], `${t.member}: "${name}", version ${page.version}`);
  if (!sent.arrived) return { proposal, version: page.version, inForce: false, arrived: false, asked: [], text: `Signed, not published yet: ${sent.why}\nThe earlier version stays in force. It goes out with: kiln team publish --by ${t.by}` };
  await catchUp(c);
  const now = standing(t, proposal);
  return { proposal, version: page.version, inForce: now.inForce, arrived: true, asked: now.asked, text: now.inForce ? `Approved: ${name}, version ${page.version}. The team has it.` : `Signed and sent to the team: ${name}, version ${page.version}, proposal ${proposal}: ${now.text}.` };
}

// ── kiln concept team … ──
const SUBS = "share <name>... | --all [--yes], use, leave, list, agree <proposal>, owner <name> --to <member>";
export async function teamSet(c: Ctx, _name: string, words: string[]): Promise<number> {
  const [sub, ...rest] = words, none = (): void => { if (rest.length > 0) throw new Usage(`"${rest[0]}" was not expected`); };
  switch (sub) {
    case "share": return share(c, rest);
    case "use": none(); return use(c);
    case "leave": none(); return leave(c);
    case "list": none(); return list(c);
    case "agree": return agree(c, rest);
    case "owner": return owner(c, rest);
    default: throw new Usage(`kiln concept team ${SUBS}`);
  }
}

/** The factory's own page as the team would get it, or why it may not go. */
export async function toShare(c: Ctx, t: Team, r: ConceptRecord): Promise<{ content: ConceptContent; page: ConceptPage } | { no: string }> {
  const v = inForce(r)!, path = pageOfConcept({ ...r, id: r.conceptId }), text = await versionText(c.place.vault, path, v.commit), old = text === null ? null : parsePage(text);
  if (text === null) return { no: "its approved text is not in this knowledge base" };
  if (!old) return { no: "it was approved before concepts had pages of their own: approve it once more here first" };
  // the mark may have come after the approval, or stand on a page this one rests on
  if (frontmatterField(text, "restricted") === "true" || (await pageIsRestricted(c.place.vault, path))) return { no: "it holds something marked restricted" };
  const page: ConceptPage = { ...old, status: "approved", version: 1, owner: actorFor(t.member), approvedBy: actorFor(t.member) }, content = { concept: r.conceptId, version: 1, digest: contentDigest(page), text: renderPage(page) }, no = checkPage(content, { by: t.member, owner: t.member });
  return no ? { no } : { content, page };
}
async function share(c: Ctx, names: string[]): Promise<number> {
  const all = c.a.has("all");
  if (all === names.length > 0) throw new Usage("name the concepts to share, or --all");
  const t = teamOf(c), { unreachable } = await latest(t);
  if (unreachable) throw new Error(`the team space cannot be reached, so nothing is shared now: ${unreachable}`);
  const trust = needTrust(t.repoPath), records = (await readConcepts(c.place.writer.snapshot, "own")).filter((r) => inForce(r));
  const chosen = all ? records.filter((r) => !inForce(r)!.page && !lastStep(trust, r.conceptId)) : [...new Set(names)].map((n) => {
    const r = records.find((x) => x.conceptId === n);
    if (!r) throw new Error(`"${n}" has no approved version in this factory's own set`);
    if (inForce(r)!.page) throw new Error(`the ${n} stands on the ${inForce(r)!.page}'s page: share that one`);
    if (lastStep(trust, n)) throw new Error(`the team has "${n}" already. To change it, read the team's set (kiln concept team use) and revise it there`);
    return r;
  });
  if (chosen.length === 0) { c.say("There is nothing to share that the team does not have already.", { shared: [] }); return 0; }
  const pages = await Promise.all(chosen.map(async (r) => ({ name: r.conceptId, ...(await toShare(c, t, r)) })));
  const no = pages.flatMap((p) => ("no" in p ? [`  ✗ ${p.name}: ${p.no}`] : []));
  if (no.length > 0) throw new Error(`Nothing was shared. These may not go to the team:\n${no.join("\n")}`);
  const going = pages as { name: string; content: ConceptContent; page: ConceptPage }[], known = new Set([...going.map((p) => linkName(p.name)), ...Object.keys(trust.concepts ?? {}).map(linkName)]);
  const shown = going.map((p) => ({ name: p.name, title: p.page.title, view: p.page.view ?? "to-be", contributors: contributorsOf(p.page), leadsNowhere: [...new Set(readLinks(p.page.body).map((l) => l.name).filter((n) => !known.has(n)))], byDeciders: byDeciders(p.name), text: withoutIds(p.page.body), digest: p.content.digest }));
  const lines = shown.map((p) => [`${p.name}  ${p.title}`, `  named in it: ${p.contributors.join(", ") || "nobody"}`, ...(p.leadsNowhere.length > 0 ? [`  links that lead nowhere for the others: ${p.leadsNowhere.join(", ")}`] : []), `  ${p.byDeciders ? "in force when the deciders have agreed" : `yours in the team: later versions need your signature`}`].join("\n"));
  // `--digest`: exactly the versions that were shown, as "name:digest" of each
  const given = c.a.one("digest"), now = going.map((p) => `${p.name}:${p.content.digest.slice(0, 12)}`).sort().join(",");
  if (given !== undefined && given !== now) { c.say("The text is not the one you were shown. Nothing was shared: look again.", { shared: [], would: shown }); return 1; }
  if (!c.a.has("yes")) {
    c.say(`This would go to every member of the team, with where each idea came from. Conversations and drafts stay with you, and what was sent cannot be taken back.\n\n${lines.join("\n\n")}\n\nNothing marked restricted and nothing that looks like a secret was found. Read a page first: kiln concept show <name> --approved\nTo send it: the same command with --yes`, { shared: [], would: shown });
    return 1;
  }
  const ids = going.map((p) => ({ name: p.name, digest: p.content.digest, proposal: propose(t, "concept", p.content) }));
  for (const p of ids) await record(t.hostDir, "team.concept-shared", `concept:${p.name}`, t.by, { conceptId: p.name, version: 1, digest: p.digest, by: t.member });
  const sent = await send(t, ids.flatMap((p) => proposalFiles(p.proposal, t.member)), `${t.member} shares ${ids.map((p) => p.name).join(", ")}`);
  if (!sent.arrived) { c.say(`Signed, not published yet: ${sent.why}\nIt goes out with: kiln team publish --by ${t.by}`, { shared: ids, arrived: false }); return 1; }
  const news = await catchUp(c), result = ids.map((p) => ({ ...p, ...standing(t, p.proposal) }));
  c.say([...result.map((p) => `${p.name}: ${p.inForce ? "shared; it is version 1 in the team" : `sent, proposal ${p.proposal}: ${p.text}`}`), ...news, ...((await readsTeam(c)) ? [] : ["This factory still reads its own set. To read the team's: kiln concept team use"])].join("\n"), { shared: result, arrived: true });
  return 0;
}

export const age = (trust: Trust): string => { const at = Object.values(trust.concepts ?? {}).flatMap((s) => s.map((x) => x.at)).sort().at(-1); return at ? `the newest agreed change known here is from ${at.slice(0, 10)}` : "nothing was agreed yet"; };
async function use(c: Ctx): Promise<number> {
  const t = teamOf(c), { unreachable } = await latest(t), trust = needTrust(t.repoPath);
  if (Object.keys(trust.concepts ?? {}).length === 0) throw new Error("the team shares no concept yet. Place some there first: kiln concept team share <name>...");
  const r = await takeIn(c.place, t.repoPath, trust, t.by), before = (await readSource(c.place.writer.snapshot)).source;
  const out = await c.place.writer.record(`concept-source:team:${Date.now()}`, { kind: "source", conceptId: "", source: "team" }, t.by);
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  await overviewNow(c.place);
  const now = await readConcepts(c.place.writer.snapshot, "team");
  c.say([
    `${before === "team" ? "This factory reads the team's set already" : "This factory reads the team's set from now on"}: ${now.map((x) => `${x.conceptId} ${x.version}`).join(", ")}.`, ...said(r), ...(unreachable ? [`The team space cannot be reached (${unreachable}): ${age(trust)}.`] : []),
    ...(before === "team" ? [] : ["Its own set stays as it is, and comes back with: kiln concept team leave", "Features in progress keep the versions they have. Waiting rows name requirements by their id, which may mean another one in the team's PRD: look at them with kiln concept coverage"]),
  ].join("\n"), { source: "team", concepts: now.map((x) => ({ name: x.conceptId, version: x.version })), taken: r.taken, problems: r.problems });
  return r.problems.length > 0 ? 1 : 0;
}
async function leave(c: Ctx): Promise<number> {
  const by = actorFor(c.desk.owner), out = await c.place.writer.record(`concept-source:own:${Date.now()}`, { kind: "source", conceptId: "", source: "own" }, by);
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  await overviewNow(c.place);
  const now = (await readConcepts(c.place.writer.snapshot)).filter((x) => inForce(x));
  c.say(`This factory reads its own set: ${now.map((x) => `${x.conceptId} ${x.version}`).join(", ") || "it has none yet"}.\nFeatures that began on the team's set keep the versions they have.`, { source: "own", concepts: now.map((x) => ({ name: x.conceptId, version: x.version })) });
  return 0;
}

/** Every proposal about a concept that somebody can still sign. */
export function openProposals(t: Team): { id: string; concept: string; what: string; by: string; asked: string[] }[] {
  return listProposals(t.repoPath).flatMap((id) => {
    const p = readProposal(t.repoPath, id)!;
    if (!isConceptProposal(p)) return [];
    const o = checkQuorum(t.repoPath, id);
    return o.status === "pending" ? [{ id, concept: p.content.concept, what: p.target === "concept" ? `version ${(p.content as ConceptContent).version}` : `${(p.content as OwnerContent).to} as its owner`, by: p.proposedBy, asked: o.asked }] : [];
  });
}
async function list(c: Ctx): Promise<number> {
  const t = teamOf(c), { unreachable, found } = await latest(t), trust = needTrust(t.repoPath), news = await catchUp(c);
  const concepts = Object.keys(trust.concepts ?? {}).sort().map((name) => { const x = lastStep(trust, name)!; return { name, version: x.version, owner: x.owner, ownerLeft: trust.roadmap.revoked.includes(x.owner), revising: revisionsNow(t.repoPath, trust).filter((r) => r.concept === name).map((r) => ({ member: r.member, since: r.since, base: r.base })) }; });
  const open = openProposals(t), reads = (await readsTeam(c)) ? "team" : "own";
  c.say([
    `This factory reads ${reads === "team" ? "the team's set" : "its own set"}.`, ...(unreachable ? [`The team space cannot be reached (${unreachable}): ${age(trust)}.`] : []), ...news, "",
    ...(concepts.length > 0 ? concepts.map((x) => `${x.name.padEnd(24)}  version ${x.version}  ${byDeciders(x.name) ? "agreed by the deciders" : `${x.owner}'s${x.ownerLeft ? ", who has left: the deciders name another (kiln concept team owner)" : ""}`}${x.revising.map((r) => `\n  ${r.member} is revising it since ${r.since.slice(0, 10)}, from version ${r.base}`).join("")}`) : ["The team shares no concept yet."]),
    ...(open.length > 0 ? ["", "Waiting for signatures:", ...open.map((p) => `  ${p.id}  ${p.concept}, ${p.what}, by ${p.by}: still asked: ${p.asked.join(", ")}`), "Read one and sign it: kiln concept team agree <proposal>"] : []),
    ...(found && found.mismatches.length > 0 ? ["", mismatchText(found)] : []),
  ].join("\n"), { reads, concepts, proposals: open, ...(unreachable ? { unreachable } : {}), mismatches: found?.mismatches ?? trust.notUsed });
  return 0;
}

function changeInWords(t: Team, p: Proposal): string {
  const trust = needTrust(t.repoPath), { concept } = p.content as ConceptContent, last = lastStep(trust, concept);
  if (p.target === "concept-owner") return `${p.proposedBy} proposes ${(p.content as OwnerContent).to} as the owner of "${concept}", in place of ${last?.owner ?? "nobody"}.`;
  const next = parsePage((p.content as ConceptContent).text)!, now = last && pageText(t.repoPath, last), old = now ? parsePage(now) : null;
  return [`${p.proposedBy} proposes version ${next.version} of "${concept}": ${next.title}`, "", withoutIds(next.body).trimEnd(), ...(next.oneSentence ? ["", `In one sentence: ${next.oneSentence}`] : []), "", `It says: ${[VIEW_WORDS[next.view ?? "to-be"], ...(next.departsFrom ? [`departs from ${next.departsFrom}`] : []), ...(next.experience ? ["an experience concept"] : []), ...(next.interface === undefined ? [] : [next.interface ? "the product has an interface" : "the product has no interface"])].join("; ")}. Named in it: ${contributorsOf(next).join(", ") || "nobody"}`,
    ...next.ideas.map((i) => `  ${i.id}  ${i.origins.map(originText).join("; ")}${i.assumption ? "; assumption" : ""}; worded by ${wordingText(i.wording)}${i.citations?.length ? `; ${i.citations.map((x) => x.ref).join(", ")}` : ""}`),
    ...(old ? ["", `Against version ${old.version}, which is in force:`, describeChanges(old.body, next.body)] : ["The team has no version of it yet."])].join("\n");
}
/** Passage by passage, in the words of `kiln concept diff`. */
export function describeChanges(before: string, after: string): string {
  const [then, now] = [before, after].map((x) => new Map(parseBlocks(x).blocks.map((b) => [b.id ?? b.text, b])));
  return [
    ...[...now].flatMap(([k, b]) => { const was = then.get(k); return !was ? [`new${b.section ? `, in "${b.section}"` : ""}:\n  + ${b.text}`] : was.text !== b.text ? [`changed${b.section ? `, in "${b.section}"` : ""}:\n  - ${was.text}\n  + ${b.text}`] : []; }),
    ...[...then].filter(([k]) => !now.has(k)).map(([, b]) => `gone${b.section ? `, in "${b.section}"` : ""}:\n  - ${b.text}`),
  ].join("\n") || "the same words";
}
async function agree(c: Ctx, words: string[]): Promise<number> {
  const [id, ...more] = words;
  if (id === undefined || more.length > 0) throw new Usage("name one proposal: kiln concept team list shows them");
  const t = teamOf(c), { unreachable } = await latest(t), p = readProposal(t.repoPath, id);
  if (!p || !isConceptProposal(p)) throw new Error(`there is no proposal "${id}" about a shared concept`);
  const o = checkQuorum(t.repoPath, id);
  if ("signedBy" in o && o.signedBy.includes(t.member) && !stepsOf(needTrust(t.repoPath), (p.content as ConceptContent).concept).some((x) => x.proposal === id)) { // signed before: what could not be sent then goes now
    const sent = unreachable ? { arrived: false as const, why: unreachable } : await send(t, proposalFiles(id, t.member).slice(p.proposedBy === t.member ? 0 : 1), `${t.member} agrees to ${id}`);
    const news = sent.arrived ? await catchUp(c) : [], now = standing(t, id);
    c.say(sent.arrived ? [`You have signed it already: ${now.text}.`, ...news].join("\n") : `Signed, not published yet: ${sent.why}\nIt goes out with: kiln team publish --by ${t.by}`, { proposal: id, signed: true, arrived: sent.arrived, inForce: now.inForce, asked: now.asked });
    return sent.arrived ? 0 : 1;
  }
  if (o.status !== "pending") throw new Error(`"${id}" cannot be signed: ${standing(t, id).text}`);
  const bad = p.target === "concept" ? checkPage(p.content as ConceptContent, aboutOf(p, needTrust(t.repoPath))) : undefined;
  if (bad) throw new Error(`"${id}" cannot be signed: ${bad}`);
  const code = digestOfContent(p.content), given = c.a.one("digest");
  if (given !== code) {
    c.say(`${changeInWords(t, p)}\n\n${given === undefined ? "This is what you would sign. Nothing was signed." : "The text is not the one you were shown. This is it now; nothing was signed."}\nStill asked: ${o.asked.join(", ")}\nSign exactly this: kiln concept team agree ${id} --digest ${code}`, { proposal: id, signed: false, digest: code, asked: o.asked });
    return 1;
  }
  refused(vote(t.repoPath, id, t.member, t.key(), undefined, code));
  const sent = unreachable ? { arrived: false as const, why: unreachable } : await send(t, proposalFiles(id, t.member).slice(1), `${t.member} agrees to ${id}`);
  if (!sent.arrived) { c.say(`Signed, not published yet: ${sent.why}\nIt goes out with: kiln team publish --by ${t.by}`, { proposal: id, signed: true, arrived: false }); return 1; }
  const news = await catchUp(c), now = standing(t, id);
  c.say([`Signed: ${now.text}.`, ...news].join("\n"), { proposal: id, signed: true, arrived: true, inForce: now.inForce, asked: now.asked });
  return 0;
}
async function owner(c: Ctx, words: string[]): Promise<number> {
  const [name, ...more] = words, to = c.a.one("to");
  if (name === undefined || more.length > 0) throw new Usage("name one concept");
  if (!to) throw new Usage("say who takes it over: --to <member>");
  const t = teamOf(c), { unreachable } = await latest(t);
  if (unreachable) throw new Error(`the team space cannot be reached: ${unreachable}`);
  const id = propose(t, "concept-owner", { concept: name, to: bare(to) }), sent = await send(t, proposalFiles(id, t.member), `${t.member}: ${bare(to)} for "${name}"`);
  if (!sent.arrived) { c.say(`Signed, not published yet: ${sent.why}`, { proposal: id, arrived: false }); return 1; }
  const news = await catchUp(c), now = standing(t, id);
  c.say([now.inForce ? `"${name}" is ${bare(to)}'s in the team now.` : `Proposed (${id}): ${now.text}.`, ...news].join("\n"), { proposal: id, inForce: now.inForce, asked: now.asked, arrived: true });
  return 0;
}
