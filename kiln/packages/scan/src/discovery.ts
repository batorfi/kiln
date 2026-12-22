// Pass 2's own interface inventory, read again for the discovered experience-charter/design-system draft
// (r30 US4, FR-050/051, data-model.md §8): real screens, routes, flows, tokens, and components, each named
// and labelled measured (a file actually found) or inferred (a grouping drawn across several measured
// files, never a single one) — superseding `server/src/setup/artifacts.ts`'s own placeholder
// `discoverCharterSignals`'s bare marker-directory list, once a scan has produced a real `StructureResult`
// to read from. An honestly empty array when the repository's modules carry no frontend file at all
// (FR-082's own "never forced" stays true either way — this module never fabricates a signal to fill the
// offer).
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { readRawScanFact } from "./pages.ts";
import type { StructureResult } from "./structure.ts";

export interface DiscoveredSignal {
  kind: "screen" | "route" | "flow" | "token" | "component";
  name: string;
  label: "measured" | "inferred";
}

// Scoped to component-framework files on purpose (confirmed live against this very repository's own
// `packages/web/public`, T043/quickstart Scenario 4): a classic server-rendered, multi-page HTML+vanilla-JS
// frontend — a real, substantial one — still produces zero signals here, falling back to
// `discoverCharterSignals`'s own marker-directory placeholder rather than fabricating "screens" out of bare
// `.html` files. A real gap worth widening later (flat-HTML apps are common, and clearly have screens/routes
// even without a component framework), not something to fix inside this already-large row.
const FRONTEND_EXT = [".tsx", ".jsx", ".vue", ".svelte"];
const ROUTING_DIRS = new Set(["pages", "routes", "app"]);
const SCREEN_DIRS = new Set(["screens", "views"]);
const TOKEN_FILE_RE = /(tailwind\.config\.(js|ts|cjs|mjs)|design-tokens\.json|tokens\.json)$/i;

function isFrontendFile(path: string): boolean {
  return FRONTEND_EXT.some((ext) => path.endsWith(ext));
}

function baseNameNoExt(path: string): string {
  return (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");
}

function routeNameOf(path: string, routingDir: string): string {
  const withoutExt = path.replace(/\.[^.]+$/, "");
  const afterDir = withoutExt.slice(withoutExt.indexOf(routingDir) + routingDir.length + 1);
  const segments = afterDir.split("/").filter((s) => s !== "index");
  return `/${segments.join("/")}`;
}

/** data-model.md §8: produces `DiscoveredSignal[]` from pass 2's own `StructureResult` — never re-walks the
 * repository itself (that is `structure.ts`'s own job, already done once per scan). */
export function discoverSignals(structure: StructureResult): DiscoveredSignal[] {
  const signals: DiscoveredSignal[] = [];
  const flowGroups = new Map<string, Set<string>>();

  for (const mod of structure.modules) {
    for (const path of mod.files) {
      if (TOKEN_FILE_RE.test(path)) signals.push({ kind: "token", name: path, label: "measured" });
      if (!isFrontendFile(path)) continue;
      const segments = path.split("/");
      // The module's own top-level name (always `segments[0]`, `structure.ts`'s own `topModuleOf`) is an
      // organizational directory, never itself a routing/screen/component signal — only a directory NESTED
      // inside the module counts (otherwise a module simply named "app" would mark every one of its own
      // files as a route).
      const markerSegments = segments.slice(1, -1);
      const routingDir = markerSegments.find((s) => ROUTING_DIRS.has(s));
      const screenDir = markerSegments.find((s) => SCREEN_DIRS.has(s));
      const componentDir = markerSegments.find((s) => /components?/i.test(s));
      if (routingDir) {
        signals.push({ kind: "route", name: routeNameOf(path, routingDir), label: "measured" });
        const rest = segments.slice(segments.indexOf(routingDir) + 1, -1);
        if (rest.length > 0) {
          const flowKey = `${mod.name}/${rest[0]}`;
          if (!flowGroups.has(flowKey)) flowGroups.set(flowKey, new Set());
          flowGroups.get(flowKey)!.add(path);
        }
      } else if (screenDir) {
        signals.push({ kind: "screen", name: baseNameNoExt(path), label: "measured" });
      } else if (componentDir) {
        signals.push({ kind: "component", name: baseNameNoExt(path), label: "measured" });
      }
    }
  }

  for (const [flowKey, paths] of flowGroups) {
    if (paths.size >= 2) signals.push({ kind: "flow", name: flowKey, label: "inferred" });
  }

  return signals;
}

/** `cli/src/init-commands.ts`'s own gate (T038): "once a scan has already run for this factory" — any commit
 * under this vault's own `raw/scan/<commit>/structure.md` (`task.ts`'s `understanding-run`'s own structure
 * pass already wrote this, immutably, the moment pass 2 completed). `undefined` when no scan has ever run
 * (the most recent commit directory is tried first, since a repository rescanned later supersedes an older
 * structure fact — though within this row's own scope at most one scan ever runs per factory). */
export async function findScannedStructure(vaultPath: string): Promise<StructureResult | undefined> {
  const scanDir = join(vaultPath, "raw", "scan");
  let commits: string[];
  try {
    commits = (await readdir(scanDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort().reverse();
  } catch {
    return undefined;
  }
  for (const commit of commits) {
    const text = await readRawScanFact(vaultPath, commit, "structure");
    if (text !== undefined) return JSON.parse(text) as StructureResult;
  }
  return undefined;
}

/** `cli/src/init-commands.ts`'s own formatting convention (research.md R4, data-model.md §8): one flat
 * string per signal, e.g. `"screen: /dashboard (measured)"`, feeding the existing, unchanged
 * `settleCharter`/`settleDesignSystem` signature. */
export function formatSignal(signal: DiscoveredSignal): string {
  return `${signal.kind}: ${signal.name} (${signal.label})`;
}
