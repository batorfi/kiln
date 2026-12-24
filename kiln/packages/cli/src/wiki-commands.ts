// `kiln wiki *` (r23, contracts/ingest.md, query.md, lint-and-curator.md): every op reaches the owner's live
// channel (`realWikiPort`, injected at `kiln owner` start-up) — the SAME discipline `roadmap-commands.ts`
// already follows. Per Clarification 4 (CLI/channel-only this row), there is no browser route for any of this.
import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { WIKI_USAGE } from "./wiki-usage.ts";
import { flags, need, unknown } from "./cli-flags.ts";
import { sayFlag } from "#knowledge/flags.ts";
import { openKnowledge, search, SCOPE_WORDS, SCOPES } from "./knowledge-service.ts";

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

/** What a page says goes to a terminal as text: nothing in it may move the cursor or colour what follows. */
const plain = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, " ");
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

async function query(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "question", "by"]);
  if (bad) return usage(bad);
  const vault = vaultOf(f);
  if (typeof vault === "object") return usage(vault.error);
  const r = await withClient(f.store, (c) => c.wikiQuery(f.question, f.feature, f["file-as"], f.by, vault));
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

async function findings(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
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

export async function wikiCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "search") return find(args);
  if (sub === "ingest") return ingest(args);
  if (sub === "query") return query(args);
  if (sub === "lint") return lint(args);
  if (sub === "findings") return findings(args);
  if (sub === "revert") return revert(args);
  if (sub === "maturity") return maturity(args);
  if (sub === "propose") return propose(args);
  return usage(`unknown wiki command "${String(sub)}"`);
}
