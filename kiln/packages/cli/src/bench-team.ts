// r35 T047 to T049 (FR-070 to FR-073, research.md R14): bench work in a team, once: for the terminal and for the Bench screen. Each thing that leaves is prepared first, exactly as others will have it, and sent only as it was shown.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { writePageLabels, type Origin } from "#record/config/page-labels.ts";
import { readTeamConfig } from "#record/config/read.ts";
import type { BenchAbout } from "#durable/types.ts";
import type { Desk } from "#bench/desk.ts";
import { spikeEvent, toldTeam } from "#bench/events.ts";
import { linkable } from "#bench/links.ts";
import { bodyOf } from "#bench/notebook.ts";
import { checkNotes, originsOf, reportOrigins } from "#bench/promote.ts";
import { checkReport } from "#bench/spike/report.ts";
import { isLive, SpikeError, type Spike } from "#bench/spike/records.ts";
import { commitsIn, fetchSpike, findingId, notThere, pushesTo, pushSpike, secretsOnTheWay, tipOf, type Finding } from "#bench/spike/remote.ts";
import { addWorktree, branchName, git, removeWorktree } from "#bench/spike/worktree.ts";
import { pageIsRestricted } from "#knowledge/lint.ts";
import { listPages, pageNamed } from "#knowledge/find.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { benchName, endLooking, handOver, MOST_WORDS, sayLooking, shareResult, type HandedSpike, type SharedResult } from "#team/bench.ts";
import { isMyKey } from "#team/concepts.ts";
import { defaultPrivateKeyPath, readPrivateKey } from "#team/keys.ts";
import { apply, checkQuorum, propose, vote } from "#team/quorum.ts";
import { contentDigest, isName, listProposals, readProposal, type RoadmapHead, type TeamRoadmapItem } from "#team/repository.ts";
import { isRevoked, needTrust, own } from "#team/trust.ts";
import { activeIn, DEFAULT_BOX, keepWork, minutesIn, stopWork, tidy } from "./bench-service.ts";
import { CandidateError, firstWords, mustCandidate, sharedResult, viewsOf } from "./candidate-service.ts";
import { latest, send, type Team } from "./concept-team.ts";
import type { KnowledgeCtx } from "./knowledge-service.ts";
import { toldIn } from "./shared-results.ts";
import { record } from "./team-record.ts";

export class TeamError extends Error { override name = "TeamError"; }
/** Null: this workshop is in no team. */
export function teamAt(desk: Desk, configDir: string): Team | null {
  const t = existsSync(join(desk.teamSpace, ".git")) ? readTeamConfig(configDir) : undefined;
  if (!t) return null;
  const member = String(t.memberId);
  return { member, remote: String(t.remote), repoPath: desk.teamSpace, hostDir: desk.hostDir, by: actorFor(desk.owner), key: () => readPrivateKey(defaultPrivateKeyPath(member)) };
}
function mustTeam(desk: Desk, configDir: string): Team { const t = teamAt(desk, configDir); if (!t) throw new TeamError("this workshop is in no team space (kiln team join)"); return t; }
/** The same, with what may be signed here checked: nothing is prepared that the others would refuse. */
function signing(desk: Desk, configDir: string): Team {
  const t = mustTeam(desk, configDir), trust = needTrust(t.repoPath);
  if (isRevoked(trust, t.member)) throw new TeamError(`"${t.member}" was revoked by the team`);
  if (!isMyKey(trust, t.member, t.key())) throw new TeamError(`the key on this machine is not the one the team knows for "${t.member}"`);
  return t;
}
/** What was written here goes to the team. It is kept when it does not arrive, and goes out with the next publication. */
async function arrives(t: Team, files: string[], message: string): Promise<{ arrived: boolean; why?: string }> { const r = await send(t, files, message); return r.arrived ? { arrived: true } : { arrived: false, why: r.why }; }
export type Sent = { id: string; arrived: boolean; /** Why it did not arrive yet. */ why?: string };
/** Fetches, and says why when the team cannot be reached. */
export async function lookAtTeam(desk: Desk, configDir: string): Promise<{ unreachable?: string }> { const r = await latest(mustTeam(desk, configDir)); return r.unreachable ? { unreachable: r.unreachable } : {}; }

// ── secrets ──
/** A checksum is long and random and no secret. */
const CHECKSUM = /\bsha(?:1|256|384|512)[-:][A-Za-z0-9+/=_-]+|(?<![A-Za-z0-9])(?:[0-9a-f]{64}|[0-9a-f]{40})(?![A-Za-z0-9])/g;
/** The lines that may hold a secret. */
export function secretLines(text: string, path = ""): number[] {
  // a line that speaks of a key is taken at its word: many keys look like a checksum
  const all = text.split("\n"), speaks = all.map((l) => /secret|token|passw|credential|api.?key|access.?key|private.?key|auth/i.test(l)), t = all.map((l, i) => (speaks[i] ? l : l.replace(CHECKSUM, "x"))).join("\n");
  const lines = new Set(withholdSecrets(t, path).lines);
  all.forEach((l, i) => { if (speaks[i] && /[:=]\s*["']?[0-9a-f]{32,}\b/i.test(l)) lines.add(i + 1); });
  const first = path === "" ? findSecretLike(t) : null;
  if (first) lines.add(first.line);
  return [...lines].sort((a, b) => a - b);
}
function noSecret(what: string, text: string): void { const [line] = secretLines(text); if (line !== undefined) throw new TeamError(`${what} may hold a secret${text.includes("\n") ? `, in line ${line}` : ""}: nothing was shared`); }

// ── who looks into what ──
export function wordsForTeam(text: string): string {
  const t = printable(text).replace(/\s+/g, " ").trim();
  if (t === "") throw new TeamError("say in a few words what you look into");
  if (t.length > MOST_WORDS) throw new TeamError(`it is longer than ${MOST_WORDS} characters`);
  noSecret("what you wrote", t);
  return t;
}
export async function tell(desk: Desk, configDir: string, text: string): Promise<Sent> {
  const words = wordsForTeam(text), t = signing(desk, configDir), id = `l-${randomBytes(5).toString("hex")}`, sent = await arrives(t, sayLooking(t.repoPath, { id, member: t.member, words }, t.key()), `${t.member} looks into something`);
  toldTeam(desk.workshopLog, "claim", id, desk.owner);
  return { id: `${t.member}--${id}`, ...sent };
}
export async function endTold(desk: Desk, configDir: string, given: string): Promise<Sent> {
  const t = signing(desk, configDir), x = toldIn(desk.hostDir).looking.find((l) => benchName(l) === given || (l.member === t.member && l.id === given));
  if (!x) throw new TeamError(`the team was told nothing under "${given}"`);
  if (x.member !== t.member) throw new TeamError(`${x.member} said that: only they can end it`);
  const files = endLooking(t.repoPath, benchName(x), t.key());
  return { id: benchName(x), ...(files.length > 0 ? await arrives(t, files, `${t.member} no longer looks into something`) : { arrived: true }) };
}

// ── a shared result ──
export interface ToShare { id: string; kind: SharedResult["kind"]; title: string; text: string; version: number; member: string; labels: { origins: string[] }; /** The file kept beside the note does not go. */ beside: boolean }
export function prepareShare(desk: Desk, configDir: string, given: string): ToShare {
  const t = signing(desk, configDir), l = linkable(desk.store, given);
  if (!l.note) throw new TeamError(l.what === "spike" ? `${given} has no report yet: conclude it first` : `${given} has no result yet`);
  const { note, text: whole } = desk.notebook.read(l.note);
  checkNotes([note], "shared", "team");
  const spike = l.what === "spike" ? desk.store.spikes.must(l.id) : undefined, checked = spike ? checkReport(desk.store, spike, bodyOf(whole)) : undefined, body = printable(checked?.text ?? bodyOf(whole)).trim();
  if (body === "") throw new TeamError(`there are no words in ${note.id} to share`);
  if (note.clearedAt === null) noSecret("it", body); // its owner looked at what was found, and said that it is none
  const origins = (checked ? reportOrigins(checked.measured, whole) : originsOf(note, whole)) as Origin[], text = `${writePageLabels(body, { origins, maturity: "exploratory" }).trim()}\n`;
  const title = ((/^# (.+)$/m.exec(body)?.[1] ?? firstWords(body)) || body.split("\n")[0]!).replace(/\s+/g, " ").trim().slice(0, 120) || "A note", before = toldIn(desk.hostDir).shared.find((x) => x.member === t.member && x.id === note.id);
  if (before?.text === text) throw new TeamError("the team has it already, as it is");
  return { id: note.id, kind: l.what === "spike" ? "report" : l.what === "session" ? "research" : "note", title, text, version: (before?.version ?? 0) + 1, member: t.member, labels: { origins }, beside: note.attachment !== null };
}
/** r54 (FR-030 to FR-034): something fed, as a text of its own. Who asks has looked for secrets and for restricted words. `id` is its name in the team, which says nothing about the item. */
export function prepareItem(desk: Desk, configDir: string, i: { id: string | null; title: string; text: string }): ToShare {
  const t = signing(desk, configDir), text = `${printable(i.text).trim()}\n`, title = printable(i.title).replace(/\s+/g, " ").trim().slice(0, 120) || "Something they fed", before = i.id === null ? undefined : toldIn(desk.hostDir).shared.find((x) => x.member === t.member && x.id === i.id);
  if (text === "\n") throw new TeamError("there are no words in it to share");
  if (before?.text === text) throw new TeamError("the team has it already, as it is");
  return { id: i.id ?? "", kind: "item", title, text, version: (before?.version ?? 0) + 1, member: t.member, labels: { origins: [] }, beside: false };
}
export async function share(desk: Desk, configDir: string, x: ToShare): Promise<Sent> {
  const t = signing(desk, configDir), files = shareResult(t.repoPath, { id: x.id, member: t.member, kind: x.kind, title: x.title, version: x.version, text: x.text }, t.key()), sent = await arrives(t, files, `${t.member} shares a ${x.kind === "note" ? "note" : x.kind === "report" ? "spike report" : x.kind === "item" ? "fed item" : "research result"}`);
  if (x.kind !== "item") toldTeam(desk.workshopLog, x.kind, x.id, desk.owner); // the Feed records its own
  return { id: `${t.member}--${x.id}`, ...sent };
}
export const sharedNamed = (desk: Desk, given: string) => sharedResult(toldIn(desk.hostDir).shared, given.replace(/^shared\//, ""));

// ── a spike goes to a colleague ──
const MOST_OUTPUT_SENT = 100_000;
export interface ToHandOn { handed: Omit<HandedSpike, "at" | "signature">; commits: number; /** Where the push goes. */ goesTo: string[]; findings: Finding[]; /** Not on the branch, and so not with it. */ tooLarge: string[]; /** Runs with an output that could go along. */ outputs: number }
/** Commits what is in the folder, on the spike's own branch and on this machine only, so that what is shown is what would leave. */
export async function prepareHandOn(desk: Desk, configDir: string, id: string, o: { to?: string; outputs?: boolean; notSecret?: string[] }): Promise<ToHandOn> {
  const t = signing(desk, configDir), { spikes } = desk.store, s = spikes.must(id), trust = needTrust(t.repoPath), to = o.to ?? "";
  if (!isLive(s)) throw new SpikeError(`${id} is ${s.state}`);
  if (!isName(to) || !own(trust.members, to) || isRevoked(trust, to)) throw new TeamError(`"${to}" is no member of the team`);
  if (to === t.member) throw new TeamError("that is you");
  if (activeIn(desk, id) || spikes.commands(id).some((c) => c.state === "running")) throw new SpikeError(`something still goes on in ${id}: stop it first`);
  const goesTo = await pushesTo(s.repo), below = await notThere(s.repo, s.base);
  if (below > 0) throw new SpikeError(`the spike began from ${below === 1 ? "a commit" : `${below} commits`} of ${s.baseName} that the team's repository does not have, and a push would take ${below === 1 ? "it" : "them"} along. Push ${s.baseName} first, or fetch if it is there already`);
  const { tooLarge } = await keepWork(s), commit = await tipOf(s.repo, s.branch);
  for (const [what, text] of [["the question", s.question], ["how the answer is recognised", s.judgedBy]] as const) noSecret(what, text);
  const ran = spikes.commands(id).filter((c) => c.startedAt !== null), hides = new Set(ran.filter((c) => (c.secretFlag && c.clearedAt === null) || secretLines(c.text).length > 0 || (o.outputs === true && c.clearedAt === null && secretLines(c.output).length > 0)).map((c) => c.id)), going = ran.filter((c) => !hides.has(c.id));
  const runs = going.map((c) => ({ text: c.text, state: c.state, exit: c.exit, ms: c.ms, ...(o.outputs && c.output !== "" ? { output: c.output.slice(0, MOST_OUTPUT_SENT), outputCut: c.outputCut || c.output.length > MOST_OUTPUT_SENT } : {}) }));
  const measured = spikes.measurements(id).filter((m) => !m.commandIds.some((c) => hides.has(c)) && secretLines(`${m.name} ${m.value}`).length === 0).map(({ name, value, unit }) => ({ name, value, unit }));
  const cleared = new Set(o.notSecret ?? []), findings = (await secretsOnTheWay(s.repo, s.base, commit, secretLines)).filter((f) => !cleared.has(findingId(f)));
  return { handed: { id, member: t.member, to, question: s.question, judgedBy: s.judgedBy, base: s.base, baseName: s.baseName, branch: s.branch, commit, usedMinutes: Math.round(s.usedSeconds / 60), runs, measured, leftOut: hides.size }, commits: await commitsIn(s.repo, s.base, commit), goesTo, findings, tooLarge, outputs: going.filter((c) => c.output !== "").length };
}
export const sayFinding = (f: Finding): string => `Commit ${f.commit.slice(0, 7)} holds what looks like a secret, in ${f.file === "" ? "its message" : f.file}, line ${f.line}.${f.gone ? " A later commit removed it, but a push takes the history along." : ""}`;
/** The push, then the word to the team, then the end here. Stopped in between, it is done again and goes on. */
export async function handOn(desk: Desk, configDir: string, x: ToHandOn): Promise<Sent> {
  if (x.findings.length > 0) throw new SpikeError(`the branch was not pushed. ${x.findings.map(sayFinding).join(" ")}`);
  const t = signing(desk, configDir), { spikes } = desk.store, s = spikes.must(x.handed.id);
  await pushSpike(s.repo, s.branch, x.handed.commit);
  const sent = await arrives(t, handOver(t.repoPath, x.handed, t.key()), `${t.member} hands a spike on to ${x.handed.to}`);
  await stopWork(desk, s.id);
  spikes.end(s.id, "handed-on", { because: `to ${x.handed.to}` });
  spikeEvent(desk.workshopLog, s.id, desk.owner, { type: "bench.spike-handed-on", minutes: x.handed.usedMinutes });
  await tidy(desk, spikes.must(s.id));
  return { id: `${t.member}--${s.id}`, ...sent };
}
const takenKey = (x: HandedSpike): string => `spike-taken:${benchName(x)}@${x.commit}`;
/** For this person, and not taken over yet. */
export function waitingHere(desk: Desk, configDir: string): HandedSpike[] { const t = teamAt(desk, configDir); return t ? toldIn(desk.hostDir).spikes.filter((x) => x.to === t.member && !desk.store.setting(takenKey(x))) : []; }
/** FR-072: goes on from the same commit, in a folder of one's own. Whoever takes it reads and allows each command anew: a yes does not travel. */
export async function takeOver(desk: Desk, configDir: string, about: BenchAbout, given: string, minutes: string | number | undefined): Promise<Spike> {
  const t = mustTeam(desk, configDir), found = toldIn(desk.hostDir).spikes.filter((x) => benchName(x) === given || x.id === given), h = found.find((x) => x.to === t.member) ?? found[0];
  if (!h) throw new TeamError(`no spike "${given}" was handed on, as far as is known here`);
  if (h.to !== t.member) throw new TeamError(`${h.member} handed it to ${h.to}`);
  if (desk.store.setting(takenKey(h))) throw new TeamError(`you took it over already, as ${desk.store.setting(takenKey(h))}`);
  const box = minutesIn(minutes, DEFAULT_BOX), repo = (await git(about.repoPath, "rev-parse", "--show-toplevel")).trim(), { spikes } = desk.store;
  await fetchSpike(repo, h);
  const same = await branchName(repo, h.branch).catch(() => undefined);
  spikes.tick();
  const spike = spikes.add({ factoryId: about.factoryId, repo, question: printable(h.question).trim(), judgedBy: printable(h.judgedBy).trim(), minutes: box, candidate: null, base: h.base, baseName: h.baseName, branch: (id) => same ?? `spike/${id}`, folder: (id) => join(desk.store.dir, "spikes", id) });
  try {
    spikes.setFrom(spike.id, { ref: benchName(h), by: h.member, at: h.at, runs: h.runs, measured: h.measured, leftOut: h.leftOut });
    await addWorktree(repo, spike.folder!, spike.branch, h.commit);
  } catch (e) { await removeWorktree(repo, spike.folder!).catch(() => {}); spikes.drop(spike.id); throw e; }
  desk.store.setSetting(takenKey(h), spike.id);
  spikeEvent(desk.workshopLog, spike.id, desk.owner, { type: "bench.spike-started", factory: about.factoryId, minutes: box });
  return spike;
}

// ── a candidate goes to the team's roadmap ──
/** FR-073: with what speaks for it as it stands now. Its restricted evidence stays, and so does the candidate until that is taken off. */
export async function prepareToTeam(desk: Desk, configDir: string, store: string, k: KnowledgeCtx, id: string): Promise<TeamRoadmapItem> {
  const t = signing(desk, configDir), trust = needTrust(t.repoPath), c = await mustCandidate(store, id);
  if (c.state === "merged" || c.state === "closed") throw new CandidateError(`${id} is ${c.state}`);
  if (trust.roadmap.items.some((i) => i.id === id)) throw new TeamError(`${id} is on the team's roadmap already`);
  if (!trust.roadmap.deciders.includes(t.member)) throw new TeamError("only a Decider of the team can propose a change of its roadmap");
  for (const p of listProposals(t.repoPath)) { const x = readProposal(t.repoPath, p); if (x?.target === "roadmap" && (x.content as RoadmapHead).items?.some((i) => i.id === id) && checkQuorum(t.repoPath, p).status === "pending") throw new TeamError(`${id} is proposed to the team already (${p}), and waits for its Deciders`); }
  const [v] = await viewsOf(k, [c]), pages = await listPages(k.bases);
  for (const e of c.evidence) {
    const [scope, ...name] = e.ref.split("/"), base = k.bases.find((x) => x.scope === scope), p = scope === "shared" || scope === "team" ? undefined : pageNamed(pages, scope!, name.join("/"));
    if (p && base && (await pageIsRestricted(base.path, p.path))) throw new TeamError(`${e.ref} is restricted, so what it says cannot go to the team. Take that evidence off first`);
  }
  const item: TeamRoadmapItem = { id, short: c.name, deps: [], candidate: { sentence: c.sentence, by: c.by, readiness: v!.readiness.because, assumptions: v!.assumptions.map((a) => ({ text: a.text, proven: a.proven })), evidence: v!.evidence.map((e) => ({ ref: e.ref, title: e.title, labels: e.labels, says: e.says, ...(e.answer ? { answer: e.answer } : {}), ...(e.why ? { why: e.why } : {}) })) } };
  noSecret("the candidate", [item.short, item.candidate!.sentence, ...item.candidate!.assumptions.map((a) => a.text), ...item.candidate!.evidence.flatMap((e) => [e.title, e.says])].join("\n"));
  return item;
}
/** A proposal with this person's own signature. Only the quorum of the team puts it on the roadmap. */
export async function toTeam(desk: Desk, configDir: string, item: TeamRoadmapItem): Promise<Sent & { proposal: string; inForce: boolean; asked: string[] }> {
  const t = signing(desk, configDir), head = needTrust(t.repoPath).roadmap, p = propose(t.repoPath, "roadmap", { ...head, items: [...head.items, item] }, t.member);
  if ("refused" in p) throw new TeamError(p.refused);
  const voted = vote(t.repoPath, p.proposalId, t.member, t.key());
  if ("refused" in voted) throw new TeamError(voted.refused);
  const out = checkQuorum(t.repoPath, p.proposalId), files = [`proposals/${p.proposalId}/proposal.json`, `proposals/${p.proposalId}/votes/${t.member}.sig`];
  if (out.status === "effective") { files.push(apply(t.repoPath, out).file); await record(t.hostDir, "team.roadmap-changed", "team", t.by, { proposalId: p.proposalId, contentDigest: contentDigest(out.proposal.content), signedBy: out.signedBy }); }
  else await record(t.hostDir, "team.roadmap-vote", `proposal:${p.proposalId}`, t.by, { proposalId: p.proposalId, by: t.member });
  const sent = await arrives(t, files, `${t.member} proposes a candidate for the team's roadmap`);
  toldTeam(desk.workshopLog, "candidate", item.id, desk.owner);
  return { id: item.id, proposal: p.proposalId, inForce: out.status === "effective", asked: out.status === "pending" ? out.asked : [], ...sent };
}
