// `kiln brief draft|approve|show` (r29, contracts/framing-decisions-skeleton.md "Product brief", spec FR-002..FR-004,
// FR-006): the product brief — the first thing a new product gets, and the thing everything else cites. `draft`
// asks the planner for a first text and writes an EDITABLE file (never commits); `approve` is the one commit
// site — it checks the seven parts, writes the wiki page labelled "from a person", the `kiln.product-brief`
// index document and `brief.approved` in ONE transaction, then feeds the roadmap brief. `--interface` is the
// approver's own decision (FR-006): there is no default, because whether a product has an interface is a
// product decision, never something the machine infers.
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { ProductBriefDocData } from "#durable/types.ts";
import { checkBrief } from "#director/framing-checks.ts";
import { mergeBriefIntoRoadmapBrief } from "#director/roadmap/brief-feed.ts";
import { labelled } from "#knowledge/labels.ts";
import { commitUnitWork, ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import { digestOf } from "#record/config/blob.ts";
import { readRoadmapBrief, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { flags, need } from "./cli-flags.ts";
import { actorOf, draftPath, draftWithPlanner, readTextFile, writeDraftFile } from "./framing-common.ts";

export const BRIEF_PAGE = "pages/product-brief.md";
const DRAFT_MARKER = "<!-- kiln:drafted -->";

const USAGE = "usage: kiln brief draft --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> [--from <notes-file>]\n" +
  "       kiln brief approve --file <path> --interface true|false --store <dir> --vault-path <dir> --config-dir <dir> --by <person> [--json]\n" +
  "       kiln brief show --store <dir> [--vault-path <dir>] [--json]";

async function draft(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store", "config-dir", "factory-id", "model", "workspace"]);
  if (bad) return fail(bad, 2);
  const inputs = f.from ? [`file:${f.from}`] : [];
  let out;
  try {
    out = await draftWithPlanner({ store: f.store, configDir: f["config-dir"], factoryId: f["factory-id"], model: f.model, workspace: f.workspace }, "brief", inputs);
  } catch (e) {
    return fail(`could not draft a brief: ${(e as Error).message}`, 1);
  }
  const path = draftPath(f.workspace, "product-brief.md");
  writeDraftFile(path, `${DRAFT_MARKER}\n${out.markdown}`);
  console.log(`PASS drafted ${path} — edit it, then: kiln brief approve --file ${path} --interface true|false …`);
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
  const digest = digestOf(text);
  const hasInterface = f.interface === "true";

  await ensureVault(f["vault-path"]);
  await writeVaultFile(f["vault-path"], BRIEF_PAGE, labelled(`---\norigin: person\nstatus: approved\napproved-by: ${by}\n---\n\n${text}`, "person"));
  await commitUnitWork(f["vault-path"], `brief-${digest.slice(0, 8)}`, [BRIEF_PAGE], "product brief approved");

  const writer = await openAdminWriter(f.store);
  try {
    const outcome = await writer.run(`brief-approved:${digest}`, "brief.approve", { digest }, async (tx) => {
      const doc = await tx.doc<ProductBriefDocData>("kiln.product-brief", "brief", {});
      Object.assign(doc, { digest, pagePath: BRIEF_PAGE, approvedBy: by, origin, hasInterface, approvedAt: Date.now() });
      await appendEvent(tx, { type: "brief.approved", subject: "factory", at: Date.now(), actor: by, data: { by, origin, digest, hasInterface } });
      return { digest };
    }, by);
    if (outcome.status === "refused") return fail(`commit refused: ${outcome.reason}`, 1);
  } finally {
    await writer.close();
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
  const text = f["vault-path"] ? await readVaultFile(f["vault-path"], BRIEF_PAGE) : undefined;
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
