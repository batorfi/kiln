// `packages/knowledge/src/reference.ts` (r24 T031, research.md R8): a reference page is generated
// DETERMINISTICALLY from code — plain static analysis, no model call, no `kiln.unit` task, never a keeper
// conversation (keeper.md's own "never write a reference page yourself" rule). Deliberately a REGEX scan, not
// a real parser or type-checker — the SAME "no new npm dependency" minimalism `vault.ts`/`code.ts` already
// follow (research.md R7/R9); good enough to name what a file exports, never a substitute for reading the
// code itself.
import type { Event } from "#contracts/events/types.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { collect, fromReader, readRun } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { contentAt, currentCommit, DEFAULT_CODE_ROOT, touchedFilesBetween } from "./code.ts";
import { featureOf, gateKeyOf } from "./digest-consumer.ts";
import { nameInIndex } from "./index-lines.ts";
import { labelled } from "./labels.ts";
import { commitUnitWork, findCommitForUnit, readVaultFile, writeVaultFile, inTurn } from "./vault.ts";

const MERGE_GATE_KEY = "9-pr";

export interface ReferenceSymbol {
  path: string;
  kind: "function" | "class" | "interface" | "type" | "const" | "enum" | "event";
  name: string;
}

const EXPORT_PATTERNS: { kind: ReferenceSymbol["kind"]; re: RegExp }[] = [
  { kind: "function", re: /^export\s+(?:async\s+)?function\s+(\w+)/gm },
  { kind: "class", re: /^export\s+class\s+(\w+)/gm },
  { kind: "interface", re: /^export\s+interface\s+(\w+)/gm },
  { kind: "type", re: /^export\s+type\s+(\w+)/gm },
  { kind: "const", re: /^export\s+const\s+(\w+)/gm },
  { kind: "enum", re: /^export\s+enum\s+(\w+)/gm },
];
// `entry("wiki.digest-added", ...)`-style catalog registrations (`contracts/src/events/catalog/*.ts`'s own
// shape) — the one project-specific pattern worth naming directly, since a committed event name IS part of
// this codebase's own public contract (every other package reads it from the catalog, never a string it
// invents itself).
const EVENT_PATTERN = /\bentry\(\s*"([a-z0-9.-]+)"/g;

/** Every exported symbol and committed event name found in `path`'s own content at `commit` — `null` paths
 * (not present at that commit, or not a `.ts` file) are silently skipped, never a hard failure: a reference
 * page reports what it can find, not what it expected to find. */
function symbolsIn(path: string, content: string): ReferenceSymbol[] {
  const found: ReferenceSymbol[] = [];
  for (const { kind, re } of EXPORT_PATTERNS) for (const m of content.matchAll(re)) found.push({ path, kind, name: m[1] });
  for (const m of content.matchAll(EVENT_PATTERN)) found.push({ path, kind: "event", name: m[1] });
  return found;
}

function renderPage(featureId: string, mergeCommit: string, symbols: ReferenceSymbol[], updatedIso: string): string {
  const byPath = new Map<string, ReferenceSymbol[]>();
  for (const s of symbols) byPath.set(s.path, [...(byPath.get(s.path) ?? []), s]);
  const paths = [...byPath.keys()].sort();
  const lines = [
    "---",
    `updated: ${updatedIso}`,
    `code: [${paths.map((p) => `"${p}@${mergeCommit}"`).join(", ")}]`,
    "---",
    `# ${featureId} — reference`,
    "",
    "Generated deterministically from the code at the Merge gate's own commit — never hand-edited, never a keeper conversation.",
  ];
  for (const path of paths) {
    lines.push("", `## \`${path}\``);
    for (const s of byPath.get(path)!) lines.push(`- ${s.kind} \`${s.name}\``);
  }
  return lines.join("\n") + "\n";
}

/** `touchedFiles`: the paths a `git log --name-only` scan found for the feature's own Merge round (the SAME
 * mechanism the digest's own code citations use, `code.ts`'s `touchedFilesBetween`). Reads each at
 * `mergeCommit` (`code.ts`'s `contentAt`) — never the working tree, so a later, unrelated change to the SAME
 * file never alters what THIS reference page reports. */
export async function generateReference(root: string, featureId: string, mergeCommit: string, touchedFiles: string[], now: () => number = Date.now): Promise<string> {
  const symbols: ReferenceSymbol[] = [];
  for (const path of touchedFiles) {
    if (!path.endsWith(".ts")) continue;
    const content = await contentAt(root, mergeCommit, path);
    if (content === null) continue;
    symbols.push(...symbolsIn(path, content));
  }
  return renderPage(featureId, mergeCommit, symbols, new Date(now()).toISOString());
}

/** T032 (research.md R8): runs at the Merge gate's own `gate.settled` — NO `kiln.unit` task, NO model call,
 * writing and committing `pages/<feature>-reference.md` the same way `finalizeKeeperWork` commits any other
 * page (`commitUnitWork`, keyed by THIS gateId so effect-mode redelivery of the SAME settling is a no-op).
 * `touchedFiles` is found the same way the digest's own code citations are (`code.ts`'s
 * `touchedFilesBetween`, bounded by this round's own gate.opened/gate.settled window, ±5s of slack). */
export function makeReferenceConsumer(storeDir: string, vaultPath: string, codeRoot: string = DEFAULT_CODE_ROOT, now: () => number = Date.now): Consumer {
  return {
    name: "knowledge-reference",
    version: 1,
    mode: "effect",
    async deliver(batch: Event[]) {
      for (const e of batch) {
        if (e.type !== "gate.settled") continue;
        const gateId = e.subject;
        if (gateKeyOf(gateId) !== MERGE_GATE_KEY) continue;
        const featureId = featureOf(gateId);
        if (!featureId) continue;
        const unitId = `reference:${gateId}`;
        if (await findCommitForUnit(vaultPath, unitId)) continue; // already generated for THIS Merge settling (effect-mode redelivery)
        const events = await withReader(storeDir, (reader) => collect(readRun(fromReader(reader), featureId)));
        const opened = events.find((ev) => ev.type === "gate.opened" && ev.subject === gateId);
        const settled = events.find((ev) => ev.type === "gate.settled" && ev.subject === gateId);
        const openedAt = opened ? Date.parse(opened.time) : 0;
        const settledAt = settled ? Date.parse(settled.time) : now();
        const mergeCommit = await currentCommit(codeRoot).catch(() => null);
        if (!mergeCommit) continue;
        const touchedFiles = await touchedFilesBetween(codeRoot, openedAt - 5000, settledAt + 5000).catch(() => [] as string[]);
        const text = await generateReference(codeRoot, featureId, mergeCommit, touchedFiles, now);
        const page = `pages/${featureId}-reference.md`;
        if (!/^## /m.test(text) && !(await readVaultFile(vaultPath, page))) continue; // nothing to name: an empty page helps nobody. One that is there already is brought up to date
        await inTurn(vaultPath, async () => {
          await writeVaultFile(vaultPath, page, labelled(text, "approved"));
          await nameInIndex(vaultPath, page);
          await commitUnitWork(vaultPath, unitId, [page, "index.md"], `reference: ${featureId} at ${mergeCommit}`);
        });
      }
    },
  };
}
