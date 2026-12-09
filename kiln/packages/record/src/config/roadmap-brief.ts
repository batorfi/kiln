// `record/src/config/roadmap-brief.ts` (r22 US1, FR-001-004, data-model.md §2, contracts/roadmap-brief-and-rows.md):
// `kiln.config/roadmap-brief.md` read and written exactly like any other `kiln.config/` file (research.md R8) —
// pure: reads/writes a file, parses/serializes YAML, validates shape. No network, no `durable`/`lane`/`workers`.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import type { Fault } from "./schema.ts";

export class RoadmapBriefParseError extends Error {
  override name = "RoadmapBriefParseError";
  readonly faults: Fault[];
  constructor(faults: Fault[]) {
    super(faults.map((f) => f.detail).join("; "));
    this.faults = faults;
  }
}

export interface RoadmapBrief {
  goals: string[];
  mustHaves: string[];
  mustNots: string[];
  constraints: string[];
  orderPreferences: string[];
  appetite: string;
  ownRows: { short: string; after?: string[] }[];
  pointers: string[];
}

export const EMPTY_BRIEF: RoadmapBrief = { goals: [], mustHaves: [], mustNots: [], constraints: [], orderPreferences: [], appetite: "", ownRows: [], pointers: [] };

const FILE = "roadmap-brief.md";

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** Shape-checks an already-parsed YAML value against data-model.md §2 — the SAME `Fault` shape schema.ts's
 * own role/tiers/provider checks use. An empty `faults` array means `toBrief(parsed)` is safe to call. */
export function checkRoadmapBrief(parsed: unknown): Fault[] {
  const faults: Fault[] = [];
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return [{ code: "roadmap-brief-invalid", file: FILE, detail: `${FILE}: expected a YAML mapping` }];
  }
  const p = parsed as Record<string, unknown>;
  for (const field of ["goals", "must_haves", "must_nots", "constraints", "order_preferences", "pointers"]) {
    if (field in p && !isStringArray(p[field])) faults.push({ code: "roadmap-brief-field-invalid", file: FILE, detail: `${FILE}: "${field}" must be a list of strings` });
  }
  if ("appetite" in p && typeof p.appetite !== "string") faults.push({ code: "roadmap-brief-field-invalid", file: FILE, detail: `${FILE}: "appetite" must be a string` });
  if ("own_rows" in p) {
    if (!Array.isArray(p.own_rows)) {
      faults.push({ code: "roadmap-brief-field-invalid", file: FILE, detail: `${FILE}: "own_rows" must be a list` });
    } else {
      for (const [i, entry] of p.own_rows.entries()) {
        if (typeof entry !== "object" || entry === null || typeof (entry as Record<string, unknown>).short !== "string") {
          faults.push({ code: "roadmap-brief-field-invalid", file: FILE, detail: `${FILE}: "own_rows[${i}]" must have a string "short"` });
          continue;
        }
        const after = (entry as Record<string, unknown>).after;
        if (after !== undefined && !isStringArray(after)) faults.push({ code: "roadmap-brief-field-invalid", file: FILE, detail: `${FILE}: "own_rows[${i}].after" must be a list of strings` });
      }
    }
  }
  const known = new Set(["goals", "must_haves", "must_nots", "constraints", "order_preferences", "appetite", "own_rows", "pointers"]);
  for (const key of Object.keys(p)) if (!known.has(key)) faults.push({ code: "roadmap-brief-field-unknown", file: FILE, detail: `${FILE}: unknown field "${key}"` });
  return faults;
}

function toBrief(parsed: Record<string, unknown>): RoadmapBrief {
  return {
    goals: (parsed.goals as string[]) ?? [],
    mustHaves: (parsed.must_haves as string[]) ?? [],
    mustNots: (parsed.must_nots as string[]) ?? [],
    constraints: (parsed.constraints as string[]) ?? [],
    orderPreferences: (parsed.order_preferences as string[]) ?? [],
    appetite: (parsed.appetite as string) ?? "",
    ownRows: (parsed.own_rows as { short: string; after?: string[] }[]) ?? [],
    pointers: (parsed.pointers as string[]) ?? [],
  };
}

function toYamlShape(brief: RoadmapBrief): Record<string, unknown> {
  return { goals: brief.goals, must_haves: brief.mustHaves, must_nots: brief.mustNots, constraints: brief.constraints, order_preferences: brief.orderPreferences, appetite: brief.appetite, own_rows: brief.ownRows, pointers: brief.pointers };
}

/** FR-004: an absent file reads as every field empty — never an error, never a refusal to proceed. */
export function readRoadmapBrief(configDir: string): RoadmapBrief {
  const path = join(configDir, FILE);
  if (!existsSync(path)) return EMPTY_BRIEF;
  const parsed = parseYaml(readFileSync(path, "utf8"));
  const faults = checkRoadmapBrief(parsed);
  // An on-disk file this bad can only come from a hand-edit that bypassed `writeRoadmapBrief`'s own guard
  // below — same "never silently ignored" discipline `read.ts`'s `ConfigParseError` already follows for a
  // malformed role/tiers file, not FR-004's "absent" case (which never reaches here at all).
  if (faults.length > 0) throw new RoadmapBriefParseError(faults);
  return toBrief(parsed as Record<string, unknown>);
}

const LIST_FIELDS: readonly (keyof RoadmapBrief)[] = ["goals", "mustHaves", "mustNots", "constraints", "orderPreferences", "pointers"];
const YAML_NAME: Record<string, string> = { goals: "goals", mustHaves: "must_haves", mustNots: "must_nots", constraints: "constraints", orderPreferences: "order_preferences", pointers: "pointers" };

/** Every addressable entry of `brief`, labelled `"<yaml_field>[<index>]"` (contracts/shaping-session.md "The
 * planner asks": a planner question's own `citesBriefEntries` names these labels) — the brief's own
 * position/label, in the YAML field names `writeRoadmapBrief` serializes, never the camelCase in-memory ones. */
export function briefEntryLabels(brief: RoadmapBrief): string[] {
  const labels: string[] = [];
  for (const field of LIST_FIELDS) for (let i = 0; i < (brief[field] as unknown[]).length; i++) labels.push(`${YAML_NAME[field]}[${i}]`);
  for (let i = 0; i < brief.ownRows.length; i++) labels.push(`own_rows[${i}]`);
  return labels;
}

/** FR-002: a write validates first; an invalid `brief` is refused with its faults and the file on disk is left untouched. */
export function writeRoadmapBrief(configDir: string, brief: RoadmapBrief): { ok: true } | { ok: false; faults: Fault[] } {
  const shape = toYamlShape(brief);
  const faults = checkRoadmapBrief(shape);
  if (faults.length > 0) return { ok: false, faults };
  writeFileSync(join(configDir, FILE), stringifyYaml(shape));
  return { ok: true };
}

/** `kiln roadmap brief edit`'s own stdin path (boundary-respecting, research.md R8): the "yaml" package's
 * external seam is `onlyIn: ["record"]` (checks/boundaries.json) — `cli` may never import it directly, so
 * the parse AND the write both happen here, never split across the two packages. */
export function writeRoadmapBriefFromYamlText(configDir: string, text: string): { ok: true } | { ok: false; faults: Fault[] } {
  let parsed: unknown;
  try {
    parsed = parseYaml(text);
  } catch (e) {
    return { ok: false, faults: [{ code: "roadmap-brief-invalid", file: FILE, detail: `not valid YAML: ${(e as Error).message}` }] };
  }
  const faults = checkRoadmapBrief(parsed);
  if (faults.length > 0) return { ok: false, faults };
  return writeRoadmapBrief(configDir, toBrief(parsed as Record<string, unknown>));
}
