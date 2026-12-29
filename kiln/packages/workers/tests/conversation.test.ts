// r16 T018/T020/T023/T024/T025 — `runTurn`: a fresh pi-ai conversation per call, offered exactly the role's declared
// tools, seeded with explicit references (never raw text), run through the KILN provider's lease logic, with a
// deterministic per-(unit,step) requestId. Since T023, `runTurn` returns `{kind:"continue"}` after EACH tool call —
// never the whole conversation at once — so a caller drives it to completion by feeding the returned checkpoint back
// in; `runToCompletion` below is exactly that loop, standing in for what `unit.ts` really does one commit at a time.
// Mocked `complete` and a trivial `kilnProvider` (no live Ollama, T018's own requirement) — the real
// `bindConversationRole`/`toolsFor` guards and the real tool-execution loop run unmocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AssistantMessage, Context, Model } from "@earendil-works/pi-ai";
import type { KilnProvider, ProviderRequest } from "#lane/kiln-provider.ts";
import type { Readiness } from "#lane/residency.ts";
import { GenerationTimeoutError } from "#lane/timeout.ts";
import type { LaneApi } from "#durable/types.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { checkEgress, buildInterruptionNotice, createWorkers, leftText, EgressBlockedError, heldBackFor, ReplyTooLongError, whyNotAsked, RemoteJudgeModelMismatchError, RemoteJudgeUnreachableError, requestIdFor, type TurnInput, type TurnResult, type UnitResult } from "#workers/conversation.ts";
import { loadConfigRoster, TierPolicyError, UnknownRoleError } from "#workers/config-roster.ts";
import { PRIVATE_PROVIDER_ID } from "#workers/provider.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { probeWorkModel, skipOption } from "../../../tests/live-gate.ts";

// r17 T028: `bindConversationRole`/`toolsFor` now resolve against a real, checked `kiln.config/` tree instead of
// `roster.ts`'s own hardcoded PROVISIONAL_ROSTER — every test below needs one loaded once, up front, before any
// of them calls `runTurn` (data-model.md §5's "read once per process start").
loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), v2.roster);

function withWorkspace(fn: (workspace: string) => Promise<void> | void) {
  const workspace = mkdtempSync(join(tmpdir(), "kiln-conversation-"));
  return Promise.resolve(fn(workspace)).finally(() => rmSync(workspace, { recursive: true, force: true }));
}

/** Bypasses the real lane entirely — the step is assumed to already hold whatever lease it needs. */
const passthroughKilnProvider: KilnProvider = { requestThroughLane: <T>(req: ProviderRequest<T>) => req.call() };

// r45: a remote-judge test passes `overrides` naming the SAME model/provider the test itself binds to (e.g.
// `{ model: "claude-opus-5-5", provider: "anthropic" }`) — otherwise callModel's own served-model-mismatch
// check (FR-031) would trip on every one of these fakes' default "fake-model"/"kiln-ollama" values.
function textReply(text: string, overrides: Partial<AssistantMessage> = {}): AssistantMessage {
  return { role: "assistant", content: [{ type: "text", text }], api: "openai-completions", provider: "kiln-ollama", model: "fake-model", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "stop", timestamp: Date.now(), ...overrides };
}

function toolCallReply(name: string, args: Record<string, unknown>, id = "call-1", overrides: Partial<AssistantMessage> = {}): AssistantMessage {
  return { role: "assistant", content: [{ type: "toolCall", id, name, arguments: args }], api: "openai-completions", provider: "kiln-ollama", model: "fake-model", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "toolUse", timestamp: Date.now(), ...overrides };
}

function multiToolCallReply(calls: Array<{ name: string; args: Record<string, unknown>; id: string }>): AssistantMessage {
  return {
    role: "assistant",
    content: calls.map((c) => ({ type: "toolCall" as const, id: c.id, name: c.name, arguments: c.args })),
    api: "openai-completions", provider: "kiln-ollama", model: "fake-model",
    usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
    stopReason: "toolUse", timestamp: Date.now(),
  };
}

function baseInput(overrides: Partial<TurnInput> = {}, workspace = "/tmp"): TurnInput {
  return {
    unit: 1,
    role: "worker",
    model: "fake-model",
    workspace,
    inputs: [],
    checkpoint: { phase: "work", done: 0, results: [] },
    signal: new AbortController().signal,
    ...overrides,
  };
}

/** Drives `runTurn` to completion exactly the way `unit.ts` really does: one call per commit, feeding the returned checkpoint back in. Caps iterations so a wrong implementation fails fast instead of hanging. */
async function runToCompletion(workers: { runTurn(input: TurnInput): Promise<TurnResult> }, input: TurnInput, maxCalls = 20): Promise<{ result: UnitResult; calls: number }> {
  let checkpoint = input.checkpoint;
  for (let calls = 1; calls <= maxCalls; calls++) {
    const turn = await workers.runTurn({ ...input, checkpoint });
    if (turn.kind === "done") return { result: turn.result, calls };
    checkpoint = turn.checkpoint;
  }
  throw new Error(`runToCompletion: still not done after ${maxCalls} calls`);
}

test("a fresh Context is built per call, never reused across steps (FR-001)", () =>
  withWorkspace(async (workspace) => {
    const seen: Context[] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (_m, context) => { seen.push(context); return textReply("done"); },
    });
    await workers.runTurn(baseInput({ unit: 1, checkpoint: { phase: "work", done: 0, results: [] } }, workspace));
    await workers.runTurn(baseInput({ unit: 2, checkpoint: { phase: "work", done: 0, results: [] } }, workspace));
    assert.equal(seen.length, 2);
    assert.notEqual(seen[0], seen[1], "each call must build its own Context object, never reuse one across steps");
  }));

test("a local model is told not to think only where a step asks for that (r60 T037)", () =>
  withWorkspace(async (workspace) => {
    const sent: unknown[] = [];
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, _c, o) => { sent.push(o.onPayload?.({ model: "m" })); return textReply("done"); } });
    await workers.runTurn(baseInput({ unthinking: true }, workspace));
    await workers.runTurn(baseInput({}, workspace));
    assert.deepEqual(sent, [{ model: "m", reasoning_effort: "none" }, undefined]);
  }));

test("the offered tools are exactly toolsFor's result and nothing more (FR-005)", () =>
  withWorkspace(async (workspace) => {
    let offered: Context["tools"];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (_m, context) => { offered = context.tools; return textReply("done"); },
    });
    await workers.runTurn(baseInput({ role: "code-reviewer" }, workspace)); // code-reviewer declares only read-file
    assert.deepEqual(offered?.map((t) => t.name).sort(), ["read-file"]);
  }));

test("explicit inputs are recorded as references only — the message never carries raw artifact text", () =>
  withWorkspace(async (workspace) => {
    let sentText = "";
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (_m, context) => {
        const first = context.messages[0];
        sentText = typeof first.content === "string" ? first.content : JSON.stringify(first.content);
        return textReply("done");
      },
    });
    await workers.runTurn(baseInput({ inputs: [{ ref: "secret-plan.md" }] }, workspace));
    assert.match(sentText, /secret-plan\.md/);
    assert.doesNotMatch(sentText, /top-secret-content-that-must-never-be-inlined/);
  }));

test("a model turn with no tool calls finishes done, with its text in the result", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => textReply("all set") });
    const { result, calls } = await runToCompletion(workers, baseInput({}, workspace));
    assert.ok(result.results.includes("all set"));
    assert.equal(calls, 1, "no tool calls: done on the first call");
  }));

test("a model turn that calls a real tool actually runs it, then finishes done — across two runTurn calls, not one (T023)", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "notes.md"), "hello from the workspace");
    let round = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => {
        round += 1;
        return round === 1 ? toolCallReply("read-file", { path: "notes.md" }) : textReply("read it, done");
      },
    });
    const first = await workers.runTurn(baseInput({}, workspace));
    assert.equal(first.kind, "continue", "the tool call's result commits on its own — runTurn must not finalize in the same call that ran it");
    if (first.kind !== "continue") return;
    assert.equal(first.checkpoint.toolCalls?.length, 1);
    assert.equal(first.checkpoint.toolCalls?.[0].name, "read-file");
    assert.equal(first.checkpoint.toolCalls?.[0].replaySafe, true);

    const second = await workers.runTurn({ ...baseInput({}, workspace), checkpoint: first.checkpoint });
    assert.equal(second.kind, "done");
    if (second.kind === "done") {
      assert.ok(second.result.results.some((r) => r.includes("hello from the workspace")), "the tool's real result must appear in the step's results");
      assert.ok(second.result.results.includes("read it, done"));
    }
  }));

test("r31 (BROWN-3): an out-of-territory write-file call pauses even though write-file's own static risky flag is false", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("write-file", { path: "outside/territory.ts", content: "x" }),
    });
    const decided: string[] = [];
    const turn = await workers.runTurn(baseInput({ isOutsideTerritory: () => true, decisionFor: async (callId) => { decided.push(callId); return undefined; } }, workspace));
    assert.equal(turn.kind, "awaiting-approval", "a write-file call outside territory pauses, despite write-file's own declared risky: false");
    assert.deepEqual(decided, ["call-1"]);
  }));

test("r63 T048: the call that waits for a person is kept: a yes runs it, a no goes back to the model, also when it was not the first of its reply", () =>
  withWorkspace(async (workspace) => {
    for (const several of [false, true]) for (const decision of ["allow", "refuse"] as const) {
      const file = `outside-${several}-${decision}.ts`, reply = multiToolCallReply([...(several ? [{ name: "write-file", args: { path: "own.ts", content: "x" }, id: "call-0" }] : []), { name: "write-file", args: { path: file, content: "x" }, id: "call-1" }]);
      const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => reply }), base = { isOutsideTerritory: (_t: string, a: Record<string, unknown>) => a.path === file };
      let turn = await workers.runTurn(baseInput(base, workspace)); if (several) { assert.ok(turn.kind === "continue"); turn = await workers.runTurn(baseInput({ ...base, checkpoint: turn.checkpoint }, workspace)); }
      assert.ok(turn.kind === "awaiting-approval"); assert.equal(turn.checkpoint.awaitingDecision?.id, "call-1"); assert.equal(existsSync(join(workspace, file)), false);
      const then = await workers.runTurn(baseInput({ ...base, checkpoint: turn.checkpoint, decisionFor: async () => decision }, workspace)); assert.ok(then.kind === "continue"); assert.equal(then.checkpoint.awaitingDecision, undefined); assert.equal(existsSync(join(workspace, file)), decision === "allow"); if (decision === "refuse") assert.match(then.checkpoint.toolCalls!.at(-1)!.result, /refused by a person/);
    }
  }));

test("r63 T048: a step that writes a document is refused another file at once, with the names of its own, and nobody is asked", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => toolCallReply("write-file", { path: "tasks.md", content: "x" }) });
    const turn = await workers.runTurn(baseInput({ isOutsideTerritory: () => true, writesOnly: ["plan.md"], decisionFor: async () => assert.fail("nobody is asked") }, workspace));
    assert.ok(turn.kind === "continue"); assert.match(turn.checkpoint.toolCalls!.at(-1)!.result, /may write only plan\.md/); assert.equal(existsSync(join(workspace, "tasks.md")), false);
  }));

test("r31 (BROWN-3): an in-territory write-file call never pauses for isOutsideTerritory", () =>
  withWorkspace(async (workspace) => {
    let round = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => {
        round += 1;
        return round === 1 ? toolCallReply("write-file", { path: "inside/territory.ts", content: "x" }) : textReply("done");
      },
    });
    const first = await workers.runTurn(baseInput({ isOutsideTerritory: () => false }, workspace));
    assert.equal(first.kind, "continue", "an in-territory write executes immediately, never pausing");
  }));

test("r31 (BROWN-3): a second out-of-territory call on the same unit pauses again, never reusing an earlier allowance", () =>
  withWorkspace(async (workspace) => {
    let round = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => {
        round += 1;
        return round === 1
          ? toolCallReply("write-file", { path: "outside/one.ts", content: "x" }, "call-1")
          : toolCallReply("write-file", { path: "outside/two.ts", content: "y" }, "call-2");
      },
    });
    const decided: string[] = [];
    const decisionFor = async (callId: string) => { decided.push(callId); return "allow" as const; };
    const first = await workers.runTurn(baseInput({ isOutsideTerritory: () => true, decisionFor }, workspace));
    assert.equal(first.kind, "continue");
    if (first.kind !== "continue") return;
    const second = await workers.runTurn({ ...baseInput({ isOutsideTerritory: () => true, decisionFor }, workspace), checkpoint: first.checkpoint });
    assert.equal(second.kind, "continue");
    assert.deepEqual(decided, ["call-1", "call-2"], "each out-of-territory call gets its own decision, never an earlier call's allowance");
  }));

test("r39 (TEAM-4): a claim-blocked write-file call pauses even though write-file's own static risky flag is false", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("write-file", { path: "services/billing/invoice.ts", content: "x" }),
    });
    const decided: string[] = [];
    const turn = await workers.runTurn(baseInput({ isBlockedByClaim: async () => true, decisionFor: async (callId) => { decided.push(callId); return undefined; } }, workspace));
    assert.equal(turn.kind, "awaiting-approval", "a claim-blocked write-file call pauses, despite write-file's own declared risky: false");
    assert.deepEqual(decided, ["call-1"]);
  }));

test("r39 (TEAM-4): a write-file call nobody else's claim blocks never pauses for isBlockedByClaim", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("write-file", { path: "services/payroll/salary.ts", content: "x" }),
    });
    const first = await workers.runTurn(baseInput({ isBlockedByClaim: async () => false }, workspace));
    assert.equal(first.kind, "continue", "an unblocked write executes immediately, never pausing");
  }));

test("a reply with several tool calls is processed one at a time via `pending`, not all at once", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "a.txt"), "A");
    writeFileSync(join(workspace, "b.txt"), "B");
    let asked = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => {
        asked += 1;
        return asked === 1 ? multiToolCallReply([{ name: "read-file", args: { path: "a.txt" }, id: "c1" }, { name: "read-file", args: { path: "b.txt" }, id: "c2" }]) : textReply("both read");
      },
    });
    const r1 = await workers.runTurn(baseInput({}, workspace));
    assert.equal(r1.kind, "continue");
    if (r1.kind !== "continue") return;
    assert.equal(r1.checkpoint.toolCalls?.length, 1, "only the FIRST of the two calls has run");
    assert.equal(r1.checkpoint.toolCalls?.[0].id, "c1");
    assert.equal(r1.checkpoint.pending?.length, 1, "the second call is queued, not yet run");
    assert.equal(asked, 1, "the model is not asked again until both calls from its last reply are done");

    const r2 = await workers.runTurn({ ...baseInput({}, workspace), checkpoint: r1.checkpoint });
    assert.equal(r2.kind, "continue");
    if (r2.kind !== "continue") return;
    assert.equal(r2.checkpoint.toolCalls?.length, 2, "now the second call has run too");
    assert.equal(r2.checkpoint.toolCalls?.[1].id, "c2");
    assert.equal(r2.checkpoint.pending, undefined, "nothing left pending — the round is complete");
    assert.equal(asked, 1, "still not asked again: the second call didn't need a new model turn, only the next pending one");

    const r3 = await workers.runTurn({ ...baseInput({}, workspace), checkpoint: r2.checkpoint });
    assert.equal(r3.kind, "done");
    assert.equal(asked, 2, "now the model is asked for the next round, having seen both results");
  }));

test("an unknown role is refused before any complete() call", () =>
  withWorkspace(async (workspace) => {
    let called = false;
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => { called = true; return textReply("x"); } });
    await assert.rejects(() => workers.runTurn(baseInput({ role: "nonexistent-role" }, workspace)), UnknownRoleError);
    assert.equal(called, false);
  }));

// ── r27 OBS-5: a TierPolicyError refusal (judge bound weaker than strongest) reports through services.health
// before it propagates. checkConfig already refuses any LOADABLE config with this mismatch (config-roster.test.ts),
// so the only way to exercise this defensive catch is the SAME technique config-roster.test.ts itself uses: widen
// the real roster's own `judges` list in place (it is a plain, unfrozen array) so a non-judge role is treated as
// one, then restore it — never leave a mutated roster for a test after this one.
test("a TierPolicyError (judge bound weaker than strongest) reports through services.health, then still throws", () =>
  withWorkspace(async (workspace) => {
    const reports: unknown[] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => { throw new Error("must never be called: the refusal happens before any complete() call"); },
      health: { shouldHold: () => null, reportBrokenGuarantee: (d) => reports.push(d) },
    });
    v2.roster.judges.push("worker"); // "worker" resolves to "standard" tier in the loaded fixture — a judge binding this role must refuse
    try {
      await assert.rejects(() => workers.runTurn(baseInput({ role: "worker" }, workspace)), TierPolicyError);
    } finally {
      v2.roster.judges.pop();
    }
    assert.equal(reports.length, 1);
    assert.deepEqual(reports[0], {
      condition: "judge-off-strongest",
      subject: "role:worker",
      headline: 'role "worker" was bound to a tier weaker than "strongest"',
      whyItMatters: 'G2/L1 config error: judge role "worker" cannot bind tier "standard"; must be "strongest" (P-II)',
      evidence: { role: "worker" },
      directorAction: null,
    });
  }));

test("requestIdFor is deterministic per (unit, step): the same pair always yields the same id, a redone call never mints a new one", () => {
  assert.equal(requestIdFor(1, 0, 0), requestIdFor(1, 0, 0));
  assert.notEqual(requestIdFor(1, 0, 0), requestIdFor(1, 1, 0));
  assert.notEqual(requestIdFor(1, 0, 0), requestIdFor(2, 0, 0));
});

test("every completion request's lease goes through the KILN provider, not around it", () =>
  withWorkspace(async (workspace) => {
    let requestedStep: number | undefined;
    const spyKilnProvider: KilnProvider = {
      requestThroughLane: <T>(req: ProviderRequest<T>) => { requestedStep = req.step; return req.call(); },
    };
    const workers = createWorkers({ kilnProvider: spyKilnProvider, complete: async () => textReply("ok") });
    await workers.runTurn(baseInput({ unit: 42 }, workspace));
    assert.equal(requestedStep, 42);
  }));

// ── T024: the structured interruption notice ──────────────────────────────────────────────────────────────────────

test("buildInterruptionNotice: an empty or absent log produces no notice at all", () => {
  assert.equal(buildInterruptionNotice(undefined), null);
  assert.equal(buildInterruptionNotice([]), null);
});

test("buildInterruptionNotice: names every logged call; only non-replay-safe entries are flagged already-executed", () => {
  const notice = buildInterruptionNotice([
    { id: "c1", name: "read-file", arguments: { path: "a.txt" }, replaySafe: true, executed: true, result: "A", isError: false, round: 0 },
    { id: "c2", name: "write-file", arguments: { path: "b.txt", content: "B" }, replaySafe: false, executed: true, result: "wrote", isError: false, round: 0 },
  ]);
  assert.ok(notice);
  assert.equal(notice!.lines.length, 2);
  assert.deepEqual(notice!.lines[0], { name: "read-file", arguments: { path: "a.txt" }, alreadyExecuted: false });
  assert.deepEqual(notice!.lines[1], { name: "write-file", arguments: { path: "b.txt", content: "B" }, alreadyExecuted: true });
});

test("a resumed conversation's next model call is told, by name and argument, which non-replay-safe call already ran", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "out.txt"), "original");
    let secondCallMessages: Context["messages"] | undefined;
    let asked = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (_m, context) => {
        asked += 1;
        if (asked === 2) secondCallMessages = context.messages;
        return asked === 1 ? toolCallReply("write-file", { path: "out.txt", content: "changed" }) : textReply("done");
      },
    });
    const first = await workers.runTurn(baseInput({}, workspace));
    assert.equal(first.kind, "continue");
    if (first.kind !== "continue") return;

    // a process that did not make this call picks up the checkpoint: that is a real interruption (r63 T002)
    const fresh = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, context) => { secondCallMessages = context.messages; return textReply("done"); } });
    await fresh.runTurn({ ...baseInput({}, workspace), checkpoint: first.checkpoint });

    assert.ok(secondCallMessages, "the second ask must have happened");
    const rendered = secondCallMessages!.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    assert.match(rendered, /write-file/);
    assert.match(rendered, /out\.txt/);
    assert.match(rendered, /ALREADY EXECUTED/);
  }));

test("a step that simply goes on after a tool is not told that it was interrupted, and after a real stop only what was done before it is named (r63 FR-006)", () =>
  withWorkspace(async (workspace) => {
    const seen: string[] = [], say = (c: Context): void => { seen.push(c.messages.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n")); };
    let n = 0;
    const make = () => createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, c) => { say(c); n += 1; return n < 4 ? toolCallReply("write-file", { path: `f${n}.txt`, content: "x" }) : textReply("done"); } });
    const first = make(); let checkpoint = baseInput({}, workspace).checkpoint;
    for (let i = 0; i < 2; i++) { const r = await first.runTurn({ ...baseInput({}, workspace), checkpoint }); assert.equal(r.kind, "continue"); if (r.kind === "continue") checkpoint = r.checkpoint; }
    assert.doesNotMatch(seen.join("\n"), /interrupted/i);
    const after = make();
    for (let i = 0; i < 2; i++) { const r = await after.runTurn({ ...baseInput({}, workspace), checkpoint }); if (r.kind === "continue") checkpoint = r.checkpoint; }
    for (const text of seen.slice(2)) { const notice = /You were interrupted[^]*?Continue from here/.exec(text)?.[0] ?? ""; assert.match(notice, /f1\.txt/); assert.match(notice, /f2\.txt/); assert.doesNotMatch(notice, /f3\.txt/); }
    assert.equal(seen.length, 4);
  }));

test("a step that used up its rounds says so in a way that no reader takes for a result (r63 T003)", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => textReply("never asked") });
    const r = await workers.runTurn({ ...baseInput({}, workspace), mostRounds: 1, checkpoint: { phase: "work", done: 0, results: [], round: 0 } });
    assert.equal(r.kind, "done"); if (r.kind === "done") assert.equal(r.result.outOfRounds, 1);
  }));

test("a resume with no prior tool calls asks the model with no interruption notice at all", () =>
  withWorkspace(async (workspace) => {
    let messages: Context["messages"] | undefined;
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, context) => { messages = context.messages; return textReply("done"); } });
    await workers.runTurn(baseInput({}, workspace));
    const rendered = messages!.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    assert.doesNotMatch(rendered, /interrupted/i);
  }));

// ── T025: the per-tier generation timeout ─────────────────────────────────────────────────────────────────────────

test("a generation that never resolves fails with GenerationTimeoutError within its (overridden, short) timeout — not a generic abort", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: () => new Promise<AssistantMessage>(() => {}), // never settles
      timeoutMsOverride: 50,
    });
    await assert.rejects(() => workers.runTurn(baseInput({}, workspace)), GenerationTimeoutError);
  }));

test("a factory close (the caller's own signal) is reported as an abort, never recast as a GenerationTimeoutError", () =>
  withWorkspace(async (workspace) => {
    const controller = new AbortController();
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: () => new Promise<AssistantMessage>(() => {}),
      timeoutMsOverride: 60_000, // long enough that only the abort can win this race
    });
    const promise = workers.runTurn(baseInput({ signal: controller.signal }, workspace));
    controller.abort(new Error("factory closing"));
    await assert.rejects(() => promise, /factory closing/);
  }));

// ── T032/T033: readiness probed fresh, before any complete() call; never cached across rounds ──

const READY: Readiness = { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 999 };

test("a role with declared tools is refused when the probed model lacks tool-calling — before any complete() call (FR-041)", () =>
  withWorkspace(async (workspace) => {
    let completeCalled = false;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      probe: async () => ({ ...READY, toolCalling: false }),
      complete: async () => { completeCalled = true; return textReply("should never run"); },
    });
    await assert.rejects(workers.runTurn(baseInput({ role: "worker" }, workspace)), /CapabilityRefused|toolCalling/);
    assert.equal(completeCalled, false, "the refusal must happen before any model call — never discovered by the conversation failing partway through");
  }));

test("readiness is probed fresh on every call, never cached — a capability that disappears between two rounds is caught at the SECOND round, not assumed from the first", () =>
  withWorkspace(async (workspace) => {
    let probeCalls = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      probe: async () => { probeCalls += 1; return { ...READY, toolCalling: probeCalls === 1 }; }, // ready on round 1, gone by round 2
      complete: async () => toolCallReply("read-file", { path: "a.txt" }),
    });
    const first = await workers.runTurn(baseInput({ role: "worker" }, workspace)); // round 1: probe says ready, call proceeds, tool call queued
    assert.equal(first.kind, "continue");
    assert.equal(probeCalls, 1);
    await assert.rejects(
      workers.runTurn({ ...baseInput({ role: "worker" }, workspace), checkpoint: first.checkpoint }), // round 2: the model asks again (nothing pending from round 1's single tool call)
      /CapabilityRefused|toolCalling/,
    );
    assert.equal(probeCalls, 2, "the second round re-probed instead of trusting round 1's cached result");
  }));

test("with no `probe` configured, the capability check is skipped entirely (most unit tests; production always configures one)", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => textReply("fine") });
    const { result } = await runToCompletion(workers, baseInput({ role: "worker" }, workspace));
    assert.ok(result);
  }));

// ── r21 GATE-4 (research.md R1): a judge's call to submit-verdict is intercepted before the generic tool path ──

test("a call to submit-verdict becomes the unit's own terminal, structured result — never run through the generic tool-execution path", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("submit-verdict", { verdict: "objection", note: "the diff does not match the spec" }),
    });
    // "worker" never declares submit-verdict in its own tools — intercepted regardless, proving this never
    // depends on whether the role's own declared set happens to include it.
    const { result, calls } = await runToCompletion(workers, baseInput({ role: "worker" }, workspace));
    assert.equal(calls, 1, "done on the very first call — never queued as a pending tool call, never a second round");
    assert.equal(result.verdict, "objection");
    assert.equal(result.note, "the diff does not match the spec");
    assert.ok(result.results.includes("the diff does not match the spec"), "the note is the result text when present");
  }));

test("submit-verdict with no note falls back to the bare verdict word as the result text", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => toolCallReply("submit-verdict", { verdict: "approve" }) });
    const { result } = await runToCompletion(workers, baseInput({ role: "worker" }, workspace));
    assert.equal(result.verdict, "approve");
    assert.equal(result.note, undefined);
    assert.ok(result.results.includes("approve"));
  }));

// ── r21 HITL-1 (research.md R4): a queued steering message reaches the model's next round, never mid-tool-call ──

test("a steering message queued AFTER round 0 is popped exactly once and prepended as a real user-turn message in round 1", () =>
  withWorkspace(async (workspace) => {
    // round 0 asks fresh (nothing queued yet — the message only arrives in between, as a real person's own
    // mid-conversation send would); round 0's own single tool call executes inline (no separate "pending"
    // round needed for one call), so round 1 is ALSO a fresh ask — exactly where the message should land.
    let calls = 0;
    const steerNext = async () => (++calls === 2 ? "focus on the error path" : undefined);
    const messagesByRound: Context["messages"][] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (_m, context) => {
        messagesByRound.push(context.messages);
        return messagesByRound.length === 1 ? toolCallReply("read-file", { path: "a.txt" }) : textReply("done");
      },
    });
    const first = await workers.runTurn(baseInput({ role: "worker", steerNext }, workspace));
    assert.equal(first.kind, "continue", "round 0's own tool call executes inline; nothing left pending");
    assert.equal(first.checkpoint.pending, undefined);
    const second = await workers.runTurn({ ...baseInput({ role: "worker", steerNext }, workspace), checkpoint: first.checkpoint });
    assert.equal(second.kind, "done");
    const renderedRound0 = messagesByRound[0]!.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    const renderedRound1 = messagesByRound[1]!.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    assert.doesNotMatch(renderedRound0, /focus on the error path/, "nothing was queued yet when round 0 asked");
    assert.match(renderedRound1, /focus on the error path/, "round 1 picked up what arrived in between");
    assert.equal(calls, 2, "consulted once per fresh round, never more");
  }));

test("steerNext is never consulted mid-tool-call — only before a fresh round", () =>
  withWorkspace(async (workspace) => {
    let steerCalls = 0;
    const steerNext = async () => { steerCalls += 1; return undefined; };
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => multiToolCallReply([{ name: "read-file", args: { path: "a.txt" }, id: "c1" }, { name: "read-file", args: { path: "b.txt" }, id: "c2" }]) });
    const first = await workers.runTurn(baseInput({ role: "worker", steerNext }, workspace)); // round 0: fresh round, steerNext IS consulted once
    assert.equal(steerCalls, 1);
    assert.equal(first.kind, "continue");
    await workers.runTurn({ ...baseInput({ role: "worker", steerNext }, workspace), checkpoint: first.checkpoint }); // the SECOND queued call (c2) — mid-tool-call, never consults steerNext again
    assert.equal(steerCalls, 1, "steerNext was not called again while a pending tool call was still being drained");
  }));

function trivialLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}

// ── r45 (US1/US3/US4): a judge bound to a remote-pinned tier — switches the module-level config roster for
// every test below this point in the file (config-roster.ts's own `current` is process-wide); placed after
// every test above, including the LIVE one, which must keep resolving against the original local-only fixture.

loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url)), v2.roster);

test("a judge role bound to a remote-pinned tier dispatches to the real pi-ai model object, never Ollama's modelFor (FR-001/002)", () =>
  withWorkspace(async (workspace) => {
    let seenModel: Model | undefined;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (m) => { seenModel = m; return textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }); },
    });
    await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace));
    assert.equal(seenModel?.id, "claude-opus-5-5");
    assert.equal(seenModel?.provider, "anthropic");
    assert.equal(seenModel?.api, "anthropic-messages");
  }));

test("the longest reply is always said to a model beyond this machine: what the step names, or else KILN's own limit, because the router holds back its price (r56 T045, r63)", () =>
  withWorkspace(async (workspace) => {
    const seen: unknown[] = [], workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, _c, o) => { seen.push((o as { maxTokens?: number }).maxTokens); return textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }); } });
    const remote = { role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" };
    await workers.runTurn(baseInput({ ...remote, longestReply: 8000 }, workspace)); await workers.runTurn(baseInput(remote, workspace)); await workers.runTurn(baseInput({ role: "worker", model: "gemma4:4b", longestReply: 8000 }, workspace));
    assert.deepEqual(seen, [8000, 32_000, undefined]);
  }));

test("a worker role (local, standard tier) is unaffected by the loaded remote-judge roster", () =>
  withWorkspace(async (workspace) => {
    let seenModel: Model | undefined;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async (m) => { seenModel = m; return textReply("done"); },
    });
    await workers.runTurn(baseInput({ role: "worker", model: "gemma4:4b" }, workspace));
    assert.equal(seenModel?.provider, "kiln-ollama");
  }));

test("no readiness probe is consulted at all for a remote judge — the static judge-tier gate replaces it (research.md R1/R5)", () =>
  withWorkspace(async (workspace) => {
    let probeCalls = 0;
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      probe: async () => { probeCalls += 1; return READY; },
      complete: async () => textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }),
    });
    await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace));
    assert.equal(probeCalls, 0);
  }));

// ── r45 US3 (research.md R10, FR-022): a remote judge's own unreachable provider fails THIS step, named why ──

test("after a real stop a model elsewhere is told that it was interrupted, and gets each answer of a tool once (r63 T048)", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "a.md"), "plain"); writeFileSync(join(workspace, "b.md"), "plain too");
    for (const files of [["a.md"], ["a.md", "b.md"]]) {
      const seen: { role: string; toolCallId?: string; content: unknown }[][] = [], workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, c) => { seen.push(c.messages as never); return textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }); } });
      const toolCalls = files.map((path, i) => ({ id: `call-${i}`, name: "read-file", arguments: { path }, replaySafe: true, executed: true as const, result: readFileSync(join(workspace, path), "utf8"), isError: false, round: i }));
      await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", checkpoint: { phase: "work", done: 0, results: [], round: files.length - 1, toolCalls } }, workspace));
      const sent = seen[0]!; assert.deepEqual(sent.filter((m) => m.role === "toolResult").map((m) => m.toolCallId), files.map((_, i) => `call-${i}`)); assert.equal(sent.filter((m) => /You were interrupted/.test(JSON.stringify(m.content))).length, 1);
    }
  }));

test("the lines that a judge elsewhere reads get their numbers after the check for secrets: a path alone on its line goes out, a password does not (r63 T048)", () =>
  withWorkspace(async (workspace) => {
    const go = async (text: string): Promise<string[]> => { const sent: string[] = [], workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, c) => { sent.push(JSON.stringify(c.messages)); return textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }); } }); const judge = { role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" };
      try { await workers.runTurn(baseInput({ ...judge, checkpoint: { phase: "work", done: 0, results: [], round: 0, toolCalls: [{ id: "c0", name: "read-file", arguments: { path: "plan.md" }, replaySafe: true, executed: true, result: text, isError: false, round: 0 }] } }, workspace)); } catch (e) { assert.match((e as Error).message, /egress\.blocked.*secret-shaped/); } return sent; };
    const ok = await go("# Plan\nspecs/001-try-a-card-payment-again-when-the-bank-was-only/\n"); assert.equal(ok.length, 1); assert.match(ok[0]!, /1: # Plan\\n2: specs\/001-try/);
    assert.deepEqual(await go("# Plan\npassword: hunter2-FAKE\n"), []);
  }));

test("a remote judge whose provider call throws surfaces as RemoteJudgeUnreachableError, never a fallback or retry", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => { throw new Error("ECONNREFUSED"); },
    });
    await assert.rejects(
      () => workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace)),
      (e: unknown) => e instanceof RemoteJudgeUnreachableError && /claude-opus-5-5/.test((e as Error).message) && /ECONNREFUSED/.test((e as Error).message),
    );
  }));

// ── r45 US2 (data-model.md §4, research.md R7, FR-010/011/012): judge-context egress ─────────────────────────

test("a remote judge's request that comes back as a failed reply fails the step with its reason, and is never an empty review", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => ({ ...textReply(""), content: [], stopReason: "error", errorMessage: "402: no credit" }) as never });
    await assert.rejects(() => workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace)), (e: unknown) => e instanceof RemoteJudgeUnreachableError && /^the credit at \S+ does not cover .* Add credit there, or go on with another model\. \(402: no credit\)$/.test(e.message));
  }));

test("a router that holds back money for requests in flight is waited for as long as it says, three times at most; a real lack of credit is not (r63)", () =>
  withWorkspace(async (workspace) => {
    const held = '402: {"message":"This request would exceed your available credits given your current in-flight requests.","code":402,"metadata":{"reason":"in_flight_budget_exhausted","headers":{"Retry-After":"120"}}}', failed = { ...textReply(""), content: [], stopReason: "error", errorMessage: held };
    const go = async (bad: number): Promise<{ waits: number[]; asked: number; error: Error | null }> => { let asked = 0, error: Error | null = null; const waits: number[] = [], workers = createWorkers({ kilnProvider: passthroughKilnProvider, pause: async (ms) => { waits.push(ms); }, complete: async () => (++asked <= bad ? failed : { ...textReply("fine"), content: [{ type: "text", text: "fine" }] }) as never }); await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace)).catch((e) => { error = e; }); return { waits, asked, error }; };
    const once = await go(1); assert.deepEqual(once.waits, [120_000]); assert.ok(once.asked >= 2); assert.doesNotMatch(String(once.error), /402/); const never = await go(99); assert.deepEqual(never.waits, [120_000, 120_000, 120_000]); assert.equal(never.asked, 4); assert.ok(never.error instanceof RemoteJudgeUnreachableError); assert.match(never.error.message, /in-flight/);
    assert.deepEqual([heldBackFor("402: no credit"), heldBackFor('429: {"reason":"in_flight_budget_exhausted"}'), heldBackFor('402: {"reason":"in_flight_budget_exhausted"}')], [null, null, 30_000]);
  }));

test("a limit of the key itself, and a key that is not accepted, are said in words and without the text of the provider", () => {
  const o = { model: "m", provider: "openrouter", vendor: "v/m" }, limit = whyNotAsked(o, '403: {"message":"API key budget limit exceeded (monthly limit). Contact your org admin. $20.14 of $20.00 used; resets 2027-01-01T00:00:00.000Z. Limit: API key guardrail — manage at https://example.invalid/keys/abc"}');
  assert.equal(limit, 'your key for openrouter has reached the limit that was set for the key there: $20.14 of $20.00 are used. So "m" was not asked, and it cost nothing. Raise the limit of the key at openrouter, then let it go on. The limit begins again on 2027-01-01');
  assert.match(whyNotAsked(o, "403: Key limit exceeded (total limit)"), /has reached the limit that was set for the key there\. So/); assert.match(whyNotAsked(o, "401: No auth credentials found"), /does not accept the key/);
  assert.match(whyNotAsked(o, "402: no credit"), /^the credit at openrouter does not cover/); assert.match(whyNotAsked(o, "403: the input was flagged"), /is unreachable: 403: the input was flagged/);
});
test("a reply that was cut at its longest is no answer: it is asked for once more, shorter, and after a second cut the step says so", () =>
  withWorkspace(async (workspace) => {
    const go = async (cuts: number, x: Partial<TurnInput> = {}): Promise<{ asked: string[]; got: TurnResult | Error }> => { const asked: string[] = []; const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, c) => { asked.push(JSON.stringify(c.messages.at(-1))); return textReply("whole", { model: "claude-opus-5-5", provider: "anthropic", ...(asked.length <= cuts ? { content: [{ type: "text", text: "ha" }], stopReason: "length" as const } : {}) }); } });
      return { got: await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", ...x }, workspace)).catch((e: Error) => e), asked }; };
    const once = await go(1); assert.equal(once.asked.length, 2); assert.match(once.asked[1]!, /cut off, and nothing of it was kept/); assert.deepEqual((once.got as { result: UnitResult }).result.results, ["whole"]);
    const twice = await go(9); assert.equal(twice.asked.length, 2); assert.ok(twice.got instanceof ReplyTooLongError); assert.match(twice.got.message, /cut off twice .*32,000 tokens/);
    assert.equal((await go(9, { longestReply: 100 })).asked.length, 1); assert.equal((await go(9, { role: "worker", model: "gemma4:4b" })).asked.length, 1);
  }));

test("a path outside the workspace is refused to the model, which goes on with its step", () =>
  withWorkspace(async (workspace) => {
    let n = 0;
    const seen: string[] = [];
    const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, c) => { seen.push(JSON.stringify(c.messages)); return n++ === 0 ? toolCallReply("read-file", { path: "../secret.md" }, "call-1") : textReply("went on"); } });
    const { result } = await runToCompletion(workers, baseInput({ role: "worker", model: "gemma4:4b" }, workspace));
    assert.equal(result.results.at(-1), "went on");
    assert.match(seen.at(-1)!, /refused: .*resolves outside the workspace/);
  }));

test("a remote judge's read-file OUTSIDE the allowlist is refused, named why, before the file is ever read", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "out-of-scope.md"), "should never be read by a remote judge");
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("read-file", { path: "out-of-scope.md" }, "call-1", { model: "claude-opus-5-5", provider: "anthropic" }),
    });
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", judgeContextAllowlist: new Set() }, workspace));
    assert.equal(result.kind, "continue");
    if (result.kind !== "continue") return;
    const entry = result.checkpoint.toolCalls?.[0];
    assert.equal(entry?.isError, true);
    assert.match(entry!.result, /judge-context egress refused/);
    assert.match(entry!.result, /outside this judge's allowed context/);
  }));

test("a remote judge's read-file INSIDE the allowlist succeeds, with the real content", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "in-scope.md"), "the diff's own touched file");
    const allowlist = new Set([join(workspace, "in-scope.md")]);
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("read-file", { path: "in-scope.md" }, "call-1", { model: "claude-opus-5-5", provider: "anthropic" }),
    });
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", judgeContextAllowlist: allowlist }, workspace));
    assert.equal(result.kind, "continue");
    if (result.kind !== "continue") return;
    const entry = result.checkpoint.toolCalls?.[0];
    assert.equal(entry?.isError, false);
    assert.match(entry!.result, /the diff's own touched file/);
  }));

test("a remote judge's read-file inside the allowlist, but secret-shaped content, is withheld — never partially returned", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "secret.md"), 'api_key = "sk-abcdefghijklmnopqrstuvwxyz0123456789ABCD"');
    const allowlist = new Set([join(workspace, "secret.md")]);
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("read-file", { path: "secret.md" }, "call-1", { model: "claude-opus-5-5", provider: "anthropic" }),
    });
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", judgeContextAllowlist: allowlist }, workspace));
    assert.equal(result.kind, "continue");
    if (result.kind !== "continue") return;
    const entry = result.checkpoint.toolCalls?.[0];
    assert.equal(entry?.isError, true);
    assert.match(entry!.result, /judge-context egress refused/);
    assert.match(entry!.result, /secret material/);
    assert.doesNotMatch(entry!.result, /sk-abcdefghijklmnopqrstuvwxyz0123456789ABCD/);
  }));

test("a LOCAL judge's read-file is completely unrestricted, even with no allowlist at all — today's behavior, unchanged", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "anything.md"), "a local judge may read anything in its workspace");
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("read-file", { path: "anything.md" }),
    });
    // architecture-critic bound to a LOCAL model id (not the remote-pinned tier) — every "strongest" role in
    // the loaded remote-judge roster resolves remote by default, so this passes a local model id explicitly.
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "gemma4:4b" }, workspace));
    assert.equal(result.kind, "continue");
    if (result.kind !== "continue") return;
    const entry = result.checkpoint.toolCalls?.[0];
    assert.equal(entry?.isError, false);
    assert.match(entry!.result, /a local judge may read anything/);
  }));

test("a LOCAL call's own failure is rethrown unchanged, never wrapped as RemoteJudgeUnreachableError", () =>
  withWorkspace(async (workspace) => {
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => { throw new Error("plain local failure"); },
    });
    await assert.rejects(
      () => workers.runTurn(baseInput({ role: "worker", model: "gemma4:4b" }, workspace)),
      (e: unknown) => !(e instanceof RemoteJudgeUnreachableError) && (e as Error).message === "plain local failure",
    );
  }));

// ── r45 US4 (data-model.md §5/§6, research.md R8, FR-030/031): recording + served-model mismatch ──────────────

test("a remote judge's matching response records requestedModel/servedModel/provider/cost, mismatch: false, and the verdict is used", () =>
  withWorkspace(async (workspace) => {
    const reports: unknown[] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      health: { shouldHold: () => null, reportBrokenGuarantee: () => {}, reportRemoteJudgeRequest: (r) => reports.push(r) },
      complete: async () => toolCallReply("submit-verdict", { verdict: "approve" }, "call-1", { model: "claude-opus-5-5", provider: "anthropic", usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15, cost: { input: 0.01, output: 0.02, cacheRead: 0, cacheWrite: 0, total: 0.03 } } }),
    });
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace));
    assert.equal(result.kind, "done");
    if (result.kind === "done") assert.equal(result.result.verdict, "approve");
    assert.deepEqual(reports, [{ role: "architecture-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-opus-5-5", provider: "anthropic", cost: 0.03, mismatch: false }]);
  }));

test("a remote judge's response naming a DIFFERENT responseModel raises judge-served-model-mismatch and discards the reply, never settling the gate", () =>
  withWorkspace(async (workspace) => {
    const reports: unknown[] = [];
    const broken: unknown[] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      health: { shouldHold: () => null, reportBrokenGuarantee: (d) => broken.push(d), reportRemoteJudgeRequest: (r) => reports.push(r) },
      complete: async () => toolCallReply("submit-verdict", { verdict: "approve" }, "call-1", { model: "claude-opus-5-5", responseModel: "claude-haiku-5-5", provider: "anthropic" }),
    });
    await assert.rejects(
      () => workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges" }, workspace)),
      RemoteJudgeModelMismatchError,
    );
    assert.equal(broken.length, 1);
    assert.deepEqual(broken[0], {
      condition: "judge-served-model-mismatch",
      subject: "role:architecture-critic",
      headline: 'role "architecture-critic" was served "claude-haiku-5-5", not the pinned "claude-opus-5-5"',
      whyItMatters: "a remote judge's verdict is only trustworthy against the model actually pinned for it (FR-002/031) — this response cannot settle the gate",
      evidence: { role: "architecture-critic", requestedModel: "claude-opus-5-5", servedModel: "claude-haiku-5-5", provider: "anthropic" },
      directorAction: null,
    });
    assert.equal((reports[0] as { mismatch: boolean }).mismatch, true);
  }));

test("a LOCAL request never calls reportRemoteJudgeRequest at all", () =>
  withWorkspace(async (workspace) => {
    const reports: unknown[] = [];
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      health: { shouldHold: () => null, reportBrokenGuarantee: () => {}, reportRemoteJudgeRequest: (r) => reports.push(r) },
      complete: async () => textReply("done"),
    });
    await workers.runTurn(baseInput({ role: "worker", model: "gemma4:4b" }, workspace));
    assert.equal(reports.length, 0);
  }));

const liveStatus = await probeWorkModel();

test("LIVE: a real worker turn against a cloud model or the installed Ollama, through the real provider, the real KILN provider and a real tool call, end to end", skipOption(liveStatus), () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "notes.md"), "hello from a real live test");
    loadConfigRoster(fileURLToPath(new URL("../../../../kiln.config", import.meta.url)), v2.roster); // where the cloud model is described
    try {
    const workers = createWorkers({ kilnProvider: createKilnProvider(trivialLane()) }); // no `complete` override: this is the real pi-ai path
    const { result } = await runToCompletion(
      workers,
      baseInput({ role: "worker", model: liveStatus.model, factoryId: "default", inputs: [{ ref: "notes.md" }] }, workspace),
      8, // a real local model may take a few rounds; still bounded so a runaway fails the test instead of hanging
    );
    assert.ok(result.results.length > 0, "a real run must produce at least the model's own text or a tool's result");
    assert.ok(result.results.some((r) => r.trim() !== ""), "and not an empty one: a failed request reads like that");
    } finally { loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url)), v2.roster); }
  }));

// ── r33 (T026, data-model.md §1/§6, research.md R1): a worker role resolved to a `private` model entry — the
// hybrid-factory fixture's own `worker-private` tier (team-vllm, openai-compatible), bound directly in a
// scratch copy's own tiers.yaml (config-roster.ts's `entryFor` reads the BASE map, never a factory's own
// `tierOverrides` — T023/T024's own per-factory resolution lives in `check.ts`, a separate, config-CHECK-time
// concern from this one's real DISPATCH-time concern). `loadConfigRoster` is called from WITHIN the test body
// below, not at top level like the two sections above — node:test runs every top-level statement in this file
// (every earlier `loadConfigRoster` call included) before ANY registered test body runs, so a third top-level
// call here would retroactively change what the LIVE test (and everything else) resolves against; this test
// is the last one registered, so mutating the module-level roster from inside its own body affects nothing
// after it.

function scratchPrivateWorkerConfigDir(): string {
  const src = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory", import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), "r33-private-worker-"));
  cpSync(src, dir, { recursive: true });
  const tiersPath = join(dir, "tiers.yaml");
  writeFileSync(tiersPath, readFileSync(tiersPath, "utf8").replace("worker: standard", "worker: worker-private"));
  return dir;
}

test("a worker role resolved to a private model entry dispatches to the real registered openai-compatible provider, never Ollama's modelFor", () =>
  withWorkspace(async (workspace) => {
    const dir = scratchPrivateWorkerConfigDir();
    try {
      loadConfigRoster(dir, v2.roster);
      let seenModel: Model | undefined;
      const workers = createWorkers({
        kilnProvider: passthroughKilnProvider,
        complete: async (m) => { seenModel = m; return textReply("done"); },
      });
      await workers.runTurn(baseInput({ role: "worker", model: "team-vllm-70b", factoryId: "billing" }, workspace));
      assert.equal(seenModel?.provider, PRIVATE_PROVIDER_ID);
      assert.equal(seenModel?.baseUrl, "http://10.0.4.20:8000/v1");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

// ── r33 (T031, data-model.md §7, research.md R5): checkEgress, wired into callModel's own request path ───────

test("a role's request matching an allow:false rule is blocked, named, with an egress.blocked signal raised", () =>
  withWorkspace(async (workspace) => {
    const dir = scratchPrivateWorkerConfigDir();
    try {
      loadConfigRoster(dir, v2.roster);
      const reports: unknown[] = [];
      const workers = createWorkers({
        kilnProvider: passthroughKilnProvider,
        health: { shouldHold: () => null, reportBrokenGuarantee: () => {}, reportEgressBlocked: (d) => reports.push(d) },
        complete: async () => textReply("approved", { model: "claude-opus-5-5", provider: "anthropic" }),
      });
      // billing's own egress.rules: {category: source, locality: remote, allow: false} — the architecture-critic
      // role here resolves to the SAME remote-pinned "strongest" tier the hybrid-factory fixture already uses.
      await assert.rejects(
        () => workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "billing" }, workspace)),
        (e: unknown) => e instanceof EgressBlockedError && /category "source"/.test((e as Error).message) && /locality "remote"/.test((e as Error).message),
      );
      assert.equal(reports.length, 1);
      assert.equal((reports[0] as { role: string }).role, "architecture-critic");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

test("a secret-shaped match in an otherwise-allowed category is withheld, never redacted-and-sent", () =>
  withWorkspace(async (workspace) => {
    const dir = scratchPrivateWorkerConfigDir();
    try {
      loadConfigRoster(dir, v2.roster);
      const workers = createWorkers({
        kilnProvider: passthroughKilnProvider,
        complete: async () => textReply("done"),
      });
      // billing's own egress.rules: {category: source, locality: private, allow: true} — worker's own request
      // here would otherwise be allowed outright; a prior tool call's own logged result carries secret-shaped
      // content, which `checkEgress` must withhold regardless (no "redact: true" on this rule).
      const checkpoint = { phase: "work" as const, done: 0, results: [], toolCalls: [{ id: "c0", name: "read-file", arguments: {}, replaySafe: true, executed: true as const, result: "api_key: sk-FAKE1234567890abcdef", isError: false, round: 0 }] };
      await assert.rejects(
        () => workers.runTurn(baseInput({ role: "worker", model: "team-vllm-70b", factoryId: "billing", checkpoint }, workspace)),
        (e: unknown) => e instanceof EgressBlockedError && /secret-shaped/.test((e as Error).message) && /secret-key/.test((e as Error).message),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

// r34 (T003, research.md R8.1): `redact: true` used to compute the redacted text and then send the original.
function redactingConfigDir(): string {
  const dir = scratchPrivateWorkerConfigDir();
  const path = join(dir, "factories", "billing.yaml");
  const text = readFileSync(path, "utf8");
  const edited = text.replace("{ category: source, locality: private, allow: true }", "{ category: source, locality: private, allow: true, redact: true }");
  assert.notEqual(edited, text, "the fixture's own rule must be the one edited");
  writeFileSync(path, edited);
  return dir;
}
const SECRETS = ["sk-FAKE1234567890abcdef", "ghp_FAKE1234567890FAKE1234567890", "hunter2-in-arguments", "sk-INPUTFAKE1234567890"];

test("redact: true sends the request with every secret removed — from inputs, tool results and tool-call arguments — and everything else intact", () =>
  withWorkspace(async (workspace) => {
    const dir = redactingConfigDir();
    try {
      loadConfigRoster(dir, v2.roster);
      let sent: Context | undefined;
      const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, context) => { sent = context; return textReply("done"); } });
      const checkpoint = { phase: "work" as const, done: 0, results: [], round: 0, toolCalls: [
        { id: "c0", name: "read-file", arguments: { path: "a.txt" }, replaySafe: true, executed: true as const, result: `keep this line\napi_key: ${SECRETS[0]}\nand this one\nuse ${SECRETS[1]} here`, isError: false, round: 0 },
        { id: "c1", name: "write-file", arguments: { path: "b.txt", content: `first\npassword: ${SECRETS[2]}\nlast` }, replaySafe: false, executed: true as const, result: "wrote", isError: false, round: 0 },
      ] };
      await workers.runTurn(baseInput({ role: "worker", model: "team-vllm-70b", factoryId: "billing", checkpoint, inputs: [{ ref: `see ${SECRETS[3]}` }] }, workspace));
      const wire = JSON.stringify(sent);
      for (const secret of SECRETS) assert.ok(!wire.includes(secret), `a secret was sent: ${secret}`);
      for (const kept of ["keep this line", "and this one", "first", "last", "b.txt"]) assert.ok(wire.includes(kept), `lost "${kept}"`);
      assert.equal(checkpoint.toolCalls[0].result.includes(SECRETS[0]), true, "the local checkpoint is not rewritten");
      assert.deepEqual(sent!.messages.flatMap((m) => (m.role === "toolResult" ? [m.toolCallId] : [])), ["c0", "c1"], "each answer of a tool is sent once"); assert.equal(wire.split("You were interrupted").length, 2, "and it is told of the stop");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

test("a secret only in a tool call's arguments is withheld when the rule does not redact", () =>
  withWorkspace(async (workspace) => {
    const dir = scratchPrivateWorkerConfigDir();
    try {
      loadConfigRoster(dir, v2.roster);
      let calls = 0;
      const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => { calls++; return textReply("done"); } });
      const checkpoint = { phase: "work" as const, done: 0, results: [], round: 0, toolCalls: [{ id: "c1", name: "write-file", arguments: { path: "b.txt", content: `x\npassword: ${SECRETS[2]}` }, replaySafe: false, executed: true as const, result: "wrote", isError: false, round: 0 }] };
      await assert.rejects(() => workers.runTurn(baseInput({ role: "worker", model: "team-vllm-70b", factoryId: "billing", checkpoint }, workspace)), EgressBlockedError);
      assert.equal(calls, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

test("a remote-bound judge's own narrower allowlist refusal still fires even when the factory's broader egress.rules would otherwise allow that category", () =>
  withWorkspace(async (workspace) => {
    writeFileSync(join(workspace, "out-of-scope.md"), "should never be read by a remote judge");
    // the "judges" fixture's own broad {category: source, locality: any, allow: true} (added for T028's own
    // dispatch tests above) is deliberately permissive — this confirms it stays that way AND the narrower,
    // judge-only allowlist still refuses regardless (FR-035): the two checks are independent, both must pass.
    loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url)), v2.roster);
    const workers = createWorkers({
      kilnProvider: passthroughKilnProvider,
      complete: async () => toolCallReply("read-file", { path: "out-of-scope.md" }, "call-1", { model: "claude-opus-5-5", provider: "anthropic" }),
    });
    const result = await workers.runTurn(baseInput({ role: "architecture-critic", model: "judge-remote-strongest", factoryId: "judges", judgeContextAllowlist: new Set() }, workspace));
    assert.equal(result.kind, "continue");
    if (result.kind !== "continue") return;
    const entry = result.checkpoint.toolCalls?.[0];
    assert.equal(entry?.isError, true);
    assert.match(entry!.result, /judge-context egress refused/);
  }));

// ── r33 (T035/T038, data-model.md §10, research.md R7): fallback-as-policy for a non-judge role ───────────────

test("a work role's configured fallback fires once on primary failure, retries against the fallback tier's own model, and commits model.fallback — never for a judge, which still throws with no fallback attempted", () =>
  withWorkspace(async (workspace) => {
    const dir = scratchPrivateWorkerConfigDir(); // worker: worker-private (primary, private/team-vllm-70b); fallbacks.worker: standard (gemma4:4b, local) — unchanged from the base fixture
    try {
      loadConfigRoster(dir, v2.roster);
      const seenModels: Model[] = [];
      const fallbacks: unknown[] = [];
      const workers = createWorkers({
        kilnProvider: passthroughKilnProvider,
        health: { shouldHold: () => null, reportBrokenGuarantee: () => {}, reportModelFallback: (r) => fallbacks.push(r) },
        complete: async (m) => {
          seenModels.push(m);
          if (m.provider === PRIVATE_PROVIDER_ID) throw new Error("team-vllm-70b unreachable");
          return textReply("done");
        },
      });
      await workers.runTurn(baseInput({ role: "worker", model: "team-vllm-70b", factoryId: "billing" }, workspace));
      assert.equal(seenModels.length, 2, "the primary attempt, then exactly one fallback retry — never a second fallback");
      assert.equal(seenModels[0]?.provider, PRIVATE_PROVIDER_ID);
      assert.notEqual(seenModels[1]?.provider, PRIVATE_PROVIDER_ID);
      assert.deepEqual(fallbacks, [{ role: "worker", fromTier: "worker-private", toTier: "standard", fromModel: "team-vllm-70b", toModel: "gemma4:4b", reason: "team-vllm-70b unreachable" }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }));

// ── r34: found with a real local model, which called "read_source" ──

test("a tool spelled with an underscore is understood in every step; an unknown name is handed back in a private session and ends any other step", () =>
  withWorkspace(async (workspace) => {
    loadConfigRoster(fileURLToPath(new URL("../../../../kiln.config", import.meta.url)), v2.roster); // the fixture has no researcher
    const asked: string[] = [];
    const sources = { call: async (tool: string) => { asked.push(tool); return { content: "text", isError: false }; } };
    const turn = (name: string, extra: Partial<TurnInput>) => createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => toolCallReply(name, { ref: "code:a" }) }).runTurn(baseInput({ role: "researcher", ...extra }, workspace));
    const last = (r: TurnResult) => (r.kind === "continue" ? r.checkpoint.toolCalls!.at(-1)! : assert.fail(r.kind));
    assert.equal(last(await turn("read_source", { sources })).name, "read-source");
    const unknown = last(await turn("run_command", { sources }));
    assert.equal(unknown.isError, true);
    assert.match(unknown.result, /no tool "run_command".*read-source/);
    assert.deepEqual(asked, ["read-source"], "an unknown name runs nothing");
    await assert.rejects(turn("run_command", {}), { name: "UnknownToolCallError" });
    const worker = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => toolCallReply("read_file", { path: "a.txt" }) });
    assert.equal(last(await worker.runTurn(baseInput({ role: "worker" }, workspace))).name, "read-file");
    const judge = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async () => toolCallReply("write_file", { path: "a.txt", content: "x" }) });
    await assert.rejects(judge.runTurn(baseInput({ role: "verifier" }, workspace)), { name: "UnknownToolCallError" }, "the spelling never gives a role a tool it does not have");
  }));

// r59 T003 (R9): a rule that names roles is for those roles only.
test("an egress rule for one role lets no other role's request out", () => {
  const factory = (rules: unknown[]) => ({ profile: "hybrid", egress: { rules }, budget: undefined, tierOverrides: undefined, file: "factories/a.yaml" });
  const send = (role: string, rules: unknown[]) => checkEgress({ role, content: "an idea", locality: "remote", factory: factory(rules) });
  const allow = { category: "source", locality: "remote", allow: true };
  assert.equal(send("concept-maker", [{ ...allow, roles: ["concept-maker"] }]), "an idea");
  for (const role of ["worker", "verifier", ""]) assert.throws(() => send(role, [{ ...allow, roles: ["concept-maker"] }]), EgressBlockedError, role);
  assert.equal(send("worker", [{ ...allow, allow: false, roles: ["concept-maker"] }, allow]), "an idea", "a refusal for another role is passed over");
  assert.throws(() => send("worker", [{ ...allow, roles: "worker" }]), EgressBlockedError, "an unreadable list permits nobody");
  assert.throws(() => send("worker", [{ ...allow, allow: false, roles: "x" }, allow]), EgressBlockedError, "and still forbids");
});

test("r44: a judge sees the number of each line it reads, and a worker, who writes files, does not; the step keeps the file as it was read", () => withWorkspace(async (workspace) => {
  writeFileSync(join(workspace, "a.ts"), "one\ntwo\n"); const seen: Record<string, string> = {};
  for (const role of ["code-reviewer", "worker"]) {
    let round = 0; const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m: unknown, c: Context) => { const r = c.messages.find((m) => m.role === "toolResult"); if (r) seen[role] = (r.content as { text: string }[])[0].text; return ++round === 1 ? toolCallReply("read-file", { path: "a.ts" }) : textReply("done"); } });
    const first = await workers.runTurn(baseInput({ role }, workspace)); assert.ok(first.kind === "continue"); assert.equal(first.checkpoint.toolCalls?.[0].result, "one\ntwo\n"); await runToCompletion(workers, baseInput({ role, checkpoint: first.checkpoint }, workspace));
  }
  assert.deepEqual(seen, { "code-reviewer": "1: one\n2: two", worker: "one\ntwo\n" });
}));

// r69 T012, T013 (FR-010, FR-012, R8)
test("a step is told from four fifths of its replies on how many are left, and one that is not to be told gets the same requests as before; a word stays where it was said", () =>
  withWorkspace(async (workspace) => {
    const play = async (more: Partial<TurnInput>): Promise<string[][]> => {
      const asked: string[][] = [];
      const workers = createWorkers({ kilnProvider: passthroughKilnProvider, complete: async (_m, context) => { asked.push(context.messages.filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))); return asked.length < 6 ? toolCallReply("read-file", { path: "a.txt" }) : textReply("done"); } });
      let input: TurnInput = { ...baseInput({ role: "worker", mostRounds: 6, ...more }, workspace) }; for (let i = 0; i < 12; i++) { const r = await workers.runTurn(input); if (r.kind !== "continue") break; input = { ...input, checkpoint: r.checkpoint }; } return asked;
    };
    const plain = await play({}), told = await play({ tellsLeft: true, words: [{ text: "use the settings", reply: 2 }] }), left = (a: string[]): string[] => a.filter((x) => /left in this step/.test(x));
    assert.equal(plain.length, 6); assert.ok(plain.every((a) => left(a).length === 0)); assert.deepEqual(told.map((a) => left(a)), [[], [], [], [], [], [leftText(1)]]);
    assert.deepEqual(told.map((a) => a.includes("use the settings")), [false, true, true, true, true, true], "it stands in every later request, and not before its place");
    assert.deepEqual(told.map((a) => a.filter((x) => x !== "use the settings" && !/left in this step/.test(x))), plain, "and nothing else is different");
  }));
