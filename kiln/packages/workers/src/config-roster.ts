// `packages/workers/src/config-roster.ts` — replaces `roster.ts`'s PROVISIONAL_ROSTER wholesale (r17 T027,
// research R12, data-model.md §8). Resolves `bindConversationRole`/`toolsFor` against `kiln.config/`'s real,
// checked tree instead of a hardcoded module — the row's reason to exist (spec Provenance).
//
// "Read once per process start" (data-model.md §5): `loadConfigRoster(dir, flowRoster)` runs `record/src/config`'s
// own `checkConfig` — the SAME parse-and-validate pass `kiln check config` runs — and caches the `ParsedConfig` it
// returns on `ok: true` module-side. `bindConversationRole`/`toolsFor` read ONLY that cache; neither ever re-parses
// or re-validates, so a role resolved mid-conversation can never silently disagree with what `kiln check config`
// already approved at startup (T030). A caller that never calls `loadConfigRoster` first gets `ConfigInvalidError`
// by name — never a role resolved against nothing.
import { checkConfig } from "#record/config/check.ts";
import type { ParsedConfig, RoleFile } from "#record/config/read.ts";
import type { FlowRoster } from "#record/config/judge-tier.ts";
import { bindRole, isJudge, TierPolicyError, type Tier } from "#contracts/roles.ts";
import type { RoleRoster } from "#contracts/flow/types.ts";
import { TOOLS, type ToolDecl, type ToolName } from "./tools.ts";
import { existsSync } from "node:fs";

export class UnknownRoleError extends Error {
  override name = "UnknownRoleError";
}

export class UnknownToolError extends Error {
  override name = "UnknownToolError";
}

/** Thrown by `loadConfigRoster` when `dir` does not exist at all (Acceptance Scenario 4) — distinct from
 * `ConfigInvalidError` (a directory that exists but fails `checkConfig`), so an owner's own startup failure
 * names which of the two actually happened, never collapsing both into one vague message. */
export class ConfigDirectoryMissingError extends Error {
  override name = "ConfigDirectoryMissingError";
}

/** Thrown by `loadConfigRoster` when `dir` exists but `checkConfig` returns `ok: false` — every failure it
 * found, named, never silently ignored or partially applied. */
export class ConfigInvalidError extends Error {
  override name = "ConfigInvalidError";
}

/** `agents/*.md` names no per-role timeout field this row (data-model.md §8) — r16's existing tier-keyed shape
 * is kept rather than inventing a new one. A role resolves to exactly one of these four by its tiers.yaml tier. */
/** r63 T048: one reply of a writer can be a whole document. A model elsewhere was cut off at two minutes while it still wrote, and what it had written was paid for.
 * In the rehearsal of 2026-12-29 the longest reply that KILN pays for took 272 seconds, and the next one ran into five minutes: the length of a reply ends it, and not the clock. */
export const REMOTE_WRITER_MS = 480_000;
export const TIER_TIMEOUTS: Record<Tier, number> = {
  strongest: 180_000,
  standard: 120_000,
  cheap: 60_000,
  "per-task": 120_000,
};

/** A planner reads a lot and answers with a plan. On this machine gemma4:12b needed 60 to more than 180 seconds for a first roadmap (2026-12-24). A model elsewhere keeps the time of its tier.
 * The concept-maker too (r60 T076): with a picture to draw, the same model needed 109 to 148 seconds alone on the machine, and more than 180 beside other work. */
const LOCAL_PLANNER_MS = 360_000;

let current: ParsedConfig | undefined;

/** Parses and validates `dir` as a `kiln.config/`-shaped tree (the exact pass `kiln check config` runs) and
 * caches the result for every later `bindConversationRole`/`toolsFor` call in this process. Called once, at
 * `kiln owner` startup (`cli/src/real-workers.ts`, T029/T030) — never mid-conversation, so a step's own binding
 * can never shift under it (data-model.md §5's "read once per process start"). */
export function loadConfigRoster(dir: string, flowRoster: FlowRoster): ParsedConfig {
  if (!existsSync(dir)) {
    throw new ConfigDirectoryMissingError(`config-directory-missing: no kiln.config/ directory at "${dir}" — run setup (agents/, tiers.yaml, providers/, models.yaml) before starting kiln owner`);
  }
  const result = checkConfig(dir, flowRoster);
  if (!result.ok) {
    const detail = result.failures.map((f) => `${f.code}${f.file ? ` (${f.file})` : ""}: ${f.detail}`).join("; ");
    throw new ConfigInvalidError(`"${dir}" failed checkConfig, refused before kiln owner starts: ${detail}`);
  }
  current = result.parsed!;
  return current;
}

function loadedConfig(): ParsedConfig {
  if (!current) throw new ConfigInvalidError("no kiln.config/ tree has been loaded yet — call loadConfigRoster(dir, flowRoster) before bindConversationRole/toolsFor");
  return current;
}

/** The SAME cached tree `bindConversationRole`/`toolsFor` already read — `config-watch.ts`'s poll keeps it
 * current (replacing it within `intervalMs` of any real config change, T043), so a caller of THIS function
 * never needs to re-parse `kiln.config/` from disk itself to see a live value (code review finding, r20:
 * `cli/src/real-workers.ts`'s `PolicyApi.resolveModelFor` used to call `loadConfigRoster` — a full re-parse
 * and re-validate of the whole tree — on every single call, including every gate-brief read, not only a
 * real evidence request). Throws the SAME `ConfigInvalidError` `loadedConfig()` always has when nothing has
 * loaded a tree yet. */
export function currentConfig(): ParsedConfig {
  return loadedConfig();
}

/** A role's file and its tiers.yaml binding together — both required (data-model.md §2: "role must have an
 * agents/<role>.md file; a name without one is refused"), so either one missing is the same UnknownRoleError —
 * EXCEPT a `kind: "planner"` OR `kind: "keeper"` role with no `tiers.yaml` entry at all (r18 FR-002 research R2;
 * r23 research.md R8 extends the SAME default to `keeper` — both the ingest/query keeper and the separate
 * `wiki-lint` role, since neither ever joins a flow's judge roster, so `bindRole`/`isJudge`'s own hard refusal
 * never reaches them): it defaults to `"strongest"` rather than throwing. This is a recorded default, not a
 * second resolution path — every other role, and an explicitly-bound planner or keeper (cheap or not), still
 * resolves through the `typeof rawTier === "string"` branch below, unchanged. */
function entryFor(role: string): { roleFile: RoleFile; tier: Tier } {
  const config = loadedConfig();
  const roleFile = config.roles.get(role);
  if (!roleFile) {
    throw new UnknownRoleError(`"${role}" is not a configured role (needs both agents/${role}.md and a tiers.yaml binding; known: ${[...config.roles.keys()].join(", ")})`);
  }
  const rawTier = config.tiers[role];
  if (typeof rawTier === "string") {
    return { roleFile, tier: rawTier as Tier };
  }
  if (roleFile.kind === "planner" || roleFile.kind === "keeper" || roleFile.kind === "researcher") { // r34: the bench's roles too — no flow lists them
    return { roleFile, tier: "strongest" };
  }
  throw new UnknownRoleError(`"${role}" is not a configured role (needs both agents/${role}.md and a tiers.yaml binding; known: ${[...config.roles.keys()].join(", ")})`);
}

/**
 * Resolves tool names against `tools.ts`'s declared set. Throws, naming the first unknown one, before any
 * pi-ai call exists — never discovered mid-generation. Exported (as `roster.ts`'s own `resolveTools` was) so
 * the guard itself is provable directly, independent of whether any configured role happens to name a bad
 * tool today — `checkConfig` already refuses that before `kiln owner` ever starts (T030), so nothing here
 * re-trusts an earlier pass by assumption alone; this is the guard staying in place regardless.
 */
export function resolveToolNames(toolNames: readonly string[], role?: string): ToolDecl[] {
  return toolNames.map((name) => {
    const tool = TOOLS[name as ToolName];
    if (!tool) throw new UnknownToolError(`${role ? `role "${role}" names` : "names"} tool "${name}", which tools.ts does not declare`);
    return tool;
  });
}

/** A role's declared tools, resolved against `contracts/src/tools.ts`'s declared set. */
export function toolsFor(role: string): ToolDecl[] {
  const { roleFile } = entryFor(role);
  const names = Array.isArray(roleFile.tools) ? (roleFile.tools as string[]) : [];
  return resolveToolNames(names, role);
}

/**
 * Binds a role to the tier `tiers.yaml` actually declares for it, re-throwing `contracts/src/roles.ts`'s own
 * `TierPolicyError` unchanged when a judge's bound tier is not `strongest` (constitution II) — checked here,
 * before any pi-ai call exists, exactly as `roster.ts`'s version did. The flow's own `judges` list is now the
 * only judge list (no extra-judges parameter): every judge this row owns a file for is already in it.
 */
/** The role that describes a module for a scan. */
const SCAN_ROLE = "codebase-understanding";

export function bindConversationRole(role: string, roster: RoleRoster, onThisMachine?: boolean): { tier: Tier; timeoutMs: number; systemPrompt: string } {
  const { roleFile, tier } = entryFor(role);
  const bound = bindRole(role, tier, roster);
  // r33 (found building T026): a factory's own `tier_overrides` (schema.ts's `checkFactory`) accepts ANY
  // non-empty custom tier name (e.g. "worker-private"), never restricted to `TIER_TIMEOUTS`'s own closed four
  // — `bindRole` above passes a custom name through unchanged for a non-judge role, so `TIER_TIMEOUTS[bound]`
  // would silently be `undefined` for one, breaking `withTierTimeout`'s own required-number contract. A custom
  // tier is, like "standard", never a judge's `"strongest"` and never a `"cheap"` scripted stand-in — "standard"
  // is the nearest honest default until a real per-tier timeout concept exists for custom tiers specifically.
  // r43 T043: a researcher reads and weighs before it answers, whatever model it has been given. With `standard` a small model was cut off while it was still thinking.
  const timeoutMs = Math.max(TIER_TIMEOUTS[bound] ?? TIER_TIMEOUTS.standard, roleFile.kind === "researcher" || role === SCAN_ROLE ? TIER_TIMEOUTS.strongest : 0, (roleFile.kind === "planner" || role === "concept-maker") && onThisMachine ? LOCAL_PLANNER_MS : 0, roleFile.kind === "work" && onThisMachine === false ? REMOTE_WRITER_MS : 0); // r43 T055: the scan's role too, which reads a whole module before it writes its page
  return { tier: bound, timeoutMs, systemPrompt: roleFile.systemPrompt };
}

export { isJudge, TierPolicyError };
