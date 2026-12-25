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
import { openFactory, type Factory } from "#durable/factory.ts";
import type { TaskSummary } from "#durable/types.ts";
import { GitFailure } from "#scan/git.ts";
import { scanKind, type ScanResult } from "#scan/task.ts";
import { flags, need } from "./cli-flags.ts";
import { createRealWorkers, type RealWorkers } from "./real-workers.ts";
import { beginScan, cameWithSpace, estimateScan, profileNow, recordCorrected, recordEstimate, scanReport, scanStatus, writeProfile, type Commit } from "./scan-service.ts";

/** With a writer of its own for as long as it takes: no `kiln owner` is needed. */
async function withWriter<T>(store: string, go: (commit: Commit) => Promise<T>): Promise<T> {
  const writer = await openAdminWriter(store);
  try { return await go((key, kind, request, effect) => writer.run(key, kind, request, effect)); } finally { await writer.close(); }
}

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
  const profile = await profileNow(f.store, f["repo-path"]).catch(unreadable);
  if (profile === null) return 1;
  const outcome = await withWriter(f.store, (commit) => writeProfile(commit, f["vault-path"], profile));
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
  const outcome = await withWriter(f.store, (commit) => recordCorrected(commit, `codebase-correct:${field}:${Date.now()}`, field, value, actorOf(f.by)));
  if (outcome.status === "refused") {
    console.error(`commit refused: ${outcome.reason}`);
    return 1;
  }
  if (json) console.log(JSON.stringify({ field, correctedValue: value, by: f.by }));
  else console.log(`PASS correction recorded: ${field} → "${value}" (by ${f.by})`);
  return 0;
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
  const written = await withWriter(f.store, (commit) => recordEstimate(commit, estimate));
  if (written.status === "refused") {
    console.error(`commit refused: ${written.reason}`);
    return 1;
  }
  if (estimateOnly) {
    if (json) console.log(JSON.stringify(estimate));
    else console.log(`scope: ${estimate.scope}\npasses: ${estimate.passes.join(", ")}\nestimate: ~${Math.round(estimate.estimateMs / 1000)}s for ${estimate.fileCount} file(s) in scope\n\nrun again without --estimate-only to start`);
    return 0;
  }

  let factory: Factory | undefined;
  const open = async (): Promise<Factory["tasks"]["create"]> => {
    factory = await openFactory({
      store: f.store,
      tasks: (s) => [...(real ? real.lane.kinds(s) : []), scanKind(s)],
      ...(real ? { lane: real.lane.api, workers: real.workers, policy: real.policy } : {}),
      configDir: f["config-dir"], factoryId: f["factory-id"], vaultPath: f["vault-path"],
    });
    await factory.ready;
    return factory.tasks.create;
  };
  try {
    const wanted = { repoPath: f["repo-path"], vaultPath: f["vault-path"], model: f.model };
    const created = await beginScan({ store: f.store, commit: (key, kind, request, effect) => withWriter(f.store, (commit) => commit(key, kind, request, effect)), create: open, wanted, scope: estimate.scope, came });
    if ("refused" in created) {
      console.error(created.refused);
      return 1;
    }
    let settled: TaskSummary | undefined;
    await until(async () => {
      settled = (await factory!.tasks.list()).find((t) => t.id === created.id);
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
    await factory?.close();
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
  const s = await scanStatus(f.store);
  if (json) console.log(JSON.stringify(s));
  else if (!s.started) console.log("no scan has been started yet");
  else if (s.fromSpace !== undefined || s.commit !== undefined) console.log(`status: done, by the explore space "${s.fromSpace}", at commit ${s.commit}`);
  else console.log(`status: ${s.status}${s.phase ? `, phase: ${s.phase}` : ""}${typeof s.moduleIndex === "number" ? `, module ${s.moduleIndex}` : ""}${s.waitingOnLane ? ", waiting on the lane" : ""}`);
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
  const r = await scanReport(f.store, f["repo-path"] && f["vault-path"] ? { repoPath: f["repo-path"], vaultPath: f["vault-path"] } : undefined);
  if (!r) {
    if (json) console.log(JSON.stringify({ completed: false }));
    else console.log("no completed scan to report on yet");
    return 0;
  }
  const page = r.pagesWritten.find((p) => p.includes("Scan report"));
  if (json) console.log(JSON.stringify(r));
  else console.log(`commit: ${r.commit}\n${r.fromSpace !== undefined ? `scanned by: the explore space "${r.fromSpace}", before this factory was made\n` : ""}passes run: ${r.passesRun.join(", ")}\npages written: ${r.pagesWritten.length}${page ? `\nsee: ${page}` : ""}${r.drifted ? `\ndrifted pages: ${r.drifted.length ? r.drifted.join(", ") : "none"}` : ""}`);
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
