// r60 T069 (contracts/concept-2.md, FR-050–FR-053, research.md R15): the Concepts screen's own routes. Reads are GET. The one write takes a named command with its arguments, never a command line, and runs what the terminal
// runs. It acts as the owner of this bench: the front door runs in that person's process, behind its secret, on this machine only.
import { randomUUID } from "node:crypto";
import { ConceptError } from "#knowledge/concepts/approve.ts";
import { bare } from "#knowledge/concepts/page.ts";
import { CONCEPT_ID } from "#durable/concept/documents.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { readDraft, rewriteDraft, rewritePicture } from "#bench/concept/draft.ts";
import { accept } from "#bench/concept/suggestions.ts";
import { openDesk } from "#bench/desk.ts";
import { readPicture } from "#knowledge/concepts/picture/source.ts";
import { pictureText } from "#knowledge/concepts/blocks.ts";
import { readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import type { BenchArgs } from "./bench-args.ts";
import { Usage } from "./bench-client.ts";
import { recordFact, withPlace } from "./concept-port.ts";
import { aimOf, bringIn, chosen, mine, type Ctx } from "./concept-service.ts";
import { dataOf, digestOf, pictureView, seeCheck, seeDraft, seePage, seePrd, seeShared, seeSession, seeSet, seeTrace, seeVersions } from "./concept-view.ts";
import { confirm } from "./research-commands.ts";
import type { FactoryPlaces } from "./place-service.ts";
import { seeOpinion } from "./concept-opinion.ts";
import { seeLinks } from "./concept-links.ts";
import { seeProposal, seeShareable } from "./concept-team-view.ts";

type Options = Record<string, string | true>;
interface Act { command: string; name?: string; words?: string[]; options?: Options; /** Digest of the draft it was made from. */ read?: string }
/** What a page may ask for, and with which options. What is not here is the terminal's: where a file is, what may leave this machine (`setup`), whose bench it is. */
const ALLOWED: Record<string, { options?: string[]; /** It changes a draft the person was looking at. */ draft?: true; /** It takes as long as a model does: the answer comes with the next look at the session. */ slow?: true }> = {
  start: { options: ["note", "concept", "with-brief", "departs-from", "experience"] }, import: { options: ["text", "file"] }, say: { slow: true }, "write-up": { options: ["section"], slow: true }, stop: { options: ["opinion"] },
  accept: { draft: true }, drop: { options: ["draft"], draft: true }, correct: { options: ["with"], draft: true }, text: { options: ["text"], draft: true }, picture: { options: ["idea", "suggestion", "source", "sentence"], draft: true },
  research: { options: ["web"] }, "research-start": { options: ["digest"] }, take: { options: ["section"], draft: true }, opinion: { options: ["model"], slow: true }, "opinion-take": { draft: true }, team: { options: ["yes", "digest", "to"] }, check: { options: ["interface"] }, diff: { options: ["confirm"], draft: true }, share: { draft: true }, approve: { options: ["digest", "interface"], draft: true },
  owner: { options: ["to"] }, defer: { options: ["reason", "undo"] }, pinned: {}, adopt: { options: ["reason"] }, resolve: { options: ["reason", "concept"] }, compare: { slow: true }, differences: { options: ["all"] }, decline: {}, forget: { options: ["yes"] }, "as-is": { options: ["area", "measured-only", "yes"], slow: true },
  "approve-link": { options: ["digest"] }, "turn-down-link": {}, "bring-back-link": {}, // r67
};
const SWITCH = new Set(["with-brief", "experience", "draft", "confirm", "undo", "all", "yes", "measured-only", "opinion"]);

export interface ConceptRoutesDeps { storeDir: string; hostDir: string; configDir: string; /** r44. Left out: places are shown as text. */ places?: FactoryPlaces }
class Changed extends Error { readonly text: string; readonly digest: string; constructor(text: string, digest: string) { super("the draft was changed in another place: nothing was saved"); this.text = text; this.digest = digest; } }
class Absent extends Error {}
/** A page has buttons: what to type in a terminal is left out of what it says. */
export const withoutCommands = (text: string): string => (/\bkiln [a-z]/.test(text) ? text.split("\n\n")[0] : text).replace(/,? or with kiln [a-z][^.;,)]*/g, "").replace(/\s*\([^()]*\bkiln [a-z][^()]*\)/g, "").replace(/(^|[.:])[^.:\n]*:\s+kiln [a-z][^\n]*/g, "$1").trim().replace(/:$/, "") || text;
export const json = (res: ServerResponse, status: number, body: unknown): void => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(JSON.stringify(body)); };

export function conceptRoutes(d: ConceptRoutesDeps): Route[] {
  const args = (options: Options = {}): BenchArgs => {
    const all: Options = { ...options, store: d.storeDir, "host-dir": d.hostDir, "config-dir": d.configDir };
    return { words: [], one: (n) => (typeof all[n] === "string" ? (all[n] as string) : undefined), all: (n) => (typeof all[n] === "string" ? (all[n] as string).split("\n").filter((x) => x.trim() !== "") : []), has: (n) => Object.hasOwn(all, n) };
  };
  async function as<T>(options: Options, run: (c: Ctx) => Promise<T>, needsModel = false): Promise<T> {
    const a = args(options), desk = openDesk({ hostDir: d.hostDir, configDir: d.configDir, vaults: {} });
    try { return await withPlace(a, desk, d.configDir, (place) => run({ a, desk, author: { store: desk.store, owner: bare(desk.owner) }, place, say: () => {}, json: true }), needsModel); } finally { desk.store.close(); }
  }
  const failed = (res: ServerResponse, e: unknown): void => {
    if (e instanceof Changed) return json(res, 409, { error: e.message, now: { text: e.text, digest: e.digest } });
    if (e instanceof Absent) return json(res, 404, { error: e.message });
    json(res, e instanceof Usage ? 400 : 422, { error: withoutCommands((e as Error).message), ...(e instanceof ConceptError && e.findings.length > 0 ? { findings: e.findings } : {}) });
  };
  const nameIn = (q: URLSearchParams): string => { const name = q.get("name") ?? ""; if (!CONCEPT_ID.test(name)) throw new Usage(`"${name}" is not a concept's name`); return name; };
  const number = (q: URLSearchParams, key: string): number | undefined => { const n = q.get(key); if (n === null) return undefined; if (!/^\d{1,6}$/.test(n)) throw new Usage(`${key} is a number`); return Number(n); };
  const look = (path: string, see: (c: Ctx, q: URLSearchParams) => Promise<object | null>): Route => ({ path, handle: async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const q = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, found = await as({}, (c) => see(c, q));
      if (found === null) throw new Absent("there is no such page or draft");
      json(res, 200, d.places ? await d.places.inParts(found) : found);
    } catch (e) { failed(res, e); }
  } });

  /** What went wrong after the answer to a request was given: told once more with every look at the session, until something else is asked. */
  const troubles = new Map<string, { command: string; error: string; at: number }>(), running = new Map<string, string>();
  /** One change of a draft after another: between the look at its digest and the change stands no other request. */
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => { const mineNow = last.then(run, run); last = mineNow.catch(() => {}); return mineNow; };

  /** What the team has now. Asked once at a time, however many pages are open. */
  let asking: Promise<unknown> | undefined;
  const fetched = (): Promise<unknown> => (asking ??= as({}, (c) => dataOf(c, "team", "", ["list"])).finally(() => { asking = undefined; }));

  async function perform(c: Ctx, act: Act, name: string, words: string[]): Promise<unknown> {
    const o = act.options ?? {}, id = (): string => { const x = c.desk.store.openConcept(c.place.factoryId, name)?.id; if (!x) throw new Absent(`you have no open draft of "${name}"`); return x; };
    if (ALLOWED[act.command].draft && (act.command !== "correct" || c.desk.store.openConcept(c.place.factoryId, name))) {
      id();
      const now = await mine(c, name);
      if (act.read !== digestOf(now)) throw new Changed(now.text, digestOf(now));
      if (act.command === "text") { if (typeof o.text !== "string" || o.text.trim() === "") throw new Usage("there is no text"); if (o.text.length > 500_000) throw new Usage("a concept is at most 500 kB long"); const r = rewriteDraft(c.author, now.draft.id, now.text, o.text); if (!r) { const x = readDraft(c.author, now.draft.id); throw new Changed(x.text, digestOf(x)); } return { digest: digestOf(r) }; }
      if (act.command === "picture") {
        if (typeof o.source !== "string" || typeof o.sentence !== "string" || o.source.length > 20_000 || o.sentence.length > 4000) throw new Usage("a picture has a source and a sentence");
        let idea = o.idea;
        if (typeof o.suggestion === "string") { // a person who edits a suggested picture takes it in, and changes it
          const n = Number(o.suggestion), s = now.suggestions.find((x) => x.n === n);
          if (!s?.text.startsWith("```")) throw new Usage(`suggestion ${o.suggestion} is not an open picture`);
          const r = accept(c.author, now.draft.id, [n]);
          if (r.accepted.length === 0) throw new Error("the words it was made for have changed: it was not taken in");
          await recordFact(c.place, actorFor(c.desk.owner), `concept-accepted:${randomUUID()}`, { kind: "accepted", conceptId: name, count: 1 });
          idea = s.ideaId ?? r.draft.ideas.filter((i) => !i.removed).toSorted((x, y) => Number(x.id.slice(1)) - Number(y.id.slice(1))).at(-1)!.id;
        }
        if (typeof idea !== "string") throw new Usage("which picture?");
        return { digest: digestOf(rewritePicture(c.author, now.draft.id, idea, o.source, o.sentence)), idea };
      }
    }
    if (act.command === "import") {
      if (typeof o.text !== "string") throw new Usage("choose a file");
      let data: unknown;
      await bringIn({ ...c, say: (_t, x) => { data = x; } }, name, typeof o.file === "string" ? o.file.slice(0, 200) : "a document", true, Buffer.from(o.text, "utf8"));
      return data;
    }
    if (act.command === "stop") {
      const s = c.desk.store.conceptSessions(id(), o.opinion ? "opinion" : "concept").find((x) => !["complete", "stopped", "cancelled"].includes(x.state));
      if (!s || !c.place.client) return { stopped: false };
      const r = await c.place.client.bench.cancel(s.id);
      if ("refused" in r) throw new Error(r.detail);
      return { stopped: true };
    }
    if (act.command === "team" && words[0] === "share" && (o.yes !== true || typeof o.digest !== "string")) throw new Usage("only what was shown goes to the team"); // it cannot be taken back
    if (act.command.endsWith("-link")) {
      const what = act.command.slice(0, -"-link".length), n = words[0] ?? "";
      if (words.length !== 1 || (what === "approve" && typeof o.digest !== "string")) throw new Usage("only what was shown can be approved");
      return dataOf(c, "links", name, [], { [what]: n, ...(what === "approve" ? { digest: o.digest as string } : {}) });
    }
    if (act.command === "opinion") return dataOf(c, "opinion", name, [], { ...o, yes: true }); // the page showed which model and what it reads, and the person chose it there
    if (act.command === "opinion-take") return dataOf(c, "opinion", name, [], { take: words.join(",") });
    if (act.command === "research-start") { let data: unknown; await confirm(c.desk, c.a, name, (_t, x) => { data = x; }); return data; }
    return dataOf(c, act.command, name, words, o);
  }

  return [
    look("/concepts", (c) => seeSet(c)),
    look("/concepts/page", (c, q) => (q.has("shared") ? seeShared(c, nameIn(q)) : seePage(c, nameIn(q), number(q, "version")))),
    look("/concepts/versions", (c, q) => seeVersions(c, nameIn(q), number(q, "from"), number(q, "to"))),
    look("/concepts/trace", (c, q) => (q.has("feature") ? seeTrace(c, { feature: q.get("feature")! }) : seeTrace(c, { name: nameIn(q) }))),
    look("/concepts/prd", (c) => seePrd(c)),
    look("/concepts/differences", async (c, q) => { const r = await dataOf<{ differences: { commit: string; places: { file: string; from: number; to: number }[] }[] }>(c, "differences", "", [], q.has("all") ? { all: true } : {}), at = d.places; return at ? { ...r, differences: await Promise.all(r.differences.map(async (x) => ({ ...x, places: await Promise.all(x.places.map(async (p) => ({ ...p, ...(await at.at("own", { file: p.file, from: p.from, to: p.to, commit: x.commit })) }))) }))) } : r; }),
    look("/concepts/draft", (c, q) => seeDraft(c, nameIn(q))),
    look("/concepts/session", async (c, q) => { const s = await seeSession(c, nameIn(q)), key = nameIn(q); return s && { ...s, trouble: troubles.get(key) ?? null, running: running.get(key) ?? null }; }),
    look("/concepts/opinion", async (c, q) => { const key = `${nameIn(q)} opinion`, s = await seeOpinion(c, nameIn(q), q.get("model") ?? undefined); return s && { ...s, trouble: troubles.get(key) ?? null, running: running.has(key) }; }),
    look("/concepts/proposal", async (c, q) => seeProposal(c, q.get("id") ?? "")),
    look("/concepts/links", (c, q) => seeLinks(c, q.has("name") ? nameIn(q) : "", q.has("all"))),
    look("/concepts/shareable", (c) => seeShareable(c)),
    look("/concepts/check", (c, q) => seeCheck(c, nameIn(q), q.has("interface") ? { interface: q.get("interface")! } : {})),
    { path: "/concepts/picture", method: "POST", handle: async (req, res) => { // drawn while it is typed: it is read, and nothing is kept
      try {
        const b = (await readJsonBody(req)) as { kind?: unknown; source?: unknown; sentence?: unknown }, fence = b.kind === "mockup" ? "kiln-mockup" : b.kind === "infographic" ? "kiln-infographic" : "mermaid";
        if (typeof b.source !== "string" || b.source.length > 20_000) throw new Usage("there is no source");
        const sentence = typeof b.sentence === "string" ? b.sentence : "";
        json(res, 200, { ...pictureView({ fence, source: b.source, sentence }), drawable: "picture" in readPicture(fence, b.source), text: pictureText(fence, b.source, sentence) });
      } catch (e) { failed(res, e instanceof SyntaxError ? new Usage("not a request this page makes") : e); }
    } },
    { path: "/concepts/act", method: "POST", handle: async (req, res) => {
      try {
        const act = (await readJsonBody(req).catch(() => null)) as Act | null, allowed = act && typeof act.command === "string" && Object.hasOwn(ALLOWED, act.command) ? ALLOWED[act.command] : undefined;
        if (!act || !allowed) throw new Usage("that is not something this page can ask for");
        const words = act.words ?? [], options = act.options ?? {}, name = act.name ?? "";
        if (!Array.isArray(words) || !words.every((w) => typeof w === "string" && w.length <= 20_000) || typeof name !== "string" || typeof options !== "object" || options === null || Array.isArray(options)) throw new Usage("not a request this page makes");
        for (const [k, v] of Object.entries(options)) if (!allowed.options?.includes(k) || (SWITCH.has(k) ? v !== true : typeof v !== "string")) throw new Usage(`"${act.command}" does not take "${k}"`);
        const own = ["text", "picture", "import", "stop", "research-start", "opinion-take", "approve-link", "turn-down-link", "bring-back-link"].includes(act.command);
        if (own ? !(act.command === "research-start" ? /^[A-Za-z0-9_-]{1,80}$/ : CONCEPT_ID).test(name) || name === "doc" : false) throw new Usage(`"${name}" is not a concept's name`);
        // checked as in the terminal: a name where the command has one, and what it is about where it has none
        const aim = own ? { name, words } : aimOf(act.command, name === "" ? words : [name, ...words], args(options));
        if ("error" in aim) throw new Usage(aim.error);
        const key = act.command === "opinion" ? `${name} opinion` : name;
        if (act.command === "team" && words[0] === "list" && words.length === 1) return json(res, 200, { done: await fetched() }); // it asks the network: nobody's saving waits for that
        if (!allowed.slow) return json(res, 200, { done: (await inTurn(() => as(options, (c) => perform(c, act, aim.name, aim.words)))) ?? null });
        if (running.has(key)) throw new Error("an answer is on its way already: wait for it, or stop it");
        running.set(key, act.command);
        try { if (act.command === "say" || act.command === "write-up") await as({}, async (c) => { if (!c.desk.store.openConcept(c.place.factoryId, aim.name)) throw new Absent(`you have no open draft of "${aim.name}"`); chosen(c); if (aim.words.join("").trim() === "" && act.command === "say") throw new Usage("say something"); }, true); } catch (e) { running.delete(key); throw e; } // told at once, however busy the machine is
        troubles.delete(key);
        const work = as(options, (c) => perform(c, act, aim.name, aim.words), act.command !== "as-is" && act.command !== "compare").finally(() => running.delete(key));
        const first = await Promise.race([work.then((data) => ({ data })), new Promise<null>((r) => setTimeout(r, 400).unref())]); // what goes wrong early is told at once too
        work.catch((e: Error) => troubles.set(key, { command: act.command, error: withoutCommands(e.message), at: Date.now() }));
        json(res, first ? 200 : 202, first ? { done: first.data ?? null } : { started: true });
      } catch (e) { failed(res, e); }
    } },
  ];
}
