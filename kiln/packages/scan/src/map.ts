// r43 T026 (FR-012, FR-013, research.md R5): the map as Mermaid drawings, which an ordinary knowledge-base editor shows, each followed by the same in words and links. More than 40 modules are grouped by folder; every group, omission and
// file that was not parsed is counted under the drawing.
import { folderOf } from "./lang/reader.ts";
import { dependencyIds, moduleId, moduleRoot, type ModuleStructure, type StructureResult } from "./structure.ts";
import { systemsOf, type System } from "./systems.ts";

export const MOST = 40;
export interface Group { name: string; members: ModuleStructure[] }

/** Groups of at most 40, by folder. Where folders do not help (100 packages side by side), by name. Every module is in exactly one. */
export function groupModules(modules: ModuleStructure[]): Group[] {
  const out: Group[] = [];
  const split = (members: ModuleStructure[], at: string): void => {
    if (members.length <= MOST) { out.push({ name: at === "" ? "top" : at, members }); return; }
    const parts = new Map<string, ModuleStructure[]>();
    for (const m of members) { const rest = moduleRoot(m).slice(at === "" ? 0 : at.length + 1), next = rest.split("/")[0], key = next === "" ? at : at === "" ? next : `${at}/${next}`; parts.set(key, [...(parts.get(key) ?? []), m]); }
    const alone = [...parts].filter(([k, p]) => p.length === 1 || k === at).flatMap(([, p]) => p), several = [...parts].filter(([k, p]) => p.length > 1 && k !== at);
    if (several.length === 0) {
      const sorted = [...members].sort((a, b) => (moduleId(a) < moduleId(b) ? -1 : 1));
      for (let i = 0; i < sorted.length; i += MOST) { const part = sorted.slice(i, i + MOST); out.push({ name: `${at === "" ? "top" : at} ${moduleId(part[0])} to ${moduleId(part.at(-1)!)}`, members: part }); }
      return;
    }
    for (const [k, p] of several) split(p, k);
    if (alone.length > 0) { if (alone.length <= MOST) out.push({ name: at === "" ? "others" : `${at}, others`, members: alone }); else split(alone, at); }
  };
  split(modules, "");
  return out;
}
const pageName = (group: string): string => group.replace(/[^\w ,.-]+/g, "-").replace(/^[-.]+/, "");
export const groupPage = (group: string): string => `maps/${pageName(group)}`;

/** Text for a Mermaid label in quotes. */
const label = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "#quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\r\n`]/g, " ");
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

interface Node { key: string; text: string; shape: "module" | "group" | "store" | "system" | /** Not a page: nothing opens. */ "step" }
interface Edge { from: string; to: string; text?: string; dotted?: boolean }
/** A flowchart. Ids are made here, so that no name in the code can break the drawing. */
export function drawing(nodes: Node[], edges: Edge[]): string {
  const ids = new Map(nodes.map((n, i) => [n.key, `n${i}`]));
  const shape = (n: Node): string => { const t = `"${label(n.text)}"`; return n.shape === "store" ? `[(${t})]` : n.shape === "system" ? `([${t}])` : n.shape === "group" ? `[[${t}]]` : `[${t}]`; };
  const lines = ["```mermaid", "flowchart LR", ...nodes.map((n) => `  ${ids.get(n.key)}${shape(n)}`), ...edges.filter((e) => ids.has(e.from) && ids.has(e.to)).map((e) => `  ${ids.get(e.from)} ${e.dotted ? "-.->" : "-->"}${e.text ? `|"${label(e.text)}"|` : ""} ${ids.get(e.to)}`)];
  const outside = nodes.filter((n) => n.shape === "store" || n.shape === "system").map((n) => ids.get(n.key));
  if (outside.length > 0) lines.push("  classDef outside stroke-dasharray: 5 4", `  class ${outside.join(",")} outside`);
  // Obsidian opens the page with the name of the box.
  const modules = nodes.filter((n) => n.shape === "module").map((n) => ids.get(n.key));
  if (modules.length > 0) lines.push(`  class ${modules.join(",")} internal-link`);
  return [...lines, "```"].join("\n");
}

const place = (e: { file: string; line: number }): string => `\`${e.file}:${e.line}\``;
function uses(m: ModuleStructure, systems: System[], linked: (id: string) => string): string {
  const inside = m.dependsOn.map((d) => (typeof d === "string" ? linked(d) : `${linked(d.module)} (${place(d.evidence)}${d.testsOnly ? ", only in tests" : ""})`));
  const outside = systems.flatMap((s) => s.usedBy.filter((u) => u.module === moduleId(m)).map((u) => `${s.name} (${place(u)})`));
  return [...inside, ...outside].join(", ") || "no other module";
}
const moduleLink = (id: string): string => `[[modules/${id}|${id}]]`;
/** The folder, where the name does not give it away. */
export const where = (m: ModuleStructure): string => (m.root !== undefined && m.root !== "" && !m.root.endsWith(moduleId(m)) ? ` in \`${m.root}/\`` : "");
const describe = (m: ModuleStructure, systems: System[], linked: (id: string) => string): string =>
  `- ${linked(moduleId(m))}${where(m)}: ${plural(m.files.length, "file")}${m.entryPoints.length > 0 ? `, starts at ${m.entryPoints.slice(0, 5).map((e) => `\`${e}\``).join(", ")}${m.entryPoints.length > 5 ? ` and ${m.entryPoints.length - 5} more` : ""}` : ""}. Uses ${uses(m, systems, linked)}.`;

export interface MapPages {
  main: string;
  groups: { path: string; body: string }[];
}
export function buildMap(s: StructureResult): MapPages {
  const systems = systemsOf(s.externalUses ?? [], s.services ?? []);
  const linked = moduleLink;
  const grouped = s.modules.length > MOST, groups = grouped ? groupModules(s.modules) : [{ name: "all", members: s.modules }];
  const groupOf = new Map(groups.flatMap((g) => g.members.map((m) => [moduleId(m), g] as const)));
  const count = s.modules.reduce((n, m) => n + m.dependsOn.length, 0);
  const systemNodes = (list: System[]): Node[] => list.map((x) => ({ key: `s:${x.name}`, text: x.name, shape: x.kind }));
  const draw = (members: ModuleStructure[]): string => {
    const here = new Set(members.map(moduleId)), near = new Map<string, Node>(), edges: Edge[] = [], crossing = new Map<string, Edge & { n: number }>();
    const cross = (from: string, to: string): void => { const k = `${from}\0${to}`, e = crossing.get(k) ?? { from, to, n: 0 }; e.n++; crossing.set(k, e); };
    const outer = (id: string): string | null => { const g = groupOf.get(id); if (!g) return null; near.set(g.name, { key: `g:${g.name}`, text: g.name, shape: "group" }); return `g:${g.name}`; };
    for (const m of s.modules) for (const dep of m.dependsOn) {
      const d = typeof dep === "string" ? dep : dep.module, dotted = typeof dep !== "string" && dep.testsOnly === true;
      const a = moduleId(m), inA = here.has(a), inB = here.has(d);
      if (inA && inB) edges.push({ from: a, to: d, dotted });
      else if (inA) { const g = outer(d); if (g) cross(a, g); } else if (inB) { const g = outer(a); if (g) cross(g, d); }
    }
    const mine = systems.filter((x) => x.usedBy.some((u) => here.has(u.module)) || (!grouped && x.usedBy.length === 0));
    for (const x of mine) for (const u of x.usedBy) if (here.has(u.module)) edges.push({ from: u.module, to: `s:${x.name}` });
    return drawing([...members.map((m): Node => ({ key: moduleId(m), text: moduleId(m), shape: "module" })), ...near.values(), ...systemNodes(mine)], [...edges, ...[...crossing.values()].map((e) => ({ from: e.from, to: e.to, text: e.n > 1 ? String(e.n) : undefined }))]);
  };

  const lines = ["# Architecture map", "", `${plural(s.modules.length, "module")} and ${plural(count, "dependency", "dependencies")}, read from the code. An arrow leads from a module to one it uses.${s.modules.some((m) => m.dependsOn.some((d) => typeof d !== "string" && d.testsOnly)) ? " A dotted arrow: only its tests use it." : ""}${systems.length > 0 ? " Dashed boxes are data stores and systems outside the code." : ""}`, ""];
  if (s.modules.length === 0) lines.push("No module was found.");
  else if (!grouped) lines.push(draw(s.modules), "", "## The same in words", "", ...s.modules.map((m) => describe(m, systems, linked)));
  else {
    const between = new Map<string, Edge & { n: number }>();
    for (const m of s.modules) for (const d of dependencyIds(m)) { const a = groupOf.get(moduleId(m))!.name, b = groupOf.get(d)?.name; if (b === undefined || a === b) continue; const k = `${a}\0${b}`, e = between.get(k) ?? { from: a, to: b, n: 0 }; e.n++; between.set(k, e); }
    const toSystems = systems.flatMap((x) => [...new Set(x.usedBy.map((u) => groupOf.get(u.module)?.name))].filter((g) => g !== undefined).map((g) => ({ from: g, to: `s:${x.name}` })));
    lines.push(`More than ${MOST} modules do not fit in one drawing, so they are grouped by folder. A number on an arrow is how many dependencies it stands for.`, "",
      drawing([...groups.map((g): Node => ({ key: g.name, text: `${g.name} (${g.members.length})`, shape: "group" })), ...systemNodes(systems)], [...[...between.values()].map((e) => ({ from: e.from, to: e.to, text: String(e.n) })), ...toSystems]), "",
      "## The same in words", "", ...groups.map((g) => { const to = [...between.values()].filter((e) => e.from === g.name); return `- [[${groupPage(g.name)}|${g.name}]]: ${plural(g.members.length, "module")}. Uses ${to.map((e) => `${e.to} (${e.n})`).join(", ") || "no other group"}.`; }),
      "", `Modules in all groups together: ${groups.reduce((n, g) => n + g.members.length, 0)} of ${s.modules.length}.`);
  }
  if (systems.length > 0) {
    lines.push("", "## Data stores and outside systems", "", "Told from the client packages that the code imports, and from compose files.", "");
    for (const x of systems) lines.push(`- ${x.name}${x.name === "A database" ? " (the code reaches it through a layer that does not say which one)" : ""}: ${[...x.usedBy.map((u) => `${linked(u.module)} imports \`${u.name}\` (${place(u)})`), ...x.services.map((v) => `started as \`${v.image}\` (${place(v)})`)].join("; ")}`);
  }

  // FR-013: how the modules were found, and what the map does not show.
  const byManifest = s.modules.filter((m) => m.declaredBy !== undefined && m.declaredBy !== "folder").length, byFolder = s.modules.filter((m) => m.declaredBy === "folder").length;
  if (byManifest + byFolder > 0) lines.push("", "## How the modules were found", "", `- Declared by a manifest: ${byManifest}`, `- Folders under a source root: ${byFolder}`);
  if (s.unresolved) {
    const missing = Object.entries(s.notParsed ?? {}), unread = s.unreadable ?? [], out = s.leftOut ?? [], names = s.unresolved;
    lines.push("", "## What this map does not show", "", `- Files with code that were *not parsed*: ${missing.map(([l, n]) => `${l} ${n}`).join(", ") || "none"}`, `- Names that were *not resolved*: ${names.length}`,
      ...names.slice(0, 20).map((u) => `  - ${place(u)} \`${u.name}\`: ${u.why}`), ...(names.length > 20 ? [`  - and ${names.length - 20} more, in the raw fact \`structure\``] : []),
      ...unread.slice(0, 20).map((u) => `- Could not be read: \`${u.file}\`: ${u.why}`), ...(unread.length > 20 ? [`- and ${unread.length - 20} more files that could not be read`] : []), ...out.map((o) => `- Left out: \`${o.path}\` (${o.why})`),
      "- Not visible to this scan: calls between programs over the network, names built at run time, code made by Rust macros, C# names written in full without `using`, and conditions in build files.");
  }
  const pages = !grouped ? [] : groups.map((g) => ({ path: `pages/codebase/${groupPage(g.name)}.md`, body: [`# Map of ${g.name}`, "", `${plural(g.members.length, "module")}. Double boxes are other groups. The whole: [[Architecture map]].`, "", draw(g.members), "", "## The same in words", "", ...g.members.map((m) => describe(m, systems, linked))].join("\n") }));
  return { main: lines.join("\n"), groups: pages };
}

/** A module's files by folder. */
export function filesByFolder(m: ModuleStructure): string[] {
  const root = moduleRoot(m), count = new Map<string, number>();
  for (const f of m.files) { const rest = folderOf(f).slice(root === "" ? 0 : root.length + 1).split("/")[0], key = rest === "" ? "." : rest; count.set(key, (count.get(key) ?? 0) + 1); }
  return [...count].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f === "." ? "directly in it" : `\`${f}/\``}: ${n}`);
}
