// r63 T007 (FR-005): the hooks that a project has set up for Spec Kit's commands. KILN does not run them; it names them at the gate. Only this layer reads YAML.
import { parse as parseYaml } from "yaml";

export interface SpecKitHook { /** For example `after_plan`. */ when: string; command: string; extension: string; /** The project says that it must run. */ needed: boolean }
/** Null: the file cannot be read, so nobody knows whether there are any. */
export function specKitHooks(text: string): SpecKitHook[] | null {
  let doc: unknown;
  try { doc = parseYaml(text); } catch { return null; }
  if (doc === null || doc === undefined) return [];
  if (typeof doc !== "object" || Array.isArray(doc)) return null;
  const hooks = (doc as { hooks?: unknown }).hooks, out: SpecKitHook[] = [];
  if (hooks === undefined || hooks === null) return [];
  if (typeof hooks !== "object" || Array.isArray(hooks)) return null;
  for (const [when, all] of Object.entries(hooks)) for (const h of Array.isArray(all) ? all : [all]) {
    const x = h as { enabled?: unknown; command?: unknown; extension?: unknown; optional?: unknown } | null;
    if (typeof x !== "object" || x === null || x.enabled === false || typeof x.command !== "string") continue;
    out.push({ when, command: x.command, extension: typeof x.extension === "string" ? x.extension : "", needed: x.optional === false });
  }
  return out;
}
