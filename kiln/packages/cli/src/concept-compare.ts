// r60 T046, T047 (FR-030, FR-032–FR-034, research.md R11–R13): what comes after a merge — the comparison of what was built with the concept, in the background, and what a person makes of a difference. A merge waits for none of it.
import { actorFor } from "#contracts/events/grammar.ts";
import { sha256Hex } from "#durable/canonical.ts";
import type { BenchStore, Session } from "#bench/store.ts";
import { whyStopped } from "#bench/research.ts";
import { draftPath, startDraft } from "#bench/concept/draft.ts";
import { mergedFeatures, readDifference, readDifferences, type Difference, type How, type MergedFeature } from "#durable/concept/differences.ts";
import { inForce, readConcept, type Snapshot } from "#durable/concept/documents.ts";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import type { Reader } from "#durable/store.ts";
import { withReader } from "#durable/record/tools.ts";
import { beginComparison, compareHandler, questionOf, sentenceDigest, type CompareDeps } from "#explore/compare.ts";
import { EXPLORER } from "#explore/ask.ts";
import { inWords, parseBlocks } from "#knowledge/concepts/blocks.ts";
import { readDifferencePage, withDecision, wordsOn, writeDifferences } from "#knowledge/concepts/differences.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { changedSince } from "#scan/claims-changed.ts";
import { Usage } from "./bench-client.ts";
import { benchModelFor } from "./bench-port.ts";
import { recordFact } from "./concept-port.ts";
import { at, pageAt, type Ctx } from "./concept-commands.ts";
import { shortId } from "./brief-text.ts";

const ACTIVE = ["planned", "waiting", "running"], TRIES = 3, HOUR = 3_600_000;
/** The explorer's model. One that runs elsewhere is used only where a person named it for the explorer: merged code goes nowhere because another role may send something. */
export function explorerModel(parsed: ParsedConfig, factoryId: string): string {
  const own = parsed.factories.get(factoryId)?.tierOverrides, named = parsed.tiers[EXPLORER] !== undefined || (typeof own === "object" && own !== null && EXPLORER in own), m = benchModelFor(parsed, factoryId, EXPLORER);
  if (m.locality !== "local" && !named) throw new Error(`nobody chose a model for the explorer here, and the strongest one, ${m.model}, runs elsewhere: name a tier for "explorer" in tiers.yaml`);
  return m.model;
}
export const pinsIn = async (store: string): Promise<MergedFeature[]> => withReader(store, mergedIn);
export const mergedIn = async (r: Pick<Reader, "docs">): Promise<MergedFeature[]> => mergedFeatures(await r.docs<ConceptPinDocData>("kiln.concept-pin"));
const sessionsOf = (store: BenchStore, factoryId: string, m: MergedFeature): Session[] => store.sessions({ factoryId, kind: "compare" }).filter((s) => { const q = questionOf(s); return q?.feature === m.feature && q.commit === m.pin.merged!.head; });
const whyKey = (factoryId: string, m: MergedFeature): string => `compare-why:${factoryId}:${m.feature}`;

/** Starts what is due: once for each merged feature, again after a restart, and again later when there was no model. Never two at a time for one feature. */
export async function compareDue(d: CompareDeps, merged: MergedFeature[], start: (session: string) => Promise<unknown>, now = Date.now()): Promise<void> {
  for (const m of merged) {
    if (m.done || m.pin.merged!.head === null) continue;
    const had = sessionsOf(d.store, d.factoryId, m), active = had.find((s) => ACTIVE.includes(s.state));
    if (active) { await start(active.id); continue; } // one that a stop kept from starting; else it is a repeat, and goes on
    const away = had.filter((s) => s.stopCode === "model-unavailable"); // a model that is away may come back: asked for less and less often, at least once a day
    if (had.filter((s) => s.state === "stopped").length - away.length >= TRIES || had.some((s) => s.state === "cancelled")) continue;
    if (away.length > 0 && now - away.at(-1)!.createdAt < HOUR * Math.min(24, 2 ** (away.length - 1)) * 0.9) continue;
    const b = await beginComparison(d, m.feature, m.pin);
    if ("why" in b) d.store.setSetting(whyKey(d.factoryId, m), b.why); else if ("session" in b) await start(b.session);
  }
}
export { compareHandler };

/** A merged feature that was not compared, and why. */
export function notCompared(store: BenchStore, factoryId: string, merged: MergedFeature[]): { feature: string; why: string; waiting: boolean }[] {
  return merged.filter((m) => !m.done).map((m) => {
    if (m.pin.merged!.head === null) return { feature: m.feature, waiting: false, why: "it was not recorded which commit was approved: this factory had no worktree then" };
    const last = sessionsOf(store, factoryId, m).at(-1);
    if (last && ACTIVE.includes(last.state)) return { feature: m.feature, waiting: true, why: last.state === "running" ? "it is being compared now" : "it waits until feature work is done" };
    if (last && last.state !== "complete") return { feature: m.feature, waiting: false, why: whyStopped(last.stopCode ?? "cancelled") };
    return { feature: m.feature, waiting: false, why: store.setting(whyKey(factoryId, m)) ?? "it has not begun yet" };
  });
}

// ── the commands ──
const inFactory = (c: Ctx): void => { if (c.place.space) throw new Error(`"${c.place.space.name}" is an explore space: nothing is merged there, so nothing differs`); };
const read = (c: Ctx): Snapshot => c.place.writer.snapshot;
const placeText = (d: Difference): string => d.places.map((p) => `${p.file}:${p.from}${p.to === p.from ? "" : `-${p.to}`}`).join(", ");
const about = (d: Difference): string => d.concepts.map((x) => `${x.id}, version ${x.version}`).join("; ");
async function oneOf(c: Ctx, id: string | undefined): Promise<Difference> {
  if (id === undefined) throw new Usage("name the difference, for example d-1a2b3c4d5e");
  const d = await readDifference(read(c), id);
  if (!d) throw new Error(`there is no difference "${id}". See them: kiln concept differences ${at(c)}`);
  return d;
}
/** Data-model.md §2: it says that something moved, and resolves nothing. */
async function outOfDate(c: Ctx, all: Difference[], merged: MergedFeature[]): Promise<Map<string, string>> {
  const out = new Map<string, string>(), about = c.place.client && (await c.place.client.bench.about()), code = about && !("refused" in about) ? about.repoPath : undefined, head = merged.findLast((m) => m.pin.merged!.head !== null)?.pin.merged!.head;
  const stateOf = code && head ? changedSince(code, head) : undefined;
  for (const d of all) {
    if (d.state !== "open") continue;
    const says: string[] = [];
    for (const x of d.concepts) {
      const now = await pageAt(c, x.id).catch(() => undefined), ideas = now && new Map(parseBlocks(now.text).blocks.map((b) => [b.id, sentenceDigest(inWords(b))]));
      if (ideas && now.version !== x.version && x.ideas.some((i) => ideas.get(i.id) !== i.digest)) says.push(`${x.id} has changed since`);
    }
    if (stateOf && (await stateOf(d.places.map((p) => ({ ref: `${p.file}:${p.from}-${p.to}`, at: d.commit })))) === "changed") says.push("the code has changed since");
    if (says.length > 0) out.set(d.id, says.join("; "));
  }
  return out;
}
export async function differences(c: Ctx, _name: string, words: string[]): Promise<number> {
  inFactory(c);
  if (words.length > 1) throw new Usage(`"${words[1]}" was not expected`);
  if (words.length === 1) {
    const d = await oneOf(c, words[0]), text = await readDifferencePage(c.place.vault, d.id);
    c.say(text?.replace(/^---\n[\s\S]*?\n---\n/, "").trim() ?? `The page of ${d.id} is not in the knowledge base at ${c.place.vault}.`, { ...d, text: text ?? null });
    return 0;
  }
  const merged = await pinsIn(c.place.store), every = await readDifferences(read(c)), all = c.a.has("all") ? every : every.filter((d) => d.state === "open"), old = await outOfDate(c, all, merged), missing = notCompared(c.desk.store, c.place.factoryId, merged);
  const rows = await Promise.all(all.map(async (d) => ({ ...d, ...wordsOn((await readDifferencePage(c.place.vault, d.id)) ?? ""), ...(old.has(d.id) ? { mayBeOutOfDate: old.get(d.id)! } : {}) })));
  c.say([
    ...(rows.length === 0 ? [c.a.has("all") ? "No difference was found so far." : "No open differences."] : ["Inferred by a model, and not checked by a person. KILN has changed neither the concept nor the code.", ""]),
    ...rows.map((d) => [`${d.id}  ${d.state === "open" ? "open" : `${d.resolution!.how}, by ${d.resolution!.by}${d.resolution!.ref ? ` (${d.resolution!.ref})` : ""}`}${d.mayBeOutOfDate ? `  may be out of date: ${d.mayBeOutOfDate}` : ""}`, `  The concept: ${d.sentence} (${about(d)})`, `  The code: ${placeText(d)}, at ${d.commit.slice(0, 8)}, built by ${shortId(d.feature)}`, ...(d.why ? [`  ${d.why}`] : [])].join("\n")),
    ...(missing.length > 0 ? ["", "Merged, and not compared:", ...missing.map((m) => `  ${shortId(m.feature)}: ${m.why}${m.waiting ? "" : `. Try it now: kiln concept compare ${m.feature} ${at(c)}`}`)] : []),
    ...(rows.some((d) => d.state === "open") ? ["", `See one: kiln concept differences <difference> ${at(c)}`, `Decide: kiln concept resolve <difference> revise | propose | accept [--reason <text>] ${at(c)}`] : []),
  ].join("\n"), { differences: rows, notCompared: missing });
  return 0;
}

const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** FR-032, FR-033: a person's choice, recorded with their name. It changes no concept, no roadmap and no code. */
export async function resolve(c: Ctx, _name: string, words: string[]): Promise<number> {
  inFactory(c);
  const [id, how, ...more] = words, reason = c.a.one("reason")?.trim() ?? "", by = actorFor(c.desk.owner);
  if (more.length > 0) throw new Usage(`"${more[0]}" was not expected`);
  if (!["revise", "propose", "accept"].includes(how)) throw new Usage("say what is to happen: revise (the concept), propose (a feature that changes the code) or accept (both stay as they are)");
  if (how === "accept" && reason === "") throw new Usage("say why the difference may stay, with --reason");
  const d = await oneOf(c, id);
  if (d.state !== "open" && !(d.resolution!.how === how && d.resolution!.by === by)) throw new Error(`${d.id} was resolved already: ${d.resolution!.how}, by ${d.resolution!.by}`);
  if (d.state !== "open") { c.say(`${d.id}: ${how}, by ${by}, on record already.`, { id: d.id, how, by, ...(d.resolution!.ref ? { ref: d.resolution!.ref } : {}) }); return 0; }
  const text = await readDifferencePage(c.place.vault, d.id);
  if (text === undefined) throw new Error(`the page of ${d.id} is not in the knowledge base at ${c.place.vault}`);
  let said: string, ref: string | undefined;
  if (how === "revise") {
    const names = d.concepts.map((x) => x.id), name = c.a.one("concept") ?? names[0];
    if (!names.includes(name) || (names.length > 1 && !c.a.has("concept"))) throw new Usage(`say which concept is to be revised, with --concept: ${names.join(", ")}`);
    const current = (await pageAt(c, name))!, w = wordsOn(text);
    if (!inForce(await readConcept(read(c), name))) throw new Error(`"${name}" has no approved version`);
    const { draft, resumed } = startDraft(c.author, c.place.factoryId, name, { page: { ...current.page, version: current.version } });
    if (!resumed) await recordFact(c.place, by, `concept-session:${draft.draft.id}`, { kind: "opened", conceptId: name });
    const opening = `This session began with difference ${d.id}. ${d.concepts.find((x) => x.id === name)!.ideas.map((i) => i.id).join(", ")} says: "${w.sentence}" The merged code at ${placeText(d)} may do something else.${w.why ? ` A model put it like this: ${w.why}` : ""} What should the concept say?`;
    if (!c.desk.store.conceptMessages(draft.draft.id).some((m) => m.text.includes(d.id))) c.desk.store.addConceptOpening(draft.draft.id, opening); // the code itself is not in it: the concept-maker may have a model elsewhere
    ref = name;
    said = `${opening}\n\nYour draft of "${name}": ${draftPath(c.desk.store, draft.draft)}\nTalk it out: kiln concept talk ${name} ${at(c)}\n"${name}" stays at version ${current.version} until you approve another.`;
  } else said = how === "accept" ? "Both stay as they are. It is not reported again until the sentence or these lines change." : "";
  const page = withDecision(text, { how: how as How, by: by.replace(/^human@/, ""), day: today(), reason }), once = sha256Hex(page).slice(0, 10); // the page first: a kill before the record leaves the difference open, and the same command finishes it
  await writeDifferences(c.place.vault, `concept-resolved-${d.id}-${once}`, [{ id: d.id, text: page }], `concept: ${d.id} resolved`);
  const row = how === "propose" ? { short: `Bring the code in line with ${d.concepts.map((x) => x.id).join(" and ")} (${d.id})`, reason: reason || `The merged code differs from the concept: see ${d.id}.` } : undefined;
  const out = await c.place.writer.record(`concept-resolve:${d.id}:${once}`, { kind: "resolve", conceptId: "", difference: d.id, how: how as How, ...(ref ? { ref } : {}), ...(row ? { row } : {}) }, by);
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  if (how === "propose") said = `A proposal for the roadmap: ${out.result.ref}, "${row!.short}". Nothing is admitted.\nSee it: kiln roadmap proposals ${at(c)}`;
  c.say(`${d.id}: ${how}, by ${by}.\n${said}`, { id: d.id, how, by, ...(out.result.ref ? { ref: out.result.ref } : {}) });
  return 0;
}

/** Again, by hand: with a stronger model, or after the concept was revised. What was reported before is not reported twice. */
export async function compare(c: Ctx, _name: string, words: string[]): Promise<number> {
  inFactory(c);
  if (words.length !== 1) throw new Usage("name one merged feature");
  const { client, store, factoryId } = c.place, merged = await pinsIn(store), like = merged.filter((m) => m.feature === words[0] || m.feature.startsWith(words[0])), m = like.find((x) => x.feature === words[0]) ?? (like.length === 1 ? like[0] : undefined);
  if (!m) throw new Error(like.length > 1 ? `more than one feature begins with "${words[0]}"` : `"${words[0]}" was not merged, or was admitted without a concept set${merged.length > 0 ? `. Merged: ${merged.map((x) => x.feature).join(", ")}` : ""}`);
  if (!client) throw new Error(`the factory is not running, and the explorer is asked through it (start it with: kiln owner ${at(c)})`);
  const before = new Set((await readDifferences(read(c))).map((d) => d.id)), asked = await client.bench.compare(m.feature);
  if ("refused" in asked) throw new Error(asked.detail);
  if (asked.why) throw new Error(`it was not compared: ${asked.why}`);
  if (asked.session) {
    if (!c.json) console.log("The explorer is comparing what was built with the concept …");
    while (ACTIVE.includes(c.desk.store.session(asked.session)!.state)) await new Promise((r) => setTimeout(r, 200));
    const end = c.desk.store.session(asked.session)!;
    if (end.state !== "complete") throw new Error(`it was not compared: ${whyStopped(end.stopCode ?? "cancelled")}${end.errorDetail ? ` (${end.errorDetail.split("\n")[0]})` : ""}`);
  }
  const now = (await pinsIn(store)).find((x) => x.feature === m.feature)!.pin.compared!, found = (await readDifferences(read(c))).filter((d) => !before.has(d.id));
  c.say([
    now.concepts === 0 ? "No approved concept speaks about what this feature built. Nothing was compared." : `Compared with ${now.concepts} concept${now.concepts === 1 ? "" : "s"} at commit ${now.commit.slice(0, 8)}: ${found.length === 0 ? "nothing new" : `${found.length} new difference${found.length === 1 ? "" : "s"}: ${found.map((d) => d.id).join(", ")}`}.`,
    ...(now.leftOut ? [`${now.leftOut} passage${now.leftOut === 1 ? " was" : "s were"} not compared: ${now.leftOut === 1 ? "it" : "they"} did not fit, or the model gave no answer about ${now.leftOut === 1 ? "it" : "them"}.`] : []),
    ...(now.dropped > 0 ? [`${now.dropped} statement${now.dropped === 1 ? "" : "s"} of the model had no sentence or no lines that KILN could find, and ${now.dropped === 1 ? "is" : "are"} left out.`] : []), "A model compared them: it can miss a difference.",
  ].join("\n"), { feature: m.feature, ...now, new: found.map((d) => d.id) });
  return 0;
}
