// `packages/workers/src/conversation.ts` — a real, fresh pi-ai conversation for one step (r16 T018/T023/T024/T025, contracts/worker-conversation.md "Opening a turn").
//
// Local types here duplicate the shape of `#durable/types.ts`'s `WorkersApi` port (`TurnInput`/`TurnResult`/`ArtifactRef`/`UnitCheckpoint`/`UnitResult`/`ToolCallLogEntry`) WITHOUT importing it:
// `workers` never imports `durable` (research R2/notes.md T004 — the same port-inversion r13 already uses for `durable`/`lane`). TypeScript's structural typing makes this safe: whoever composes the
// factory (a test harness today, the CLI from T037) assigns this module's `runTurn` to `Services.workers`, and the shapes line up because they are the same shape, declared twice on purpose.
//
// T023 REPLAN (not additive): `runTurn` no longer resolves a whole multi-round tool-use conversation inside one call. Each invocation does AT MOST one of: (a) run the single next pending tool call
// from the model's last reply and commit it, or (b) ask the model for a fresh round and, if it calls tools, run and commit only the FIRST one, queuing the rest as `pending`. Control always returns to
// `unit.ts` as `{kind:"continue", checkpoint}` after a tool call, so `unit.ts` commits that ONE call's result in its own atomic commit before `runTurn` is ever asked to do anything else — a kill between
// two tool calls can only ever lose work that was never committed, exactly CORE-4's existing guarantee, extended to a real generation. `{kind:"done"}` is returned only once the model's reply carries no
// tool calls. The full conversation history (every round's assistant tool-call message and its results) is rebuilt from `checkpoint.toolCalls` on every call — nothing but the checkpoint is trusted.
import { createModels } from "@earendil-works/pi-ai";
import type { AssistantMessage, Context, Message, Model, Tool, ToolCall } from "@earendil-works/pi-ai";
import type { Api } from "@earendil-works/pi-ai";
import { flows } from "#contracts/flow/index.ts";
import type { KilnProvider } from "#lane/kiln-provider.ts";
import type { Readiness } from "#lane/residency.ts";
import { withTierTimeout } from "#lane/timeout.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { createOllamaProvider, createPrivateProvider, modelFor, privateModelFor, remoteProviderFor, RemoteModelNotCataloguedError } from "./provider.ts";
import { bindConversationRole, currentConfig, TierPolicyError, toolsFor } from "./config-roster.ts";
import { resolveInWorkspace, TOOLS, type ToolName } from "./tools.ts";

export type TaskId = number;
export interface ArtifactRef {
  ref: string;
}
export interface ToolCallLogEntry {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  replaySafe: boolean;
  executed: true;
  result: string;
  isError: boolean;
  round: number;
}
export interface UnitCheckpoint {
  phase: "work";
  done: number;
  results: string[];
  started?: true;
  toolCalls?: ToolCallLogEntry[];
  pending?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  round?: number;
  /** r21 (HITL-2, research.md R5) — mirrors #durable/types.ts's own field, structurally. */
  awaitingDecision?: { id: string; name: string; arguments: Record<string, unknown> };
}
export interface UnitResult {
  label: string;
  results: string[];
  /** r21 (GATE-4, research.md R1) — mirrors #durable/types.ts's own field, structurally. */
  verdict?: "approve" | "objection";
  note?: string;
}
export interface TurnInput {
  unit: TaskId;
  role: string;
  model: string;
  workspace: string;
  inputs: ArtifactRef[];
  checkpoint: UnitCheckpoint;
  signal: AbortSignal;
  /** r21 (HITL-1, research.md R4) — mirrors #durable/types.ts's own field, structurally. */
  steerNext?: () => Promise<string | undefined>;
  /** r21 (HITL-2, research.md R5) — mirrors #durable/types.ts's own field, structurally. */
  decisionFor?: (callId: string) => Promise<"allow" | "refuse" | undefined>;
  /** r45 (data-model.md §4, research.md R7): absolute, in-workspace paths a REMOTE judge's `read-file` calls
   * are restricted to — the diff's own touched files, the specification, the design document, and their
   * direct dependents' interfaces (FR-010). Computed by whoever schedules the unit; `workers` never computes
   * it itself. Consulted ONLY when this step's role resolves to `kind: "judge"` AND a remote-pinned model
   * (`isRemoteJudge` below) — a LOCAL judge's `read-file` is completely unrestricted, exactly as today, even
   * if this field happens to be set. When a remote judge's step carries no allowlist at all, egress fails
   * CLOSED (nothing is allowed) rather than open — a caller that forgets to compute one refuses every read
   * rather than silently granting unrestricted access. */
  judgeContextAllowlist?: ReadonlySet<string>;
}
export type TurnResult = { kind: "continue"; checkpoint: UnitCheckpoint } | { kind: "done"; result: UnitResult } | { kind: "awaiting-approval"; checkpoint: UnitCheckpoint; call: { id: string; name: string; arguments: Record<string, unknown> } };

/** r27 — mirrors #durable/types.ts's own `HealthApi` port, structurally, the SAME port-inversion this file's
 * own header already uses for every other durable-shaped type. */
export interface HealthApi {
  shouldHold(feature: string): "pause" | "hold" | null;
  reportBrokenGuarantee(details: { condition: string; subject: string; headline: string; whyItMatters: string; evidence: unknown; directorAction: string | null }): void;
  /** r45 (data-model.md §5/§7, research.md R8/R9): one remote judge request's own recording — requested and
   * served model, provider, cost, and whether they matched — fire-and-forget, the SAME "absent degrades to
   * never acting" discipline `reportBrokenGuarantee` already documents for itself. The real implementation
   * (server-side) both keeps the record and accumulates `cost` toward the single, global remote-judge budget
   * ceiling (FR-020/021), raising its own health signal once reached — `workers` itself tracks no running
   * total and reads no budget configuration. */
  reportRemoteJudgeRequest?(record: { role: string; requestedModel: string; servedModel: string; provider: string; cost: number; mismatch: boolean }): void;
}

/** r16 T024, research R5: the structured, pure-data form of what a resumed conversation is told. `null` exactly when there is nothing to report (spec Edge Cases: "no interruption notice is needed or given"). */
export interface InterruptionNotice {
  lines: Array<{ name: string; arguments: Record<string, unknown>; alreadyExecuted: boolean }>;
}

export class UnknownToolCallError extends Error {
  override name = "UnknownToolCallError";
}

/** r16 T032, contracts/worker-conversation.md "Readiness refusal", FR-040/041. */
export class CapabilityRefused extends Error {
  override name = "CapabilityRefused";
}

/** r45 (research.md R10, FR-022): a pinned remote judge's own provider/network is unreachable for this one
 * call. Propagates through `unit.ts`'s existing uncaught-error → `unit.failed` path, unchanged — never a
 * fallback to a different model or provider, never a silent retry loop of this function's own making. */
export class RemoteJudgeUnreachableError extends Error {
  override name = "RemoteJudgeUnreachableError";
}

/** r45 (data-model.md §6, research.md R8, FR-031): a remote judge's response named a `responseModel`
 * different from the one pinned. The broken guarantee is already reported by the time this is thrown
 * (`callModel`'s own call site) — this throw is what makes sure that response's verdict is NEVER used to
 * settle the gate: it propagates through the existing uncaught-error → `unit.failed` path, exactly like
 * `RemoteJudgeUnreachableError`, rather than reaching `runTurn`'s own tool-call/verdict handling at all. */
export class RemoteJudgeModelMismatchError extends Error {
  override name = "RemoteJudgeModelMismatchError";
}

/** r16 T032: the exact contract signature (contracts/worker-conversation.md) — a pure guard over an ALREADY-PROBED `Readiness`; the probing itself happens fresh in `callModel` (T033), never cached here. */
export function requireCapability(model: Model<"openai-completions">, need: "toolCalling" | "streaming", readiness: Readiness): void {
  if (!readiness[need]) throw new CapabilityRefused(`"${model.id}" does not support ${need}, required by this role — refused before any conversation opened`);
}

// r23 (T040 finding): a round-trip budget shared by every role, not just the two-tool proof it was first
// sized for. The keeper's own ingest conversation — read the new raw source, read index.md, read any
// existing page it might contradict, write one or more pages, write index.md, THEN a final plain-text
// summary turn — routinely needs more than 4 rounds; a real run hit "[tool-round budget exhausted]" before
// ever reaching its own final answer, confirmed by `knowledge/keeper.ts`'s new `finalAnswer` extraction
// surfacing this exact message instead of swallowing it as an opaque parse failure. Bumped generously; still
// a real ceiling against a genuinely runaway conversation, never removed.
const MAX_TOOL_ROUNDS = 20;
/** r21 (GATE-4, research.md R1): never run through the ordinary tool-result path — its call becomes the unit's own terminal result. */
const VERDICT_TOOL = "submit-verdict";
const DEFAULT_CONTEXT_WINDOW = 131_072; // used only when no `probe` is configured (most unit tests); T033 wires the real probed value in whenever one is

/** Deterministic per the spec's own test (WORK-5, FR-005): the same (unit, step) pair always yields the same id — a redone call after a kill reuses it, never mints a new one. */
export function requestIdFor(unit: TaskId, step: number, attempt = 0): string {
  return `unit:${unit}:step:${step}:attempt:${attempt}`;
}

interface RemoteBinding {
  piProviderId: "anthropic" | "openrouter";
  vendorModelId: string;
}

/** r45 (data-model.md §2, research.md R1): looks up `modelId` in whatever `kiln.config/` tree
 * `config-roster.ts`'s `loadConfigRoster` last loaded into this process, for a remote-pinned entry (one
 * naming `providers`, never `provider`). Returns `undefined` — "local, today's Ollama path" — both when the
 * entry is genuinely local AND when no config roster has ever been loaded (most unit tests never call
 * `loadConfigRoster`): absence of a loaded tree is never itself treated as a remote refusal, only as nothing
 * to resolve here, so an existing caller that never touches config stays completely unaffected. Only the
 * PRIMARY (first) provider entry is used — a second, fallback-of-the-same-model entry (FR-005) is read and
 * validated by `checkModel` but not yet dispatched to automatically; a flagged limitation, not a silent gap. */
function resolveRemoteBinding(modelId: string): RemoteBinding | undefined {
  let config: ReturnType<typeof currentConfig>;
  try {
    config = currentConfig();
  } catch {
    return undefined;
  }
  const entry = config.models.get(modelId);
  if (!entry || !Array.isArray(entry.providers) || entry.providers.length === 0) return undefined;
  const primary = entry.providers[0] as { name?: unknown; modelId?: unknown };
  if (typeof primary.name !== "string" || typeof primary.modelId !== "string") return undefined;
  const provider = config.providers.get(primary.name);
  if (!provider || (provider.type !== "anthropic" && provider.type !== "openrouter")) return undefined;
  return { piProviderId: provider.type, vendorModelId: primary.modelId };
}

interface PrivateBinding {
  endpoint: string;
  credentials: string;
  contextWindow: number;
}

/** r33 (T014/T026, data-model.md §1, research.md R1): the `private`-locality counterpart to
 * `resolveRemoteBinding` above — a model entry bound through the SINGULAR `provider` field (the same shape
 * Ollama uses, never `providers`) naming a `type: "openai-compatible"` provider. Like that function, absence
 * (no such entry, no loaded roster, or a `provider` of any other type — including Ollama's own `"ollama"`)
 * is "nothing to resolve here", never a refusal; the Ollama branch in `callModel` stays the fallback. */
function resolvePrivateBinding(modelId: string): PrivateBinding | undefined {
  let config: ReturnType<typeof currentConfig>;
  try {
    config = currentConfig();
  } catch {
    return undefined;
  }
  const entry = config.models.get(modelId);
  if (!entry || typeof entry.provider !== "string") return undefined;
  const provider = config.providers.get(entry.provider);
  if (!provider || provider.type !== "openai-compatible") return undefined;
  if (typeof provider.endpoint !== "string" || typeof provider.credentials !== "string") return undefined;
  const contextWindow = entry.capabilities?.contextWindow;
  if (typeof contextWindow !== "number") return undefined;
  return { endpoint: provider.endpoint, credentials: provider.credentials, contextWindow };
}

function isToolCall(c: AssistantMessage["content"][number]): c is ToolCall {
  return (c as ToolCall).type === "toolCall";
}

function toPiTool(decl: (typeof TOOLS)[ToolName]): Tool {
  // `Tool.parameters` is typebox's `TSchema` — an EMPTY interface (confirmed by reading typebox's own .d.mts), so a
  // plain JSON-schema object is structurally assignable without a builder call or a cast.
  return { name: decl.name, description: `KILN's ${decl.name} tool`, parameters: decl.schema };
}

/** Pure function of the checkpoint's log (T024, research R5): `null` when there is nothing logged yet, never a notice with no content. */
export function buildInterruptionNotice(toolCalls: readonly ToolCallLogEntry[] | undefined): InterruptionNotice | null {
  if (!toolCalls || toolCalls.length === 0) return null;
  return { lines: toolCalls.map((e) => ({ name: e.name, arguments: e.arguments, alreadyExecuted: !e.replaySafe })) };
}

/** r21 (GATE-4, research.md R1): a judge's call to `submit-verdict` is intercepted before it ever reaches the generic tool-execution path. */
function verdictResult(role: string, priorResults: string[], args: Record<string, unknown>): TurnResult {
  const verdict = args.verdict as "approve" | "objection";
  const note = args.note as string | undefined;
  return { kind: "done", result: { label: role, results: [...priorResults, note ?? verdict], verdict, note } };
}

/** r45 (research.md R7, FR-001/003): whether `input`'s step is a judge role resolved to a remote-pinned
 * model — the ONLY condition under which the judge-context egress check below applies at all. */
function isRemoteJudge(input: Pick<TurnInput, "role" | "model">): boolean {
  let config: ReturnType<typeof currentConfig>;
  try {
    config = currentConfig();
  } catch {
    return false;
  }
  return config.roles.get(input.role)?.kind === "judge" && resolveRemoteBinding(input.model) !== undefined;
}

/**
 * r45 (data-model.md §4, research.md R7, FR-010/011/012): a REMOTE judge's `read-file` call, restricted to
 * `input.judgeContextAllowlist` (absent treated as empty — fail closed, never open) and the existing
 * secret-scan. A violation refuses the call outright (`isError: true`, naming why) — never trims or
 * redacts-and-returns-the-rest; the tool's own real content is read only far enough to check it, never
 * returned when either check fails.
 */
async function readFileForRemoteJudge(
  decl: { run(args: Record<string, unknown>, ctx: { workspace: string }): Promise<{ content: string; isError: boolean }> },
  call: { arguments: Record<string, unknown> },
  input: Pick<TurnInput, "workspace" | "judgeContextAllowlist">,
): Promise<{ content: string; isError: boolean }> {
  let abs: string;
  try {
    abs = resolveInWorkspace(input.workspace, call.arguments.path as string);
  } catch (e) {
    return { content: (e as Error).message, isError: true };
  }
  const allowlist = input.judgeContextAllowlist ?? new Set<string>();
  if (!allowlist.has(abs)) {
    return { content: `judge-context egress refused: "${abs}" is outside this judge's allowed context (diff, specification, design, and their direct dependents — FR-010)`, isError: true };
  }
  const result = await decl.run(call.arguments, { workspace: input.workspace });
  if (result.isError) return result;
  const match = findSecretLike(result.content);
  if (match) {
    return { content: `judge-context egress refused: "${abs}" appears to contain secret material (${match.pattern}) — withheld, never partially returned (FR-012)`, isError: true };
  }
  return result;
}

/**
 * r21 (HITL-2, research.md R5): for a `risky: true` tool with no decision yet, pauses instead of executing;
 * `decisionFor` is `unit.ts`'s own durable read (`workers` cannot read `kiln.risky-decision` itself). A
 * refused call never executes — the model is told plainly, never told it ran.
 */
async function executeOrPause(
  decl: { risky: boolean; replaySafe: boolean; run(args: Record<string, unknown>, ctx: { workspace: string }): Promise<{ content: string; isError: boolean }> },
  call: { id: string; name: string; arguments: Record<string, unknown> },
  input: Pick<TurnInput, "workspace" | "role" | "model" | "judgeContextAllowlist" | "decisionFor">,
  round: number,
): Promise<ToolCallLogEntry | "pause"> {
  let allowed = true;
  if (decl.risky) {
    const decision = await input.decisionFor?.(call.id);
    if (!decision) return "pause";
    allowed = decision === "allow";
  }
  let res: { content: string; isError: boolean };
  if (!allowed) {
    res = { content: "refused by a person before it ran", isError: true };
  } else if (call.name === "read-file" && isRemoteJudge(input)) {
    res = await readFileForRemoteJudge(decl, call, input);
  } else {
    res = await decl.run(call.arguments, { workspace: input.workspace });
  }
  return { id: call.id, name: call.name, arguments: call.arguments, replaySafe: decl.replaySafe, executed: true, result: res.content, isError: res.isError, round };
}

function renderInterruptionNotice(notice: InterruptionNotice): Message {
  const lines = notice.lines.map((l) => {
    const tail = l.alreadyExecuted ? "ALREADY EXECUTED. Do not call it again with the same effect." : "already ran; its result is in your history above.";
    return `- ${l.name}(${JSON.stringify(l.arguments)}) — ${tail}`;
  });
  return { role: "user", content: `You were interrupted before this step finished. Here is what already happened:\n${lines.join("\n")}\nContinue from here.`, timestamp: Date.now() };
}

/** Rebuilds the WHOLE message history from the checkpoint alone — nothing else is trusted (research R4). Grouped by `round` so a round's assistant message carries exactly the tool calls the model made in that one reply, in order. */
function buildMessages(input: TurnInput): Message[] {
  const inputLines = input.inputs.length > 0 ? `\nInputs:\n${input.inputs.map((i) => `- ${i.ref}`).join("\n")}` : "";
  const messages: Message[] = [{ role: "user", content: `Complete this step.${inputLines}`, timestamp: Date.now() }];
  const log = input.checkpoint.toolCalls ?? [];
  const notice = buildInterruptionNotice(log);
  if (notice) messages.push(renderInterruptionNotice(notice));
  const byRound = new Map<number, ToolCallLogEntry[]>();
  for (const e of log) {
    const arr = byRound.get(e.round) ?? [];
    arr.push(e);
    byRound.set(e.round, arr);
  }
  for (const r of [...byRound.keys()].sort((a, b) => a - b)) {
    const entries = byRound.get(r)!;
    messages.push({
      role: "assistant",
      content: entries.map((e) => ({ type: "toolCall" as const, id: e.id, name: e.name, arguments: e.arguments })),
      api: "openai-completions",
      provider: "kiln-ollama",
      model: input.model,
      timestamp: Date.now(),
    });
    for (const e of entries) {
      messages.push({ role: "toolResult", toolCallId: e.id, toolName: e.name, content: [{ type: "text", text: e.result }], isError: e.isError, timestamp: Date.now() });
    }
  }
  return messages;
}

export interface WorkersConfig {
  kilnProvider: KilnProvider;
  port?: number;
  /** Used only when no `probe` is configured below — most unit tests have no real Ollama to probe against. */
  defaultContextWindow?: number;
  /**
   * r16 T032/T033, FR-040/041/042: a fresh readiness probe, called ONCE PER `runTurn` INVOCATION (never cached
   * across calls — this IS what "re-checked at the moment a model is actually requested to become resident" means
   * at this layer: there is nothing stored to go stale, because nothing is ever stored). Deliberately NOT built
   * into `residency.ts`'s `load()` itself (see notes.md's T033 entry for why): residency has no concept of a
   * role's required capability, and `load()`'s own existing model-size lookup already independently re-verifies
   * the model exists at every call. Typically `(model) => residency.probe(model)` in production; absent in most
   * unit tests, which don't exercise capability refusal or the real context window.
   */
  probe?: (model: string) => Promise<Readiness>;
  /**
   * TEST-ONLY injection: replaces the real `models.complete` call with a fake one, so `conversation.test.ts` can run
   * with no live Ollama (T018's own requirement) while still exercising the real `bindConversationRole`/`toolsFor`
   * guards, the real `requestThroughLane` lease logic, and the real tool-execution loop around it. Absent in
   * production, where `createOllamaProvider` is the only path to a model (research R2/R9).
   */
  complete?: (model: Model<Api>, context: Context, options: { signal: AbortSignal; metadata: Record<string, unknown> }) => Promise<AssistantMessage>;
  /** TEST-ONLY injection (T025): replaces the role's roster `timeoutMs` so a timeout proof does not have to wait for a real 120s/180s tier timeout. Absent in production. */
  timeoutMsOverride?: number;
  /** r27 (OBS-5, "judge off the strongest model"): reports a `TierPolicyError` refusal from `bindConversationRole` below, by name, before it propagates. Absent means the report is simply never recorded — the same "absent degrades to never acting" discipline every other optional port documents for itself. */
  health?: HealthApi;
}

export function createWorkers(config: WorkersConfig): { runTurn(input: TurnInput): Promise<TurnResult> } {
  const models = createModels();
  models.setProvider(createOllamaProvider({ port: config.port }));
  // r45 (research.md R1): registered whenever the loaded config roster declares a provider of that type —
  // harmless/idempotent (`setProvider` upserts by provider.id) when called more than once, and a no-op when
  // no config roster has been loaded at all (most unit tests), leaving every existing caller unaffected.
  try {
    for (const provider of currentConfig().providers.values()) {
      if (provider.type === "anthropic" || provider.type === "openrouter") models.setProvider(remoteProviderFor(provider.type));
      // r33 (T014/T026): registered under the one fixed `PRIVATE_PROVIDER_ID` (provider.ts) — a SECOND
      // `openai-compatible` provider in the same workshop would have its credential-resolution closure
      // overwritten by whichever is registered last (`setProvider` upserts by id); a narrow, documented
      // limitation, not a silent one, parallel to `resolveRemoteBinding`'s own "only providers[0] dispatches
      // automatically" — no fixture or test configures two private providers today.
      else if (provider.type === "openai-compatible" && typeof provider.endpoint === "string" && typeof provider.credentials === "string") {
        models.setProvider(createPrivateProvider({ endpoint: provider.endpoint, credentials: provider.credentials }));
      }
    }
  } catch {
    // no config roster loaded — local-only, today's behavior.
  }
  const complete = config.complete ?? ((m, c, o) => models.complete(m, c, o));
  const defaultContextWindow = config.defaultContextWindow ?? DEFAULT_CONTEXT_WINDOW;

  async function callModel(input: TurnInput, timeoutMs: number, systemPrompt: string, requestId: string, messages: Message[], tools: Tool[]): Promise<AssistantMessage> {
    const remote = resolveRemoteBinding(input.model);
    const privateBinding = remote ? undefined : resolvePrivateBinding(input.model);
    let model: Model<Api>;
    if (remote) {
      // r45 (research.md R1/R5): no readiness probe here at all — a remote model is not a local VRAM
      // resource that gets loaded/unloaded, and the judge's own tool-calling/streaming capability was
      // already confirmed, offline, by `checkJudgeTier`'s static gate before this role was ever bindable
      // (record/src/config/judge-tier.ts) — there is nothing fresh to re-probe per round the way Ollama's
      // residency needs.
      const found = models.getModel(remote.piProviderId, remote.vendorModelId);
      if (!found) {
        throw new RemoteModelNotCataloguedError(
          `"${remote.vendorModelId}" is not in the installed pi-ai catalog for provider "${remote.piProviderId}" — a remote judge needs a model this row's installed pi-ai version already knows about`,
        );
      }
      model = found;
    } else if (privateBinding) {
      // r33 (T014/T026): a self-hosted `openai-compatible` endpoint has no vendor catalog (same reason Ollama's
      // own branch below constructs a `Model` directly, never through `models.getModel`) and is, like `remote`
      // above, not a local VRAM resource a residency probe applies to — its last recorded capability (`kiln
      // check model`, the SAME offline-trusted mechanism `remote` relies on) is all there is to go on.
      model = privateModelFor(input.model, { endpoint: privateBinding.endpoint, contextWindow: privateBinding.contextWindow });
    } else {
      // T033: probed fresh, this call, from whatever is ACTUALLY installed right now — never a value kept from an
      // earlier probe or an earlier round of this same conversation. A model removed or downgraded between two
      // rounds of one step is caught HERE, at the next round's own request, not assumed still valid from round 1.
      const readiness = config.probe ? await config.probe(input.model) : undefined;
      const contextWindow = readiness?.contextWindow || defaultContextWindow;
      // Found at code review, fixed: `port` was never passed through, so every real call silently targeted Ollama's
      // default port (11434) even when `config.port`/`KILN_OLLAMA_PORT` named a different one — residency's load/
      // unload/probe calls (which do take `port`) would agree with each other while the actual generation went
      // somewhere else entirely. On this host's default configuration this never manifested (both are 11434).
      model = modelFor(input.model, { contextWindow, port: config.port });
      if (readiness) {
        // FR-040/041: refused before any pi-ai call, not discovered mid-generation. `complete()` always streams
        // under the hood (`Models.complete` is `stream(...).result()` in the pinned library), so streaming is
        // required exactly as much as tool-calling is when tools are offered — checked unconditionally, not only
        // for a tool-using round.
        requireCapability(model as Model<"openai-completions">, "streaming", readiness);
        if (tools.length > 0) requireCapability(model as Model<"openai-completions">, "toolCalling", readiness);
      }
    }
    const context: Context = { systemPrompt, messages, tools };
    const reply = await config.kilnProvider.requestThroughLane({
      step: input.unit,
      model: input.model,
      signal: input.signal,
      cause: `task:${input.unit}`,
      // R6/FR-006-008: the generation races the role's tier timeout, composed with the caller's own signal (a factory
      // close still wins). On expiry this throws GenerationTimeoutError — unit.ts's existing failure path (release the
      // lane, let the uncaught error become the task's own `unit.failed` outcome) handles it with no special case; the
      // timeout only ever ends this ONE step, never the gate it belongs to (constitution V).
      call: () =>
        withTierTimeout(timeoutMs, input.signal, async (signal) => {
          try {
            return await complete(model, context, { signal, metadata: { requestId } });
          } catch (e) {
            // r45 (research.md R10, FR-022): a remote judge's own unreachable provider/network fails THIS
            // step, named why, through the existing uncaught-error path — never a fallback, never a retry
            // loop of this function's own making. A LOCAL call's own failure is unchanged (rethrown as-is).
            if (remote) throw new RemoteJudgeUnreachableError(`judge bound to remote model "${input.model}" (${remote.piProviderId}/${remote.vendorModelId}) is unreachable: ${e instanceof Error ? e.message : String(e)}`);
            throw e;
          }
        }),
    });
    if (remote) {
      // r45 (data-model.md §5/§6, research.md R8, FR-030/031): every remote judge request is recorded —
      // requested/served model, provider, cost — and a served-model mismatch is reported as a broken
      // guarantee and discards this reply by throwing, before it ever reaches `runTurn`'s own tool-call/
      // verdict handling.
      const servedModel = reply.responseModel ?? reply.model;
      const mismatch = servedModel !== remote.vendorModelId;
      config.health?.reportRemoteJudgeRequest?.({
        role: input.role,
        requestedModel: remote.vendorModelId,
        servedModel,
        provider: reply.provider,
        cost: reply.usage.cost.total,
        mismatch,
      });
      if (mismatch) {
        config.health?.reportBrokenGuarantee({
          condition: "judge-served-model-mismatch",
          subject: `role:${input.role}`,
          headline: `role "${input.role}" was served "${servedModel}", not the pinned "${remote.vendorModelId}"`,
          whyItMatters: `a remote judge's verdict is only trustworthy against the model actually pinned for it (FR-002/031) — this response cannot settle the gate`,
          evidence: { role: input.role, requestedModel: remote.vendorModelId, servedModel, provider: reply.provider },
          directorAction: null,
        });
        throw new RemoteJudgeModelMismatchError(`judge "${input.role}" was served "${servedModel}" instead of the pinned "${remote.vendorModelId}" — this response is discarded, never used to settle the gate`);
      }
    }
    return reply;
  }

  return {
    async runTurn(input: TurnInput): Promise<TurnResult> {
      let bound: ReturnType<typeof bindConversationRole>;
      try {
        bound = bindConversationRole(input.role, flows.v2.roster); // throws BEFORE any pi-ai call (constitution II, T015)
      } catch (e) {
        if (e instanceof TierPolicyError) {
          config.health?.reportBrokenGuarantee({
            condition: "judge-off-strongest",
            subject: `role:${input.role}`,
            headline: `role "${input.role}" was bound to a tier weaker than "strongest"`,
            whyItMatters: e.message,
            evidence: { role: input.role },
            directorAction: null,
          });
        }
        throw e;
      }
      const toolDecls = toolsFor(input.role); // throws on an undeclared tool name, before any pi-ai call (T008)
      const timeoutMs = config.timeoutMsOverride ?? bound.timeoutMs;
      const priorResults = (input.checkpoint.toolCalls ?? []).map((e) => `${e.name}: ${e.result}`);

      // 0) resuming after a risky-call decision landed (research.md R5) — the SAME call, never a fresh one.
      if (input.checkpoint.awaitingDecision) {
        const call = input.checkpoint.awaitingDecision;
        const decl = toolDecls.find((d) => d.name === call.name);
        if (!decl) throw new UnknownToolCallError(`the model called "${call.name}", which is not in "${input.role}"'s declared tools`);
        const resolved = await executeOrPause(decl, call, input, input.checkpoint.round ?? 0);
        if (resolved === "pause") return { kind: "awaiting-approval", checkpoint: input.checkpoint, call };
        const { awaitingDecision: _drop, ...rest } = input.checkpoint;
        return { kind: "continue", checkpoint: { ...rest, toolCalls: [...(input.checkpoint.toolCalls ?? []), resolved] } };
      }

      // 1) a tool call the model already asked for, not yet run — execute exactly one, commit, return. No model call here.
      const pending = input.checkpoint.pending ?? [];
      if (pending.length > 0) {
        const [next, ...rest] = pending;
        if (next.name === VERDICT_TOOL) return verdictResult(input.role, priorResults, next.arguments);
        const decl = toolDecls.find((d) => d.name === next.name);
        if (!decl) throw new UnknownToolCallError(`the model called "${next.name}", which is not in "${input.role}"'s declared tools`);
        const round = input.checkpoint.round ?? 0;
        const resolved = await executeOrPause(decl, next, input, round);
        if (resolved === "pause") return { kind: "awaiting-approval", checkpoint: { ...input.checkpoint, pending: rest.length > 0 ? rest : undefined }, call: next };
        return { kind: "continue", checkpoint: { ...input.checkpoint, toolCalls: [...(input.checkpoint.toolCalls ?? []), resolved], pending: rest.length > 0 ? rest : undefined } };
      }

      // 2) nothing pending: ask the model for a fresh round, bounded so a model that never stops calling tools cannot loop forever.
      const round = (input.checkpoint.round ?? -1) + 1;
      if (round >= MAX_TOOL_ROUNDS) return { kind: "done", result: { label: input.role, results: [...priorResults, "[tool-round budget exhausted]"] } };

      const piTools = toolDecls.map(toPiTool);
      const messages = buildMessages(input);
      // r21 (HITL-1, research.md R4): a queued steering message is popped and prepended as a real user-turn
      // message, exactly once, before the model's next round — never mid-tool-call (branches 0/1 above never reach here).
      const steer = await input.steerNext?.();
      if (steer) messages.push({ role: "user", content: steer, timestamp: Date.now() });
      const requestId = requestIdFor(input.unit, input.checkpoint.done, round);
      const reply = await callModel(input, timeoutMs, bound.systemPrompt, requestId, messages, piTools);
      const calls = reply.content.filter(isToolCall);
      if (calls.length === 0) {
        const text = reply.content.filter((c) => "text" in c).map((c) => (c as { text: string }).text).join("");
        return { kind: "done", result: { label: input.role, results: [...priorResults, text] } };
      }

      const [first, ...rest] = calls;
      if (first.name === VERDICT_TOOL) return verdictResult(input.role, priorResults, first.arguments);
      const decl = toolDecls.find((d) => d.name === first.name);
      if (!decl) throw new UnknownToolCallError(`the model called "${first.name}", which is not in "${input.role}"'s declared tools`);
      const newPending = rest.length > 0 ? rest.map((c): { id: string; name: string; arguments: Record<string, unknown> } => ({ id: c.id, name: c.name, arguments: c.arguments })) : undefined;
      const call = { id: first.id, name: first.name, arguments: first.arguments };
      const resolved = await executeOrPause(decl, call, input, round);
      if (resolved === "pause") return { kind: "awaiting-approval", checkpoint: { ...input.checkpoint, pending: newPending, round }, call };
      return { kind: "continue", checkpoint: { ...input.checkpoint, toolCalls: [...(input.checkpoint.toolCalls ?? []), resolved], pending: newPending, round } };
    },
  };
}
