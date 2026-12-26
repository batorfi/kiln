// `kiln decision propose|approve-list|list|decide|show` (r29, contracts/framing-decisions-skeleton.md
// "Decisions", spec FR-010..FR-015, research.md R3/R7). The technology a new product is built on starts OPEN —
// nothing here ever offers a default (FR-015, "no starter templates"). A person decides; the decision is
// recorded as a wiki page (what a later Architecture brief cites) plus a queryable `kiln.decision` document plus
// `decision.recorded`, and a later decision on the same choice supersedes the earlier one in the same
// transaction — never deletes it. Evidence is freeform (`note:`/`link:`/`bench:`) and never validated against the
// bench, which does not exist yet (FR-041): the bench can fill it in later without this module changing.
// r61 T059: what is written stands in `foundation-service.ts` now, where the page *Foundations* writes the same.
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { CHOICE_ID_PATTERN } from "#durable/framing/docs.ts";
import type { DecisionEvidence } from "#durable/types.ts";
import { parseOpenChoices } from "#director/framing-checks.ts";
import { flags, need } from "./cli-flags.ts";
import { DRAFT_MARKER, readDecisions, recordChoices, recordDecision } from "./foundation-service.ts";
import { actorOf, approvedSources, draftPath, draftWithPlanner, fromLine, readTextFile, writeDraftFile } from "./framing-common.ts";
import { framingCommand } from "./framing-commands.ts";
import type { Commit } from "./scan-service.ts";

const USAGE = "usage: kiln decision propose --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> --vault-path <dir>\n" +
  "       kiln decision approve-list --file <path> --store <dir> --by <person>\n" +
  "       kiln decision list [--open | --decided] --store <dir> [--json]\n" +
  "       kiln decision decide <choiceId> --option <text> --consequences <text> --store <dir> --vault-path <dir> --by <person>\n" +
  "                            [--evidence note:<text> | link:<url> | bench:<ref>]... [--binds-constitution --constitution-file <path> --worktree <dir> --config-dir <dir>]\n" +
  "       kiln decision show <choiceId|decisionId> --store <dir> [--json]";

const fail = (message: string, code: number): number => {
  console.error(`${message}\n${USAGE}`);
  return code;
};

export function parseEvidence(raw: string): DecisionEvidence | undefined {
  const m = /^(note|link|bench):(.+)$/s.exec(raw);
  return m ? { kind: m[1] as DecisionEvidence["kind"], text: m[2].trim() } : undefined;
}

/** Pulls every `--evidence <v>` pair and the bare `--binds-constitution`/`--json`/`--open`/`--decided` flags out of `args`, leaving what `flags()` can parse. */
function split(args: string[]): { rest: string[]; evidence: string[]; bare: Set<string> } {
  const rest: string[] = [];
  const evidence: string[] = [];
  const bare = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--evidence") evidence.push(args[++i] ?? "");
    else if (["--binds-constitution", "--json", "--open", "--decided"].includes(args[i])) bare.add(args[i]);
    else rest.push(args[i]);
  }
  return { rest, evidence, bare };
}

async function propose(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store", "config-dir", "factory-id", "model", "workspace", "vault-path"]);
  if (bad) return fail(bad, 2);
  const sources = await approvedSources(f.store, f["vault-path"]);
  if (sources.length === 0) return fail("approve the product brief first — the open choices are drawn from it", 1);
  let out;
  try {
    out = await draftWithPlanner({ store: f.store, configDir: f["config-dir"], factoryId: f["factory-id"], vaultPath: f["vault-path"], model: f.model, workspace: f.workspace }, "open-choices", sources);
  } catch (e) {
    return fail(`could not draft the open choices: ${(e as Error).message}`, 1);
  }
  const path = draftPath(f.workspace, "open-choices.md");
  writeDraftFile(path, `${DRAFT_MARKER}\n${out.markdown}`);
  console.log(`PASS drafted ${path} — edit it (add, remove or reword choices), then: kiln decision approve-list --file ${path} …\n${fromLine(sources)}`);
  return 0;
}

async function approveList(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["file", "store", "by"]);
  if (bad) return fail(bad, 2);
  const raw = readTextFile(f.file);
  if (raw === undefined) return fail(`${f.file} does not exist`, 1);
  const listedBy: "planner" | "person" = raw.startsWith(DRAFT_MARKER) ? "planner" : "person";
  const { choices, faults } = parseOpenChoices(raw.replace(DRAFT_MARKER, ""));
  if (faults.length > 0) {
    for (const x of faults) console.error(`refused: ${x.detail}`);
    return 1;
  }
  const outcome = await withWriter(f.store, actorOf(f.by), (commit) => recordChoices(commit, choices, listedBy));
  if (outcome.status === "refused") return fail(`commit refused: ${outcome.reason}`, 1);
  console.log(`PASS ${choices.length} open choice(s) recorded; none is pre-decided`);
  return 0;
}

/** One entry by a writer of its own: beside a factory that runs, as every command does it. */
async function withWriter<T>(store: string, by: string, go: (commit: Commit) => Promise<T>): Promise<T> {
  const writer = await openAdminWriter(store);
  try {
    return await go((key, kind, request, effect) => writer.run(key, kind, request, effect, by));
  } finally {
    await writer.close();
  }
}

async function list(args: string[]): Promise<number> {
  const { rest, bare } = split(args);
  const f = flags(rest);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store"]);
  if (bad) return fail(bad, 2);
  const { choices, decisions } = await readDecisions(f.store);
  const current = new Map(decisions.filter((d) => d.status === "current").map((d) => [d.choiceId!, d]));
  const rows = choices.map((c) => ({ choiceId: c.choiceId!, title: c.title ?? "", decided: current.has(c.choiceId!), decisionId: current.get(c.choiceId!)?.decisionId ?? null, choice: current.get(c.choiceId!)?.choice ?? null }));
  const shown = rows.filter((r) => (bare.has("--open") ? !r.decided : bare.has("--decided") ? r.decided : true));
  if (bare.has("--json")) console.log(JSON.stringify(shown));
  else for (const r of shown) console.log(r.decided ? `decided  ${r.choiceId} → ${r.choice} (${r.decisionId})` : `open     ${r.choiceId}  ${r.title}`);
  return 0;
}

async function decide(args: string[]): Promise<number> {
  const [choiceId, ...tail] = args;
  if (typeof choiceId !== "string" || choiceId.startsWith("--")) return fail("a choice id is required", 2);
  const { rest, evidence, bare } = split(tail);
  const f = flags(rest);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["option", "consequences", "store", "vault-path", "by"]);
  if (bad) return fail(bad, 2);
  if (!CHOICE_ID_PATTERN.test(choiceId)) return fail(`"${choiceId}" is not a valid choice id`, 2);
  const parsed: DecisionEvidence[] = [];
  for (const raw of evidence) {
    const e = parseEvidence(raw);
    if (!e) return fail(`evidence must be note:<text>, link:<url> or bench:<ref> — got "${raw}"`, 2);
    parsed.push(e);
  }
  const by = actorOf(f.by);
  const binds = bare.has("--binds-constitution");
  if (binds) {
    // FR-012: a decision that binds the whole project is reflected in the constitution's NEXT approved version — first, so a failure records no decision at all.
    const need2 = need(f, ["constitution-file", "worktree", "config-dir"]);
    if (need2) return fail(`--binds-constitution also needs: ${need2}`, 2);
    const code = await framingCommand("constitution", "amend", ["--file", f["constitution-file"], "--store", f.store, "--worktree", f.worktree, "--config-dir", f["config-dir"], "--by", f.by]);
    if (code !== 0) return fail("the constitution could not be re-approved, so the decision was not recorded", 1);
  }
  const { outcome, pagePath } = await withWriter(f.store, by, (commit) => recordDecision(commit, f.store, f["vault-path"], { choiceId, option: f.option, consequences: f.consequences, evidence: parsed, binds, by }));
  if (outcome.status === "refused") return fail(`commit refused: ${outcome.reason}`, 1);
  const r = outcome.result;
  console.log(`PASS decision ${r.decisionId} recorded${r.supersededId ? `; ${r.supersededId} is now superseded` : ""} (${join(f["vault-path"], pagePath)})`);
  return 0;
}

async function show(args: string[]): Promise<number> {
  const [id, ...tail] = args;
  if (typeof id !== "string" || id.startsWith("--")) return fail("a choice id or decision id is required", 2);
  const { rest, bare } = split(tail);
  const f = flags(rest);
  if ("error" in f) return fail(f.error, 2);
  const bad = need(f, ["store"]);
  if (bad) return fail(bad, 2);
  const { decisions } = await readDecisions(f.store);
  const matches = decisions.filter((d) => d.decisionId === id || d.choiceId === id).sort((a, b) => (a.decidedAt ?? 0) - (b.decidedAt ?? 0));
  if (matches.length === 0) return fail(`no decision for "${id}"`, 1);
  if (bare.has("--json")) console.log(JSON.stringify(matches));
  else for (const d of matches) console.log(`${d.decisionId} [${d.status}${d.supersededBy ? ` → ${d.supersededBy}` : ""}] ${d.choice} — ${d.consequences} (page: ${d.pagePath})`);
  return 0;
}

export async function decisionCommand(sub: string | undefined, rest: string[]): Promise<number> {
  if (sub === "propose") return propose(rest);
  if (sub === "approve-list") return approveList(rest);
  if (sub === "list") return list(rest);
  if (sub === "decide") return decide(rest);
  if (sub === "show") return show(rest);
  return fail(sub ? `unknown subcommand "${sub}"` : "a subcommand is required", 2);
}
