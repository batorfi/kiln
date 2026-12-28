// r64 (contracts/related.md, design l6): `kiln wiki links` and `kiln wiki read`: what the Knowledge screen shows of related pages, in the terminal. The factory does every change; here is only asking and saying.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import type { RelatedCommand, RelationDocData } from "#durable/types.ts";
import type { Decided } from "#knowledge/related/decide.ts";
import type { LookNow, Offer } from "#knowledge/related/look.ts";
import { KINDS_OF_RELATION, withoutRelated } from "#knowledge/related/section.ts";
import type { View } from "#knowledge/related/view.ts";
import { sayRight } from "#record/config/knowledge-rights.ts";
import { flags, need, unknown } from "./cli-flags.ts";
import { mayWrite, openKnowledge, pageView, SCOPE_WORDS, SCOPES, type KnowledgeCtx } from "./knowledge-service.ts";
import { plain } from "./question-commands.ts";
import { dollars, headPhrase, sayPhrase, turnedDown, waiting, type Looks, type PageRelation, type RelationLine } from "./related-service.ts";
import { personHere } from "./web-operator.ts";
import { WIKI_USAGE } from "./wiki-usage.ts";

type Own = "factory" | "workshop";
export type Ask = ((question: string) => Promise<string | null>) | null;
const wrong = (why: string): number => { console.error(`${why}\n${WIKI_USAGE}`); return 2; }, lines = (s: string): string => s.split("\n").map(plain).join("\n"), tell = (s: string): void => console.log(lines(s)), refuse = (s: string): number => { console.error(plain(s)); return 1; };
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, cap = (s: string): string => s.replace(/^./, (c) => c.toUpperCase()), dot = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
const atTerminal: Ask = process.stdin.isTTY ? async (q) => { const { createInterface } = await import("node:readline/promises"), r = createInterface({ input: process.stdin, output: process.stdout }), gone = new Promise<null>((ok) => r.once("close", () => ok(null))); try { return await Promise.race([r.question(plain(q)), gone]); } finally { r.close(); } } : null;
const ctxOf = (f: Record<string, string>): KnowledgeCtx => openKnowledge({ store: f.store, vaultPath: f["vault-path"], configDir: f["config-dir"], hostDir: f["host-dir"] });
const sentence = (x: RelationLine): string => `${x.a.title}  ${sayPhrase(x.how)}  ${x.b.title}`;
const shown = (x: RelationLine): string => [sentence(x), `  ${x.reason}`, ...([[x.a, x.quotes.a], [x.b, x.quotes.b]] as const).filter(([, q]) => q).map(([e, q]) => `  ${e.title}:  "${q}"`)].join("\n");
const model = (x: { model: string; where: string }): string => `${x.model}, ${x.where === "local" ? "on this machine" : "on another machine"}`;

interface At { scope: Own; by: string; view(): Promise<View>; related<T = Decided>(c: RelatedCommand): Promise<T | { refused: string; detail: string }> }
const isNo = (x: unknown): x is { refused: string; detail: string } => typeof x === "object" && x !== null && "refused" in x;
/** What was done and what was left. */
function sayDone(d: Decided | { refused: string; detail: string }, said: string): number {
  if (isNo(d)) return refuse(cap(dot(d.detail))); if (d.done.length > 0) tell(said.replace("#", String(d.done.length))); for (const l of d.left) console.error(plain(`Left: ${dot(l.why)}`)); return d.left.length > 0 || d.done.length === 0 ? 1 : 0;
}
async function oneByOne(at: At, list: RelationLine[], ask: NonNullable<Ask>): Promise<number> {
  let bad = 0;
  for (const [i, x] of list.entries()) {
    tell(`${i ? "\n" : ""}${i + 1} of ${list.length}\n${shown(x)}`); if (x.kind === "contradicts") tell("  If you accept it, it is also a finding, because one of the two is wrong.");
    let a: string | null; do a = (await ask("Accept? [y]es, [n]o, [l]ater, [s]top: "))?.trim().toLowerCase() ?? null; while (a !== null && !/^(y|yes|n|no|l|later|s|stop)$/.test(a));
    if (a === null || a.startsWith("s")) return bad; if (a.startsWith("l")) continue;
    const yes = a.startsWith("y"), one = [{ key: x.key, digest: x.digest }], both = x.on.length + x.wants.length > 1;
    bad = Math.max(bad, sayDone(await at.related({ do: yes ? "accept" : "turn-down", relations: one }), yes ? `${both ? "Both pages show it now" : `${x.wants[0].title} shows it now`}. kiln wiki links undo ${x.n} takes it back.` : `KILN does not suggest it again. kiln wiki links bring-back ${x.n} brings it back.`));
  }
  return bad;
}
const numbers = (words: string[]): number[] | null => { const n = words.flatMap((w) => w.split(",")).filter(Boolean).map(Number); return n.length > 0 && n.every((x) => Number.isInteger(x) && x > 0) ? [...new Set(n)] : null; };
async function byNumber(at: At, what: "accept" | "turn-down" | "bring-back" | "remove", ns: number[]): Promise<number> {
  const v = await at.view(), from = what === "bring-back" ? turnedDown(v) : what === "remove" ? [] : waiting(v);
  const found = what === "remove" ? [...v.docs].flatMap(([key, d]) => (d.n && !d.writing && (d.lines?.length ?? 0) > 0 ? [{ n: d.n, key }] : [])) : from.map((x) => ({ n: x.n, key: x.key, digest: x.digest })), missing = ns.filter((n) => !found.some((x) => x.n === n));
  if (missing.length > 0) return refuse(`${what === "bring-back" ? "Nothing with this number is turned down" : what === "remove" ? "No link of KILN has this number" : "No suggestion has this number"}: ${missing.join(", ")}. Nothing was changed.`);
  return sayDone(await at.related({ do: what, relations: found.filter((x) => ns.includes(x.n)).map(({ n: _n, ...x }) => x) }), what === "accept" ? "# accepted." : what === "turn-down" ? "# turned down. KILN does not suggest what was turned down again." : what === "bring-back" ? "# brought back." : "# removed.");
}
async function undo(at: At, n: number): Promise<number> {
  const d = [...(await at.view()).docs.values()].find((x: RelationDocData) => x.n === n); if (!d) return refuse(`No link has the number ${n}.`); if (!d.last || d.last.what === "found") return refuse(`Nobody has decided on ${n}, so there is nothing to undo.`);
  return sayDone(await at.related({ do: "undo", decision: d.last.decision }), "# taken back: it is as it was before.");
}
const costs = (o: Offer): string => `${o.where === "local" ? "It costs nothing." : `About ${dollars(o.likelyUsd)}, and never more than ${dollars(o.mostUsd)}.`}${o.minutes ? ` It takes about ${o.minutes < 90 ? count(o.minutes, "minute") : `${Math.round(o.minutes / 60)} hours`}.` : ""}`;
const money = (s: string): number | null => (/^\d{1,4}(\.\d{1,4})?$/.test(s) && Number(s) > 0 ? Number(s) : null);
/** Waits until the look has ended, and says now and then how far it is. The factory does the work: ending this command ends nothing. */
async function follow(at: At): Promise<number> {
  for (let told = -1; ; await new Promise((r) => setTimeout(r, 400))) {
    const r = await at.related<Looks>({ do: "offer" }); if (isNo(r)) return refuse(cap(dot(r.detail))); const l = r.look!, far = Math.floor((10 * l.read) / Math.max(1, l.pages)), paid = l.where === "local" ? "" : `, ${dollars(l.spentUsd)}`;
    if (l.state === "running") { if (far !== told) { told = far; tell(`  ${l.read} of ${count(l.pages, "page")}, ${count(l.found, "suggestion")}${paid}`); } continue; }
    tell(`  ${l.read} of ${count(l.pages, "page")}, ${count(l.found, "suggestion")}${paid}`);
    if (l.state !== "done") return refuse(`${l.state === "limit" ? `Stopped at the limit of ${dollars(l.mostUsd)}` : `Stopped${l.why ? `: ${l.why}` : ""}`}. What was found stays. kiln wiki links go-on reads the rest, and kiln wiki links leave ends it.`);
    tell(l.found > 0 ? "No page was changed. kiln wiki links decides on them." : "No page is missing a link, as far as this look saw."); return 0;
  }
}
async function look(at: At, ask: Ask, o: { yes: boolean; all: boolean; most?: string }): Promise<number> {
  const r = await at.related<Looks>({ do: "offer" }); if (isNo(r)) return refuse(cap(dot(r.detail))); const x = o.all ? r.full : r.offer, most = o.most === undefined ? null : money(o.most);
  if (o.most !== undefined && most === null) return wrong(`--most is an amount in dollars, for example 0.30, not "${o.most}"`);
  if (r.look && r.look.state !== "done") return refuse(r.look.state === "running" ? "A look through this base runs now. kiln wiki links stop ends it." : "A look has stopped. kiln wiki links go-on reads the rest, and kiln wiki links leave ends it.");
  if ("why" in x) return refuse(cap(dot(x.why))); if (x.pages === 0) { tell(x.total === 0 && x.leftOut.restricted === 0 ? "There is no page to read yet." : "No page is new or changed since it was read. --all reads every page once more."); return 0; }
  tell(`KILN reads ${count(x.pages, "page")} of ${SCOPE_WORDS[at.scope]} and looks for pages that belong together.${x.leftOut.restricted ? `\n${count(x.leftOut.restricted, "restricted page")} ${x.leftOut.restricted === 1 ? "is" : "are"} left out, because the model runs elsewhere.` : ""}\nWith ${model(x)}. ${costs({ ...x, mostUsd: most ?? x.mostUsd })}`);
  if (!o.yes) { if (!ask) return refuse("Nothing was begun. To begin it: --yes"); if (!/^y(es)?$/i.test((await ask("Begin? [y/N] "))?.trim() ?? "")) { tell("Nothing was begun."); return 0; } }
  const b = await at.related<LookNow>({ do: "look", model: x.model, mostUsd: most ?? x.mostUsd, ...(o.all ? { all: true } : {}) }); return isNo(b) ? refuse(cap(dot(b.detail))) : follow(at);
}
async function change(at: At, what: "stop" | "go-on" | "leave", most?: string): Promise<number> {
  const more = most === undefined ? null : money(most); if (most !== undefined && more === null) return wrong(`--most is an amount in dollars, for example 0.50, not "${most}"`);
  const r = await at.related<Looks>({ do: "offer" }); if (isNo(r)) return refuse(cap(dot(r.detail))); const l = r.look; if (!l || l.state === "done" || (l.state === "running") !== (what === "stop")) return refuse(what === "stop" ? "No look runs now." : l?.state === "running" ? "The look runs. kiln wiki links stop ends it." : "No look has stopped halfway.");
  if (what === "go-on" && l.state === "limit" && more === null) return refuse(`It stopped at its limit of ${dollars(l.mostUsd)}. ${r.rest ? `The last ${count(r.rest.pages, "page")} would cost about ${dollars(r.rest.likelyUsd)}: --most ${r.rest.mostUsd.toFixed(2)} is enough for the whole look.` : "Say a higher one with --most."}`);
  const now = "model" in r.full && r.full.model !== l.model ? r.full : null; if (what === "go-on" && now) tell(`It goes on with ${model(now)}.`);
  const d = await at.related<LookNow>(what === "go-on" ? { do: what, look: l.id, ...(more !== null ? { mostUsd: more } : {}), ...(now ? { model: now.model } : {}) } : { do: what, look: l.id }); if (isNo(d)) return refuse(cap(dot(d.detail)));
  if (what === "go-on") return follow(at); tell(what === "stop" ? "It is stopped. What was found stays." : "KILN leaves it at that. What was found stays."); return 0;
}

export async function linksCommand(args: string[], ask: Ask = atTerminal): Promise<number> {
  const bare = ["--json", "--yes", "--all"], has = (b: string): boolean => args.includes(b), rest = args.filter((a) => !bare.includes(a)), cut = rest.findIndex((a) => a.startsWith("--")), words = cut < 0 ? rest : rest.slice(0, cut), f = flags(cut < 0 ? [] : rest.slice(cut)), sub = words[0];
  if ("error" in f) return wrong(f.error); const odd = unknown(f, ["vault", "kind", "most", "store", "by", "vault-path", "config-dir", "host-dir"]); if (odd) return wrong(odd);
  if (sub !== undefined && !["accept", "turn-down", "bring-back", "remove", "undo", "look", "stop", "go-on", "leave"].includes(sub)) return wrong(`unknown: kiln wiki links ${sub}`);
  const misplaced = f.kind !== undefined && sub !== undefined ? "--kind" : f.most !== undefined && sub !== "look" && sub !== "go-on" ? "--most" : has("--json") && sub !== undefined ? "--json" : (has("--yes") || has("--all")) && sub !== "look" ? "--yes and --all" : null; if (misplaced) return wrong(`${misplaced} does not belong here`);
  if (f.vault !== undefined && f.vault !== "factory" && f.vault !== "workshop") return wrong(`--vault must be "factory" or "workshop", got "${f.vault}"`); const scope: Own = f.vault === "workshop" ? "workshop" : "factory", bad = need(f, ["store"]); if (bad) return wrong(bad);
  if (f.kind !== undefined && !KINDS_OF_RELATION.some((k) => k.kind === f.kind)) return wrong(`--kind must be one of: ${KINDS_OF_RELATION.map((k) => k.kind).join(", ")}`);
  const ns = sub && ["accept", "turn-down", "bring-back", "remove", "undo"].includes(sub) ? numbers(words.slice(1)) : []; if (!ns || (sub === "undo" && ns.length !== 1) || (ns.length === 0 && words.length > 1)) return wrong(`say ${sub === "undo" ? "one number" : "the numbers"}, as kiln wiki links --json lists them`);
  const c = ctxOf(f), view = async (): Promise<View> => { const v = await c.view?.(scope); if (!v) throw new Error(`there is no knowledge base of ${SCOPE_WORDS[scope]} here`); return v; };
  let list: RelationLine[] = []; if (sub === undefined) { try { list = waiting(await view()).filter((x) => !f.kind || x.kind === f.kind); } catch (e) { return refuse(cap(dot((e as Error).message))); } if (has("--json")) { console.log(JSON.stringify(list)); return 0; } if (list.length === 0) { tell("No link waits for you."); return 0; } if (!ask) { tell(list.map((x) => `${x.n}  ${shown(x)}`).join("\n\n")); return 0; } }
  const by = f.by ?? personHere(resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), c.configDir), right = mayWrite(c, scope, by); if (!right.may) { if (sub === undefined) tell(list.map((x) => `${x.n}  ${shown(x)}`).join("\n\n")); return refuse(dot(cap(sayRight(right)))); }
  let client; try { client = await connect(channelSocketPath(f.store)); } catch (e) { console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message })); return 3; }
  const at: At = { scope, by, view, related: async (k) => (await client.wikiRelated(randomUUID(), k, by, scope)) as never };
  try { return sub === undefined ? await oneByOne(at, list, ask!) : sub === "look" ? await look(at, ask, { yes: has("--yes"), all: has("--all"), ...(f.most !== undefined ? { most: f.most } : {}) }) : sub === "stop" || sub === "go-on" || sub === "leave" ? await change(at, sub, f.most) : sub === "undo" ? await undo(at, ns[0]) : await byNumber(at, sub as "accept", ns); }
  catch (e) { console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message })); return 4; } finally { client.close(); }
}

/** One page as it is written, with what it is related to below. Reading only: no running factory is needed. */
export async function readCommand(args: string[]): Promise<number> {
  const [name, ...rest] = args; if (name === undefined || name.startsWith("--")) return wrong("say which page"); const f = flags(rest); if ("error" in f) return wrong(f.error); const odd = unknown(f, ["vault", "store", "vault-path", "config-dir", "host-dir"]); if (odd) return wrong(odd);
  const scope = f.vault === undefined ? "factory" : SCOPES.find((s) => s === f.vault); if (!scope) return wrong(`--vault must be "factory", "workshop" or "team", got "${f.vault}"`);
  const p = await pageView(ctxOf(f), scope, name).catch(() => null); if (!p) return refuse(`${cap(SCOPE_WORDS[scope])} has no page "${name}". kiln wiki search finds one by its words.`);
  const text = withoutRelated(await readFile(p.file, "utf8")).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim(), groups = new Map<string, PageRelation[]>(); for (const r of p.related) groups.set(r.phrase, [...(groups.get(r.phrase) ?? []), r]);
  const heads = [...groups].map(([k, rs]) => [headPhrase(k as PageRelation["phrase"], rs.length), rs] as const), wide = Math.max(0, ...heads.map(([h]) => h.length)) + 2;
  tell([text, ...(p.related.length + p.relatedElse.length > 0 ? ["", "Related", ...heads.flatMap(([h, rs]) => rs.flatMap((r, i) => [`  ${(i ? "" : h).padEnd(wide)}${r.to ? `${r.to.title}  (${r.to.name})` : `${r.link}  (no page with this name yet)`}`, ...(r.reason ? [`  ${" ".repeat(wide)}${r.reason}`] : [])])), ...p.relatedElse.map((l) => `  ${l.trim()}`)] : []), ...(p.suggested.length > 0 ? ["", `${count(p.suggested.length, "suggestion")} for this page: kiln wiki links`] : [])].join("\n")); return 0;
}
