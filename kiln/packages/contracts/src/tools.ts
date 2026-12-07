// `packages/contracts/src/tools.ts` — the pure, no-I/O half of a tool's declaration (r17, research R11, data-model.md §1).
// Moved out of `workers/src/tools.ts`: `checks/boundaries.json` has `workers: { imports: ["contracts", "record", "lane"] }` —
// `workers` imports `record`, never the reverse — so `record/src/config/schema.ts` validating a role's tool name against
// `workers/src/tools.ts` would be exactly the import cycle `checks/boundaries.ts` already refuses. `contracts` has zero
// imports, so both `workers` (which adds the real `run()` behind each name) and `record` (which only needs to know a name
// is real, and whether it is replay-safe) can reach this one declaration without cycling. Mirrors `contracts/src/roles.ts`'s
// own existing role as the one place a cross-layer fact lives (`isJudge`/`bindRole`/`TierPolicyError`).
export type ToolName = "read-file" | "write-file" | "submit-verdict";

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
  // r21 (GATE-4, research.md R1): judge-only — declared in the roster for exactly `code-reviewer`/`verifier`
  // (config-roster.ts's own per-role tool list, never a tool every role may call). Its call becomes the
  // unit's own terminal, structured result (conversation.ts) — never run through the ordinary tool-result path.
  "submit-verdict": {
    name: "submit-verdict",
    replaySafe: false,
    risky: false,
    schema: {
      type: "object",
      properties: { verdict: { type: "string", enum: ["approve", "objection"] }, note: { type: "string" } },
      required: ["verdict"],
      additionalProperties: false,
    },
  },
});

/** Every declared tool name, for a schema validator to check an unknown name against (r17, FR-002). */
export const TOOL_NAMES: readonly ToolName[] = Object.keys(TOOL_DECLS) as ToolName[];

export function isKnownTool(name: string): name is ToolName {
  return Object.hasOwn(TOOL_DECLS, name);
}
