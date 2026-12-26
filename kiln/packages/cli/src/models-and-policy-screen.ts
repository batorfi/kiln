// r33 (data-model.md §12, research.md R10): the web front door's `/models-and-policy` route reads real data
// in exactly `data/s9-models-and-policy.js`'s own already-approved fixture shape — built here, the SAME
// "a data-source module, read directly in-process" convention r53's Feed screen established,
// never a second routing/build mechanism. `currentConfig()` is the SAME cached, auto-refreshed `ParsedConfig`
// `config-roster.ts`/`config-watch.ts` already maintain for every role dispatch — reading it here again,
// rather than re-running `checkConfig`'s own full secrets-scan per request, is "one seam, not two" applied to
// a read path, not just the write path R10 names.
import { isJudge } from "#contracts/roles.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { currentConfig } from "#workers/config-roster.ts";
import type { FactoryFile, ParsedConfig } from "#record/config/read.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { latestModelCheckedEvents, configChangeLog } from "#durable/record/config-events.ts";
import { EGRESS_BLOCKED_CONDITION_KEY, spendForHost } from "#server/health/pause-rules.ts";
import { WorkshopStore } from "#server/feed-store.ts";

const PROFILE_SUMMARY: Record<string, string> = {
  "local-only": "nothing leaves",
  hybrid: "some requests may use a non-local model",
  "remote-first": "most requests use a non-local model",
};

interface RoleBinding { role: string; kind: "judge" | "work"; modelId?: string; locality?: string; tier: string }

/** The SAME tier-override-then-resolve resolution `check.ts`'s own `checkLocality` already performs — read
 * here fresh, never duplicated into a second, independently-drifting lookup. */
function roleBindings(parsed: ParsedConfig, factoryId: string): RoleBinding[] {
  const factory = parsed.factories.get(factoryId);
  const overrides = factory?.tierOverrides;
  const overrideOf = (role: string): unknown => (overrides && typeof overrides === "object" && !Array.isArray(overrides) ? (overrides as Record<string, unknown>)[role] : undefined);
  return Object.keys(parsed.tiers).map((role) => {
    const tier = overrideOf(role) ?? parsed.tiers[role];
    const model = typeof tier === "string" ? [...parsed.models.values()].find((m) => m.tier === tier) : undefined;
    return {
      role,
      kind: isJudge(role, v2.roster) ? "judge" : "work",
      modelId: typeof model?.id === "string" ? model.id : undefined,
      locality: model ? modelLocalityOf(parsed, model) : undefined,
      tier: typeof tier === "string" ? tier : "",
    };
  });
}

/** r45's own judge-served-model-mismatch broken guarantee, the only standing reason this region shows a
 * refusal pill at all — absent (null) is the honest default: no mismatch has ever been raised here. */
function policyNoteOf(hostDir: string): unknown {
  const store = new WorkshopStore(hostDir);
  try {
    const mismatch = store.listSignals().find((s) => s.conditionKey === "judge-served-model-mismatch");
    if (!mismatch) return null;
    return { pill: { kind: "danger", glyph: "✗", word: "Refused: a weaker judge" }, text: mismatch.headline };
  } finally {
    store.close();
  }
}

function blockedCountOf(hostDir: string): number {
  const store = new WorkshopStore(hostDir);
  try {
    return store.listSignals().filter((s) => s.conditionKey === EGRESS_BLOCKED_CONDITION_KEY).length;
  } finally {
    store.close();
  }
}

/** `FactoryFile.budget`'s own inner keys stay exactly as read from YAML (`read.ts`'s `readFactories` renames
 * only `tier_overrides` → `tierOverrides` at the top level; `budget` itself is passed through verbatim) — so
 * `factory_usd` here, snake_case, matching `schema.ts`'s own `factory-looser-than-workshop-floor` check and
 * every real `factories/<name>.yaml` fixture on disk, never the camelCase shape `createHealthApi`'s own
 * (still-unwired, research.md-documented) `budget` test parameter uses for its own, separate purpose. */
function budgetsOf(hostDir: string, factory: FactoryFile | undefined, factoryId: string): unknown[] {
  const budget = factory?.budget as { factory_usd?: number } | undefined;
  if (typeof budget?.factory_usd !== "number") return [];
  const spend = spendForHost(hostDir, factoryId, "");
  const percent = Math.max(1, Math.min(100, Math.round((spend.factoryUsd / budget.factory_usd) * 100)));
  return [{ name: factoryId, spent: `$${spend.factoryUsd.toFixed(2)} of $${budget.factory_usd.toFixed(2)}`, percent }];
}

async function catalogOf(storeDir: string, parsed: ParsedConfig): Promise<unknown[]> {
  const checked = await latestModelCheckedEvents(storeDir);
  return [...parsed.models.values()].map((m) => {
    const id = typeof m.id === "string" ? m.id : "unknown";
    const event = checked.get(id);
    if (event) {
      const caps = (event.data as { capabilities?: { contextWindow?: number; toolCalling?: boolean } }).capabilities;
      return { name: id, detail: `checked · context ${caps?.contextWindow ?? "?"}${caps?.toolCalling ? " · tools" : ""}`, kind: "ok", glyph: "✓", word: "checked" };
    }
    const locality = modelLocalityOf(parsed, m);
    if (locality && locality !== "local") return { name: id, detail: `policy: ${locality}`, kind: "info", glyph: "ⓘ", word: "by policy" };
    return { name: id, detail: "not yet checked", kind: "warning", glyph: "?", word: "unchecked" };
  });
}

/** A small per-file-path title lookup (data-model.md §12's own words) — never a diff, just naming WHAT
 * changed, the same restraint `config.changed`'s own event already keeps (a ref/digest pair, no content inline). */
function titleFor(file: string | undefined, role: string | undefined): string {
  if (role) return `${role} instructions`;
  if (!file) return "config";
  if (file.startsWith("factories/")) return `${file.slice("factories/".length).replace(/\.ya?ml$/, "")} factory settings`;
  if (file === "tiers.yaml") return "tier bindings";
  if (file === "models.yaml") return "model catalog";
  if (file.startsWith("providers/")) return `${file.slice("providers/".length).replace(/\.ya?ml$/, "")} provider`;
  if (file.startsWith("policies/")) return `${file.slice("policies/".length).replace(/\.ya?ml$/, "")} policy`;
  return file;
}

const SORTS: Record<string, string> = { local: "only a model on this machine may sort", elsewhere: "a model elsewhere may sort", off: "turned off" };
/** r54 (FR-050, research.md R10): the Feed's two settings are the workshop's, so they stand in its log. Which folder it is stands nowhere but in its owner's Feed. */
/** r44 (FR-032): what other agents may ask is a right that a person gives. */
const CLIENTS: Record<string, string> = { "client.allowed": "may ask KILN", "client.changed": "may ask KILN something else than before", "client.ended": "may not ask KILN any more" };
function feedChanges(hostDir: string): { at: number; title: string; detail: string }[] {
  return readEvents(join(hostDir, "events.jsonl")).flatMap((e) => {
    const to = String((e.data as { to?: unknown } | null)?.to), at = Date.parse(e.time);
    return e.type === "feed.folder-changed" ? [{ at, title: "Watched folder of the Feed", detail: `turned ${to === "on" ? "on" : "off"} · by ${e.actor}` }] : e.type === "feed.sorting-changed" ? [{ at, title: "Sorting of the Feed", detail: `${SORTS[to] ?? "changed"} · by ${e.actor}` }] : e.type in CLIENTS ? [{ at, title: `The agent ${String((e.data as { name?: unknown }).name)}`, detail: `${CLIENTS[e.type]} · by ${e.actor}` }] : [];
  });
}

export async function changesOf(storeDir: string, hostDir: string): Promise<unknown[]> {
  const events = await configChangeLog(storeDir), when = (at: number): string => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const own = events.map((e) => {
    const data = e.data as { file?: string; role?: string; fromVersion?: number | null; toVersion?: number };
    const detail = e.type === "agent.version-changed" ? `v${data.fromVersion ?? "none"} → v${data.toVersion} · by ${e.actor}` : `updated · by ${e.actor}`;
    return { at: new Date(e.time).getTime(), title: titleFor(data.file, data.role), detail };
  });
  return [...own, ...feedChanges(hostDir).reverse()].sort((a, b) => b.at - a.at).map(({ at, ...c }) => ({ time: when(at), ...c }));
}

/** `GET /models-and-policy`'s own assembly (data-model.md §12): every region this screen's already-approved
 * static markup/fixture shows, as a real projection over `kiln.config/` plus this row's own new events — never
 * a cross-factory aggregation (`kiln owner` is single-factory per process, the SAME assumption r20's Needs You
 * fold already makes). */
export async function modelsAndPolicyScreenData(storeDir: string, hostDir: string, factoryId: string): Promise<unknown> {
  const parsed = currentConfig();
  const factory = parsed.factories.get(factoryId);
  const profile = typeof factory?.profile === "string" ? factory.profile : "local-only";
  const roles = roleBindings(parsed, factoryId);
  const [catalog, changes] = await Promise.all([catalogOf(storeDir, parsed), changesOf(storeDir, hostDir)]);
  return {
    whereThingsRun: [{ name: factoryId, detail: `${profile} · ${PROFILE_SUMMARY[profile] ?? "nothing leaves"}` }],
    blockedCount: blockedCountOf(hostDir),
    roles: roles.map((r) => ({ name: r.role + (r.kind === "judge" ? " · judge" : ""), meta: [r.modelId, r.locality, r.kind === "judge" ? r.tier : undefined].filter(Boolean).join(" · ") })),
    policyNote: policyNoteOf(hostDir),
    budgets: budgetsOf(hostDir, factory, factoryId),
    catalog,
    changes,
  };
}
