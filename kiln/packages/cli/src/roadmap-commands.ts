// `kiln roadmap *` (r22 US1-US6, contracts/roadmap-brief-and-rows.md, shaping-session.md,
// versions-and-journey-coverage.md, gate0-binding.md). Brief show/edit are pure `kiln.config/` file
// operations (r17 convention, research.md R8) — no owner, no channel, exactly like any other config file.
// Everything else goes through the owner's live channel (`realRoadmapPort`, injected at `kiln owner`
// start-up) — the SAME discipline `gate-commands.ts`'s own pattern already follows.
import { readRoadmapBrief, writeRoadmapBriefFromYamlText } from "#record/config/roadmap-brief.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { rowProposals } from "#director/roadmap/reshape.ts";
import { ROADMAP_USAGE } from "./roadmap-usage.ts";
import { flags, need } from "./cli-flags.ts";
import { describeEvidence } from "./brief-text.ts";
import { CandidateError } from "./candidate-service.ts";
import { openKnowledge, type KnowledgeCtx } from "./knowledge-service.ts";
import { flagRow, roadmapEvidence, settleCorrection } from "./roadmap-evidence.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

const usage = (why: string): number => {
  console.error(`${why}\n${ROADMAP_USAGE}`);
  return 2;
};

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

async function briefShow(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  console.log(JSON.stringify(readRoadmapBrief(f["config-dir"] ?? DEFAULT_CONFIG_DIR)));
  return 0;
}

async function briefEdit(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const dir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const text = await readStdin();
  const result = writeRoadmapBriefFromYamlText(dir, text);
  console.log(JSON.stringify(result));
  return result.ok ? 0 : 1;
}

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

async function rows(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.roadmapRows());
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function rowEdit(rowId: string | undefined, args: string[]): Promise<number> {
  if (rowId === undefined) return usage(`a row id is required`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by"]);
  if (bad) return usage(bad);
  const patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[] } = {};
  if (f.short !== undefined) patch.short = f.short;
  if (f.deps !== undefined) patch.deps = f.deps.split(",").filter((x) => x !== "");
  if (f.pinned !== undefined) patch.pinned = f.pinned === "true";
  if (f.serves !== undefined) patch.serves = f.serves.split(",").map((x) => x.trim()).filter((x) => x !== "");
  const r = await withClient(f.store, (c) => c.editRoadmapRow(rowId, patch, f.by));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "status" in r && r.status === "refused" ? 1 : 0;
}

async function rowPin(rowId: string | undefined, pinned: boolean, args: string[]): Promise<number> {
  if (rowId === undefined) return usage(`a row id is required`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.editRoadmapRow(rowId, { pinned }, f.by));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

/** Moving by one place, dropping and putting back: the same acts as on the Roadmap page. */
async function rowMove(kind: "move" | "drop" | "put-back", rowId: string | undefined, args: string[]): Promise<number> {
  if (rowId === undefined || rowId.startsWith("--")) return usage(`a row id is required`);
  const way = kind === "move" ? args[0] : undefined; if (kind === "move" && way !== "up" && way !== "down") return usage(`say where it goes: up or down`);
  const f = flags(kind === "move" ? args.slice(1) : args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.rowAct(kind === "move" ? { kind, row: rowId, way: way as "up" | "down" } : kind === "drop" ? { kind, row: rowId, ...(f.because ? { why: f.because } : {}) } : { kind, row: rowId }, f.by));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in r || r.status === "refused" ? 1 : 0;
}

async function shape(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "key", "model", "workspace", "tier", "session"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.shapeRoadmap(f.key, f.model, f.workspace, f.tier, f.session));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function ask(question: string | undefined, args: string[]): Promise<number> {
  if (question === undefined) return usage(`a question (or template name) is required`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "session", "by"]);
  if (bad) return usage(bad);
  const templateArgs: Record<string, string> = { ...f };
  for (const k of ["store", "session", "by", "model", "workspace"]) delete templateArgs[k];
  const r = await withClient(f.store, (c) => c.askRoadmap(f.session, question, templateArgs, f.by, f.model, f.workspace));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function alternative(request: string | undefined, args: string[]): Promise<number> {
  if (request === undefined) return usage(`a request is required`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "session", "by", "model", "workspace", "tier"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.alternativeRoadmap(f.session, request, f.by, f.model, f.workspace, f.tier));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function versionList(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.roadmapVersions());
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return 0;
}

async function versionDiff(a: string | undefined, rest: string[]): Promise<number> {
  const [b, ...args] = rest;
  if (a === undefined || b === undefined) return usage(`two version ids are required`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const result = await withClient(f.store, async (c) => {
    const versions = await c.roadmapVersions();
    const va = versions.find((v) => v.versionId === a);
    const vb = versions.find((v) => v.versionId === b);
    if (!va || !vb) return { error: "not-found", detail: `version "${!va ? a : b}" not found` };
    return c.roadmapDiff(va, vb);
  });
  if (typeof result === "number") return result;
  console.log(JSON.stringify(result));
  return "error" in (result as object) ? 1 : 0;
}

/** r60 T020 (FR-006): what a planner or a difference proposes for single rows. */
async function proposals(args: string[]): Promise<number> {
  const all = args.includes("--all");
  const f = flags(args.filter((a) => a !== "--all"));
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  console.log(JSON.stringify((await rowProposals(f.store)).filter((p) => all || p.state === "open")));
  return 0;
}
async function rowProposal(decision: "accept" | "decline", id: string | undefined, args: string[]): Promise<number> {
  if (id === undefined) return usage(`"${decision}" needs a proposal id`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by"]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, (c) => c.decideRowProposal(id, decision, f.by));
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in r || r.status === "refused" ? 1 : 0;
}

const ctx = (f: Record<string, string>): KnowledgeCtx => openKnowledge({ store: f.store, configDir: f["config-dir"], hostDir: f["host-dir"], vaultPath: f["vault-path"] });
/** r35 (FR-050, FR-051): what the Roadmap gate shows, at any time and without a running factory. */
async function evidence(args: string[]): Promise<number> {
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const e = await roadmapEvidence(ctx(f), f.store);
  console.log(args.includes("--json") ? JSON.stringify(e) : describeEvidence(e));
  return 0;
}
/** r35 (FR-054): flag <row> --page <page> --because "…" | settle <correction> --because "…". */
async function correction([action, id, ...args]: string[]): Promise<number> {
  if ((action !== "flag" && action !== "settle") || id === undefined || id.startsWith("--")) return usage(`say what: correction flag <row> | settle <correction>`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "by", "because", ...(action === "flag" ? ["page"] : [])]);
  if (bad) return usage(bad);
  const r = await withClient(f.store, async (c): Promise<object> => {
    try { return action === "flag" ? await flagRow(ctx(f), (x, by) => c.correction(x, by), { row: id, page: f.page, because: f.because }, f.by) : await settleCorrection((x, by) => c.correction(x, by), id, f.because, f.by); } catch (e) { if (e instanceof CandidateError) return { refused: e.message }; throw e; }
  });
  if (typeof r === "number") return r;
  console.log(JSON.stringify(r));
  return "refused" in r ? 1 : 0;
}

async function proposalDecide(sub: "accept" | "reject", proposalId: string | undefined, args: string[]): Promise<number> {
  if (proposalId === undefined) return usage(`"${sub}" needs a proposal id`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "draft", "key", "by"]);
  if (bad) return usage(bad);
  const result = await withClient(f.store, async (c) => {
    const outcome = await c.decideProposal(f.key, f.draft, proposalId, sub === "accept" ? "accepted" : "rejected", f.by);
    if (sub === "accept" && outcome.status !== "refused") {
      // research.md R3: `decideProposal` (r18, unmodified) never itself produces a `kiln.roadmap-version` —
      // a deliberate, documented follow-up (this SAME CLI command makes it, never a separate manual step).
      await c.produceRoadmapVersionAfterProposal(proposalId);
    }
    return outcome;
  });
  if (typeof result === "number") return result;
  console.log(JSON.stringify(result));
  return "status" in result && result.status === "refused" ? 1 : 0;
}

export async function roadmapCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "brief") {
    const [action, ...rest] = args;
    if (action === "show") return briefShow(rest);
    if (action === "edit") return briefEdit(rest);
    return usage(`unknown "roadmap brief" action "${String(action)}"`);
  }
  if (sub === "rows") return rows(args);
  if (sub === "row") {
    const [action, id, ...rest] = args;
    if (action === "add" || action === "edit") return rowEdit(id, rest);
    if (action === "pin") return rowPin(id, true, rest);
    if (action === "unpin") return rowPin(id, false, rest);
    if (action === "move" || action === "drop" || action === "put-back") return rowMove(action, id, rest);
    return usage(`unknown "roadmap row" action "${String(action)}"`);
  }
  if (sub === "shape") return shape(args);
  if (sub === "ask") return ask(args[0], args.slice(1));
  if (sub === "alternative") return alternative(args[0], args.slice(1));
  if (sub === "version") {
    const [action, ...rest] = args;
    if (action === "list") return versionList(rest);
    if (action === "diff") return versionDiff(rest[0], rest.slice(1));
    return usage(`unknown "roadmap version" action "${String(action)}"`);
  }
  if (sub === "proposals") return proposals(args);
  if (sub === "proposal") {
    const [action, id, ...rest] = args;
    if (action === "decline" || (action === "accept" && !rest.includes("--draft"))) return rowProposal(action, id, rest);
    if (action === "accept" || action === "reject") return proposalDecide(action, id, rest);
    return usage(`unknown "roadmap proposal" action "${String(action)}"`);
  }
  if (sub === "evidence") return evidence(args);
  if (sub === "correction") return correction(args);
  return usage(`unknown roadmap command "${String(sub)}"`);
}
