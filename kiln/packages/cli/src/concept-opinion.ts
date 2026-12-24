// r60 stage 3 (T101, R22; FR-060, FR-061): `kiln concept opinion`. First which model, where it runs and what it reads; it is asked when the person says so. Its remarks are theirs alone, and an approval never mentions them.
import { isOutdated, materialFor, REMARK_WORDS, roomOf, takeRemark, tookPart, whoMayBeAsked, type Choice, type Material, type OpinionModel } from "#bench/concept/opinion.ts";
import type { OpenDraft } from "#bench/concept/draft.ts";
import type { ConceptOpinion } from "#bench/store.ts";
import { whyStopped } from "#bench/research.ts";
import { inWords, parseBlocks } from "#knowledge/concepts/blocks.ts";
import { MAKER } from "#knowledge/concepts/page.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, type ParsedConfig } from "#record/config/read.ts";
import { checkEgress } from "#workers/conversation.ts";
import { Usage } from "./bench-client.ts";
import { benchModelFor, contextIn } from "./bench-port.ts";
import { approvedPages } from "./concept-port.ts";
import { at, chosen, mine, numbers, ran, WHERE, type Ctx } from "./concept-service.ts";

/** What a page of a concept can be taken for: the text decides, so each of them has to be allowed. */
const SAMPLES = ["a sentence", "## Functional Requirements", "## Research"];
const mayGo = (p: ParsedConfig, factoryId: string) => (locality: OpinionModel["locality"]): boolean => {
  if (locality === "local") return true;
  try { for (const content of SAMPLES) checkEgress({ role: MAKER, content, locality, factory: p.factories.get(factoryId) }); return true; } catch { return false; }
};
const modelsIn = (p: ParsedConfig): OpinionModel[] => [...p.models.values()].map((m) => ({ id: String(m.id), family: String(m.family ?? ""), locality: modelLocalityOf(p, m) ?? "remote", names: [String(m.id), ...(Array.isArray(m.providers) ? (m.providers as { modelId?: unknown }[]).flatMap((x) => (typeof x.modelId === "string" ? [x.modelId] : [])) : [])] }));

interface Plan { choice: Choice; model: OpinionModel; material: Material; took: string[] }
const choiceOf = (c: Ctx, o: OpenDraft, p: ParsedConfig): { took: string[]; choice: Choice } => { const took = tookPart(c.desk.store, o, () => benchModelFor(p, c.place.factoryId, MAKER).model); return { took, choice: whoMayBeAsked(modelsIn(p), took, mayGo(p, c.place.factoryId)) }; };
async function plan(c: Ctx, o: OpenDraft): Promise<Plan> {
  const p = readConfig(c.place.configDir), { took, choice } = choiceOf(c, o, p), wanted = c.a.one("model");
  const model = wanted === undefined ? choice.offered[0] : choice.offered.find((m) => m.id === wanted);
  const not = choice.not.map((x) => `\n  ${x.id}: ${x.why}`).join("");
  if (!model && wanted !== undefined) { const why = choice.not.find((x) => x.id === wanted)?.why; throw new Error(why ? `${wanted} cannot give a second opinion here: ${why}` : `"${wanted}" is not in models.yaml. These can be asked: ${choice.offered.map((m) => m.id).join(", ") || "none"}`); }
  if (!model) throw new Error(`there is no other model to ask for a second opinion:${not}\nAdd one to models.yaml, or approve without: an opinion is never needed`);
  return { choice, model, took, material: materialFor(o, await approvedPages(c.place.vault, c.place.writer.snapshot, o.draft.name), roomOf(contextIn(p, model.id))) };
}
const readsWhat = (name: string, m: Material): string[] => [
  `It reads: ${[m.inPart ? `part of your draft of "${name}" (it is too long for this model)` : `your draft of "${name}"`, ...m.pages.map((p) => p.name)].join(", ")}. Not the conversation.`,
  ...(m.leftOut.length > 0 ? [`Linked, but too long to fit: ${m.leftOut.join(", ")}`] : []), ...(m.notLinked.length > 0 ? [`Not read, because nothing links them with the draft: ${m.notLinked.join(", ")}`] : []),
];

function describe(name: string, o: OpenDraft, x: ConceptOpinion, where: string): string {
  const own = new Map(o.ideas.map((i) => [i.id, i.text]));
  const words = (s: string | undefined): string => { const t = (s ?? "").replace(/\s+/g, " "); return t.length > 160 ? `${t.slice(0, 160).trimEnd()}…` : t; };
  const remarks = x.remarks.map((r) => [
    `${r.n}. ${REMARK_WORDS[r.kind]}${r.section && r.ideas.length === 0 ? `, in "${r.section}"` : ""}${isOutdated(r, o) ? "  (you have changed these words since)" : ""}`, ...r.ideas.map((i) => `   ${i}: ${words(own.get(i))}`), ...r.pages.map((p) => `   ${p.page}, ${p.idea}`), `   ${r.why}`, ...(r.instead ? [`   It could read: ${r.instead}`] : []),
  ].join("\n"));
  return [
    `What ${x.model} says of your draft of "${name}". A model's opinion, which nobody checked: KILN only looked that the ideas it names exist. Nothing waits for it.`, "",
    !x.usable ? "It did not answer in a form that KILN can read." : remarks.length > 0 ? remarks.join("\n\n") : "It has nothing to remark. That does not mean that there is nothing.",
    ...(x.dropped > 0 ? ["", `Left out: ${x.dropped} remark${x.dropped === 1 ? "" : "s"} that named what does not exist, or that came after the tenth.`] : []),
    ...(x.leftOut.length > 0 || x.inPart ? ["", `It did not read: ${[...x.leftOut, ...(x.inPart ? ["parts of your draft"] : [])].join(", ")}`] : []),
    ...(remarks.length > 0 ? ["", `Make a remark a suggestion for your draft: kiln concept opinion ${name} --take <n> ${where}`] : []),
  ].join("\n");
}
export async function opinion(c: Ctx, name: string, words: string[]): Promise<number> {
  if (words.length > 0) throw new Usage(`"${words[0]}" was not expected`);
  if (c.place.space) throw new Error("a second opinion needs a factory. Make one from this space first; your drafts go with it: kiln init --from-space " + c.place.space.name);
  const o = await mine(c, name), last = c.desk.store.opinions(o.draft.id).at(-1), take = c.a.one("take");
  if (take !== undefined || c.a.has("last")) {
    if (!last) throw new Error(`nobody was asked about this draft yet: kiln concept opinion ${name} ${at(c)}`);
    if (take === undefined) { c.say(describe(name, o, last, at(c)), last); return 0; }
    const ns = numbers([take]).map((n) => takeRemark(c.desk.store, o, last, n));
    c.say(`Suggested now, and not in your draft: ${ns.join(", ")}. See: kiln concept show ${name} ${at(c)}\nTake in: kiln concept accept ${name} ${ns.join(" ")} ${at(c)}`, { suggestions: ns });
    return 0;
  }
  chosen(c);
  if (parseBlocks(o.text).blocks.every((b) => inWords(b).trim() === "")) throw new Error("there is nothing in the draft to have an opinion on yet");
  const p = await plan(c, o), shown = { model: p.model.id, locality: p.model.locality, tookPart: p.took, offered: p.choice.offered.map((m) => ({ model: m.id, locality: m.locality })), notOffered: p.choice.not, reads: p.material.pages.map((x) => x.name), leftOut: p.material.leftOut, notLinked: p.material.notLinked, inPart: p.material.inPart };
  const head = [`${p.model.id} would be asked, ${WHERE[p.model.locality]}.`, p.took.length > 0 ? `It took no part in this draft: ${p.took.join(", ")} did.` : "No model took part in this draft.", ...readsWhat(name, p.material)];
  if (!c.a.has("yes")) {
    const rest = p.choice.offered.filter((m) => m !== p.model);
    c.say([...head, "", ...(rest.length > 0 ? [`Others, with --model <id>: ${rest.map((m) => `${m.id} (${WHERE[m.locality].split(":")[0]})`).join(", ")}`] : []), ...p.choice.not.map((x) => `Not ${x.id}: ${x.why}`), "", `Nothing was asked. Its remarks are for you alone, and an approval does not need them. Ask: kiln concept opinion ${name} --model ${p.model.id} --yes ${at(c)}`].join("\n"), { asked: false, ...shown });
    return 1;
  }
  if (!c.json) console.log(`${head.join("\n").replace("would be asked", "is asked")}\n`);
  const session = c.desk.store.beginOpinion(o.draft.id, p.model.id);
  await ran(c, session.id);
  const now = c.desk.store.opinions(o.draft.id).find((x) => x.sessionId === session.id)!;
  c.say(describe(name, await mine(c, name), now, at(c)), { asked: true, ...shown, ...now });
  return now.usable ? 0 : 1;
}

/** For the screen: who may be asked and what that model would read, what the last one said, and what is under way. Nothing is asked by looking. */
export async function seeOpinion(c: Ctx, name: string, wanted?: string): Promise<object | null> {
  const { store } = c.desk;
  if (!store.openConcept(c.place.factoryId, name)) return null;
  const o = await mine(c, name), p = readConfig(c.place.configDir), { took, choice } = choiceOf(c, o, p), model = choice.offered.find((m) => m.id === wanted) ?? choice.offered[0], pages = await approvedPages(c.place.vault, c.place.writer.snapshot, name);
  const m = model && materialFor(o, pages, roomOf(contextIn(p, model.id))), last = store.opinions(o.draft.id).at(-1), session = store.conceptSessions(o.draft.id, "opinion").at(-1), ended = !session || ["complete", "stopped", "cancelled"].includes(session.state);
  const status = session && !ended && c.place.client ? await c.place.client.bench.status(session.id) : undefined, ideas = new Map(o.ideas.map((i) => [i.id, i.text])), suggested = store.conceptSuggestions(o.draft.id).filter((s) => s.sessionId === last?.sessionId);
  const sentence = (page: string, idea: string): string => { const b = parseBlocks(pages.find((x) => x.name === page)?.body ?? "").blocks.find((x) => x.id === idea); return b ? inWords(b) : ""; };
  return {
    name, runs: c.place.client !== undefined, empty: parseBlocks(o.text).blocks.every((b) => inWords(b).trim() === ""), tookPart: took, offered: choice.offered.map((x) => ({ model: x.id, where: WHERE[x.locality] })), notOffered: choice.not,
    plan: model && m ? { model: model.id, where: WHERE[model.locality], reads: m.pages.map((x) => ({ name: x.name, title: x.title })), leftOut: m.leftOut, notLinked: m.notLinked, inPart: m.inPart } : null,
    working: session && !ended ? { model: session.model, since: session.createdAt, now: Date.now(), waitingFor: status && "waitingFor" in status ? (status.waitingFor ?? null) : null } : null,
    failed: session && ["stopped", "cancelled"].includes(session.state) ? { model: session.model, why: whyStopped(session.stopCode ?? "cancelled"), detail: session.errorDetail?.split("\n")[0] ?? null, stopped: session.state === "cancelled" } : null,
    last: last ? {
      id: last.sessionId, model: last.model, at: last.at, usable: last.usable, dropped: last.dropped, notRead: [...last.leftOut, ...(last.inPart ? ["parts of your draft"] : [])],
      remarks: last.remarks.map((r) => ({ n: r.n, kind: r.kind, what: REMARK_WORDS[r.kind], why: r.why, instead: r.instead ?? null, section: r.section ?? null, outdated: isOutdated(r, o), taken: suggested.find((s) => s.text === r.why || s.reason === r.why)?.state ?? null, ideas: r.ideas.map((id) => ({ id, text: ideas.get(id) ?? "" })), pages: r.pages.map((x) => ({ ...x, title: pages.find((y) => y.name === x.page)?.title ?? x.page, text: sentence(x.page, x.idea) })) })),
    } : null,
  };
}
