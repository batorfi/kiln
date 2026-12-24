// `kiln scan profile|correct|start|status|report` (r30, contracts/codebase-scan.md): the codebase profile and
// full scan's own CLI surface. Profile/correct commit through `durable/src/admin.ts`'s ownerless writer — the
// SAME mechanism `kiln check model`/`kiln check config --apply` already use to commit a single event without
// needing a live `kiln owner` process to broker it (that file's own header: "coexists with a live `kiln owner`
// process through SQLite's own busy-timeout"). `start`/`status`/`report` open a real `kiln.scan`-capable
// factory (`openFactory`, `#scan/task.ts`'s `scanKind`) — US2's own structural passes (1-4, 6-7) call no lane
// and no model.
//
// US3/T030: pass 5 (understanding) needs a real lane/workers/policy, exactly like `knowledge-ingest.ts` already
// wires for the keeper role — `createRealWorkers(f["config-dir"])` is tried here, the SAME call
// `knowledgeIngestWorkerCommand` makes. Unlike that file, a failure to construct one (no `kiln.config/` tree at
// this path, or no local provider declared — `ProviderMissingError`/`ConfigDirectoryMissingError`/
// `ConfigInvalidError`, all thrown synchronously) is caught here rather than left to fail the whole command:
// `scan/src/task.ts`'s own `understanding-run` already degrades honestly (every module recorded "not
// understood") when `services.lane`/`services.workers` are absent, so a scan with no model configured still
// completes its other six passes rather than refusing to run at all (FR-013's "local by default" is about
// passes 1-4 needing no model; it was never a promise that pass 5 works without one).
import { openAdminWriter } from "#durable/admin.ts";
import { openFactory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { TaskSummary } from "#durable/types.ts";
import { buildProfile, recordCorrection } from "#scan/profile.ts";
import { adoptedIn } from "#explore/adopt.ts";
import { checkPageDrift, driftedPages, readRawScanFact, sameCode, writeScanPage } from "#scan/pages.ts";
import { estimateMs, renderProfilePage } from "#scan/profile-page.ts";
import { scanKind, ALL_SCAN_PASS_NAMES, type ScanResult } from "#scan/task.ts";
import { withSource } from "#scan/source.ts";
import type { StructureResult } from "#scan/structure.ts";
import { currentCommit, GitFailure } from "#scan/git.ts";
import { flags, need } from "./cli-flags.ts";
import { createRealWorkers, type RealWorkers } from "./real-workers.ts";

async function until(cond: () => Promise<boolean>, what: string, tries = 4800): Promise<void> {
  for (let i = 0; i < tries; i++) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** `init-commands.ts`'s own `actorOf` precedent, applied here too: a bare name (never containing `@`/`:`)
 * fails `appendEvent`'s own `ACTOR_PATTERN` validation (`contracts/events/grammar.ts`) — found while exercising
 * `kiln scan correct` against a real store, the SAME class of pre-existing bug r28's own research.md R12
 * already documents for its own `--owner` flag. */
function actorOf(by: string): string {
  return by.includes("@") || by.includes(":") ? by : `human@${by}`;
}

const USAGE = "usage: kiln scan profile --store <dir> --repo-path <path> --vault-path <path> [--json]\n" +
  "       kiln scan correct <field> <value> --store <dir> --by <person> [--json]\n" +
  "       kiln scan start [--estimate-only] --store <dir> --repo-path <path> --vault-path <path> --config-dir <dir> --factory-id <id> --model <id> [--json]\n" +
  "       kiln scan status --store <dir> [--json]\n" +
  "       kiln scan report --store <dir> [--repo-path <path> --vault-path <path>] [--json]";

/** A repository that git cannot read is said to be so, in one line. */
function unreadable(e: unknown): null {
  if (!(e instanceof GitFailure)) throw e;
  console.error(`the repository could not be read: ${e.reason}`);
  return null;
}

async function profileCommand(args: string[]): Promise<number> {
  const json = args.includes("--json"); // `flags()` only parses `--name value` pairs (cli-flags.ts's own header) — a bare flag must be filtered out first (doctor-commands.ts's own precedent)
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const bad = need(f, ["store", "repo-path", "vault-path"]);
  if (bad) {
    console.error(`${bad}\n${USAGE}`);
    return 2;
  }
  const read = await buildProfile(f["repo-path"]).catch(unreadable);
  if (read === null) return 1;
  let profile = read;
  // FR-003: every prior correction still wins over this fresh read — replayed from the record, never cached
  // in a way that could drift from what was actually committed.
  const priorCorrections = (await showRecord(f.store)).filter((e) => e.type === "codebase.profile-corrected");
  for (const e of priorCorrections) {
    const data = e.data as { field: string; value: string; by: string };
    profile = recordCorrection(profile, data.field, data.value, data.by);
  }
  await writeScanPage(f["vault-path"], { relativePath: "pages/codebase/profile.md", citedCommit: profile.commit ?? "HEAD", label: "measured", body: renderProfilePage(profile) });
  const writer = await openAdminWriter(f.store);
  let outcome;
  try {
    outcome = await writer.run("codebase-profile", "codebase.profile", {}, async (tx) => {
      await appendEvent(tx, { type: "codebase.profiled", subject: "codebase", at: Date.now(), actor: "system", cause: "codebase-profile", data: { categories: ["shape", "build-and-test", "conventions", "guidance", "history", "risk"] } });
      return { ok: true };
    });
  } finally {
    await writer.close();
  }
  if (outcome.status === "refused") {
    console.error(`commit refused: ${outcome.reason}`);
    return 1;
  }
  if (json) console.log(JSON.stringify(profile));
  else console.log(`PASS codebase profile written to ${f["vault-path"]}/pages/codebase/profile.md`);
  return 0;
}

async function correctCommand(args: string[]): Promise<number> {
  const [field, value, ...rest] = args;
  if (typeof field !== "string" || typeof value !== "string") {
    console.error(`kiln scan correct <field> <value> --store <dir> --by <person>\n${USAGE}`);
    return 2;
  }
  const json = rest.includes("--json");
  const f = flags(rest.filter((a) => a !== "--json"));
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const bad = need(f, ["store", "by"]);
  if (bad) {
    console.error(`${bad}\n${USAGE}`);
    return 2;
  }
  const writer = await openAdminWriter(f.store);
  let outcome;
  try {
    outcome = await writer.run(`codebase-correct:${field}:${Date.now()}`, "codebase.correct", { field, value }, async (tx) => {
      await appendEvent(tx, { type: "codebase.profile-corrected", subject: "codebase", at: Date.now(), actor: actorOf(f.by), cause: `codebase-correct:${field}`, data: { field, value, by: actorOf(f.by) } });
      return { ok: true };
    });
  } finally {
    await writer.close();
  }
  if (outcome.status === "refused") {
    console.error(`commit refused: ${outcome.reason}`);
    return 1;
  }
  if (json) console.log(JSON.stringify({ field, correctedValue: value, by: f.by }));
  else console.log(`PASS correction recorded: ${field} → "${value}" (by ${f.by})`);
  return 0;
}

/** FR-010: scope, passes, and a machine-time estimate, shown before anything starts — a light, explainable
 * heuristic (file count only; no content is read for this). All seven passes always execute (found missing
 * "understanding" here while exercising quickstart.md's Scenario 2 live, T043 — `SCAN_PASS_NAMES`'s own six
 * names are narrower, scoped to `scan.pass-completed`'s single-pass enum, never a "what will run" answer); this
 * says nothing about whether pass 5 (understanding) will actually run a model this time, since that depends on
 * whether `--config-dir` resolves to a real provider at `start` time (see this file's own header comment), not
 * knowable yet at estimate time — a model absent there still runs the pass, recording every module honestly as
 * "not understood" rather than skipping it. */
async function estimateScan(repoPath: string): Promise<{ scope: string; passes: AllScanPassNamesLiteral; estimateMs: number; fileCount: number }> {
  const fileCount = await withSource(repoPath, {}, async (s) => s.files.length);
  return { scope: "whole-repository", passes: [...ALL_SCAN_PASS_NAMES], estimateMs: estimateMs(fileCount), fileCount };
}
type AllScanPassNamesLiteral = (typeof ALL_SCAN_PASS_NAMES)[number][];

/** The scan that came with an explore space, when it was of the code as it is now and this factory has not scanned since. `left`: modules that no model has described. */
async function cameWithSpace(store: string, repoPath: string, vaultPath: string): Promise<{ space: string; commit: string; exclude: string[]; scan: ScanResult; left: number } | undefined> {
  const a = await adoptedIn(store);
  if (!a?.commit || !a.scan || (await withReader(store, (r) => r.tasks({ kind: "kiln.scan" }))).length > 0) return undefined;
  const commit = a.commit, facts = await Promise.all(["inventory", "structure", "repository", "build-ci", "complexity"].map((x) => readRawScanFact(vaultPath, commit, x)));
  if (facts.includes(undefined) || !(await sameCode(repoPath, commit, await currentCommit(repoPath)))) return undefined;
  return { space: a.space ?? "", commit, exclude: a.exclude ?? [], scan: a.scan, left: Math.max(0, (JSON.parse(facts[1]!) as StructureResult).modules.length - a.scan.modulesWritten) };
}

async function startCommand(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const estimateOnly = args.includes("--estimate-only");
  const f = flags(args.filter((a) => a !== "--json" && a !== "--estimate-only"));
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const bad = need(f, ["store", "repo-path", "vault-path", "config-dir", "factory-id", "model"]);
  if (bad) {
    console.error(`${bad}\n${USAGE}`);
    return 2;
  }
  const came = await cameWithSpace(f.store, f["repo-path"], f["vault-path"]).catch(unreadable);
  if (came === null) return 1;
  let real: RealWorkers | undefined;
  try {
    real = createRealWorkers(f["config-dir"]);
  } catch {
    real = undefined; // see this file's own header comment — pass 5 degrades honestly rather than refusing the whole scan
  }
  if (came && (came.left === 0 || !real)) { // r43 T051 (FR-051): nothing is read a second time only because there is a factory now
    if (json) console.log(JSON.stringify({ ...came.scan, fromSpace: came.space }));
    else console.log(`the explore space "${came.space}" has read this code already (commit ${came.commit.slice(0, 8)}), and what it found is in ${f["vault-path"]}. Nothing to repeat.${came.left > 0 ? ` No model has described ${came.left} of its modules, and none is set up here that could.` : ""}`);
    return 0;
  }
  const estimate = await estimateScan(f["repo-path"]).catch(unreadable);
  if (estimate === null) return 1;
  const writer = await openAdminWriter(f.store);
  try {
    const outcome = await writer.run(`scan-estimate:${Date.now()}`, "scan.estimate", {}, async (tx) => {
      await appendEvent(tx, { type: "scan.estimated", subject: "scan", at: Date.now(), actor: "system", cause: "scan-estimate", data: { scope: estimate.scope, passes: estimate.passes, estimateMs: estimate.estimateMs } });
      return { ok: true };
    });
    if (outcome.status === "refused") {
      console.error(`commit refused: ${outcome.reason}`);
      return 1;
    }
  } finally {
    await writer.close();
  }
  if (estimateOnly) {
    if (json) console.log(JSON.stringify(estimate));
    else console.log(`scope: ${estimate.scope}\npasses: ${estimate.passes.join(", ")}\nestimate: ~${Math.round(estimate.estimateMs / 1000)}s for ${estimate.fileCount} file(s) in scope\n\nrun again without --estimate-only to start`);
    return 0;
  }

  // r60 (FR-023): the code goes on, and is read again. One that was cut off goes on; one that read this very commit is not repeated.
  const wanted = { repoPath: f["repo-path"], vaultPath: f["vault-path"], model: f.model }, before = await withReader(f.store, (r) => r.tasks({ kind: "kiln.scan" })), last = before.at(-1);
  const had = last?.input as typeof wanted | undefined, asBefore = had !== undefined && had.repoPath === wanted.repoPath && had.vaultPath === wanted.vaultPath && had.model === wanted.model;
  const running = last !== undefined && last.status !== "terminal", read = last?.outcome?.status === "completed" ? (last.outcome as unknown as { result: ScanResult }).result.commit : undefined;
  const same = running || (asBefore && read !== undefined && read === (await currentCommit(f["repo-path"]))), nth = same ? before.length - 1 : before.length, numbered = (key: string): string => (nth === 0 ? key : `${key}:${nth + 1}`);

  const startWriter = await openAdminWriter(f.store);
  try {
    const outcome = await startWriter.run(numbered("scan-start"), "scan.start", {}, async (tx) => {
      await appendEvent(tx, { type: "scan.started", subject: "scan", at: Date.now(), actor: "system", cause: "scan-start", data: { scope: estimate.scope } });
      return { ok: true };
    });
    if (outcome.status === "refused") {
      console.error(`commit refused: ${outcome.reason}`);
      return 1;
    }
  } finally {
    await startWriter.close();
  }

  const factory = await openFactory({
    store: f.store,
    tasks: (s) => [...(real ? real.lane.kinds(s) : []), scanKind(s)],
    ...(real ? { lane: real.lane.api, workers: real.workers, policy: real.policy } : {}),
    configDir: f["config-dir"], factoryId: f["factory-id"], vaultPath: f["vault-path"],
  });
  try {
    await factory.ready;
    const created = same ? { status: "repeat" as const, id: last!.id } : await factory.tasks.create(numbered("kiln-scan"), "kiln.scan", { repoPath: f["repo-path"], vaultPath: f["vault-path"], model: f.model, ...(came ? { commit: came.commit, factsHere: true, exclude: came.exclude } : {}) }, { kind: "factory" });
    if (created.status === "refused") {
      console.error(`could not start the scan: ${created.reason}`);
      return 1;
    }
    let settled: TaskSummary | undefined;
    await until(async () => {
      settled = (await factory.tasks.list()).find((t) => t.id === created.id);
      return settled?.status === "terminal";
    }, `kiln.scan task ${created.id} to finish its structural passes`);
    if (!settled?.outcome || settled.outcome.status !== "completed") {
      console.error(`scan did not complete: ${JSON.stringify(settled?.outcome)}`);
      return 1;
    }
    const result = settled.outcome.result as unknown as ScanResult;
    if (json) console.log(JSON.stringify(result));
    else console.log(`PASS scan completed — passes run: ${result.passesRun.join(", ")}; pages written: ${result.pagesWritten.length}`);
    return 0;
  } finally {
    await factory.close();
  }
}

async function statusCommand(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const bad = need(f, ["store"]);
  if (bad) {
    console.error(`${bad}\n${USAGE}`);
    return 2;
  }
  const tasks = await withReader(f.store, (r) => r.tasks({ kind: "kiln.scan" }));
  const latest = tasks[tasks.length - 1];
  if (!latest) {
    const a = await adoptedIn(f.store);
    if (a?.commit) {
      if (json) console.log(JSON.stringify({ started: true, status: "terminal", phase: null, moduleIndex: null, waitingOnLane: false, fromSpace: a.space, commit: a.commit }));
      else console.log(`status: done, by the explore space "${a.space}", at commit ${a.commit}`);
      return 0;
    }
    if (json) console.log(JSON.stringify({ started: false }));
    else console.log("no scan has been started yet");
    return 0;
  }
  const checkpoint = latest.checkpoint as { phase?: string; moduleIndex?: number } | undefined;
  // T036: `latest.status === "waiting"` while parked in `understanding-collect` (task.ts's own `{status:
  // "waiting", on:[id]}` commit) means this scan is currently waiting its own turn for the lane, exactly like
  // any other role-bound unit — never a separate, scan-specific state of its own.
  const waitingOnLane = latest.status === "waiting" && checkpoint?.phase === "understanding-collect";
  if (json) console.log(JSON.stringify({ started: true, status: latest.status, phase: checkpoint?.phase ?? null, moduleIndex: checkpoint?.moduleIndex ?? null, waitingOnLane }));
  else console.log(`status: ${latest.status}${checkpoint?.phase ? `, phase: ${checkpoint.phase}` : ""}${checkpoint?.moduleIndex !== undefined ? `, module ${checkpoint.moduleIndex}` : ""}${waitingOnLane ? ", waiting on the lane" : ""}`);
  return 0;
}

async function reportCommand(args: string[]): Promise<number> {
  const json = args.includes("--json");
  const f = flags(args.filter((a) => a !== "--json"));
  if ("error" in f) {
    console.error(`${f.error}\n${USAGE}`);
    return 2;
  }
  const bad = need(f, ["store"]);
  if (bad) {
    console.error(`${bad}\n${USAGE}`);
    return 2;
  }
  const tasks = await withReader(f.store, (r) => r.tasks({ kind: "kiln.scan" }));
  const latest = [...tasks].reverse().find((t) => t.status === "terminal");
  const a = latest ? undefined : await adoptedIn(f.store);
  if (!a?.scan && (!latest?.outcome || latest.outcome.status !== "completed")) {
    if (json) console.log(JSON.stringify({ completed: false }));
    else console.log("no completed scan to report on yet");
    return 0;
  }
  const result = a?.scan ?? ((latest!.outcome as { result: unknown }).result as ScanResult);
  const reportPage = result.pagesWritten.find((p) => p.includes("Scan report"));
  // FR-043: optional — only when both are given can this command compare the scan's own cited commit against
  // the repository's CURRENT one (`checkPageDrift`, pages.ts) to say which already-written pages have drifted.
  let drifted: string[] | undefined;
  if (f["repo-path"] && f["vault-path"]) {
    const nowCommit = await currentCommit(f["repo-path"]);
    drifted = a ? (await driftedPages(f["vault-path"], nowCommit, f["repo-path"])).map((d) => d.page) : []; // what a space brought holds more pages than its last scan wrote
    if (!a) for (const p of [...result.pagesWritten, ...(result.modulePages ?? [])]) {
      const status = await checkPageDrift(f["vault-path"], p, nowCommit, f["repo-path"]);
      if (status?.drifted) drifted.push(p);
    }
  }
  if (json) console.log(JSON.stringify({ ...result, drifted, ...(a ? { fromSpace: a.space } : {}) }));
  else console.log(`commit: ${result.commit}\n${a ? `scanned by: the explore space "${a.space}", before this factory was made\n` : ""}passes run: ${result.passesRun.join(", ")}\npages written: ${result.pagesWritten.length}${reportPage ? `\nsee: ${reportPage}` : ""}${drifted ? `\ndrifted pages: ${drifted.length ? drifted.join(", ") : "none"}` : ""}`);
  return 0;
}

export async function scanCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "profile") return profileCommand(args);
  if (sub === "correct") return correctCommand(args);
  if (sub === "start") return startCommand(args);
  if (sub === "status") return statusCommand(args);
  if (sub === "report") return reportCommand(args);
  console.error(sub ? `unknown subcommand "${sub}"\n${USAGE}` : USAGE);
  return 2;
}
