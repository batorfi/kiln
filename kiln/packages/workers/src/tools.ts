// `packages/workers/src/tools.ts` — the two hand-declared tools of r16's proof (T007, data-model.md §2, FR-010, FR-046).
// Minimal by decision (spec Clarification): enough to exercise both branches of replay discipline (FR-010–FR-013) for
// real. No shell/command tool and no subagent tool exist for any role in this row (WORK-3): neither tool here can open
// a conversation. r17 (T009, research R11): `replaySafe`/`schema` moved to `contracts/src/tools.ts` — this file keeps
// only the real `run()` implementations (the one part that touches `node:fs/promises`, which `contracts`'s own
// `builtins: "none"` rule refuses) and re-exports the rest rather than declaring it a second time.
import { existsSync, realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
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
  run(args: Record<string, unknown>, ctx: { workspace: string; sources?: SourceReader; signal?: AbortSignal }): Promise<ToolResult>;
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
  return abs;
}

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
    try {
      await writeFile(abs, (args.content as string) ?? "", "utf8");
      return { content: `wrote ${abs}`, isError: false };
    } catch (e) {
      return { content: `write-file failed: ${(e as Error).message}`, isError: true };
    }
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
  "submit-verdict": submitVerdictTool,
  "list-sources": throughReader("list-sources"),
  "read-source": throughReader("read-source"),
  "search-sources": throughReader("search-sources"),
  "read-web": throughReader("read-web"),
  "change-file": throughReader("change-file"),
  "run-command": throughReader("run-command"),
});
