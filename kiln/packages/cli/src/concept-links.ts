// r67 T030, T031 (FR-025 to FR-028): the lines that would lead from a concept to a research, for the terminal and the browser alike. KILN suggests them; a person approves a version with the line, or does not want it.
import { randomUUID } from "node:crypto";
import { actorFor } from "#contracts/events/grammar.ts";
import { inForce, readConcept, type ConceptLinkDocData } from "#durable/concept/documents.ts";
import { approveLink, reviewLink, type LinkLine } from "#knowledge/concepts/link-version.ts";
import { bare } from "#knowledge/concepts/page.ts";
import { linkDocs } from "#knowledge/concepts/suggest.ts";
import { listPages } from "#knowledge/find.ts";
import { Usage } from "./bench-client.ts";
import { person } from "./concept-port.ts";
import type { Ctx } from "./concept-service.ts";

export interface LinkView { n: number; concept: string; title: string; state: "open" | "approved" | "turned-down"; page: string; pageTitle: string; phrase: string; reason: string; quotes: { concept: string; page: string }; /** The line, and the version it would make. Left out where it cannot be approved now: `waits` says why. */ line?: string; version?: number; from?: number; digest?: string; text?: string; waits?: string }
type Doc = Required<Pick<ConceptLinkDocData, "n" | "conceptId" | "page" | "link" | "phrase" | "reason" | "quotes" | "state">>;
const lineOf = (x: Doc): LinkLine => ({ conceptId: x.conceptId, page: x.page, link: x.link, phrase: x.phrase, reason: x.reason });
/** One whose research was taken back is not among them: the line would lead nowhere. */
export async function seeLinks(c: Ctx, name = "", all = false): Promise<{ links: LinkView[] }> {
  if (c.place.space || !c.place.set.workshop) return { links: [] };
  const pages = new Map((await listPages([{ scope: "workshop", path: c.place.set.workshop }])).map((p) => [p.name, p.title])), docs = (await linkDocs(c.place.store)) as Doc[], links: LinkView[] = [];
  for (const x of docs.filter((d) => (name === "" || d.conceptId === name) && (all || d.state === "open") && pages.has(d.page))) {
    const base = { n: x.n, concept: x.conceptId, state: x.state, page: x.page, pageTitle: pages.get(x.page)!, phrase: x.phrase, reason: x.reason, quotes: x.quotes }, record = await readConcept(c.place.writer.snapshot, x.conceptId);
    const next = (inForce(record)?.version ?? 0) + 1, mine = c.desk.store.openConcept(c.place.factoryId, x.conceptId), shared = record?.sharedDraft;
    const waits = shared ? `${bare(shared.by)} is writing version ${next} of the concept` : mine ? `you are writing version ${next} of the concept` : undefined;
    try {
      const r = await reviewLink(c.place.set, lineOf(x), person(c.desk, c.place.configDir).by);
      links.push({ ...base, title: r.title, ...(waits ? { waits } : { line: r.line, version: r.version, from: r.from, digest: r.digest, text: r.text }) });
    } catch (e) { links.push({ ...base, title: x.conceptId, waits: waits ?? (e as Error).message }); }
  }
  return { links };
}
async function theOne(c: Ctx, n: string, name: string): Promise<Doc> {
  const x = /^\d{1,6}$/.test(n) ? ((await linkDocs(c.place.store)) as Doc[]).find((d) => d.n === Number(n) && (name === "" || d.conceptId === name)) : undefined;
  if (!x) throw new Error(`there is no suggested link ${n.slice(0, 20)}${name ? ` for "${name}"` : ""}`);
  return x;
}
export async function links(c: Ctx, name: string, words: string[]): Promise<number> {
  if (words.length > 0) throw new Usage(`"${words[0]}" was not expected`);
  if (c.place.space) throw new Error("an explore space has no approved concepts: this is for a factory");
  const by = person(c.desk, c.place.configDir), acts = (["approve", "turn-down", "bring-back"] as const).filter((k) => c.a.has(k));
  if (acts.length > 1) throw new Usage("one at a time: --approve, --turn-down or --bring-back");
  const [act] = acts;
  if (act === undefined) {
    const { links: all } = await seeLinks(c, name, c.a.has("all"));
    c.say(all.length === 0 ? "KILN suggests no link from a concept to a research now." : all.map((l) => [`${l.n}. ${l.title}${l.state === "open" ? "" : ` (${l.state === "approved" ? "approved" : "turned down"})`}`, `   ${l.phrase} "${l.pageTitle}": ${l.reason}`, ...(l.state !== "open" ? [] : l.waits ? [`   It waits: ${l.waits}.`] : [`   One line more, as version ${l.version}: kiln concept links --approve ${l.n} --digest ${l.digest!.slice(0, 12)}`])].join("\n")).join("\n\n"), { links: all });
    return 0;
  }
  const x = await theOne(c, c.a.one(act)!, name);
  if (act === "approve") {
    const digest = c.a.one("digest");
    if (x.state === "turned-down") throw new Error(`you turned it down: bring it back first (kiln concept links --bring-back ${x.n})`);
    if (c.desk.store.openConcept(c.place.factoryId, x.conceptId)) throw new Error(`you have a draft of "${x.conceptId}" open: approve it or drop it first, and the link can be added then`);
    const r = await reviewLink(c.place.set, lineOf(x), by.by);
    if (digest === undefined) { c.say(`Version ${r.version} of "${r.title}" would be version ${r.from} with one line more:\n\n${r.line}\n\nNo row of the roadmap and no feature is marked as changed.\nApprove it: kiln concept links --approve ${x.n} --digest ${r.digest.slice(0, 12)}`, r); return 0; }
    const a = await approveLink(c.place.set, lineOf(x), by, digest); c.say(`"${r.title}" is at version ${a.version}: it leads to the research now.`, { version: a.version, concept: x.conceptId });
    return 0;
  }
  const what = act === "turn-down" ? ("turned-down" as const) : ("brought-back" as const), out = await c.place.writer.record(`concept-link-decided:${randomUUID()}`, { kind: "link-decided", conceptId: x.conceptId, page: x.page, what }, actorFor(c.desk.owner));
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  c.say(what === "turned-down" ? "Turned down. KILN does not suggest it again." : "It is suggested again.", { concept: x.conceptId, page: x.page, what });
  return 0;
}
