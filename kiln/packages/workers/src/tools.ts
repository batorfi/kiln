// `packages/workers/src/tools.ts` — the two hand-declared tools of r16's proof (T007, data-model.md §2, FR-010, FR-046).
// Minimal by decision (spec Clarification): enough to exercise both branches of replay discipline (FR-010–FR-013) for
// real. No shell/command tool and no subagent tool exist for any role in this row (WORK-3): neither tool here can open
// a conversation. r17 (T009, research R11): `replaySafe`/`schema` moved to `contracts/src/tools.ts` — this file keeps
// only the real `run()` implementations (the one part that touches `node:fs/promises`, which `contracts`'s own
// `builtins: "none"` rule refuses) and re-exports the rest rather than declaring it a second time.
import { existsSync, readlinkSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { TOOL_DECLS, type ReadToolName, type SpikeToolName, type ToolName } from "#contracts/tools.ts";

export type { ToolName };

/** r34 — mirrors #durable/types.ts's own `SourceReader`, structurally. Declared here, not in conversation.ts, which this file must never import. */
export interface SourceReader {
  call(tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<{ content: string; isError: boolean }>;
}

export interface ToolResult {
  content: string;
  isError: boolean;
}

export interface ToolDecl {
  name: ToolName;
  /** Declared once, read from this field — never inferred from the tool's name or from what a given call happened to do (FR-010). */
  replaySafe: boolean;
  /** r21 (HITL-2): declared once per tool, never per call — read straight through from `contracts/tools.ts`. */
  risky: boolean;
  /** JSON Schema for the tool's arguments, passed to `pi-ai`'s `Tool` declaration (T018). */
  schema: Record<string, unknown>;
  run(args: Record<string, unknown>, ctx: { workspace: string; sources?: SourceReader; signal?: AbortSignal; /** r63: which files may be shown; without it, all of the copy. */ shows?(abs: string, text: string): Promise<boolean> }): Promise<ToolResult>;
}

export class WorkspaceEscapeError extends Error {
  override name = "WorkspaceEscapeError";
}

/** A path outside `workspace` is refused by name for both tools — never silently followed. Exported (r45) so
 * `conversation.ts`'s own judge-context egress check resolves a `read-file` call's path with the EXACT same
 * rule this file's tools already enforce, rather than a second, possibly-diverging copy. */
export function resolveInWorkspace(workspace: string, path: string): string {
  const abs = isAbsolute(path) ? path : resolve(workspace, path);
  const root = resolve(workspace);
  if (abs !== root && !abs.startsWith(root + "/")) {
    throw new WorkspaceEscapeError(`"${path}" resolves outside the workspace (${workspace})`);
  }
  // r63: a link in the project may lead anywhere, also one whose end is not there yet
  const top = realOf(root), real = realOf(abs);
  if (real !== top && !real.startsWith(top + sep)) throw new WorkspaceEscapeError(`"${path}" leads outside the workspace through a link`);
  return abs;
}
/** Where a path really leads: as far as it exists, links followed. */
function realOf(path: string, links = 0): string {
  const rest: string[] = [];
  for (let at = path; ; ) {
    try { return join(realpathSync.native(at), ...rest); } catch { /* not there, or a link to something that is not */ }
    let to: string | null = null;
    try { to = readlinkSync(at); } catch { /* no link */ }
    if (to !== null) return links > 20 ? resolve("/") : join(realOf(resolve(dirname(at), to), links + 1), ...rest);
    const up = dirname(at);
    if (up === at) return path;
    rest.unshift(basename(at)); at = up;
  }
}
/** r63: what belongs to Git is not the step's: whoever changes it decides which hooks and which settings run. */
const ofGit = (workspace: string, abs: string): boolean => [relative(resolve(workspace), abs), relative(realOf(resolve(workspace)), realOf(abs))].some((p) => p.toLowerCase().split(sep).includes(".git"));
const GIT = (tool: string): ToolResult => ({ content: `${tool} refused: the data of Git is not part of the project's files`, isError: true });

/** r59 (FR-004, research.md R6): the pages of a concept set in a knowledge vault. Only KILN writes them, after a person's act; no role does, with any tool. A folder of that name elsewhere, such as
 * a website's own `pages/concept/`, is an ordinary folder: a vault has `raw/` and `index.md` beside its `pages/`. */
export function isProtectedPage(abs: string): boolean {
  const real = ((): string => { let at = abs; const rest: string[] = []; for (;;) { try { return join(realpathSync.native(at), ...rest); } catch { const up = dirname(at); if (up === at) return abs; rest.unshift(basename(at)); at = up; } } })();
  return [abs, real].some((path) => {
    for (const m of path.toLowerCase().matchAll(/\/pages(?=\/)/g)) {
      const vault = path.slice(0, m.index);
      if (isConceptPath(path.slice(m.index + 1)) && existsSync(join(vault, "raw")) && existsSync(join(vault, "index.md"))) return true;
    }
    return false;
  });
}

const readFileTool: ToolDecl = {
  name: "read-file",
  replaySafe: TOOL_DECLS["read-file"].replaySafe,
  risky: TOOL_DECLS["read-file"].risky,
  schema: TOOL_DECLS["read-file"].schema,
  async run(args, ctx) {
    const abs = resolveInWorkspace(ctx.workspace, args.path as string);
    if (ofGit(ctx.workspace, abs)) return GIT("read-file");
    try {
      return { content: await readFile(abs, "utf8"), isError: false };
    } catch (e) {
      return { content: `read-file failed: ${(e as Error).message}`, isError: true };
    }
  },
};

const writeFileTool: ToolDecl = {
  name: "write-file",
  replaySafe: TOOL_DECLS["write-file"].replaySafe,
  risky: TOOL_DECLS["write-file"].risky,
  schema: TOOL_DECLS["write-file"].schema,
  async run(args, ctx) {
    const abs = resolveInWorkspace(ctx.workspace, args.path as string);
    if (isProtectedPage(abs)) return { content: `write-file refused: ${args.path} is a concept a person approves. You may link to it, or report what is wrong with it`, isError: true };
    if (ofGit(ctx.workspace, abs)) return GIT("write-file");
    try {
      await mkdir(dirname(abs), { recursive: true });
      await writeFile(abs, (args.content as string) ?? "", "utf8");
      return { content: `wrote ${abs}`, isError: false };
    } catch (e) {
      return { content: `write-file failed: ${(e as Error).message}`, isError: true };
    }
  },
};

/** r63: how much one answer holds. What is over is counted and said. */
const MOST_FILES = 500, MOST_LINES = 200, MOST_WIDE = 300, MOST_SIZE = 1024 * 1024;
const SKIP = new Set([".git", "node_modules"]);
/** Files under a folder, or the file itself, in the order of their names. Links are not followed. */
async function below(abs: string): Promise<string[]> {
  if ((await stat(abs)).isFile()) return [abs];
  const out: string[] = [];
  const walk = async (dir: string): Promise<void> => { for (const e of (await readdir(dir, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (SKIP.has(e.name.toLowerCase())) continue; if (e.isDirectory()) await walk(join(dir, e.name)); else if (e.isFile()) out.push(join(dir, e.name)); } };
  await walk(abs);
  return out;
}
const textOf = async (abs: string): Promise<string | null> => { if ((await stat(abs)).size > MOST_SIZE) return null; const t = await readFile(abs, "utf8"); return t.includes("\0") ? null : t; };
const named = (workspace: string, abs: string): string => relative(resolve(workspace), abs).split(sep).join("/");
const many = (lines: string[], most: number, what: string): string => (lines.length <= most ? lines.join("\n") : `${lines.slice(0, most).join("\n")}\n… and ${lines.length - most} more ${what}. Name a folder to see fewer.`);

const listFilesTool: ToolDecl = {
  ...TOOL_DECLS["list-files"],
  async run(args, ctx) {
    const abs = resolveInWorkspace(ctx.workspace, (args.path as string | undefined) ?? ".");
    if (ofGit(ctx.workspace, abs)) return GIT("list-files");
    try {
      const all = await below(abs), kept: string[] = [];
      for (const f of all) if (!ctx.shows || await ctx.shows(f, await textOf(f).catch(() => null) ?? "")) kept.push(named(ctx.workspace, f));
      return { content: many(kept, MOST_FILES, "files") || "no files", isError: false };
    } catch (e) { return { content: `list-files failed: ${(e as Error).message}`, isError: true }; }
  },
};

const findInFilesTool: ToolDecl = {
  ...TOOL_DECLS["find-in-files"],
  async run(args, ctx) {
    const text = String(args.text ?? "");
    if (text === "") return { content: "find-in-files: the text to look for is empty", isError: true };
    const abs = resolveInWorkspace(ctx.workspace, (args.path as string | undefined) ?? ".");
    if (ofGit(ctx.workspace, abs)) return GIT("find-in-files");
    try {
      const hits: string[] = [];
      for (const f of await below(abs)) {
        const t = await textOf(f).catch(() => null);
        if (t === null || !t.includes(text) || (ctx.shows && !(await ctx.shows(f, t)))) continue;
        t.split("\n").forEach((l, i) => { if (l.includes(text)) hits.push(`${named(ctx.workspace, f)}:${i + 1}: ${l.trim().slice(0, MOST_WIDE)}`); });
      }
      return { content: many(hits, MOST_LINES, "lines") || `"${text}" was not found`, isError: false };
    } catch (e) { return { content: `find-in-files failed: ${(e as Error).message}`, isError: true }; }
  },
};

const editFileTool: ToolDecl = {
  ...TOOL_DECLS["edit-file"],
  async run(args, ctx) {
    const abs = resolveInWorkspace(ctx.workspace, args.path as string), old = String(args.old ?? ""), no = (why: string): ToolResult => ({ content: `edit-file changed nothing: ${why}`, isError: true });
    if (isProtectedPage(abs)) return { content: `edit-file refused: ${args.path} is a concept a person approves. You may link to it, or report what is wrong with it`, isError: true };
    if (ofGit(ctx.workspace, abs)) return GIT("edit-file");
    if (old === "") return no("the text to replace is empty");
    try {
      const t = await readFile(abs, "utf8"), times = t.split(old).length - 1;
      if (times !== 1) return no(times === 0 ? `this text is not in ${args.path}. Read the file again` : `this text stands there ${times} times. Name more of its surroundings`);
      if (ctx.shows && !(await ctx.shows(abs, t))) return no("this file may not be shown to the model of this step");
      await writeFile(abs, t.replace(old, () => String(args.new ?? "")), "utf8");
      return { content: `changed ${args.path}`, isError: false };
    } catch (e) { return no((e as Error).message); }
  },
};

// r21 (GATE-4, research.md R1): the judge's own structured verdict. `conversation.ts`'s `runTurn` intercepts a
// call to THIS tool before it ever reaches the generic run-and-continue path (it becomes the unit's own
// terminal result instead) — `run()` here exists only so the tool is a complete, declared, schema-checked
// citizen like any other (config-roster's own per-role tool resolution, `kiln check` style scans), never
// actually invoked in the normal control flow.
const submitVerdictTool: ToolDecl = {
  name: "submit-verdict",
  replaySafe: TOOL_DECLS["submit-verdict"].replaySafe,
  risky: TOOL_DECLS["submit-verdict"].risky,
  schema: TOOL_DECLS["submit-verdict"].schema,
  async run(args) {
    return { content: JSON.stringify({ verdict: args.verdict, note: args.note }), isError: false };
  },
};

/** r34 (research.md R5): these have no reach of their own. Whoever runs the session hands in what may be read; without it they refuse. */
const throughReader = (name: ReadToolName | SpikeToolName): ToolDecl => ({
  name, replaySafe: TOOL_DECLS[name].replaySafe, risky: TOOL_DECLS[name].risky, schema: TOOL_DECLS[name].schema,
  run: async (args, ctx) => (ctx.sources ? ctx.sources.call(name, args, ctx.signal ?? new AbortController().signal) : { content: `${name}: nothing may be read or changed in this step`, isError: true }),
});

export const TOOLS: Readonly<Record<ToolName, ToolDecl>> = Object.freeze({
  "read-file": readFileTool,
  "write-file": writeFileTool,
  "list-files": listFilesTool,
  "find-in-files": findInFilesTool,
  "edit-file": editFileTool,
  "submit-verdict": submitVerdictTool,
  "list-sources": throughReader("list-sources"),
  "read-source": throughReader("read-source"),
  "search-sources": throughReader("search-sources"),
  "read-web": throughReader("read-web"),
  "change-file": throughReader("change-file"),
  "run-command": throughReader("run-command"),
});
