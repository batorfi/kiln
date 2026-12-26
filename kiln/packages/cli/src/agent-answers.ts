// r44 T020, T021 (FR-030, FR-033 to FR-039, contracts/editor.md): what KILN tells another agent. Every answer goes the same way: is it allowed, may this one ask about that, do the rules let it, then the answer, once more without secrets, and noted
// before it is given. Permission and rules are read anew each time. Nothing here changes anything, and nothing comes from a person's notebook, Bench, Feed or own questions.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { CLIENT_TOOLS } from "#contracts/events/catalog/client.ts";
import { rowsInOrder } from "#director/roadmap/versions.ts";
import { answers as isThere } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { adoptedIn } from "#explore/adopt.ts";
import { statusView } from "#explore/look.ts";
import { materialOf, type CodePlace, type Material } from "#explore/sources.ts";
import { outlineOf, startOf, treeOf, walkFrom } from "#explore/trace.ts";
import { listPages, searchIn, type Entry } from "#knowledge/find.ts";
import { FLAG_WORDS, type Flag } from "#knowledge/flags.ts";
import { lastPageCommits } from "#knowledge/vault.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { modulePagePath } from "#scan/pages.ts";
import { dependencyIds, moduleId, moduleRoot } from "#scan/structure.ts";
import { featuresOf, hasRecord, type FeatureLine } from "#server/records.ts";
import type { AllowedClient } from "#server/factory-registry.ts";
import { acceptedActs } from "#team/acts.ts";
import { isStale, overlapsWith, patternsOverlap } from "#team/claims.ts";
import { readTrust } from "#team/trust.ts";
import { askFor, type AskPlay } from "./agent-ask.ts";
import type { Tool, Tools, ToolSaid } from "./agent-protocol.ts";
import { No, termsFor, wash, type About, type Given } from "./agent-rules.ts";
import { atClients, recordClient, stillThere, type Served } from "./agent-service.ts";
import { named, thingsOf, thingWords, whereIs, type Thing } from "./agent-things.ts";
import { excluder } from "./bench-port.ts";
import { codeOf } from "./concept-as-is.ts";
import { judges, line, openKnowledge, SCOPE_WORDS } from "./knowledge-service.ts";
import { named as plainName } from "./team-words.ts";

const ABOUT = { about: { type: "string", description: "The factory or explore space it is about, by name. Leave it out if you may ask about one only." } };
const tool = (name: (typeof CLIENT_TOOLS)[number], title: string, description: string, properties: Record<string, object> = {}): Tool => ({ name, title, description, inputSchema: { type: "object", properties: { ...properties, ...ABOUT }, ...(Object.keys(properties).length > 0 ? { required: Object.keys(properties) } : {}), additionalProperties: false } });
export const TOOLS: Tool[] = [
  tool("kiln_who_builds", "Who is building here", "Who in the team, and which feature of this factory, is working on these paths now. Ask before you change files. It says how old that knowledge is, and tells \"nobody\" from \"not known\".", { paths: { type: "array", items: { type: "string", maxLength: 300 }, minItems: 1, maxItems: 50, description: "Files or folders, from the root of the repository, such as src/billing/" } }),
  tool("kiln_search", "Search the knowledge base", "Pages of the knowledge base that have all these words, with the lines around them, their labels and places.", { words: { type: "string", maxLength: 200, description: "A few words" } }),
  tool("kiln_module", "Which module a file belongs to", "The module of a file, what that module uses and what uses it, and the page about it, as KILN measured them at the commit of its last scan.", { file: { type: "string", maxLength: 300, description: "A file, from the root of the repository" } }),
  tool("kiln_calls", "What calls what", "The calls that KILN finds in the code from one place on, without a model, and where it could not follow them.", { from: { type: "string", maxLength: 320, description: "A file and a line, such as src/api/orders.ts:42" } }),
  tool("kiln_territory", "Where the factory may write", "In which paths the features of this factory may change files."),
  tool("kiln_status", "The state of the factory", "Which features are under way, what each does now, and what waits for a person."),
  tool("kiln_ask", "Ask a question", "Answers a question in ordinary words from the code or the knowledge base, with a model on this machine. It can take minutes, it waits for the work of the factories, and only one question is answered at a time. Try the other tools first.", { question: { type: "string", maxLength: 2000, description: "One question" } }),
];
const INSTRUCTIONS = "KILN knows who is building what in this repository, and what is known about the code. It only reads: it cannot decide, change or start anything. An answer says from which commit it is, and whether something was held back.";

// ── the fields of a call ──
const wrong = (say: string): No => new No(null, say), field = (a: Record<string, unknown>, name: string, most: number): string => { const v = a[name]; if (typeof v !== "string" || v.trim() === "") throw wrong(`Give "${name}" as a text`); if (v.length > most) throw wrong(`"${name}" has at most ${most} characters`); return v.trim(); };
/** A path inside the repository, as KILN writes it. */
const inside = (said: string): string => { const p = said.trim().replace(/^(\.\/)+/, ""); if (p === "" || p.startsWith("/") || p.startsWith("~") || p.includes("\\") || p.split("/").includes("..") || /[\x00-\x1f]/.test(p)) throw wrong("A path begins at the root of the repository, such as src/billing/"); return p; };
const MINUTE = 60_000, ago = (at: number, now: number): string => { const m = Math.max(0, Math.round((now - at) / MINUTE)); return m < 1 ? "just now" : m < 60 ? `${m} minute${m === 1 ? "" : "s"} ago` : m < 2880 ? `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? "" : "s"} ago` : `${Math.round(m / 1440)} days ago`; };
const shortId = (commit: string): string => commit.slice(0, 8), live = (f: FeatureLine): boolean => f.ended === null || f.outcome === "stopped";
const HELD = "Something was held back.";

export interface AnswerDeps { hostDir: string; configDir: string; client: string; me: () => string; now?: () => number; /** For tests: the model that answers. */ play?: AskPlay }
export class AgentAnswers implements Tools {
  readonly name = "kiln"; readonly version = "1"; readonly instructions = INSTRUCTIONS; readonly list = TOOLS;
  private readonly d: AnswerDeps;
  private last: { key: string; m: Promise<Material> } | undefined;
  constructor(d: AnswerDeps) { this.d = d; }
  private now(): number { return (this.d.now ?? Date.now)(); }

  async call(name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<ToolSaid> {
    let about: string | undefined;
    try {
      const client = await this.allowed(name), t = await this.which(client, args, (key) => { about = key; }); about = t.key;
      const known = new Set(["about", ...Object.keys(TOOLS.find((x) => x.name === name)!.inputSchema.properties)]), extra = Object.keys(args).find((k) => !known.has(k)); if (extra !== undefined) throw wrong(`This tool takes ${[...known].filter((k) => k !== "about").join(", ") || "nothing"}${known.size > 1 ? "," : ""} and "about"`);
      const x = await this.open(client, t); if (x.terms.nothing !== null) throw new No("rules", `${x.terms.nothing}.`);
      const given = await this.answer(name, args, x, signal); if (signal.aborted) throw new No(null, "It was stopped");
      // it may have taken minutes: what was allowed when it began need not be allowed now
      const still = atClients(this.d.hostDir, (s) => s.client(client.name)); if (!still || still.endedAt !== null || !stillThere(still, [t]).length || still.where !== client.where) throw new No("not allowed", "What you may ask was changed meanwhile. Ask again");
      if (name === "kiln_ask") { const then = (await this.open(client, t)).terms; if (JSON.stringify([then.nothing, then.patterns, then.texts]) !== JSON.stringify([x.terms.nothing, x.terms.patterns, x.terms.texts])) throw new No("rules", "The rules were changed meanwhile. Ask again."); }
      const { clean, took } = wash({ text: given.text, data: given.data }), held = given.held || took, text = held ? `${clean.text}\n\n${HELD}` : clean.text;
      await recordClient(this.d.hostDir, `script:${slug(client.name)}`, { type: "client.answered", data: { name: client.name, tool: name, about: t.key, held, served: wash(given.served).clean, ...(given.model ? { model: given.model } : {}), ...(given.seconds === undefined ? {} : { seconds: given.seconds }) } });
      return { text, data: { about: t.name, ...clean.data, ...(held ? { heldBack: true } : {}) } };
    } catch (e) {
      if (!(e instanceof No)) throw e;
      if (e.why !== null && e.why !== "not allowed") await recordClient(this.d.hostDir, `script:${slug(this.d.client)}`, { type: "client.refused", data: { name: this.d.client, tool: name, why: e.why, ...(about === undefined ? {} : { about }) } });
      return { text: wash(e.message).clean, failed: true };
    }
  }
  /** T029: the same looked up for the person at this terminal, who may see everything: nothing is noted, and no permission is needed. */
  async forPerson(t: Thing, name: "kiln_module" | "kiln_who_builds" | "kiln_status", args: Record<string, unknown>): Promise<Given> { return this.answer(name, args, await this.open({ name: "", where: "here" } as AllowedClient, t), new AbortController().signal); }
  private async allowed(toolName: string): Promise<AllowedClient> {
    const c = atClients(this.d.hostDir, (s) => s.client(this.d.client)); if (c && c.endedAt === null) return c;
    const k = atClients(this.d.hostDir, (s) => s.knock(this.d.client, this.now())); if (k.note) await recordClient(this.d.hostDir, `script:${slug(this.d.client)}`, { type: "client.refused", data: { name: this.d.client, tool: toolName, why: "not allowed", ...(k.more > 0 ? { more: k.more } : {}) } });
    throw new No("not allowed", `Nobody has allowed "${this.d.client}" to ask this KILN. A person can: in the browser under Models & policy, Other agents, or with: kiln agent allow "${this.d.client}"`);
  }
  /** Whether there is something of another name is not said: it is only not among what this one may ask about. To the person it is shown, by `asked`. */
  private async which(c: AllowedClient, a: Record<string, unknown>, asked: (key: string) => void): Promise<Thing> {
    const all = await thingsOf(this.d.hostDir, this.d.configDir), may = stillThere(c, all), names = may.map((t) => (may.filter((x) => x.name.toLowerCase() === t.name.toLowerCase()).length > 1 ? t.key : t.name)); if (may.length === 0) throw new No("not this one", "There is nothing left that you may ask about.");
    if (a.about === undefined) { if (may.length === 1) return may[0]!; throw wrong(`Say with "about" which one you mean: ${names.join(", ")}`); }
    const said = field(a, "about", 200), t = named(may, said); if (!t) { const other = named(all, said); if (other) asked(other.key); } if (!t) throw new No("not this one", `You may ask only about: ${names.join(", ")}`); return t;
  }
  private async open(client: AllowedClient, t: Thing): Promise<About> {
    const at = await whereIs(t, this.d.hostDir, this.d.configDir), left = client.where === "elsewhere" ? [t.space?.exclude ?? [], at.repo ? await excluder(at.repo) : null] as const : null;
    return { t, at, client, terms: termsFor({ where: client.where, name: t.name, kind: t.kind, configDir: at.configDir, own: at.own, excluded: (p) => left !== null && (left[0].some((x) => p === x || p.startsWith(`${x.replace(/\/$/, "")}/`)) || left[1]?.(p) === true) }) };
  }
  private answer(name: string, a: Record<string, unknown>, x: About, signal: AbortSignal): Promise<Given> {
    switch (name) {
      case "kiln_who_builds": return this.whoBuilds(a, x);
      case "kiln_search": return this.search(a, x);
      case "kiln_module": return this.module(a, x);
      case "kiln_calls": return this.calls(a, x);
      case "kiln_territory": return this.territory(x);
      case "kiln_status": return this.status(x);
      default: return askFor(x, field(a, "question", 2000), { hostDir: this.d.hostDir, configDir: this.d.configDir, by: this.d.me(), signal, ...(this.d.play ? { play: this.d.play } : {}) });
    }
  }

  // ── the features of a factory ──
  private async features(x: About): Promise<{ f: FeatureLine; territory: string[] | null }[]> {
    if (x.t.kind === "space" || !hasRecord(x.t.store)) return [];
    const [all, rows] = await Promise.all([featuresOf(x.t.store), rowsInOrder(x.t.store)]), of = new Map(rows.map((r) => [r.id, r.territory ?? null])); return all.filter(live).map((f) => ({ f, territory: of.get(f.feature) ?? null }));
  }
  private async whoBuilds(a: Record<string, unknown>, x: About): Promise<Given> {
    if (!Array.isArray(a.paths) || a.paths.length === 0 || a.paths.length > 50 || !a.paths.every((p) => typeof p === "string" && p.length <= 300)) throw wrong('Give "paths" as a list of 1 to 50 paths');
    const all = [...new Set((a.paths as string[]).map(inside))], paths = all.filter((p) => x.terms.path(p)); let held = paths.length < all.length, hidden = 0; const unknown: string[] = [], now = this.now(), show = (ps: readonly string[]): string[] => { const ok = ps.filter((p) => x.terms.path(p)); if (ok.length < ps.length) held = true; return ok.map((p) => plainName(p, 300)); };
    let team: { claims: { by: string; item: string; paths: string[]; alone: boolean; renewed: string; quiet: boolean }[]; ids: string[]; at: number | null } | null = null; const config = readTeamConfig(x.at.configDir);
    if (config) {
      const repo = join(this.d.hostDir, "team-space"); let trust; try { trust = existsSync(repo) ? readTrust(repo) : undefined; } catch { trust = undefined; }
      if (!trust) unknown.push("There is a team, but this machine has no copy of its claims that a person confirmed");
      else {
        const accepted = acceptedActs(repo, trust), found = overlapsWith(accepted.claims, paths, now), names = new Map(trust.roadmap.items.map((i) => [i.id, i.short]));
        team = { at: ["FETCH_HEAD", "HEAD"].map((f) => statSync(join(repo, ".git", f), { throwIfNoEntry: false })?.mtimeMs).find((t) => t !== undefined) ?? null, ids: found.map((c) => c.claimId), claims: found.map((c) => ({ by: c.workshop === String(config.memberId) ? "this workshop" : plainName(c.workshop), item: ((n) => (x.terms.name(n) ? n : ((held = true), "a name that is held back")))(plainName(names.get(c.itemId) ?? c.itemId)), paths: show(c.paths), alone: c.kind === "exclusive", renewed: c.renewedAt, quiet: isStale(c, now) })) };
      }
    }
    const own = (await this.features(x)).filter((o) => { const ok = x.terms.name(o.f.name); if (!ok) { held = true; hidden++; } return ok; }), here = own.filter((o) => o.territory?.some((t) => paths.some((p) => patternsOverlap(t, p)))), anywhere = own.filter((o) => o.territory === null);
    if (x.t.kind === "space") unknown.push("This is an explore space: KILN only looks at that code, and does not know who works on it"); else if (!hasRecord(x.t.store)) unknown.push("The record of this factory is not there");
    if (hidden > 0) unknown.push("KILN may not say everything about the features of this factory");
    if (anywhere.length > 0) unknown.push(`${anywhere.map((o) => `"${o.f.name}"`).join(", ")} ${anywhere.length === 1 ? "is" : "are"} under way and may write anywhere, so it could be here too`); if (held && paths.length === 0) unknown.push("KILN may not say it of these paths");
    const some = (team?.claims.length ?? 0) + here.length > 0, verdict = some ? "somebody" : unknown.length > 0 ? "not known" : "nobody";
    const text = [verdict === "somebody" ? "Somebody is building there:" : verdict === "nobody" ? "Nobody is building there, as far as KILN knows." : "Not known.", ...(team?.claims ?? []).map((c) => `- ${c.by}: "${c.item}", ${c.alone ? "alone " : ""}in ${c.paths.join(", ") || "paths that are held back"}, renewed ${ago(Date.parse(c.renewed), now)}${c.quiet ? ", quiet for days" : ""}`), ...here.map((o) => `- ${x.t.name}: "${o.f.name}", in ${show(o.territory!).join(", ") || "paths that are held back"}, ${o.f.now}`), ...unknown.map((u) => `${u}.`),
      `KILN looked at ${[config ? (team ? `the claims of the team, as they were ${team.at === null ? "at an unknown time" : ago(team.at, now)}` : null) : "no team, because this workshop is in none", x.t.kind === "factory" ? `the features of ${x.t.name}, as they are now` : null].filter(Boolean).join(", and ") || "nothing else"}.`].join("\n");
    return { text, held, served: { claims: team?.ids ?? [], features: here.map((o) => o.f.feature) }, data: { verdict, team: team ? { asOf: team.at === null ? null : new Date(team.at).toISOString(), claims: team.claims } : null, features: here.map((o) => ({ name: o.f.name, now: o.f.now, paths: show(o.territory!) })), mayWriteAnywhere: anywhere.map((o) => o.f.name), notKnown: unknown } };
  }
  private async territory(x: About): Promise<Given> {
    if (x.t.kind === "space") return { text: "This is an explore space. KILN writes nothing into that repository.", data: { writes: false, features: [] }, held: false, served: {} };
    if (!hasRecord(x.t.store)) throw new No("not known", "The record of this factory is not there."); let held = false;
    const all = (await this.features(x)).filter((o) => x.terms.name(o.f.name) || !(held = true)).map((o) => { const ok = o.territory?.filter((p) => x.terms.path(p)) ?? null; if (ok !== null && ok.length < o.territory!.length) held = true; return { id: o.f.feature, name: o.f.name, now: o.f.now, paths: ok, part: ok !== null && ok.length < o.territory!.length }; });
    const text = all.length === 0 ? `No feature of ${x.t.name} is under way, so it writes nowhere now.` : all.map((o) => `- "${o.name}" may change ${o.paths === null ? "any file: no limit was set" : o.paths.length > 0 ? o.paths.join(", ") : o.part ? "paths that are held back" : "nothing"}`).join("\n");
    return { text, held, data: { writes: all.length > 0, features: all.map(({ name, now, paths }) => ({ name, now, paths, limited: paths !== null })) }, served: { features: all.map((o) => o.id) } };
  }
  private async status(x: About): Promise<Given> {
    if (x.t.space) { const v = await statusView(x.t.space), scanned = v.scanned; return { text: `${thingWords(x.t)}: ${scanned ? `scanned at commit ${shortId(scanned.commit)}, with ${scanned.modules} modules` : "not scanned yet"}${v.behind ? `. The repository has ${v.behind} newer commit${v.behind === 1 ? "" : "s"}` : ""}.`, data: { scan: v.scan.state, commit: scanned?.commit ?? null, modules: scanned?.modules ?? 0, behind: v.behind }, held: false, served: {} }; }
    if (!hasRecord(x.t.store)) throw new No("not known", "The record of this factory is not there.");
    const [whole, runs] = await Promise.all([this.features(x), isThere(channelSocketPath(x.t.store))]), all = whole.filter((o) => x.terms.name(o.f.name)), held = all.length < whole.length, lines = all.map(({ f }) => ({ name: f.name, state: f.outcome, now: f.now, waitsForAPerson: f.gateId !== null }));
    return { text: [`${x.t.name} ${runs ? "runs" : "does not run now"}. ${lines.length === 0 ? "No feature is under way." : ""}`.trim(), ...lines.map((l) => `- "${l.name}": ${l.now}${l.waitsForAPerson ? ", so a person has to decide" : ""}`)].join("\n"), data: { running: runs, features: lines }, held, served: { features: all.map((o) => o.f.feature) } };
  }

  // ── pages ──
  /** The pages that may be shown, and those that stay. */
  private async pages(x: About): Promise<{ open: Entry[]; closed: Entry[] }> {
    const all = await listPages(x.at.bases), closed = new Map(await Promise.all(x.at.bases.map(async (b) => [b.scope, await x.terms.closed(b.path)] as const))), stays = (e: Entry): boolean => closed.get(e.scope)!(e) || !x.terms.path(e.path) || !x.terms.name(e.title); return { open: all.filter((e) => !stays(e)), closed: all.filter(stays) };
  }
  private async search(a: Record<string, unknown>, x: About): Promise<Given> {
    const words = field(a, "words", 200); if (x.at.bases.length === 0) throw new No("not known", "KILN cannot tell where the knowledge base of this one is while it does not run.");
    const { open, closed } = await this.pages(x), found = searchIn(open, words, 10); let held = searchIn(closed, words, 1).total > 0;
    const ctx = x.t.kind === "factory" ? openKnowledge({ store: x.t.store, configDir: x.at.configDir, hostDir: this.d.hostDir }) : { bases: x.at.bases, code: x.at.repo ?? "", configDir: x.at.configDir, findings: async () => undefined }, of = found.hits.length > 0 ? await judges({ ...ctx, bases: x.at.bases, ...(x.at.repo ? { code: x.at.repo } : {}) }) : null;
    const commits = new Map(await Promise.all(x.at.bases.filter((b) => b.scope !== "team" && found.hits.some((h) => h.entry.scope === b.scope)).map(async (b) => [b.scope as string, new Map((await lastPageCommits(b.path)).map((c) => [c.page, c.commit]))] as const)));
    // the reason of a warning can repeat what another page says, or name a file: for one whose model runs elsewhere it is told only which warning it is
    const warned = (f: Flag): string => { if (x.client.where === "here") return f.reason; const t = f.flag === "contradicted" ? null : x.terms.words(f.reason); if (t === null) held = true; return t ?? FLAG_WORDS[f.flag]; };
    const hits = await Promise.all(found.hits.map(async (h) => {
      const l = await line(h.entry, of!), lines = h.around.flatMap((r) => { const t = x.terms.words(r.text); if (t === null) { held = true; return []; } return [t.trim()]; });
      return { page: l.name, title: l.title, of: x.t.space ? "this explore space" : SCOPE_WORDS[l.scope], path: h.entry.path, commit: commits.get(h.entry.scope)?.get(h.entry.path) ?? null, says: l.labels, warnings: l.flags.filter((f) => f.state === "yes").map((f) => warned(f)), lines };
    }));
    const text = hits.length === 0 ? "No page has all of these words." : [`${found.total} page${found.total === 1 ? " has" : "s have"} these words${found.total > hits.length ? `. The first ${hits.length}` : ""}:`, ...hits.map((h) => [`\n${h.title} (${h.page}, in the knowledge of ${h.of})`, `  ${h.path}${h.commit ? `, commit ${shortId(h.commit)}` : ""}; ${h.says}`, ...h.warnings.map((w) => `  Careful: ${w}`), ...h.lines.map((t) => `  > ${t.replace(/\n/g, "\n  > ")}`)].join("\n"))].join("\n");
    return { text, held, data: { total: found.total, pages: hits }, served: { pages: found.hits.map((h) => `${h.entry.scope}:${h.entry.name}`) } };
  }

  // ── the code, at the commit of the last scan ──
  private async material(x: About): Promise<Material> {
    const vault = x.at.bases.find((b) => b.scope === "factory")?.path ?? ""; let code: (CodePlace & { commit: string }) | undefined = await codeOf({ store: x.t.store, vault, ...(x.t.space ? { space: x.t.space } : {}) } as Parameters<typeof codeOf>[0]).catch(() => undefined);
    if (!code && x.at.repo && existsSync(x.t.store)) { const came = await adoptedIn(x.t.store).catch(() => undefined); if (came?.commit) code = { code: x.at.repo, exclude: came.exclude ?? [], knowledge: vault, commit: came.commit }; } // it began with what a space had found, and was not scanned itself
    if (!code || !existsSync(code.code) || code.knowledge === "") throw new No("not known", `${x.t.name} was never scanned, or its code is not there, so KILN knows nothing of its modules and calls.`);
    const key = JSON.stringify([x.t.place, code]); if (this.last?.key !== key) this.last = { key, m: materialOf(code, code.commit) }; const mine = this.last;
    try { const m = await mine.m; if (m.structure === null) throw new No("not known", "The facts of the last scan are not there."); return m; } catch (e) { if (this.last === mine) this.last = undefined; throw e; }
  }
  /** Not there, left out and held back are one answer: which of them it is would already say something. */
  private spot(m: Material, x: About, file: string): void { if (!m.files.has(file) || !x.terms.path(file)) throw new No("not known", `KILN has nothing to say about this file at commit ${shortId(m.commit)}: it is not in that commit, it was left out, or it is held back.`); }
  private async module(a: Record<string, unknown>, x: About): Promise<Given> {
    const file = inside(field(a, "file", 300)), m = await this.material(x); this.spot(m, x, file); const all = m.structure!.modules, mod = all.filter((s) => s.files.includes(file)).sort((p, q) => moduleRoot(q).length - moduleRoot(p).length)[0], served = { files: [{ file, from: 0, to: 0, commit: m.commit }] };
    if (!mod) return { text: `${file} is in the code at commit ${shortId(m.commit)}, but in no module that KILN measured.`, data: { file, module: null, commit: m.commit, how: "measured" }, held: false, served };
    let held = false; const byId = new Map(all.map((s) => [moduleId(s), s])), shown = (ids: string[]): string[] => ids.filter((id) => { const s = byId.get(id), ok = x.terms.path(s ? moduleRoot(s) || id : id); if (!ok) held = true; return ok; }), id = moduleId(mod), uses = shown(dependencyIds(mod)), usedBy = shown(all.filter((s) => dependencyIds(s).includes(id)).map(moduleId));
    const { open, closed } = await this.pages(x), path = modulePagePath(id), page = open.find((e) => e.scope === "factory" && e.path === path); if (closed.some((e) => e.scope === "factory" && e.path === path)) held = true;
    return { held, data: { file, module: id, folder: moduleRoot(mod) || ".", files: mod.files.length, uses, usedBy, page: page ? { name: page.name, title: page.title, path } : null, commit: m.commit, how: "measured" }, served: { ...served, ...(page ? { pages: [`factory:${page.name}`] } : {}) },
      text: [`${file} belongs to the module ${id}, in ${moduleRoot(mod) || "the root of the repository"}, with ${mod.files.length} file${mod.files.length === 1 ? "" : "s"}.`, `It uses: ${uses.join(", ") || "no other module"}.`, `Used by: ${usedBy.join(", ") || "no other module"}.`, page ? `The page about it: ${page.title} (${page.name}). Search for its words with kiln_search.` : "There is no page about it that KILN can name here.", `Measured at commit ${shortId(m.commit)}.`].join("\n") };
  }
  private async calls(a: Record<string, unknown>, x: About): Promise<Given> {
    const said = /^(.+):([1-9]\d{0,6})$/s.exec(field(a, "from", 320)); if (!said) throw wrong('Give "from" as a file and a line, such as src/api/orders.ts:42'); const file = inside(said[1]!), m = await this.material(x); this.spot(m, x, file);
    let start; try { start = await startOf(m, `${file}:${said[2]}`); } catch (e) { if (!x.terms.name((e as Error).message)) throw new No("rules", "The rules hold this back."); throw new No("not known", `${(e as Error).message.replace(/\nName one as it is written here$/, "\nName the line of one of them")}.`); }
    if (!x.terms.name(start.name)) throw new No("rules", "The rules hold this back.");
    const walk = await walkFrom(m, start), whole = outlineOf(start, walk), all = { ...whole, stopped: whole.stopped.filter((s) => x.terms.name(s)) }, ok = all.boxes.map((b) => x.terms.path(b.file) && x.terms.name(b.name)), place = new Map<number, number>(); ok.forEach((yes, i) => { if (yes) place.set(i, place.size); });
    const t = { ...all, boxes: all.boxes.filter((_, i) => ok[i]), links: all.links.filter((l) => ok[l.from] && ok[l.to]).map((l) => ({ ...l, from: place.get(l.from)!, to: place.get(l.to)! })) }, lost = walk.lost.filter((l) => x.terms.path(l.file) && x.terms.name(l.name)), held = ok.includes(false) || all.stopped.length < whole.stopped.length || lost.length < walk.lost.length, few = lost.slice(0, 20);
    const text = [...treeOf(t), ...(t.links.length === 0 ? ["KILN found no call from here to other code of this repository."] : []), ...t.stopped, ...(few.length > 0 ? ["", "KILN could not tell which code these call:", ...few.map((l) => `- ${l.name}, ${l.file}:${l.line}`), ...(lost.length > few.length ? [`and ${lost.length - few.length} more`] : [])] : []), "", `Measured at commit ${shortId(m.commit)}, without a model. Calls that are only made while the program runs are not among them.`].join("\n");
    return { text, held, data: { start: t.start, places: t.boxes, calls: t.links.map(({ from, to }) => ({ from, to })), stopped: t.stopped, notFollowed: few, commit: m.commit, how: "measured" }, served: { files: t.boxes.map((b) => ({ file: b.file, from: b.line, to: b.line, commit: m.commit })) } };
  }
}
/** For the record of who did it. The whole name stands beside it. */
const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent";
