// r61 T039 (FR-033): what a check of a model leaves in the record. One place for both ways: through the factory while it runs, and by itself otherwise, because a second writer beside a running factory breaks its next write.
import { appendEvent } from "./append.ts";
import type { AdminWriter } from "../admin.ts";
import type { CommandOutcome } from "../types.ts";

export interface ModelChecked { modelId: string; provider: string; version: string; capabilities: { toolCalling: boolean; streaming: boolean; usageAccounting: boolean; contextWindow: number } }
const text = (x: unknown): boolean => typeof x === "string" && x.length > 0 && x.length <= 500;
/** It can come over a socket. */
export const isModelChecked = (x: unknown): x is ModelChecked => { const m = x as ModelChecked | null, c = m?.capabilities; return typeof m === "object" && m !== null && text(m.modelId) && text(m.provider) && text(m.version) && typeof c === "object" && c !== null && [c.toolCalling, c.streaming, c.usageAccounting].every((b) => typeof b === "boolean") && Number.isSafeInteger(c.contextWindow) && c.contextWindow >= 0; };
/** The key of `kiln check model`: the same version checked again is no news. */
export const modelCheckKey = (m: Pick<ModelChecked, "modelId" | "version">): string => `model-check:${m.modelId}:${m.version}`;
export const recordModelCheck = (run: AdminWriter["run"], key: string, m: ModelChecked, by: string): Promise<CommandOutcome<any>> =>
  run(key, "model.check", { modelId: m.modelId, version: m.version }, async (tx) => {
    const { toolCalling, streaming, usageAccounting, contextWindow } = m.capabilities, capabilities = { toolCalling, streaming, usageAccounting, contextWindow };
    await appendEvent(tx, { type: "model.checked", subject: "factory", at: Date.now(), actor: by, cause: key, data: { modelId: m.modelId, provider: m.provider, version: m.version, capabilities } });
    return { modelId: m.modelId, capabilities };
  }, by) as Promise<CommandOutcome<any>>;
