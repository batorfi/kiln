// `kiln brief draft|approve|show` (r29, contracts/framing-decisions-skeleton.md "Product brief", spec FR-002..FR-004,
// FR-006): the product brief — the first thing a new product gets, and the thing everything else cites. `draft`
// asks the planner for a first text and writes an EDITABLE file (never commits); `approve` is the one commit
// site — it checks the seven parts, writes the wiki page, the `kiln.product-brief`
// index document and `brief.approved` in ONE transaction, then feeds the roadmap brief. `--interface` is the
// approver's own decision (FR-006): there is no default, because whether a product has an interface is a
// product decision, never something the machine infers.
import { basename, join } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openConceptWriter } from "#durable/concept/commands.ts";
import { inForce, readConcept } from "#durable/concept/documents.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { checkBrief } from "#director/framing-checks.ts";
import { mergeBriefIntoRoadmapBrief } from "#director/roadmap/brief-feed.ts";
import { approveConcept, ConceptError, PLANNER, reviewDraft } from "#knowledge/concepts/approve.ts";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { bare, parsePage } from "#knowledge/concepts/page.ts";
import { versionText } from "#knowledge/concepts/set.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { reconcile } from "#bench/concept/ideas.ts";
import { BRIEF_PAGE, conceptPage } from "#record/config/concept-paths.ts";
import { readRoadmapBrief, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { flags, need } from "./cli-flags.ts";
import { personOf } from "./concept-port.ts";
import { actorOf, approvedSources, draftPath, draftWithPlanner, fromLine, readTextFile, writeDraftFile } from "./framing-common.ts";

const DRAFT_MARKER = "<!-- kiln:drafted -->";

const USAGE = "usage: kiln brief draft --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> [--from <notes-file>] [--vault-path <dir>]\n" +
  "       kiln brief approve --file <path> --interface true|false --store <dir> --vault-path <dir> --config-dir <dir> --by <person> [--json]\n" +
  "       kiln brief show --store <dir> [--vault-path <dir>] [--json]";

async function draft(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store", "config-dir", "factory-id", "model", "workspace"]);
  if (bad) return fail(bad, 2);
  const notes = f.from ? readTextFile(f.from) : undefined;
  if (f.from && notes === undefined) return fail(`${f.from} does not exist`, 1);
  const sources = [...(f["vault-path"] ? await approvedSources(f.store, f["vault-path"]) : []), ...(notes ? [{ name: `Notes (${basename(f.from)})`, text: notes }] : [])];
  let out;
  try {
    out = await draftWithPlanner({ store: f.store, configDir: f["config-dir"], factoryId: f["factory-id"], model: f.model, workspace: f.workspace }, "brief", sources);
  } catch (e) {
    return fail(`could not draft a brief: ${(e as Error).message}`, 1);
  }
  const path = draftPath(f.workspace, "product-brief.md");
  writeDraftFile(path, `${DRAFT_MARKER}\n${out.markdown}`);
  console.log(`PASS drafted ${path} — edit it, then: kiln brief approve --file ${path} --interface true|false …\n${fromLine(sources)}`);
  return 0;
}

async function approve(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["file", "interface", "store", "vault-path", "config-dir", "by"]);
  if (bad) return fail(bad, 2);
  if (f.interface !== "true" && f.interface !== "false") return fail("--interface must be true or false — whether the product has an interface is your decision", 2);
  const raw = readTextFile(f.file);
  if (raw === undefined) return fail(`${f.file} does not exist`, 1);
  const origin: "written" | "drafted" = raw.startsWith(DRAFT_MARKER) ? "drafted" : "written";
  const text = raw.startsWith(DRAFT_MARKER) ? raw.slice(DRAFT_MARKER.length).replace(/^\n/, "") : raw;
  const faults = checkBrief(text);
  if (faults.length > 0) {
    for (const x of faults) console.error(`refused: ${x.detail}`);
    return 1;
  }
  const by = actorOf(f.by);
  const hasInterface = f.interface === "true";

  // r59 T035 (FR-063): the same approval as `kiln concept approve brief` — a version of the set's brief and r29's own record of it, in one transaction, on a page whose ideas have their ids and origins.
  const vault = f["vault-path"];
  const client = await connect(channelSocketPath(f.store)).catch(() => undefined);
  let digest: string;
  try {
    const writer = await openConceptWriter(f.store, client);
    try {
      const record = await readConcept(writer.snapshot, "brief");
      const last = inForce(record);
      if (last?.page) return fail(`refused: the brief stands on the ${last.page}'s page — change it there: kiln concept start ${last.page}`, 1);
      const before = last ? parsePage((await versionText(vault, BRIEF_PAGE, last.commit)) ?? "") : null;
      const words = new Map(parseBlocks(before?.body ?? "").blocks.map((b) => [b.id, b]));
      const known = (before?.ideas ?? []).flatMap((i) => { const b = words.get(i.id); return b ? [{ ...i, text: b.text, section: b.section, removed: false }] : []; });
      const r = reconcile(/^#\s/m.test(text) ? text : `# Product brief\n\n${text}`, known, before?.lastIdea ?? 0, bare(by));
      const old = new Set(known.map((i) => i.id));
      const ideas = origin === "written" ? r.ideas : r.ideas.map((i) => (old.has(i.id) ? i : { ...i, origins: [{ kind: "suggested" as const, by: bare(by) }], wording: { by: PLANNER, acceptedBy: bare(by) } }));
      const draft = { conceptId: "brief", markdown: r.markdown, ideas, lastIdea: r.lastIdea, baseVersion: record?.version ?? 0, suggestions: [], interface: hasInterface };
      const deps = { vault, writer };
      const done = await approveConcept(deps, draft, personOf(by, f["config-dir"]), (await reviewDraft(deps, draft, by)).digest);
      digest = done.digest;
    } finally {
      await writer.close();
    }
  } catch (e) {
    if (!(e instanceof ConceptError)) throw e;
    for (const x of e.findings.filter((y) => y.stops)) console.error(`refused: ${x.text}`);
    return fail(`refused: ${e.message}`, 1);
  } finally {
    client?.close();
  }

  // FR-003: feed the roadmap brief — a pure merge that never overwrites what a person already wrote there.
  const merged = mergeBriefIntoRoadmapBrief(readRoadmapBrief(f["config-dir"]), text);
  const written = writeRoadmapBrief(f["config-dir"], merged);
  if (!written.ok) console.error(`note: the roadmap brief was not updated: ${written.faults.map((x) => x.detail).join("; ")}`);

  if (json) console.log(JSON.stringify({ digest, origin, hasInterface, page: join(f["vault-path"], BRIEF_PAGE), roadmapBriefUpdated: written.ok }));
  else console.log(`PASS product brief approved (${origin}); interface: ${hasInterface ? "yes" : "no"}; roadmap brief ${written.ok ? "updated" : "not updated"}`);
  return 0;
}

async function show(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store"]);
  if (bad) return fail(bad, 2);
  const events = (await showRecord(f.store)).filter((e) => e.type === "brief.approved");
  const latest = events[events.length - 1];
  if (!latest) {
    console.log(json ? JSON.stringify({ approved: false }) : "no product brief approved yet");
    return 0;
  }
  const brief = await withReader(f.store, (r) => readConcept((name, key) => r.snapshot(name, key), "brief"));
  const on = inForce(brief)?.page;
  const text = f["vault-path"] ? await readVaultFile(f["vault-path"], on ? conceptPage(on, on) : BRIEF_PAGE) : undefined;
  if (json) console.log(JSON.stringify({ approved: true, ...(latest.data as object), ...(text !== undefined ? { text } : {}) }));
  else console.log(text ?? `approved ${JSON.stringify(latest.data)}`);
  return 0;
}

function fail(message: string, code: number): number {
  console.error(`${message}\n${USAGE}`);
  return code;
}

export async function briefCommand(sub: string | undefined, rest: string[]): Promise<number> {
  if (sub === "draft") return draft(rest);
  if (sub === "approve") return approve(rest);
  if (sub === "show") return show(rest);
  return fail(sub ? `unknown subcommand "${sub}"` : "a subcommand is required", 2);
}
