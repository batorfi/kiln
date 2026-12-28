// r63 T045 (FR-060, research R21): the agents of a new project. Their files are kept once, in `kiln.config/agents` of KILN itself, and copied from there. A file that is there already is never written over.
// What KILN has ever delivered is listed in `delivered-roles.json`: so a file that nobody touched is told from one that a person changed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkConfig } from "#record/config/check.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, readTiers, writeTiersFile, type ParsedConfig } from "#record/config/read.ts";
import { v2 } from "#contracts/flow/v2.ts";

const SHIPPED = new URL("../../../../../kiln.config/", import.meta.url).pathname;
const DELIVERED = JSON.parse(readFileSync(new URL("./delivered-roles.json", import.meta.url), "utf8")) as Record<string, [version: number, digest: string][]>;
/** The file as KILN delivers it now. */
export const shippedRole = (role: string): string => readFileSync(join(SHIPPED, "agents", `${role}.md`), "utf8");
export const shippedRoles = (): string[] => readdirSync(join(SHIPPED, "agents")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();
export const versionIn = (text: string): number => Number(/^version:\s*(\d+)\s*$/m.exec(text)?.[1] ?? 0);
/** Of all but the number of the version: the same words under another number are the same file. */
export const digestOfRole = (text: string): string => createHash("sha256").update(text.replace(/\r\n/g, "\n").replace(/^version:.*\n/m, "").trimEnd()).digest("hex");

/** `own`: a person has changed it. Otherwise it is as KILN delivered it once. `newer`: KILN has a later one. */
export interface RoleNews { role: string; yours: number; kilns: number; own: boolean; newer: boolean }
/** The files that are not as KILN delivers them now. */
export function roleNews(configDir: string): RoleNews[] {
  return shippedRoles().flatMap((role): RoleNews[] => {
    const at = join(configDir, "agents", `${role}.md`); if (!existsSync(at)) return []; const text = readFileSync(at, "utf8"), now = shippedRole(role), digest = digestOfRole(text); if (digest === digestOfRole(now)) return [];
    const own = !(DELIVERED[role] ?? []).some(([, d]) => d === digest), yours = versionIn(text), kilns = versionIn(now); return [{ role, yours, kilns, own, newer: !own || kilns > yours }];
  });
}
export const newsInWords = (n: RoleNews): string => `KILN has a newer ${n.role}.md (${n.kilns}, yours is ${n.yours}). ${n.own ? "You have changed yours, so nothing was replaced." : "Yours stays until you take the newer one."}`;

/** These two read what is private. Whatever KILN's own settings say, another project begins with a model of its machine for them. */
const STAYS_HERE = new Set(["notebook-keeper", "feed-sorter"]);
/** Which tier of this project a role gets. A project can have fewer models than KILN itself: then the next stronger one does the work. A role that stays on this machine never gets a model elsewhere by this. */
function tierHere(role: string, want: string, c: ParsedConfig): string {
  const model = (tier: string) => [...c.models.values()].find((m) => m.tier === tier), here = (tier: string): boolean => { const m = model(tier); return m !== undefined && modelLocalityOf(c, m) === "local"; };
  if (STAYS_HERE.has(role)) return ["local", "standard", "strongest"].find(here) ?? "local";
  return [want, ...(want === "cheap" ? ["standard"] : [])].find((t) => model(t)) ?? "strongest";
}
/** Adds what is missing: files, and a tier for each role that has none. What is there stays, the comments in `tiers.yaml` too. */
export function ensureRoles(configDir: string): { added: string[]; bound: string[] } {
  mkdirSync(join(configDir, "agents"), { recursive: true }); const added: string[] = [], tiersAt = join(configDir, "tiers.yaml");
  for (const role of shippedRoles()) { const at = join(configDir, "agents", `${role}.md`); if (!existsSync(at)) { writeFileSync(at, shippedRole(role), "utf8"); added.push(role); } }
  if (!existsSync(join(configDir, "models.yaml"))) return { added, bound: [] }; // the models come first
  let c: ParsedConfig; try { c = readConfig(configDir); } catch { return { added, bound: [] }; } // it cannot be read: that is said where it is used
  const need = Object.entries(readTiers(SHIPPED).tiers).filter(([role]) => c.roles.has(role) && c.tiers[role] === undefined).map(([role, tier]) => [role, tierHere(role, String(tier), c)] as const); if (need.length === 0) return { added, bound: [] };
  const was = existsSync(tiersAt) ? readFileSync(tiersAt, "utf8") : null, fine = checkConfig(configDir, v2.roster).ok;
  if (was === null || /^\s*(?:\{\s*\}\s*)?$/.test(was)) writeTiersFile(configDir, Object.fromEntries(need)); else writeFileSync(tiersAt, `${was.replace(/\n*$/, "\n")}${need.map(([role, tier]) => `${role}: ${tier}\n`).join("")}`, "utf8");
  const undo = (): { added: string[]; bound: string[] } => { if (was !== null) writeFileSync(tiersAt, was, "utf8"); else rmSync(tiersAt, { force: true }); return { added, bound: [] }; };
  try { const now = readTiers(configDir).tiers; if (need.some(([r, t]) => now[r] !== t) || Object.keys(c.tiers).some((r) => now[r] !== c.tiers[r])) return undo(); } catch { return undo(); }
  return fine && !checkConfig(configDir, v2.roster).ok ? undo() : { added, bound: need.map(([r]) => r) }; // settings that were in order stay in order
}
/** The families of the models that write and that judge, where they are the same model. Null: they differ. */
export function sameModel(c: ParsedConfig): string | null { const of = (tier: unknown): string | undefined => { const m = [...c.models.values()].find((x) => x.tier === tier); return m && String(m.id); }, judge = of("strongest"), writes = of(c.tiers.worker); return judge !== undefined && judge === writes ? judge : null; }
export const SAME_MODEL = "Writer and judge are the same model. It will miss its own mistakes.";
