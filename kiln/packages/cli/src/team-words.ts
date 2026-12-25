// r61 T048 to T050 (FR-011, FR-040, FR-042): the words that Team space uses for what a team space holds. All that a colleague wrote goes through `plain`: a sign that hides text or turns it around is shown as what it is.
import { canonicalJson } from "#durable/canonical.ts";
import type { JSON as Json } from "#durable/types.ts";
import { inPlain } from "#bench/spike/command.ts";
import type { QuorumOutcome } from "#team/quorum.ts";
import type { Proposal, RoadmapHead, RulesHead, TeamRoadmapItem, TeamRule } from "#team/repository.ts";
import { fingerprint, short } from "#team/keys.ts";
import type { RequestKind } from "#team/requests.ts";
import { own, shortKey, type TeamState } from "#team/trust.ts";
import { lines } from "./policy-words.ts";

export const plain = (s: string): string => inPlain(s).text;
/** A name or a title inside a sentence: on one line, and not longer than a line. */
export const named = (s: string, most = 120): string => { const t = plain(s.replace(/\s+/g, " ").trim()); return t.length > most ? `${t.slice(0, most - 1)}…` : t; };
const list = (all: string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);

export const KINDS: Record<RequestKind, { ask: string; what: string; choose: string; means: string }> = {
  opinion: { ask: "asks for your opinion on", what: "opinion on", choose: "An opinion", means: "They write what they think. It lapses after seven days without an answer." },
  "required-review": { ask: "asks for your review of", what: "review of", choose: "A review", means: "They approve or decline. A rule of the team can ask for one before a merge." },
  "delegated-decider": { ask: "asks you to decide in their place on", what: "decisions on", choose: "To decide in your place", means: "If they accept, they can decide your gates of this feature until the day you name." },
  "hand-over": { ask: "wants to hand over to you:", what: "hand-over of", choose: "To take over", means: "If they accept, they can decide your gates of this feature from then on, until you take it back." },
};
export const isGrant = (k: RequestKind): boolean => k === "delegated-decider" || k === "hand-over";

export function ruleWords(r: TeamRule): string {
  if (r.kind === "protected-path") return `${plain(r.path)} is protected. Who works there has it alone, and ${named(r.owner)} looks after it.`;
  const by = r.reviewer ? named(r.reviewer) : "another member";
  if (r.kind === "concept-review") return `A new version of ${r.concepts.length > 0 ? `the shared ${r.concepts.length === 1 ? "concept" : "concepts"} ${list(r.concepts.map((c) => named(c)))}` : "every shared concept"} needs a review by ${by}.`;
  return `${r.paths.length > 0 ? `A change in ${list(r.paths.map(plain))}` : "Every feature"} needs a review by ${by} before it is merged.`;
}
const candidateWords = (c: NonNullable<TeamRoadmapItem["candidate"]>): string[] => [`Its candidate says: ${plain(c.sentence)}`, `Readiness: ${plain(c.readiness)}`, ...c.evidence.map((e) => `Evidence “${named(e.title)}” (${plain(e.labels)}): ${plain(e.says)}${e.why ? ` It did not count: ${plain(e.why)}` : ""}`), ...c.assumptions.map((a) => `It assumes: ${plain(a.text)}${a.proven ? "" : " (not proven)"}`)];

/** What a proposal does, in sentences. `title` finishes “Anna proposes: …”. */
export function changeWords(s: TeamState, p: Pick<Proposal, "target" | "content">): { title: string; says: string[] } {
  if (p.target === "rules") {
    const was = s.rules.rules.map((r) => JSON.stringify(r)), next = (p.content as RulesHead).rules, now = next.map((r) => JSON.stringify(r)), fresh = next.filter((r) => !was.includes(JSON.stringify(r))), gone = s.rules.rules.filter((r) => !now.includes(JSON.stringify(r)));
    const says = [...fresh.map((r) => `New rule: ${ruleWords(r)}`), ...gone.map((r) => `No longer a rule: ${ruleWords(r)}`)];
    return { title: fresh.length === 1 && gone.length === 0 ? "a new rule" : fresh.length === 0 && gone.length === 1 ? "to end a rule" : "other rules", says: says.length > 0 ? says : ["The rules stay the same. Only their order or their form changes."] };
  }
  const a = s.roadmap, b = p.content as RoadmapHead, says: string[] = [], titles: string[] = [], had = new Map(a.items.map((i) => [i.id, i])), has = new Map(b.items.map((i) => [i.id, i])), add = (title: string, ...say: string[]): void => { titles.push(title); says.push(...say); };
  const key = (id: string): string => { const k = own(b.keys, id); return k ? `Their key is ${short(k)}. Ask them whether it is theirs.` : "Their key is not named."; };
  for (const id of b.deciders.filter((d) => !a.deciders.includes(d))) add(`that ${named(id)} decides with you`, `${named(id)} may propose and sign changes of the team from then on. ${key(id)}`);
  for (const id of a.deciders.filter((d) => !b.deciders.includes(d))) add(`that ${named(id)} decides no more`, `${named(id)} may not propose or sign changes any more.`);
  for (const id of b.revoked.filter((d) => !a.revoked.includes(d))) add(`that ${named(id)} leaves the team`, `Nothing that ${named(id)} signs from then on counts, for nobody in the team.`);
  for (const id of a.revoked.filter((d) => !b.revoked.includes(d))) add(`that ${named(id)} comes back`, `What ${named(id)} signs counts again. ${s.members[id] ? `Their key is ${shortKey(s, id)}.` : ""}`.trim());
  for (const i of b.items) {
    const was = had.get(i.id);
    if (!was) add(`“${named(i.short)}” on the team roadmap`, `New: ${named(i.short)}${i.deps.length > 0 ? `. It needs first: ${list(i.deps.map((d) => named(has.get(d)?.short ?? d)))}` : ""}${i.owner ? `. ${named(i.owner)} looks after it` : ""}.`, ...(i.candidate ? candidateWords(i.candidate) : []));
    else if (JSON.stringify(was) !== JSON.stringify(i)) add(`another “${named(was.short)}”`, `“${named(was.short)}” changes: ${list([...(was.short !== i.short ? [`it is called “${named(i.short)}”`] : []), ...(JSON.stringify(was.deps) !== JSON.stringify(i.deps) ? [i.deps.length > 0 ? `it needs first ${list(i.deps.map((d) => named(has.get(d)?.short ?? d)))}` : "it needs nothing first"] : []), ...(was.owner !== i.owner ? [i.owner ? `${named(i.owner)} looks after it` : "nobody looks after it"] : []), ...(JSON.stringify(was.candidate) !== JSON.stringify(i.candidate) ? ["what speaks for it is another text, which stands below"] : [])])}.`);
  }
  for (const i of a.items.filter((x) => !has.has(x.id))) add(`to take “${named(i.short)}” off the team roadmap`, `“${named(i.short)}” is taken off.`);
  if (a.quorum !== b.quorum) { says.push(`A change of the team needs ${b.quorum} signatures from then on. Until now: ${a.quorum}.`); if (titles.length === 0) titles.push("another number of signatures"); }
  if (JSON.stringify(a.keys) !== JSON.stringify(b.keys) && titles.length === 0) add("agreed keys", "It notes the keys of the deciders.");
  if (b.concepts !== undefined && JSON.stringify(a.concepts) !== JSON.stringify(b.concepts)) says.push(`It also confirms how far these shared concepts have come: ${list(Object.keys(b.concepts).map((c) => named(c)))}.`);
  if (a.items.length === b.items.length && titles.length === 0 && a.items.some((i, n) => i.id !== b.items[n]!.id)) add("another order", "The features of the roadmap stand in another order.");
  return { title: titles.length === 1 ? titles[0]! : titles.length === 0 ? "a change of the team roadmap" : `${titles.length} changes of the team roadmap`, says: says.length > 0 ? says : ["It says the same as what is agreed now."] };
}
/** The whole of it: every field that differs, as it is signed. `from` is no part of a proposal: KILN adds it when it comes into force. */
export function wholeChange(s: TeamState, p: Pick<Proposal, "target" | "content">): { cls: "gone" | "new" | null; text: string }[] {
  const text = (x: object): string => { const { from: _from, ...rest } = x as Record<string, unknown>; return JSON.stringify(JSON.parse(canonicalJson(rest as Json)), null, 2); };
  return lines(text(p.target === "roadmap" ? s.roadmap : s.rules), text(p.content)).map((l) => ({ ...l, text: plain(l.text) }));
}
export const standingWords = (o: QuorumOutcome): string => (o.status === "effective" ? "It is in force." : o.status === "pending" ? `${o.signedBy.length} of ${o.needed} have signed. It waits for ${list(o.asked.map((x) => named(x)))}.` : o.status === "expired" ? "It was not agreed within fourteen days. Propose it again." : `It cannot come into force: ${o.why}.`);

/** What a file of the team space is, for somebody who never saw one. `read`: its JSON, when it is one. */
export function fileWords(file: string, read: Record<string, unknown> | undefined, me: string, title: (proposal: string) => string | undefined): string {
  const x = read ?? {}, t = (v: unknown): string => named(typeof v === "string" ? v : "?"), mine = (who: unknown): string => (who === me ? "your" : `${t(who)}’s`), m = /^([^/]+)\/(.+)$/.exec(file);
  switch (m?.[1]) {
    case "members": return `${mine(m[2]!.replace(/\.json$/, "")).replace(/^your$/, "your")} name and public key`;
    case "proposals": { const [id, ...rest] = m[2]!.split("/"), of = title(id!); return rest[0] === "votes" ? `${mine(rest[1]?.replace(/\.sig$/, ""))} signature${of ? ` for ${of}` : ""}` : `the proposal${of ? `: ${of}` : ""}`; }
    case "claims": return x.releasedAt ? `that ${x.workshop === me ? "you" : t(x.workshop)} gave up ${t(x.itemId)}` : `${mine(x.workshop)} claim on ${t(x.itemId)}`;
    case "requests": return file.endsWith(".response.json") ? `${mine(x.by)} answer` : x.revokedAt ? `that a request to ${t(x.to)} is taken back` : `${mine(x.from)} request to ${t(x.to)}`;
    case "knowledge": return `the page ${named(m[2]!)}`;
    case "bench": return "something from a bench";
    case "concepts": return "a shared concept";
    default: return file === "roadmap.md" ? "the team roadmap, as it was agreed" : file === "rules.md" ? "the team’s rules, as they were agreed" : named(file);
  }
}
/** The people a state names, for the comparison. */
export const peopleOf = (s: TeamState): { name: string; id: string; decides: boolean; revoked: boolean; key: string }[] => Object.keys(s.members).sort().map((id) => ({ id, name: named(id), decides: s.roadmap.deciders.includes(id) && !s.roadmap.revoked.includes(id), revoked: s.roadmap.revoked.includes(id), key: fingerprint(s.members[id]!) ? shortKey(s, id) : "no key" }));

/** A refusal, without the commands of the terminal. */
export function saidPlainly(refused: string): string {
  const of = (re: RegExp): string[] | null => re.exec(refused); let m: string[] | null;
  if ((m = of(/"([^"]+)" is not a current (?:roadmap )?decider/))) return "only those who decide in this team can propose or sign that";
  if ((m = of(/is already claimed by workshop "([^"]+)"/))) return `${named(m[1]!)} has taken it already`;
  if (of(/already has a response/)) return "it is answered already";
  if ((m = of(/was sent to "([^"]+)"/))) return `it was sent to ${named(m[1]!)}: only they can answer it`;
  if (of(/^request "[^"]*" was revoked/)) return "it was taken back in the meantime";
  if (of(/^claim "[^"]*" was already released/)) return "it was given up already";
  if (of(/is not the one that was shown/)) return "the text was changed since you read it. Read it again";
  if (of(/is not the code of what the team space says/)) return "the team space says something else now, or this is not its code. Look at it again";
  if ((m = of(/names another key for "([^"]+)"/))) return `the proposal names another key for ${named(m[1]!)} than this workshop knows. Ask them which one is theirs`;
  if (of(/is not a known member/)) return "somebody in it has not joined the team yet, or you have not fetched since";
  if (of(/already exists$/)) return "it is there already";
  if (of(/no open proposal|no request|no claim/)) return "it is not there any more";
  return plain(refused.replace(/\s*\((?=[^()]*kiln team)[^()]*\)/g, "").replace(/[:,]?\s*(?:run|with|and)?\s*"kiln team [^"]*"/g, "").trim()).slice(0, 400);
}
