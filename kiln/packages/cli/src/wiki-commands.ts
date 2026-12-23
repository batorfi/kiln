// `kiln wiki *` (r23, contracts/ingest.md, query.md, lint-and-curator.md): every op reaches the owner's live
// channel (`realWikiPort`, injected at `kiln owner` start-up) — the SAME discipline `roadmap-commands.ts`
// already follows. Per Clarification 4 (CLI/channel-only this row), there is no browser route for any of this.
import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { WIKI_USAGE } from "./wiki-usage.ts";
import { flags, need } from "./cli-flags.ts";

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
  if (sub === "ingest") return ingest(args);
  if (sub === "query") return query(args);
  if (sub === "lint") return lint(args);
  if (sub === "findings") return findings(args);
  if (sub === "revert") return revert(args);
  if (sub === "maturity") return maturity(args);
  if (sub === "propose") return propose(args);
  return usage(`unknown wiki command "${String(sub)}"`);
}
