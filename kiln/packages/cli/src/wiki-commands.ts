// `kiln wiki *` (r23, contracts/ingest.md, query.md, lint-and-curator.md): every op reaches the owner's live
// channel (`realWikiPort`, injected at `kiln owner` start-up) — the SAME discipline `roadmap-commands.ts`
// already follows. Per Clarification 4 (CLI/channel-only this row), there is no browser route for any of this.
import { readFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { WIKI_USAGE } from "./wiki-usage.ts";
import { flags, need, unknown } from "./cli-flags.ts";
import { sayFlag } from "#knowledge/flags.ts";
import { plain, questionCommand } from "./question-commands.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { sayRight } from "#record/config/knowledge-rights.ts";
import { linksCommand, readCommand } from "./links-command.ts";
import { addForZed, EXTENSION, forZed } from "./for-zed.ts";
import { personHere } from "./web-operator.ts";
import type { WikiFindingDocData } from "#durable/types.ts";
import { type FindingLine, mayWrite, openFindings, openKnowledge, search, SCOPE_WORDS, SCOPES } from "./knowledge-service.ts";

const usage = (why: string): number => {
  console.error(`${why}\n${WIKI_USAGE}`);
  return 2;
};

async function withClient<T>(store: string, run: (client: Awaited<ReturnType<typeof connect>>) => Promise<T>): Promise<T | number> {
  let client;
  try {
    client = await connect(channelSocketPath(store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    return await run(client);
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

/** The vault names a source by a slug — the path's own file name, extension dropped, anything but
 * `[a-z0-9-]` folded to `-` (never the full path, which may contain characters a file name cannot). */
function slugify(path: string): string {
  const base = basename(path, extname(path));
  return base.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}

/** r24 (research.md R13): `--vault workshop` selects the workshop wiki instead of the factory vault
 * (the default when omitted) — rejects anything else outright, never silently falling back. */
function vaultOf(f: Record<string, string>): "factory" | "workshop" | { error: string } {
  if (f.vault === undefined || f.vault === "factory") return "factory";
  if (f.vault === "workshop") return "workshop";
  return { error: `--vault must be "factory" or "workshop", got "${f.vault}"` };
}

/** r56 (FR-015 to FR-017): the same hits as on the screen, in the same order. No model, no running factory, and no file is changed. */
async function find(args: string[]): Promise<number> {
  const json = args.includes("--json"), rest = args.filter((a) => a !== "--json"), at = rest.findIndex((a) => a.startsWith("--")), words = (at < 0 ? rest : rest.slice(0, at)).join(" ");
  const f = flags(at < 0 ? [] : rest.slice(at));
  if ("error" in f) return usage(f.error);
  const odd = unknown(f, ["vault", "store", "vault-path", "config-dir", "host-dir"]);
  if (odd) return usage(odd);
  if (words.trim() === "") return usage("say what to search for");
  const scope = SCOPES.find((s) => s === f.vault);
  if (f.vault !== undefined && !scope) return usage(`--vault must be "factory", "workshop" or "team", got "${f.vault}"`);
  const c = openKnowledge({ store: f.store, vaultPath: f["vault-path"], configDir: f["config-dir"], hostDir: f["host-dir"] });
  if (scope && !c.bases.some((b) => b.scope === scope)) { console.error(`there is no knowledge base of ${SCOPE_WORDS[scope]} here`); return 1; }
  const r = await search(c, words, scope);
  if (json) { console.log(JSON.stringify(r)); return 0; }
  if (r.total === 0) { console.log(`No page has "${plain(words)}". The words are looked for as they are written.`); return 0; }
  for (const h of r.hits) console.log([`${plain(h.title)}  (${SCOPE_WORDS[h.scope]}, ${plain(h.name)})`, ...h.flags.map((x) => `  ${plain(sayFlag(x))}`), ...h.around.map((a) => `  ${plain(a.text)}`)].join("\n"));
  console.log(r.total > r.hits.length ? `${r.total} pages. The first ${r.hits.length} are shown: another word makes them fewer.` : `${r.total} page${r.total === 1 ? "" : "s"}.`);
  return 0;
}

async function ingest(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "source", "by"]);
  if (bad) return usage(bad);
  let sourceContent: string;
  try {
    sourceContent = await readFile(f.source, "utf8");
  } catch (e) {
    console.log(JSON.stringify({ error: "source-unreadable", detail: (e as Error).message }));
    return 1;
  }
  const vault = vaultOf(f);
  if (typeof vault === "object") return usage(vault.error);
  const r = await withClient(f.store, (c) => c.wikiIngest(slugify(f.source), sourceContent, f.focus, f.by, vault));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in (r as object) ? 1 : 0;
}

async function lint(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by"]);
  if (bad) return usage(bad);
  const vault = vaultOf(f);
  if (typeof vault === "object") return usage(vault.error);
  const r = await withClient(f.store, (c) => c.wikiLint(f.by, vault));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in (r as object) ? 1 : 0;
}

/** A link in the terminal, as the screen shows it. */
const linkLine = (x: FindingLine): string => { const l = x.link!, at = `${x.id}  ${x.page?.path ?? x.gone ?? "index.md"}\n  ${x.text}`; return l.before === undefined || l.what === "index" ? `${at}${l.can === "ready" ? `\n  then: index.md names it` : `\n  ${l.why}`}` : `${at}\n  now:  ${l.before}${l.words}${l.after}${l.can === "ready" ? `\n  then: ${l.before}[${l.shown}]${l.after}${l.to ? `  → ${l.to.name}` : ""}` : `\n  ${l.why}: --to <page>, or --remove`}`; };
async function links(f: Record<string, string>, remove: boolean, show: boolean): Promise<number> {
  const all = await openFindings(openKnowledge({ store: f.store, vaultPath: f["vault-path"], configDir: f["config-dir"], hostDir: f["host-dir"] })).then((x) => x?.filter((y) => y.link) ?? null);
  if (show) { if (!all) { console.error("the findings cannot be read now"); return 1; } console.log(all.length === 0 ? "No link is missing or broken, as far as the last check saw." : all.map(linkLine).join("\n\n")); return 0; }
  const undo = f.unlink !== undefined, wanted = undo ? f.unlink : f.link;
  if (wanted === "all" && (f.to !== undefined || remove)) return usage("--to and --remove are for one link");
  const raw = await withClient(f.store, (c) => c.wikiFindings()); if (typeof raw === "number") return raw;
  const known = Array.isArray(raw) ? (raw as unknown as WikiFindingDocData[]) : [], ids = wanted === "all" ? (all ?? []).filter((x) => x.link!.can === "ready").map((x) => x.id) : [wanted];
  let bad = 0;
  for (const id of ids) {
    const r = await withClient(f.store, (c) => c.wikiLink(id, undo ? { undo: true } : { ...(f.to ? { to: f.to } : {}), ...(remove ? { remove: true } : {}) }, f.by, known.find((x) => x.id === id)?.scope ?? "factory"));
    if (typeof r === "number") return r;
    console.log(JSON.stringify("refused" in (r as object) ? { finding: id, ...(r as object) } : r)); if ("refused" in (r as object)) bad = 1;
  }
  if (ids.length === 0) console.log("No link is ready to be updated.");
  return bad;
}

async function findings(given: string[]): Promise<number> {
  const remove = given.includes("--remove"), show = given.includes("--links"), args = given.filter((a) => a !== "--remove" && a !== "--links"), f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  if (show) return links(f, false, true);
  if (f.link !== undefined || f.unlink !== undefined) { const byBad = need(f, ["by"]); return byBad ? usage(byBad) : links(f, remove, false); }
  if (remove || f.to !== undefined) return usage("--to and --remove need --link <id>");
  if (f.resolve !== undefined) {
    const byBad = need(f, ["by"]);
    if (byBad) return usage(byBad);
    const r = await withClient(f.store, (c) => c.wikiResolveFinding(f.resolve, f.by));
    if (typeof r === "number") return r;
    console.log(JSON.stringify(r));
    return "refused" in (r as object) ? 1 : 0;
  }
  const r = await withClient(f.store, (c) => c.wikiFindings());
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function propose(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "learning", "by"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.wikiProposeLearning(f.learning, f.by));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in (r as object) ? 1 : 0;
}

async function revert(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "ingest", "by"]);
  if (bad) return usage(bad);
  const vault = vaultOf(f);
  if (typeof vault === "object") return usage(vault.error);
  const r = await withClient(f.store, (c) => c.wikiRevert(f.ingest, f.by, vault));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in (r as object) ? 1 : 0;
}

/** r34 (FR-062): how settled a page is, said by a person. */
async function maturity(args: string[]): Promise<number> {
  const [page, ...rest] = args;
  if (page === undefined || page.startsWith("--")) return usage("a page is required");
  const f = flags(rest);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["to", "store", "by"]);
  if (bad) return usage(bad);
  const vault = vaultOf(f);
  if (typeof vault === "object") return usage(vault.error);
  const r = await withClient(f.store, (c) => c.wikiMaturity(page, f.to, f["checked-against"], f.by, vault));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in (r as object) ? 1 : 0;
}

/** r44 T033: shown first, added after a yes, and never over something that is there. No running factory is needed. */
async function prepare(args: string[]): Promise<number> {
  const yes = args.includes("--yes"), f = flags(args.filter((a) => a !== "--yes")); if ("error" in f) return usage(f.error); const odd = unknown(f, ["vault", "store", "vault-path", "config-dir", "host-dir", "by"]); if (odd) return usage(odd);
  const scope = f.vault === undefined ? "factory" : SCOPES.find((s) => s === f.vault); if (!scope) return usage(`--vault must be "factory", "workshop" or "team", got "${f.vault}"`);
  const c = openKnowledge({ store: f.store, vaultPath: f["vault-path"], configDir: f["config-dir"], hostDir: f["host-dir"] }), b = c.bases.find((x) => x.scope === scope); if (!b) { console.error(`there is no knowledge base of ${SCOPE_WORDS[scope]} here`); return 1; }
  const z = forZed(b), text = z.text.trimEnd().split("\n").map((l) => `  ${l}`).join("\n"), install = `What you install in Zed, with "${EXTENSION.where}": ${EXTENSION.name}, made by ${EXTENSION.by}. KILN does not install it. ${EXTENSION.known}`;
  if (z.state === "there") { console.log(`${plain(z.folder)} is prepared already: ${z.file} names ${EXTENSION.name}.\n${install}`); return 0; }
  if (z.state === "without it") { console.log(`${z.file} is there already, and KILN leaves it as it is. What is missing in it:\n${text}\n${install}`); return 0; }
  if (z.state === "shared") { console.log(`This is the copy of what your team shares, so KILN adds nothing to it. For your own settings of Zed, if you like:\n${text}\n${install}`); return 0; }
  if (z.state === "in the way") { console.error(`Something else is at ${plain(z.folder)}/.zed. KILN leaves it as it is.`); return 1; }
  console.log(`One new file, and no page is changed: ${plain(z.folder)}/${z.file}\n${text}\n${install}`); if (!yes) { console.log("Nothing was added yet. To add it: --yes"); return 0; }
  const by = f.by ?? personHere(resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), c.configDir), right = mayWrite(c, scope, by); if (!right.may) { console.error(`${sayRight(right)}. Nothing was added.`); return 1; }
  if (!(await addForZed(b, z.digest))) { console.error("Something is there now, so KILN added nothing."); return 1; } console.log("Added."); return 0;
}

export async function wikiCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "search") return find(args);
  if (sub === "ingest") return ingest(args);
  if (sub === "query" || sub === "questions" || sub === "file" || sub === "stop" || sub === "forget") return questionCommand(sub, args);
  if (sub === "lint") return lint(args);
  if (sub === "findings") return findings(args);
  if (sub === "revert") return revert(args);
  if (sub === "maturity") return maturity(args);
  if (sub === "propose") return propose(args);
  if (sub === "for-zed") return prepare(args);
  if (sub === "links") return linksCommand(args);
  if (sub === "read") return readCommand(args);
  return usage(`unknown wiki command "${String(sub)}"`);
}
