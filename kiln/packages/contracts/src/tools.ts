// `packages/contracts/src/tools.ts` — the pure, no-I/O half of a tool's declaration (r17, research R11, data-model.md §1).
// Moved out of `workers/src/tools.ts`: `checks/boundaries.json` has `workers: { imports: ["contracts", "record", "lane"] }` —
// `workers` imports `record`, never the reverse — so `record/src/config/schema.ts` validating a role's tool name against
// `workers/src/tools.ts` would be exactly the import cycle `checks/boundaries.ts` already refuses. `contracts` has zero
// imports, so both `workers` (which adds the real `run()` behind each name) and `record` (which only needs to know a name
// is real, and whether it is replay-safe) can reach this one declaration without cycling. Mirrors `contracts/src/roles.ts`'s
// own existing role as the one place a cross-layer fact lives (`isJudge`/`bindRole`/`TierPolicyError`).
/** r60 (FR-012): what a judge may say a finding rests on. "concept": the background it was told not to judge against. */
export const FINDING_BASES = ["specification", "design", "constitution", "charter", "design-system", "concept", "other"] as const;
export type FindingBasis = (typeof FINDING_BASES)[number];
export type ToolName = "read-file" | "write-file" | CopyToolName | "submit-verdict" | ReadToolName | SpikeToolName;
/** r63 (research R17): finding a place in the copy of the project, and changing it without writing the whole file again. */
export type CopyToolName = "list-files" | "find-in-files" | "edit-file";
/** The tools that change a file of the copy: each rule about writing holds for all of them. */
export const WRITING_TOOLS: readonly string[] = ["write-file", "edit-file"];
/** r35 (research.md R2): what an agent in a spike has besides reading. Offered to that kind of session only, and answered by the bench: the file by its real place, the command after a person's yes. */
export type SpikeToolName = "change-file" | "run-command";
/** r34 (research.md R5): the bench's tools. They only read, and only what the person's confirmed plan names. */
export type ReadToolName = "list-sources" | "read-source" | "search-sources" | "read-web";

export interface ToolMetaDecl {
  name: ToolName;
  /** Declared once, read from this field — never inferred from the tool's name or from what a given call happened to do (FR-010, r16). */
  replaySafe: boolean;
  /**
   * r21 (HITL-2, data-model.md §4, research.md R5): declared once per TOOL, never per call (Clarifications) —
   * a call to a `risky: true` tool pauses for a person's allow/refuse before it ever executes. Absent nowhere:
   * every tool names this explicitly, the same discipline `replaySafe` already follows.
   */
  risky: boolean;
  /** JSON Schema for the tool's arguments, passed to `pi-ai`'s `Tool` declaration. */
  schema: Record<string, unknown>;
}

const readTool = (name: ReadToolName, properties: Record<string, unknown>, required: string[]): ToolMetaDecl => ({ name, replaySafe: true, risky: false, schema: { type: "object", properties, required, additionalProperties: false } });
const scope = { type: "string", enum: ["code", "factory", "workshop", "team", "notes", "history"] };

export const TOOL_DECLS: Readonly<Record<ToolName, ToolMetaDecl>> = Object.freeze({
  "read-file": {
    name: "read-file",
    replaySafe: true,
    risky: false,
    schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false },
  },
  "write-file": {
    name: "write-file",
    replaySafe: false,
    risky: false,
    schema: {
      type: "object",
      properties: { path: { type: "string" }, content: { type: "string" } },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  "list-files": { name: "list-files", replaySafe: true, risky: false, schema: { type: "object", properties: { path: { type: "string", description: "a folder; the whole project when left out" } }, additionalProperties: false } },
  "find-in-files": { name: "find-in-files", replaySafe: true, risky: false, schema: { type: "object", properties: { text: { type: "string", description: "exactly these characters, not a pattern" }, path: { type: "string", description: "only in this folder or file" } }, required: ["text"], additionalProperties: false } },
  "edit-file": { name: "edit-file", replaySafe: false, risky: false, schema: { type: "object", properties: { path: { type: "string" }, old: { type: "string", description: "text that stands in the file exactly once" }, new: { type: "string", description: "what takes its place" } }, required: ["path", "old", "new"], additionalProperties: false } },
  // r21 (GATE-4, research.md R1): judge-only — declared in the roster for exactly `code-reviewer`/`verifier`
  // (config-roster.ts's own per-role tool list, never a tool every role may call). Its call becomes the
  // unit's own terminal, structured result (conversation.ts) — never run through the ordinary tool-result path.
  "submit-verdict": {
    name: "submit-verdict",
    replaySafe: false,
    risky: false,
    schema: {
      type: "object",
      properties: { verdict: { type: "string", enum: ["approve", "objection"] }, note: { type: "string" }, findings: { type: "array", description: "what you found, one entry each, with everything it rests on", items: { type: "object", properties: { text: { type: "string" }, basis: { type: "array", items: { type: "string", enum: [...FINDING_BASES] } }, places: { type: "array", description: "where in the code or the documents it is", items: { type: "object", properties: { file: { type: "string", description: "as you gave it to read-file" }, line: { type: "integer", minimum: 1, description: "its number, as read-file shows it" }, to: { type: "integer", minimum: 1, description: "the last line, when it is more than one" } }, required: ["file", "line"], additionalProperties: false } } }, required: ["text", "basis"], additionalProperties: false } }, earlier: { type: "array", description: "only when your task names earlier objections by number: one entry for each of them", items: { type: "object", properties: { n: { type: "integer", minimum: 1, description: "the number of the objection, 3 for O3" }, state: { type: "string", enum: ["settled", "stays"] }, why: { type: "string", description: "in one sentence" } }, required: ["n", "state"], additionalProperties: false } }, requirements: { type: "array", description: "only when your task lists requirements and success criteria to judge: one entry for each of them", items: { type: "object", properties: { id: { type: "string", description: "its number, such as FR-003" }, state: { type: "string", enum: ["proven", "failed", "not-proven", "for-person"], description: "for-person only for a success criterion that no command could show" }, shows: { type: "string", description: "what shows it, in one or two sentences: which test, and what the output says. For for-person: why no command can show it" }, command: { type: "string", description: "the command of KILN whose output shows it, exactly as your message gives it" }, places: { type: "array", description: "the test or the code", items: { type: "object", properties: { file: { type: "string" }, line: { type: "integer", minimum: 1 }, to: { type: "integer", minimum: 1 } }, required: ["file", "line"], additionalProperties: false } } }, required: ["id", "state", "shows"], additionalProperties: false } } },
      required: ["verdict"],
      additionalProperties: false,
    },
  },
  "list-sources": readTool("list-sources", { scope, prefix: { type: "string", description: "only names that begin with this" } }, ["scope"]),
  "read-source": readTool("read-source", { ref: { type: "string", description: "a name exactly as list-sources or search-sources gave it, such as code:src/lease.ts" }, page: { type: "integer", minimum: 1 } }, ["ref"]),
  "search-sources": readTool("search-sources", { query: { type: "string", description: "words that appear in the text" }, scope }, ["query", "scope"]),
  "read-web": readTool("read-web", { url: { type: "string" }, query: { type: "string" } }, []),
  "change-file": { name: "change-file", replaySafe: true, risky: false, schema: { type: "object", properties: { path: { type: "string", description: "from the spike's folder, such as src/export.ts, without the code: that stands before a name in a list" }, content: { type: "string", description: "the whole file as it should be: what was in it is replaced" } }, required: ["path", "content"], additionalProperties: false } },
  "run-command": { name: "run-command", replaySafe: false, risky: true, schema: { type: "object", properties: { command: { type: "string", description: "one shell command, run in the spike's folder after a person allowed it" }, purpose: { type: "string", description: "in one plain sentence, what you want to learn from it" } }, required: ["command", "purpose"], additionalProperties: false } },
});
export const SPIKE_TOOLS: readonly SpikeToolName[] = ["change-file", "run-command"];
export const READ_TOOLS: readonly ReadToolName[] = ["list-sources", "read-source", "search-sources", "read-web"];

/** Every declared tool name, for a schema validator to check an unknown name against (r17, FR-002). */
export const TOOL_NAMES: readonly ToolName[] = Object.keys(TOOL_DECLS) as ToolName[];

export function isKnownTool(name: string): name is ToolName {
  return Object.hasOwn(TOOL_DECLS, name);
}
