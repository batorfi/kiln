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
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { checkCharter, checkConstitutionPrinciples, checkDesignSystem, parsePrinciples, renderPrinciples, type FramingFault, type FramingKind } from "#director/framing-checks.ts";
import { requireDecider } from "#server/setup/approver.ts";
import { commitCharterApproved, commitConstitutionApproved, commitDesignSystemApproved } from "#server/setup/registry.ts";
import { flags, need } from "./cli-flags.ts";
import { amendmentAllowed } from "./amendment-guard.ts";
import { actorOf, approvedSources, draftPath, draftWithPlanner, fromLine, readTextFile, writeDraftFile } from "./framing-common.ts";

type Kind = "constitution" | "charter" | "design-system";

const HOME: Record<Kind, string> = {
  constitution: join(".specify", "memory", "constitution.md"),
  charter: join(".specify", "memory", "experience-charter.md"),
  "design-system": join(".specify", "memory", "design-system", "design-system.md"),
};
const EVENT: Record<Kind, string> = { constitution: "constitution.approved", charter: "charter.approved", "design-system": "design-system.approved" };

const usage = (k: Kind): string =>
  `usage: kiln ${k} draft --store <dir> --worktree <dir> --vault-path <dir> --config-dir <dir> --factory-id <id> --model <id>${k === "design-system" ? " [--brand <file>]" : ""}\n` +
  `       kiln ${k} approve --file <path> --store <dir> --worktree <dir> --config-dir <dir> --by <person>\n` +
  `       kiln ${k} amend   --file <path> --store <dir> --worktree <dir> --config-dir <dir> --by <person> [--major]${k === "design-system" ? " [--add --feature <name>]" : ""}`;

const fail = (k: Kind, message: string, code: number): number => {
  console.error(`${message}\n${usage(k)}`);
  return code;
};

/** The highest version already approved for `kind`, or undefined when it has never been approved. */
async function latestVersion(store: string, kind: Kind): Promise<string | undefined> {
  const versions = (await showRecord(store)).filter((e) => e.type === EVENT[kind]).map((e) => String((e.data as { version: string }).version));
  return versions.sort(compareVersions)[versions.length - 1];
}
const parts = (v: string): number[] => v.split(".").map((n) => Number.parseInt(n, 10) || 0);
export function compareVersions(a: string, b: string): number {
  const [pa, pb] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}
export function nextVersion(prior: string | undefined, major: boolean): string {
  if (!prior) return "1.0.0";
  const [ma, mi] = parts(prior);
  return major ? `${ma + 1}.0.0` : `${ma}.${mi + 1}.0`;
}

/** Sets `version:` in a document's front matter (adding the front matter when there is none). */
export function withVersion(text: string, version: string): string {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!fm) return `---\nversion: ${version}\n---\n\n${text}`;
  const body = /^version:/m.test(fm[1]) ? fm[1].replace(/^version:.*$/m, `version: ${version}`) : `${fm[1]}\nversion: ${version}`;
  return `---\n${body}\n---\n${text.slice(fm[0].length)}`;
}

async function briefState(store: string): Promise<{ approved: boolean; hasInterface: boolean }> {
  const latest = (await showRecord(store)).filter((e) => e.type === "brief.approved").pop();
  return { approved: latest !== undefined, hasInterface: (latest?.data as { hasInterface?: boolean } | undefined)?.hasInterface === true };
}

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

function faultsOf(kind: Kind, text: string): FramingFault[] {
  if (kind === "constitution") return checkConstitutionPrinciples(parsePrinciples(text));
  return kind === "charter" ? checkCharter(text) : checkDesignSystem(text);
}

async function settle(kind: Kind, mode: "approve" | "amend", args: string[]): Promise<number> {
  const f = flags(args.filter((a) => a !== "--major" && a !== "--add"));
  if ("error" in f) return fail(kind, f.error, 2);
  const bad = need(f, ["file", "store", "worktree", "config-dir", "by"]);
  if (bad) return fail(kind, bad, 2);
  const by = actorOf(f.by);
  const text = readTextFile(f.file);
  if (text === undefined) return fail(kind, `${f.file} does not exist`, 1);

  if (kind !== "constitution") {
    const who = requireDecider(f["config-dir"], by);
    if (!who.ok) return fail(kind, `refused: ${who.detail}`, 1);
    if (!(await briefState(f.store)).approved) return fail(kind, "refused: approve the product brief first", 1);
  }
  const prior = await latestVersion(f.store, kind);
  if (mode === "approve" && prior !== undefined) return fail(kind, `refused: a ${kind} is already approved at ${prior} — a later change is an amendment: kiln ${kind} amend`, 1);
  if (mode === "amend" && prior === undefined) return fail(kind, `refused: no ${kind} has been approved yet — approve the first one with: kiln ${kind} approve`, 1);
  if (mode === "amend" && kind !== "constitution") {
    const allowed = await amendmentAllowed(f.store, kind, { addition: args.includes("--add"), feature: f.feature });
    if (!allowed.ok) return fail(kind, `refused: ${allowed.detail}`, 1);
  }
  const faults = faultsOf(kind, text);
  if (faults.length > 0) {
    for (const x of faults) console.error(`refused: ${x.detail}`);
    return 1;
  }

  const version = nextVersion(prior, args.includes("--major"));
  const content = kind === "constitution" ? text : withVersion(text, version);
  const home = join(f.worktree, HOME[kind]);
  mkdirSync(dirname(home), { recursive: true });
  writeFileSync(home, content, "utf8");
  if (kind === "constitution") await commitConstitutionApproved(f.store, { by, origin: "drafted", version });
  else if (kind === "charter") await commitCharterApproved(f.store, { by, version, content });
  else await commitDesignSystemApproved(f.store, { by, version, content });
  console.log(`PASS ${kind} ${mode === "amend" ? "amended" : "approved"} at ${version} (${HOME[kind]})`);
  return 0;
}

export async function framingCommand(kind: Kind, sub: string | undefined, rest: string[]): Promise<number> {
  if (sub === "draft") return draft(kind, rest);
  if (sub === "approve" || sub === "amend") return settle(kind, sub, rest);
  return fail(kind, sub ? `unknown subcommand "${sub}"` : "a subcommand is required", 2);
}
