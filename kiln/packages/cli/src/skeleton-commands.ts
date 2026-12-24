// `kiln skeleton init|verify` (r29, contracts/framing-decisions-skeleton.md "Skeleton", spec FR-020..FR-026,
// research.md R8/R9). `init` prepares the FIRST feature of a new product as a walking skeleton on the foundation
// flow — the standard flow plus `no_triage_skip` (Concept and Architecture always run) plus
// `verify_from_clean_clone` (Verification cannot be approved until a clean clone passes). It writes ONE flow file
// (r26's own mechanism — no new flow-preset system), adds the skeleton row to the roadmap, and writes the walk
// input that starts the feature on that flow. Framing precedes the skeleton: `init` is refused until a product
// brief and a constitution are approved (FR-004). `verify` re-runs exactly what the Verification gate's own task
// runs, as a diagnostic — it records the same document and event, and never settles a gate.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { showRecord } from "#durable/record/tools.ts";
import { commitCleanClone } from "#durable/tasks/clean-clone-task.ts";
import type { CommandApi } from "#durable/types.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { charterTextAt } from "#director/roadmap/versions.ts";
import { flags, need } from "./cli-flags.ts";
import { codeOf, factoryHome } from "./factory-home.ts";
import { actorOf } from "./framing-common.ts";
import { makeCleanClonePort } from "./clean-clone-port.ts";

export const FOUNDATION_FLOW = "foundation";
export const FOUNDATION_FLOW_YAML = "extends: standard\nno_triage_skip: true\nverify_from_clean_clone: true\nversion: 1\n";
const SKELETON_ROW = "skeleton";
const SKELETON_SHORT = "Walking skeleton: layout, build, tests, CI, formatter and linter, one end-to-end path, quickstart and conventions page — verified from a clean clone";

const USAGE = "usage: kiln skeleton init --store <dir> --config-dir <dir> --by <person> [--out <walk-input.json>]\n" +
  "       kiln skeleton verify --store <dir> --host-dir <dir> [--factory-id <id>] [--feature <name>] [--json]";

const fail = (message: string, code: number): number => {
  console.error(`${message}\n${USAGE}`);
  return code;
};

async function init(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store", "config-dir", "by"]);
  if (bad) return fail(bad, 2);
  const events = await showRecord(f.store);
  const brief = events.filter((e) => e.type === "brief.approved").pop();
  if (!brief) return fail("refused: approve the product brief first — the skeleton is built to the framing, never before it", 1);
  if (!events.some((e) => e.type === "constitution.approved")) return fail("refused: approve the constitution first — the skeleton's conventions page is written against it", 1);
  const hasInterface = (brief.data as { hasInterface?: boolean }).hasInterface === true;

  const repo = codeOf(f.store, f["config-dir"]);
  const flowPath = join(f["config-dir"], "flows", `${FOUNDATION_FLOW}.yaml`);
  const flowExisted = existsSync(flowPath);
  if (!flowExisted) {
    mkdirSync(dirname(flowPath), { recursive: true });
    writeFileSync(flowPath, FOUNDATION_FLOW_YAML, "utf8");
  }

  const writer = await openAdminWriter(f.store);
  let rowResult: unknown;
  try {
    const outcome = await editRoadmapRow(writer as unknown as CommandApi, f.store, SKELETON_ROW, { short: SKELETON_SHORT, deps: [] }, actorOf(f.by), charterTextAt(repo));
    if (outcome.status === "refused") return fail(`the skeleton row was refused: ${JSON.stringify(outcome)}`, 1);
    rowResult = outcome;
  } finally {
    await writer.close();
  }

  const walk = { flow: FOUNDATION_FLOW, facts: { paths: hasInterface ? ["web/app.tsx"] : [], labels: hasInterface ? ["ui"] : [], journeys: [] } };
  const out = f.out ?? join(repo, ".specify", "drafts", "skeleton-walk.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(walk, null, 2)}\n`, "utf8");
  console.log(`PASS foundation flow ${flowExisted ? "already present" : "written"} (${flowPath}); skeleton row ${SKELETON_ROW} added; walk input ${out}`);
  console.log(`start it: kiln feature start ${SKELETON_ROW} --walk ${out} --store ${f.store}`);
  void rowResult;
  return 0;
}

async function verify(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store", "host-dir"]);
  if (bad) return fail(bad, 2);
  const feature = f.feature ?? SKELETON_ROW;
  const home = factoryHome(f.store);
  const ran = await makeCleanClonePort(home?.configDir ?? f["host-dir"], home?.factoryId ?? f["factory-id"] ?? "default").run(feature);
  const writer = await openAdminWriter(f.store);
  let result: "pass" | "fail";
  try {
    const outcome = await writer.run(`skeleton-verify:${feature}:${Date.now()}`, "skeleton.verify", { feature }, async (tx) => ({ result: await commitCleanClone(tx, { now: Date.now } as never, feature, ran) }), "system");
    if (outcome.status === "refused") return fail(`commit refused: ${outcome.reason}`, 1);
    result = (outcome.result as { result: "pass" | "fail" }).result;
  } finally {
    await writer.close();
  }
  if (json) console.log(JSON.stringify({ feature, commit: ran.commit, result, steps: ran.steps }));
  else {
    for (const s of ran.steps) console.log(`${s.ok ? "PASS" : "FAIL"} ${s.name}: ${s.command}${s.ok ? "" : ` — ${s.tail.split("\n").filter(Boolean).pop() ?? ""}`}`);
    console.log(`${result === "pass" ? "PASS" : "FAIL"} clean clone of ${ran.commit.slice(0, 8)}`);
  }
  return result === "pass" ? 0 : 1;
}

export async function skeletonCommand(sub: string | undefined, rest: string[]): Promise<number> {
  if (sub === "init") return init(rest);
  if (sub === "verify") return verify(rest);
  return fail(sub ? `unknown subcommand "${sub}"` : "a subcommand is required", 2);
}
