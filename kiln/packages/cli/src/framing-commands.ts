// `kiln constitution|charter|design-system draft|approve|amend` (r29, contracts/framing-decisions-skeleton.md,
// spec FR-004..FR-009, research.md R5/R6). The constitution, experience charter and design system are committed
// repository files (r28's homes) — this module is the one place a DRAFTED-from-the-brief version of each is
// checked, written and approved. It reuses r28's three `commit*Approved` writers and their three event types
// unchanged: an amendment is the same event at a higher `version` (FR-031), so there is no amend event.
//
// Who may approve: the charter and the design system need a person holding the workshop's `decider` role
// (`requireDecider` — the 2026-12-22 clarification); the constitution does not (spec scope). When: the charter
// and design system are AMENDED only while the Roadmap gate is open (an addition to the design system may also
// be made at that feature's Experience design gate) — `amendment-guard.ts`; the constitution's amendment is
// versioned (FR-005) but not time-gated.
// r61 T059: those rules stand in `foundation-service.ts` now, where the page *Foundations* follows them too.
import { join } from "node:path";
import { renderPrinciples, type FramingKind } from "#director/framing-checks.ts";
import { flags, need } from "./cli-flags.ts";
import { briefState, HOME, latestVersion, settleDocument, type Kind } from "./foundation-service.ts";
import { actorOf, approvedSources, draftPath, draftWithPlanner, fromLine, readTextFile, writeDraftFile } from "./framing-common.ts";

export { compareVersions, nextVersion, withVersion } from "./foundation-service.ts";

const usage = (k: Kind): string =>
  `usage: kiln ${k} draft --store <dir> --worktree <dir> --vault-path <dir> --config-dir <dir> --factory-id <id> --model <id>${k === "design-system" ? " [--brand <file>]" : ""}\n` +
  `       kiln ${k} approve --file <path> --store <dir> --worktree <dir> --config-dir <dir> --by <person>\n` +
  `       kiln ${k} amend   --file <path> --store <dir> --worktree <dir> --config-dir <dir> --by <person> [--major]${k === "design-system" ? " [--add --feature <name>]" : ""}`;

const fail = (k: Kind, message: string, code: number): number => {
  console.error(`${message}\n${usage(k)}`);
  return code;
};

async function draft(kind: Kind, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(kind, f.error, 2);
  const bad = need(f, ["store", "worktree", "vault-path", "config-dir", "factory-id", "model"]);
  if (bad) return fail(kind, bad, 2);
  const brief = await briefState(f.store);
  if (!brief.approved) return fail(kind, "approve the product brief first — a new product's constitution, charter and design system are all written from it", 1);
  if (kind !== "constitution" && !brief.hasInterface) return fail(kind, "the approved brief names no interface — a charter and design system are offered only where the product has one", 1);
  if (kind === "design-system" && (await latestVersion(f.store, "charter")) === undefined) return fail(kind, "approve the experience charter first — the design system is drafted from it", 1);
  const sources = await approvedSources(f.store, f["vault-path"]);
  if (sources.length === 0) return fail(kind, `the approved product brief is not in the knowledge base at ${f["vault-path"]}`, 1);
  if (kind === "design-system") {
    const files: [string, string][] = [["Experience charter", join(f.worktree, HOME.charter)], ...(f.brand ? [["Brand notes", f.brand] as [string, string]] : [])];
    for (const [name, path] of files) {
      const text = readTextFile(path);
      if (text === undefined) return fail(kind, `${path} does not exist`, 1);
      sources.push({ name, text });
    }
  }
  let out;
  try {
    out = await draftWithPlanner({ store: f.store, configDir: f["config-dir"], factoryId: f["factory-id"], vaultPath: f["vault-path"], model: f.model, workspace: f.worktree }, kind satisfies FramingKind, sources);
  } catch (e) {
    return fail(kind, `could not draft the ${kind}: ${(e as Error).message}`, 1);
  }
  const path = draftPath(f.worktree, `${kind}.md`);
  writeDraftFile(path, kind === "constitution" ? renderPrinciples(out.citations) : out.markdown);
  console.log(`PASS drafted ${path} — edit it, then: kiln ${kind} approve --file ${path} …\n${fromLine(sources)}`);
  return 0;
}

async function settle(kind: Kind, mode: "approve" | "amend", args: string[]): Promise<number> {
  const f = flags(args.filter((a) => a !== "--major" && a !== "--add"));
  if ("error" in f) return fail(kind, f.error, 2);
  const bad = need(f, ["file", "store", "worktree", "config-dir", "by"]);
  if (bad) return fail(kind, bad, 2);
  const by = actorOf(f.by);
  const text = readTextFile(f.file);
  if (text === undefined) return fail(kind, `${f.file} does not exist`, 1);

  const r = await settleDocument({ store: f.store, configDir: f["config-dir"], worktree: f.worktree, kind, mode, by, text, major: args.includes("--major"), addition: args.includes("--add"), feature: f.feature });
  if ("why" in r) {
    if (!r.faults) return fail(kind, `refused: ${r.detail}`, 1);
    for (const x of r.faults) console.error(`refused: ${x.detail}`);
    return 1;
  }
  const { version } = r;
  console.log(`PASS ${kind} ${mode === "amend" ? "amended" : "approved"} at ${version} (${HOME[kind]})`);
  return 0;
}

export async function framingCommand(kind: Kind, sub: string | undefined, rest: string[]): Promise<number> {
  if (sub === "draft") return draft(kind, rest);
  if (sub === "approve" || sub === "amend") return settle(kind, sub, rest);
  return fail(kind, sub ? `unknown subcommand "${sub}"` : "a subcommand is required", 2);
}
