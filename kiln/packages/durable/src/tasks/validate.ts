// Input validation for the three shell kinds, as pure functions (so `tasks.create` can refuse by name before anything is written). The shells are SCRIPTED (research R8): nothing here reads flow
// data except the roadmap's gate; any new behaviour belongs to r14/r16/r18 and needs a spec line first.
import type { JSON, ReviewMaterial } from "../types.ts";
import type { Asked } from "../walk/feed-question.ts";
import type { Background } from "../concept/pin.ts";
import { checkWalk, FEATURE_PATTERN, type WalkInput } from "../walk/input.ts";

export interface UnitSpec {
  label: string;
  steps: number;
  needsLane?: boolean;
  /** With `needsLane`: the model the scripted generation needs resident, and whether the lane must hold it afterwards. With `role` (r16): the real model the conversation runs on — same field, same meaning, now also used for real. */
  model?: string;
  hold?: boolean;
  /** Scripted duration of each step in ms (0–60000): the work a kill can interrupt. Unused when `role` is set. */
  stepMs?: number;
  /** r16 T019: a real role, resolved (r17 on) against `#workers/config-roster.ts`'s real, checked `kiln.config/` tree — replaces the scripted stand-in with a real conversation. Requires `needsLane`, `model` and `workspace`; `steps` must be 1 (T018's `runTurn` finishes synchronously within one call — `"continue"`'s pausing is T023's, not yet exercised). */
  role?: string;
  /** r16: the real conversation's tools' working directory. Required with `role`. */
  workspace?: string;
  /** r16: explicit, recorded references the real conversation is told about — never raw text (FR-002). Optional; defaults to none. */
  inputs?: string[];
  /** r31 (BROWN-3, data-model.md §1, research.md R1): the feature's own roadmap row's current territory —
   * threaded in as plain data by whoever created the task (`walk/walk.ts`'s own unit-creation point, read
   * ONCE from `kiln.roadmap-row` at that moment), the SAME "cross the durable/workers boundary as data, never
   * a direct call" discipline `roleVersion` below already follows. Absent means unrestricted (FR-015). */
  territory?: string[];
  /** r63 T048: it writes a document, and what lies outside its territory is refused without asking a person. */
  writesOnly?: boolean;
  /** r60 (research.md R2): the part of the concept set this step gets — which versions, never their words. */
  background?: Background;
  /** r54: questions that people sent this step from their Feed, taken when it was made. */
  asked?: Asked[];
  /** The feature this step belongs to: its cost is counted there. */
  feature?: string;
  /** r65 (R7): at the limit of the feature it ends, instead of waiting for a person. */
  atLimit?: "end";
  /** r63 (FR-003): what KILN tells this step, word for word. The record has the list of it, with digests. */
  told?: string;
  /** r45 (FR-010): what a judge may read, as it was when the step was made. */
  review?: ReviewMaterial;
  /** r17 T051 (research R13/R20): the resolved `agents/<role>.md` version this unit's role binding was
   * created with — threaded in as plain data by whoever created the task (today, `walk/walk.ts`'s own
   * `script.real.roles[name].roleVersion`, resolved against `#workers/config-roster.ts`'s real tree; `durable`
   * cannot import `workers`, R2's port-inversion, so the VALUE crosses that boundary as data, never a direct
   * call). Optional, not required: a role-bound unit created WITHOUT one (the existing fake-`WorkersApi`
   * unit tests that create a task directly, never through `walk.ts`'s own real-role path) commits
   * `unit.started`'s `roleVersion` as `null` rather than failing — the schema is `intOrNull` for exactly
   * this reason (R13's "a real integer for every event this row's code emits" describes the real,
   * config-roster-resolved path, not every caller that could in principle construct a `UnitSpec` by hand). */
  roleVersion?: number;
}
/** A row is EITHER the r13 scripted list of units OR (r14) a walk of the flow — exactly one. */
export type RowInput = { feature: string; script: UnitSpec[]; walk?: undefined } | { feature: string; walk: WalkInput; script?: undefined };
export interface RoadmapInput {
  factory: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const only = (o: Record<string, unknown>, allowed: string[]): string | null => {
  const extra = Object.keys(o).filter((k) => !allowed.includes(k));
  return extra.length ? `unknown field${extra.length > 1 ? "s" : ""}: ${extra.join(", ")}` : null;
};

const MOST_TOLD = 100_000;
export function checkUnit(v: unknown): string | null {
  if (!isObj(v)) return "a unit's input is an object";
  const extra = only(v, ["label", "steps", "needsLane", "stepMs", "model", "hold", "role", "workspace", "inputs", "roleVersion", "told", "feature", "atLimit"]);
  if (extra) return extra;
  if (typeof v.label !== "string" || v.label.trim() === "") return "a unit needs a label";
  if (!Number.isInteger(v.steps) || (v.steps as number) < 1 || (v.steps as number) > 100) return "steps is an integer from 1 to 100";
  if (v.needsLane !== undefined && typeof v.needsLane !== "boolean") return "needsLane is a boolean";
  if (v.model !== undefined && (typeof v.model !== "string" || v.model.trim() === "")) return "model is a non-empty string";
  if (v.hold !== undefined && typeof v.hold !== "boolean") return "hold is a boolean";
  if ((v.model !== undefined || v.hold !== undefined) && v.needsLane !== true) return "model and hold apply only to a unit with needsLane";
  if (v.stepMs !== undefined && (!Number.isInteger(v.stepMs) || (v.stepMs as number) < 0 || (v.stepMs as number) > 60_000)) return "stepMs is an integer from 0 to 60000";
  if (v.role !== undefined) {
    if (typeof v.role !== "string" || v.role.trim() === "") return "role is a non-empty string";
    if (v.needsLane !== true) return "role requires needsLane";
    if (v.model === undefined) return "role requires model";
    if (v.workspace === undefined || typeof v.workspace !== "string" || v.workspace.trim() === "") return "role requires a non-empty workspace";
    if (v.steps !== 1) return "role requires steps to be exactly 1 (runTurn finishes synchronously within one call; T023 is what gives it something to pause with)";
  }
  if (v.workspace !== undefined && (typeof v.workspace !== "string" || v.workspace.trim() === "")) return "workspace is a non-empty string";
  if (v.workspace !== undefined && v.role === undefined) return "workspace applies only to a unit with role";
  if (v.inputs !== undefined) {
    if (!Array.isArray(v.inputs) || !v.inputs.every((i) => typeof i === "string")) return "inputs is an array of strings";
    if (v.role === undefined) return "inputs applies only to a unit with role";
  }
  // r64: a step that KILN tells everything, word for word, and that pays from a purse of its own. A purse of a feature is not for units made from outside
  if (v.told !== undefined && (typeof v.told !== "string" || v.told === "" || v.told.length > MOST_TOLD || v.role === undefined)) return `told is a text of at most ${MOST_TOLD} characters, for a unit with role`;
  if (v.feature !== undefined && (typeof v.feature !== "string" || !/^look:[0-9a-f-]{8,40}$/.test(v.feature) || v.role === undefined || v.atLimit !== "end")) return "feature is the id of a look through a knowledge base, for a unit with role that ends at its limit";
  if (v.atLimit !== undefined && (v.atLimit !== "end" || v.feature === undefined)) return 'atLimit is "end", with a feature';
  if (v.roleVersion !== undefined) {
    if (!Number.isInteger(v.roleVersion) || (v.roleVersion as number) < 1) return "roleVersion is an integer ≥ 1";
    if (v.role === undefined) return "roleVersion applies only to a unit with role";
  }
  return null;
}
const RESERVED_FEATURES: readonly string[] = ["lane"];
export function checkRow(v: unknown): string | null {
  if (!isObj(v)) return "a row's input is an object";
  const extra = only(v, ["feature", "script", "walk"]);
  if (extra) return extra;
  if (typeof v.feature !== "string" || v.feature.trim() === "") return "a row needs a feature";
  if (v.script !== undefined && v.walk !== undefined) return "a row has a script OR a walk, not both";
  if (v.walk !== undefined) {
    if (!FEATURE_PATTERN.test(v.feature)) return `a walk's feature name goes into gate ids: it matches ${FEATURE_PATTERN} (lower-case letters, digits, . _ -)`;
    if (RESERVED_FEATURES.includes(v.feature)) return `"${v.feature}" is reserved: the owner's own entries are recorded under it`;
    return checkWalk(v.walk);
  }
  if (!Array.isArray(v.script) || v.script.length > 50) return "script is a list of at most 50 unit specs (or give a walk)";
  for (const [i, u] of v.script.entries()) {
    const bad = checkUnit(u);
    if (bad) return `script[${i}]: ${bad}`;
  }
  return null;
}
/** The roadmap task has NO delegation field, by construction (constitution VI): its input is exactly `{factory}`, and any other field — a delegation among them — is refused by name. */
export function checkRoadmap(v: unknown): string | null {
  if (!isObj(v)) return "a roadmap's input is an object";
  const extra = only(v, ["factory"]);
  if (extra) return `${extra} — the Roadmap gate accepts no delegation and no other parameter`;
  if (typeof v.factory !== "string" || v.factory.trim() === "") return "a roadmap needs the factory it belongs to";
  return null;
}
/** r30: the full scan's own input — the repository to read, the vault to write into, and the model pass 5's
 * per-module units bind to (resolved by the `cli`-layer caller against `kiln.config/`'s real tree, the SAME
 * port-inversion `role`/`model` on `UnitSpec` already requires — `durable` cannot import `workers`). */
export interface ScanInput {
  /** r43: the commit to read, from first to last, also after a restart. Absent in a scan started before r43. */
  commit?: string;
  /** r43: folders a person left out. */
  exclude?: string[];
  /** r43: work that was not committed, counted in the original by whoever scans a copy. */
  uncommitted?: { changed: number; untracked: number };
  /** r43: a person asked for a scan without a model. */
  noModel?: boolean;
  /** r43: where the model runs that is not on this machine. The scan report says so. */
  sentTo?: string;
  /** r43 T051 (FR-051): an explore space has read this commit already and its facts are in the knowledge base: only modules that nobody has described are left. */
  factsHere?: boolean;
  repoPath: string;
  vaultPath: string;
  model: string;
}
export function checkScan(v: unknown): string | null {
  if (!isObj(v)) return "a scan's input is an object";
  const extra = only(v, ["repoPath", "vaultPath", "model", "commit", "exclude", "uncommitted", "noModel", "sentTo", "factsHere"]);
  if (extra) return extra;
  if (typeof v.repoPath !== "string" || v.repoPath.trim() === "") return "a scan needs a non-empty repoPath";
  if (typeof v.vaultPath !== "string" || v.vaultPath.trim() === "") return "a scan needs a non-empty vaultPath";
  if (typeof v.model !== "string" || v.model.trim() === "") return "a scan needs a non-empty model (for pass 5's per-module units)";
  if (v.commit !== undefined && (typeof v.commit !== "string" || !/^[0-9a-f]{40,64}$/.test(v.commit))) return "a scan's commit is a full commit id";
  if (v.exclude !== undefined && !(Array.isArray(v.exclude) && v.exclude.every((x) => typeof x === "string"))) return "a scan's exclude is a list of paths";
  const u = v.uncommitted;
  if (u !== undefined && !(isObj(u) && Number.isInteger(u.changed) && Number.isInteger(u.untracked))) return "a scan's uncommitted is two numbers: changed and untracked";
  if (v.noModel !== undefined && typeof v.noModel !== "boolean") return "a scan's noModel is true or false";
  if (v.factsHere !== undefined && (typeof v.factsHere !== "boolean" || v.commit === undefined)) return "a scan's factsHere is true or false, and needs the commit";
  if (v.sentTo !== undefined && typeof v.sentTo !== "string") return "a scan's sentTo is a text";
  return null;
}
export const asJson = (v: unknown): JSON => v as JSON;
