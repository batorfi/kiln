// r35 T016 (FR-005 to FR-011, SC-003, SC-006, SC-008): an agent's work in a spike, with the real conversation around a played model, real folders and real commands of ours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import type { Hooks } from "#durable/hooks.ts";
import type { Factory } from "#durable/factory.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";
import type { BenchDeps } from "#bench/session-task.ts";
import { branchName, addWorktree, beginAt } from "#bench/spike/worktree.ts";
import type { Command, Spike } from "#bench/spike/records.ts";
import { runRecorded } from "#bench/spike/run.ts";
import { lastWords, placeIn, spikeHandler } from "#bench/spike/session.ts";
import { filesContaining } from "./support/leak.ts";
import { until, wait, withBed, type Bed } from "./support/factory.ts";
import { makeRepo, runGit } from "./support/spike.ts";

const ROLE = fileURLToPath(new URL("../../../../kiln.config/agents/spike-engineer.md", import.meta.url));
type Step = string | { tool: string; args: Record<string, unknown> } | { tool: string; args: Record<string, unknown> }[];
const run = (command: string, purpose = "to see"): Step => ({ tool: "run-command", args: { command, purpose } });
const file = (path: string, content: string): Step => ({ tool: "change-file", args: { path, content } });
interface Seen { text: string; tools: string[] }
interface Room {
  bed: Bed; repo: string; spike: Spike & { folder: string }; session: string; seen: Seen[]; locality: { is: "local" | "remote" };
  open(steps: Step[], o?: { hooks?: Hooks; deps?: Partial<BenchDeps>; slow?: number }): Promise<{ f: Factory; lane: { log: string[] } }>;
  state(): string; asked(n?: number): Promise<Command>; yes(c: Command, standing?: boolean): void; ended(): Promise<string>; command(i: number): Command;
}
async function room(go: (r: Room) => Promise<void>, o: { minutes?: number; place?: "local" | "remote" } = {}): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "k35room-")), config = join(root, "config"), repo = join(root, "shop");
  try {
    cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
    cpSync(ROLE, join(config, "agents", "spike-engineer.md"));
    loadConfigRoster(config, v2.roster);
    makeRepo(repo);
    await withBed(async (bed) => {
      const { spikes } = bed.bench, { base, baseName } = await beginAt(repo), seen: Seen[] = [], locality = { is: o.place ?? "local" as "local" | "remote" };
      const spike = spikes.add({ factoryId: "alpha", repo, question: "SECRETQUESTION can it be fast?", judgedBy: "under a second", minutes: o.minutes ?? 90, candidate: null, base, baseName, branch: (id) => `spike/${id}`, folder: (id) => join(bed.bench.dir, "spikes", id) }) as Spike & { folder: string };
      await addWorktree(repo, spike.folder, await branchName(repo, spike.id), base);
      const session = spikes.addSession(spike.id, "try it", "m", locality.is).id;
      await go({
        bed, repo, spike, session, seen, locality,
        open: async (steps, x = {}) => {
          const workers = createWorkers({ kilnProvider: { requestThroughLane: (r) => r.call() } as never, complete: async (_m, c) => {
            const at = c.messages.filter((m) => m.role === "assistant").length, step = steps[Math.min(at, steps.length - 1)]!;
            seen.push({ text: c.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => ("text" in p ? p.text : JSON.stringify(p))).join(""))).join("\n---\n"), tools: (c.tools ?? []).map((t) => t.name).sort() });
            if (x.slow) await wait(x.slow);
            const content = typeof step === "string" ? [{ type: "text" as const, text: step }] : [step].flat().map((s, i) => ({ type: "toolCall" as const, id: `c${at}-${i}`, name: s.tool, arguments: s.args }));
            return { role: "assistant", content, api: "openai-completions", provider: "p", model: "m", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: typeof step === "string" ? "stop" : "toolUse", timestamp: 0 } as never;
          } });
          const opened = await bed.open({ script: (i) => workers.runTurn(i), hooks: x.hooks, deps: { handlers: { spike: spikeHandler({ store: bed.bench, model: () => ({ model: "m", locality: locality.is }), contextOf: () => 32_000, isExcluded: (p) => p.startsWith("hidden/"), busy: () => false }) }, ...x.deps } });
          await opened.f.bench.start(session);
          return opened;
        },
        state: () => bed.bench.session(session)!.state,
        asked: async (n = 1) => { await until("a command is asked for", () => spikes.commands(spike.id).filter((c) => c.sessionId !== null).length >= n && bed.bench.session(session)!.state === "asking"); return spikes.commands(spike.id).filter((c) => c.sessionId !== null)[n - 1]!; },
        yes: (c, standing = false) => { spikes.setWarned(spike.id); spikes.allow(c.id, c.text, standing); },
        command: (i) => spikes.commands(spike.id)[i]!,
        ended: async () => { await until("the work ended", () => ["complete", "stopped", "cancelled"].includes(bed.bench.session(session)!.state), 15_000); return bed.bench.session(session)!.state; },
      });
    });
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 3 }); }
}

test("it changes a file, asks, waits without the model, runs after the yes, and answers with what it saw", () => room(async (r) => {
  const { lane } = await r.open([file("src/new.mjs", "console.log(6 * 7)\n"), run("node src/new.mjs", "to see the number"), "Yes. It printed 42."]);
  const c = await r.asked();
  assert.deepEqual([c.text, c.purpose, c.changed, c.state], ["node src/new.mjs", "to see the number", 1, "asked"]);
  await until("the model is free", () => lane.log.at(-1)?.startsWith("-") === true);
  assert.equal(existsSync(join(r.repo, "src")), false, "the person's clone is as it was");
  await wait(700); assert.equal(r.seen.length, 2); assert.equal(r.command(0).state, "asked", "nothing happens by itself");
  r.yes(c); assert.equal(await r.ended(), "complete");
  const done = r.command(0); assert.deepEqual([done.state, done.exit, done.output, done.busy], ["done", 0, "42\n", false]);
  assert.match(r.seen.at(-1)!.text, /exit code 0[\s\S]*<output>\n42/); assert.equal(lastWords(r.bed.bench, r.session), "Yes. It printed 42.");
  assert.match(r.seen[0]!.text, /You have 40 steps for this task, and each of your replies is one: 40 are left/);
  assert.deepEqual(r.seen[0]!.tools, ["change-file", "list-sources", "read-source", "run-command", "search-sources"]);
  assert.equal(runGit(r.repo, "show", `${done.commit}:src/new.mjs`), "console.log(6 * 7)");
  assert.deepEqual(filesContaining("SECRETQUESTION", [r.bed.storeDir]), []); assert.deepEqual(filesContaining("node src/new.mjs", [r.bed.storeDir]), []);
}));
test("a no comes with its reason and runs nothing; the same words may be asked again, and a standing yes covers only them", () => room(async (r) => {
  await r.open([run("echo a"), run("echo a"), run("echo a"), run("echo  a"), "Partly."]);
  const first = await r.asked(); r.bed.bench.spikes.refuse(first.id, "say b first");
  const second = await r.asked(2); assert.match(r.seen.at(-1)!.text, /did not allow this command\. They said: "say b first"/);
  assert.equal(r.command(0).startedAt, null); assert.equal(r.bed.bench.spikes.earlierNo(second)!.id, first.id);
  r.yes(second, true);
  const fourth = await r.asked(4); assert.deepEqual([r.command(2).byStanding, r.command(2).state], [true, "done"]); assert.equal(fourth.text, "echo  a");
  r.bed.bench.spikes.refuse(fourth.id, null); assert.equal(await r.ended(), "complete"); assert.match(r.seen.at(-1)!.text, /gave no reason/);
}));
test("what the person says is heard at the next reply and stays with the work", () => room(async (r) => {
  await r.open([run("echo a"), run("echo b"), "Yes."]);
  const c = await r.asked(); r.bed.bench.spikes.say(r.spike.id, r.session, "try a STREAM instead"); r.yes(c);
  const d = await r.asked(2); assert.match(r.seen[1]!.text, /---\nThe person says:\ntry a STREAM instead$/);
  r.yes(d); await r.ended(); assert.match(r.seen[2]!.text, /While you worked, the person said:\n- try a STREAM instead/); assert.equal(r.seen[2]!.text.split("STREAM").length, 2, "once");
}));
test("stopped: a waiting command is withdrawn, a running one ends, and a reply in progress is dropped, from the terminal too", () => room(async (r) => {
  const { f } = await r.open([run("sleep 60"), "Yes."]);
  r.yes(await r.asked()); await until("it runs", () => r.command(0).pid !== null); const pid = r.command(0).pid!;
  r.bed.bench.setState(r.session, "cancelled"); await until("it ended", () => r.command(0).state === "stopped");
  assert.throws(() => process.kill(-pid, 0));
  await until("the task ended", async () => (await f.tasks.list()).some((t) => t.kind === "kiln.bench" && t.status === "terminal"));
  const next = r.bed.bench.spikes.addSession(r.spike.id, "again", "m", "local").id; await f.bench.start(next);
  await until("it asks", () => r.bed.bench.session(next)!.state === "asking"); await f.bench.cancel(next);
  assert.deepEqual([r.command(1).state, r.command(1).because], ["refused", "the work was stopped"]); assert.deepEqual(r.bed.bench.spikes.waiting(), []);
}));
test("paused or out of time nothing new starts, not even an allowed command; with more time it goes on", () => room(async (r) => {
  const { spikes } = r.bed.bench; spikes.pause(r.spike.id, true);
  await r.open([run("echo a"), "Yes."]); await until("it waits", () => r.state() === "asking"); await wait(400); assert.equal(r.seen.length, 0);
  spikes.pause(r.spike.id, false); const c = await r.asked(); spikes.pause(r.spike.id, true); r.yes(c); await wait(700); assert.equal(r.command(0).state, "allowed");
  spikes.pause(r.spike.id, false); assert.equal(await r.ended(), "complete");
}));
test("the spike was ended: its agent's work ends with it", () => room(async (r) => {
  await r.open([run("echo a"), "Yes."]); await r.asked(); r.bed.bench.spikes.end(r.spike.id, "abandoned", { because: "x" });
  assert.equal(await r.ended(), "cancelled"); assert.equal(r.command(0).startedAt, null);
}));
test("a cap ends the work before the next reply, and a command that was allowed still runs", () => room(async (r) => {
  let cap: "cap-time" | null = null;
  await r.open([run("echo a"), "Yes."], { deps: { capReached: () => cap } }); const c = await r.asked(); cap = "cap-time"; r.yes(c);
  assert.equal(await r.ended(), "stopped"); assert.equal(r.bed.bench.session(r.session)!.stopCode, "cap-time"); assert.equal(r.command(0).state, "done");
}));
for (const point of ["bench.reply-received", "bench.round-saved", "bench.round-committed"] as const) for (const hit of point === "bench.round-committed" ? [0, 1] : [0, 1, 2]) {
  test(`ended at ${point}, time ${hit + 1}: after a restart the command has run once, and nothing was asked twice`, () => room(async (r) => {
    const steps = [run("echo x >> count.txt; cat count.txt"), "Yes."]; let hits = 0, letGo = (): void => {}, held = false;
    const one = await r.open(steps, { hooks: { at: (p: string) => (p === point && hits++ === hit ? new Promise<void>((go) => { held = true; letGo = go; }) : undefined), fault() {} } as Hooks });
    const allow = (): void => { const c = r.command(0); if (c?.state === "asked") r.yes(c); };
    await until("the point is reached", () => { allow(); return held; }, 10_000);
    const closing = one.f.close(); await wait(20); letGo(); await closing;
    await r.open(steps); await until("it ended", () => { allow(); return r.state() === "complete"; }, 10_000);
    const commands = r.bed.bench.spikes.commands(r.spike.id); assert.deepEqual(commands.map((c) => [c.state, c.output]), [["done", "x\n"]]);
  }));
}
test("KILN was closed while a command ran: it is stopped, it does not begin again, and only a new yes runs it", () => room(async (r) => {
  const steps = [run("echo x >> count.txt; sleep 2; cat count.txt"), "Yes."], one = await r.open(steps); r.yes(await r.asked(), true); await until("it runs", () => r.command(0).pid !== null && existsSync(join(r.spike.folder, "count.txt"))); const pid = r.command(0).pid!;
  await one.f.close(); assert.equal(r.command(0).state, "interrupted"); assert.throws(() => process.kill(-pid, 0));
  await r.open(steps); await until("it waits", () => r.state() === "asking"); await wait(500); assert.equal(r.command(0).state, "interrupted"); assert.equal(r.bed.bench.spikes.waiting().length, 1);
  r.yes(r.command(0)); assert.equal(await r.ended(), "complete"); assert.equal(r.command(0).output, "x\nx\n");
}));
test("it reaches nothing outside the spike's folder and none of git's data, whatever the path looks like", () => room(async (r) => {
  const { folder } = r.spike, outside = join(r.bed.home, "outside"); mkdirSync(join(outside, "d"), { recursive: true }); writeFileSync(join(outside, "x.txt"), "OUTSIDE");
  symlinkSync(outside, join(folder, "way")); symlinkSync(join(outside, "none.txt"), join(folder, "dangling")); symlinkSync(join(folder, ".git"), join(folder, "g")); mkdirSync(join(folder, "hidden")); writeFileSync(join(folder, "hidden", "h.txt"), "HIDDEN");
  const bad = ["../x", "/etc/hosts", "way/x.txt", "way/d/new.txt", "dangling", ".git", ".GIT", "g", "sub/.git/config", ".git/config", "a/../../x", "a.txt/b", "g/config", "", ".", "sub/.git\u200c/config", "code:../x"];
  for (const p of bad) assert.throws(() => placeIn(folder, p), new RegExp("spike's folder|git's own|leads|goes through|name a file"), JSON.stringify(p));
  assert.equal(placeIn(folder, `${folder}/a.txt`).path, "a.txt"); assert.equal(placeIn(folder, "code:./new/b.txt").path, "new/b.txt");
  await r.open([[...bad.map((path) => ({ tool: "change-file", args: { path, content: "CHANGED BY THE AGENT" } })), { tool: "read-source", args: { ref: "code:way/x.txt" } }, { tool: "read-source", args: { ref: "code:hidden/h.txt" } }, { tool: "change-file", args: { path: "hidden/h.txt", content: "CHANGED BY THE AGENT" } }, { tool: "search-sources", args: { query: "HIDDEN OUTSIDE one", scope: "code" } }, { tool: "list-sources", args: { scope: "notes" } }, { tool: "write-file", args: { path: "z.txt", content: "z" } }], "No."]);
  assert.equal(await r.ended(), "complete"); const last = r.seen.at(-1)!.text;
  assert.deepEqual(filesContaining("CHANGED BY THE AGENT", [outside, folder]), []); assert.equal(readFileSync(join(outside, "x.txt"), "utf8"), "OUTSIDE"); assert.equal(existsSync(join(folder, "z.txt")), false);
  assert.doesNotMatch(last.replace(/"query":"[^"]*"/g, ""), /OUTSIDE|HIDDEN/); assert.match(last, /code:a\.txt line 1: one/); assert.match(last, /there is no tool "write-file"/);
}));
test("a model elsewhere is not shown what looks like a secret; one of this machine is", async () => {
  for (const place of ["remote", "local"] as const) await room(async (r) => {
    writeFileSync(join(r.spike.folder, "keys.txt"), "token sk-abcdefghijklmnopqrstuv\n");
    const typed = r.bed.bench.spikes.addOwn({ spikeId: r.spike.id, text: "true sk-typedbyaperson0123456789", commit: null, minutes: 1 }); await runRecorded(r.bed.bench, typed.id); r.bed.bench.spikes.clear(typed.id); // its output is cleared, its words are not
    await r.open([{ tool: "read-source", args: { ref: "code:keys.txt" } }, run("cat keys.txt"), "Yes."]); r.yes(await r.asked()); await r.ended();
    assert.equal(r.seen.at(-1)!.text.includes("sk-abcdefghijklmnop"), place === "local"); assert.equal(r.seen[0]!.text.includes("sk-typedbyaperson"), place === "local"); assert.notEqual(r.command(1).secretFlag, null);
  }, { place });
});
test("the role's model moved elsewhere since the person agreed: nothing is sent there", () => room(async (r) => {
  r.locality.is = "remote"; await r.open(["Yes."]); assert.equal(await r.ended(), "stopped"); assert.equal(r.bed.bench.session(r.session)!.stopCode, "egress-blocked"); assert.equal(r.seen.length, 0);
}));
test("a request nobody could read is not asked; an empty answer gets one more try; the steps have an end", () => room(async (r) => {
  await r.open([run(""), run("x".repeat(9000)), "", "Yes."]); assert.equal(await r.ended(), "complete"); assert.equal(r.bed.bench.spikes.commands(r.spike.id).length, 0);
  assert.match(r.seen.at(-1)!.text, /too long for a person to read/);
}));
test("the person's own run needs no yes, is recorded the same way, and an agent's waits until it has ended", () => room(async (r) => {
  const { spikes } = r.bed.bench, own = spikes.addOwn({ spikeId: r.spike.id, text: "sleep 1; echo mine", commit: null, minutes: 1 }), running = runRecorded(r.bed.bench, own.id);
  await until("it runs", () => r.command(0).state === "running"); await r.open([run("echo a"), "Yes."]); r.yes(await r.asked()); await wait(350); assert.equal(r.command(1).state, "allowed");
  const { command } = await running; assert.deepEqual([command.state, command.output, command.busy], ["done", "mine\n", null]); await r.ended(); assert.equal(r.command(1).state, "done");
}));
test("a name with code/ before it is no new folder: the agent hears which name was meant; where there is such a folder it is one", () => room(async (r) => {
  await r.open([file("code/src/new.mjs", "1\n"), "Done."]); await r.ended();
  assert.match(r.seen.at(-1)!.text, /there is no folder \"?"code\"?" here.*Did you mean src\/new\.mjs\?/s); assert.equal(existsSync(join(r.spike.folder, "code")), false);
}));
