// r67 T029 (R9, FR-025, FR-028): a research was added to the workshop, so KILN looks which approved concepts of the factory rest on it or belong with it. It asks as r64 does: two short requests to the role that
// links, and no word counts that does not stand in the pages. What it finds is a suggestion to a person; the workshop hears nothing of it.
import { readSource, type ConceptLinkDocData, type Snapshot } from "#durable/concept/documents.ts";
import { runConceptCommand } from "#durable/concept/commands.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { withReader } from "#durable/record/tools.ts";
import { whereRuns } from "#workers/conversation.ts";
import { frontmatterField } from "#record/config/frontmatter.ts";
import { KeeperFailed } from "../keeper.ts";
import { newIn, type Linking } from "../related/after-adding.ts";
import { candidates, checked, readList, tellJudge, tellList } from "../related/ask.ts";
import { wordsIn } from "../related/likely.ts";
import { otherWay } from "../related/section.ts";
import { askUnit } from "../related/unit.ts";
import { digestOf, linkTo, nameFor, relationKey, viewOf, type View } from "../related/view.ts";
import { withoutIds } from "./blocks.ts";
import { loadSet } from "./set.ts";

const MOST_TRIES = 2;
interface Look { looked?: { unit: string; tries: number; failed: boolean } }
export async function linkDocs(storeDir: string): Promise<Required<Pick<ConceptLinkDocData, "conceptId" | "page" | "link" | "phrase" | "reason" | "quotes" | "state" | "n">>[]> {
  return (await withReader(storeDir, (r) => r.docs<ConceptLinkDocData>("kiln.concept-link"))).flatMap((d) => (d.value.conceptId && d.value.state ? [d.value as never] : [])).sort((a: { n: number }, b: { n: number }) => a.n - b.n);
}
/** The research and the approved concepts, as linking sees a knowledge base. A page of the code as it is, the map and the decisions are no place for such a line. */
async function viewFor(d: Linking, me: string): Promise<{ v: View; ids: Map<string, string>; link: string | null } | null> {
  const read: Snapshot = (name, key) => withReader(d.storeDir, (r) => r.snapshot(name, key)) as never;
  if ((await readSource(read)).source === "team") return null;
  const [full, set, docs] = await Promise.all([viewOf(d.vaults, "factory", d.storeDir), loadSet(d.vaults.factory, read), linkDocs(d.storeDir)]), mine = full.pages.get(me);
  if (!mine) return null;
  const pages: View["pages"] = new Map([[me, mine]]), ids = new Map<string, string>();
  for (const p of set.filter((x) => x.status === "approved" && x.view !== "as-is" && !["map", "decisions"].includes(x.part))) {
    const e = [...full.pages.values()].find((x) => x.scope === "factory" && x.path === p.path); if (!e) continue;
    const name = nameFor("factory", e); pages.set(name, { ...e, title: p.title, text: `# ${p.title}\n\n${withoutIds(p.body)}` }); ids.set(name, p.conceptId);
  }
  const known: View["docs"] = new Map([...ids].flatMap(([name, id]) => { const l = docs.find((x) => x.conceptId === id && `workshop/${x.page}` === me); return l ? [[relationKey("factory", me, name), { state: l.state === "approved" ? "set" : l.state }] as const] : []; }));
  return { v: { ...full, pages, docs: known, takes: (name) => ids.has(name) }, ids, link: linkTo(full, me) };
}
/** Looks at one research. The same `key` asks nothing twice. How many it suggests. */
export async function suggestLinks(d: Linking, research: string, key: string, signal?: AbortSignal, runs: (model: string) => string = whereRuns): Promise<number> {
  const model = d.model(), me = `workshop/${research}`; if (!model) return 0;
  const elsewhere = runs(model) !== "local", ask = (step: "list" | "judge", told: string): Promise<string> => askUnit(d.f, d.storeDir, { key: `${key}:${step}`, step, model, workspace: d.vaults.factory, told }, signal);
  let at = await viewFor(d, me); const c = at && candidates(at.v, wordsIn([...at.v.pages.values()]), me, elsewhere);
  if (!at || !c) return 0;
  const more = c.list.length === 0 ? [] : (readList(c, await ask("list", tellList(at.v, me, c))) ?? []);
  at = await viewFor(d, me); if (!at || (elsewhere && at.v.closed.has(me))) return 0; // what may be sent is looked at right before each request
  const { v } = at, others = [...c.near, ...more].filter((n) => v.pages.has(n) && !(elsewhere && v.closed.has(n))); if (others.length === 0) return 0;
  const said = await ask("judge", tellJudge(v, me, others));
  at = await viewFor(d, me); if (!at || at.link === null) return 0;
  const r = checked(at.v, me, others.filter((n) => at!.v.pages.has(n)), said); if (!r) throw new KeeperFailed("the answer could not be read");
  for (const f of r.found) {
    const concept = f.a === me ? f.b : f.a, conceptId = at.ids.get(concept)!, own = f.a === concept;
    await runConceptCommand(d.f.commands, `concept-link:${key}:${conceptId}`, { kind: "link-suggested", conceptId, page: research, link: at.link, phrase: own ? f.kind : otherWay(f.kind), reason: f.reason, quotes: own ? { concept: f.quotes.a, page: f.quotes.b } : { concept: f.quotes.b, page: f.quotes.a } }, "factory");
  }
  return r.found.length;
}
/** Nothing waits for it. One that a model failed at is tried once more, with the next page that is added. */
export function makeConceptLinkConsumer(d: Linking, from = 1): Consumer {
  const kept = async (): Promise<Look["looked"][]> => (await withReader(d.storeDir, (r) => r.docs<Look>("kiln.concept-link"))).flatMap((x) => (x.value.looked ? [x.value.looked] : []));
  async function look(unit: string, pages: string[], tries: number, signal?: AbortSignal): Promise<void> {
    let failed = false;
    try { for (const p of pages) await suggestLinks(d, p, `concept-links:${unit}:${tries}:${digestOf(p).slice(0, 12)}`, signal); } catch (e) { if (!(e instanceof KeeperFailed)) throw e; failed = true; }
    await d.f.commands.run(`concept-links-looked:${unit}:${tries}`, "concept.links-looked", { unit, tries }, async (tx) => { Object.assign(await tx.doc<Look & { pages?: string[] }>("kiln.concept-link", `look:${unit}`, {}), { looked: { unit, tries, failed }, pages }); return null; });
  }
  return {
    name: "concept-links", version: 1, from, mode: "effect",
    async deliver(batch, signal) {
      for (const e of batch) {
        if (e.type !== "wiki.ingest-completed") continue;
        const a = await newIn(d.vaults, e); if (!a || a.scope !== "workshop") continue;
        const v = await viewOf(d.vaults, "workshop", d.storeDir), pages = a.pages.filter((p) => { const t = v.pages.get(p); return t?.kind === "research" && frontmatterField(t.text, "research") !== undefined; });
        if (pages.length === 0 || !d.model()) continue;
        const seen = await kept(), again = await withReader(d.storeDir, (r) => r.docs<Look & { pages?: string[] }>("kiln.concept-link"));
        for (const x of again) if (x.value.looked?.failed && x.value.looked.unit !== a.from && x.value.looked.tries < MOST_TRIES) await look(x.value.looked.unit, x.value.pages ?? [], x.value.looked.tries + 1, signal);
        if (!seen.some((x) => x!.unit === a.from)) await look(a.from, pages, 1, signal);
      }
    },
  };
}
