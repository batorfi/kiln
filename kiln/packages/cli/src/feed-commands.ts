// `kiln feed *` (r53, contracts/feed.md): capture/list/item/route/unroute are workshop-direct — reads/writes
// the workshop's own `WorkshopStore` directly, the SAME "offline, whether or not an owner is running"
// discipline `kiln health` already follows (`#server/feed-store.ts`, `cli` cannot import `workshop` directly,
// checks/boundaries.json). Only `route`'s `gate-evidence`/`knowledge-page` destinations need a live factory
// (`--store`) — every other destination is fully workshop-direct, including `not-now`'s true no-op.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { readRoadmapBrief, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { WorkshopStore, captureItem, routeItem, unrouteItem, withdrawRouting, writeRawContent, type FeedDestination, type FeedKind } from "#server/feed-store.ts";
import { flags, need } from "./cli-flags.ts";
import { feedDocument } from "./feed-document.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const CLOSED_LIST: readonly FeedDestination[] = ["roadmap-input", "gate-evidence", "knowledge-page", "step-question", "suggestion", "not-now"];
const REVERSIBLE: readonly FeedDestination[] = ["roadmap-input", "gate-evidence", "step-question"];
/** FR-005: no config surface exists yet for this cap (not resolved by research.md/data-model.md either) —
 * a fixed default, named so it is easy to find and raise later. */
const FEED_CAP_BYTES = 25 * 1024 * 1024;

const USAGE = `usage: kiln feed capture (--text <text> | --file <path>) --by <actor> [--host-dir <path>]
       kiln feed list [--host-dir <path>] [--state <state>]
       kiln feed item --id <item-id> [--host-dir <path>]
       kiln feed route --id <item-id> --destination <destination> [--target <target>] --by <actor> [--host-dir <path>] [--store <factory-dir>] [--config-dir <path>]
       kiln feed unroute --routing <routing-id> --by <actor> [--host-dir <path>] [--config-dir <path>]`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

function hostDirOf(f: Record<string, string>): string {
  return f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
}

function kindOfFile(path: string): FeedKind {
  const ext = extname(path).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(ext)) return "screenshot";
  if ([".mp3", ".wav", ".m4a", ".ogg"].includes(ext)) return "voice";
  return "file";
}

function capture(args: string[]): number {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["by"]);
  if (bad) return usage(bad);
  let content: Buffer;
  let kind: FeedKind;
  let source: string;
  if (f.text !== undefined) {
    content = Buffer.from(f.text, "utf8");
    kind = "text";
    source = "cli-text";
  } else if (f.file !== undefined) {
    try {
      content = readFileSync(f.file);
    } catch (e) {
      console.log(JSON.stringify({ error: "file-unreadable", detail: (e as Error).message }));
      return 1;
    }
    kind = kindOfFile(f.file);
    source = `cli-file:${f.file}`;
  } else {
    content = readFileSync(0); // stdin
    kind = "text";
    source = "cli-stdin";
  }
  if (content.length > FEED_CAP_BYTES) {
    console.log(JSON.stringify({ error: "refused", detail: `content is ${content.length} bytes, over the ${FEED_CAP_BYTES}-byte cap`, cap: FEED_CAP_BYTES }));
    return 1;
  }
  const contentHash = createHash("sha256").update(content).digest("hex");
  const secretFlagged = kind === "text" ? findSecretLike(content.toString("utf8")) !== null : false;
  const hostDir = hostDirOf(f);
  const store = new WorkshopStore(hostDir);
  try {
    const item = captureItem(hostDir, store, { kind, contentHash, source, secretFlagged }, Date.now());
    writeRawContent(hostDir, item.id, content);
    console.log(JSON.stringify(item));
    return 0;
  } finally {
    store.close();
  }
}

function list(args: string[]): number {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const hostDir = hostDirOf(f);
  const store = new WorkshopStore(hostDir);
  try {
    console.log(JSON.stringify(store.listItems(f.state ? { state: f.state as never } : {})));
    return 0;
  } finally {
    store.close();
  }
}

function item(args: string[]): number {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["id"]);
  if (bad) return usage(bad);
  const hostDir = hostDirOf(f);
  const store = new WorkshopStore(hostDir);
  try {
    const it = store.getItem(f.id);
    if (!it) {
      console.log(JSON.stringify({ error: "not-found" }));
      return 1;
    }
    console.log(JSON.stringify({ item: it, proposal: store.getProposal(f.id), trail: store.listRoutings(f.id) }));
    return 0;
  } finally {
    store.close();
  }
}

/** FR-021/022: roadmap input is a direct, synchronous file edit (`kiln.config/roadmap-brief.md`'s own
 * `pointers`) — no factory needed (research.md R5). */
function appendToRoadmapPointers(configDir: string, label: string): void {
  const brief = readRoadmapBrief(configDir);
  writeRoadmapBrief(configDir, { ...brief, pointers: [...brief.pointers, label] });
}
function removeFromRoadmapPointers(configDir: string, label: string): void {
  const brief = readRoadmapBrief(configDir);
  writeRoadmapBrief(configDir, { ...brief, pointers: brief.pointers.filter((p) => p !== label) });
}

async function route(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["id", "destination", "by"]);
  if (bad) return usage(bad);
  if (!CLOSED_LIST.includes(f.destination as FeedDestination)) return usage(`--destination must be one of ${CLOSED_LIST.join("|")}`);
  const destination = f.destination as FeedDestination;
  const hostDir = hostDirOf(f);
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const store = new WorkshopStore(hostDir);
  try {
    const it = store.getItem(f.id);
    if (!it) {
      console.log(JSON.stringify({ error: "not-found" }));
      return 1;
    }
    // r56 (FR-066): looked at before the item is marked as sent: what cannot arrive is not said to have
    const document = destination === "knowledge-page" ? feedDocument(hostDir, it.id) : null;
    if (document && "why" in document) {
      console.log(JSON.stringify({ error: "refused", detail: document.why }));
      return 1;
    }
    // the factory is reached first: an item that no running factory took would stand there as sent
    let early: Awaited<ReturnType<typeof connect>> | undefined;
    if (document && f.store) {
      try {
        early = await connect(channelSocketPath(f.store));
      } catch (e) {
        console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
        return 3;
      }
    }
    let routing;
    try {
      routing = routeItem(hostDir, store, f.id, destination, f.target ?? null, f.by, Date.now());
    } catch (e) {
      early?.close();
      console.log(JSON.stringify({ error: "refused", detail: (e as Error).message }));
      return 1;
    }
    const proposal = store.getProposal(f.id);
    const label = `from your feed: ${proposal?.gist ?? it.kind} (item ${it.id})`;
    if (destination === "roadmap-input") {
      appendToRoadmapPointers(configDir, label);
    } else if (destination === "gate-evidence" || destination === "knowledge-page") {
      if (!f.store) {
        console.log(JSON.stringify({ routing, effect: "pending", detail: `--store <factory-dir> is required to execute ${destination} (no live owner connection attempted)` }));
        return 0;
      }
      const client = early ?? (await connect(channelSocketPath(f.store)));
      try {
        const result =
          destination === "gate-evidence"
            ? await client.feedGateEvidence(f.target ?? "", randomUUID(), it.id, f.by)
            : await client.wikiIngest(document!.name, document!.text, document!.focus, f.by);
        const refused = (result as { refused?: unknown }).refused !== undefined;
        if (refused && document) routing = withdrawRouting(hostDir, store, routing.id, Date.now()) ?? routing; // it did not arrive: the item is free again
        console.log(JSON.stringify({ routing, effect: result }));
        return refused && document ? 1 : 0;
      } finally {
        client.close();
      }
    }
    console.log(JSON.stringify({ routing }));
    return 0;
  } finally {
    store.close();
  }
}

function unroute(args: string[]): number {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["routing", "by"]);
  if (bad) return usage(bad);
  const hostDir = hostDirOf(f);
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const store = new WorkshopStore(hostDir);
  try {
    const before = store.getRouting(f.routing);
    if (!before) {
      console.log(JSON.stringify({ error: "not-found" }));
      return 1;
    }
    if (!REVERSIBLE.includes(before.destination)) {
      console.log(JSON.stringify({ error: "refused", detail: `"${before.destination}" cannot be taken back` }));
      return 1;
    }
    const taken = unrouteItem(hostDir, store, f.routing, f.by, Date.now());
    if (before.destination === "roadmap-input") {
      const item = store.getItem(before.itemId);
      const proposal = store.getProposal(before.itemId);
      removeFromRoadmapPointers(configDir, `from your feed: ${proposal?.gist ?? item?.kind} (item ${before.itemId})`);
    }
    console.log(JSON.stringify(taken));
    return 0;
  } finally {
    store.close();
  }
}

export async function feedCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "capture") return capture(args);
  if (sub === "list") return list(args);
  if (sub === "item") return item(args);
  if (sub === "route") return route(args);
  if (sub === "unroute") return unroute(args);
  return usage(`unknown feed command "${String(sub)}"`);
}
