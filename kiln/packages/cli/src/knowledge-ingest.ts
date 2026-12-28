// `kiln init`'s own real knowledge-bootstrap work (r28, SETUP-6, US3, FR-061/062): everything that actually
// touches a vault or schedules a real keeper conversation lives here, in `cli` — `checks/boundaries.json`
// grants `cli` the `knowledge`/`lane`/`workers` imports this needs, not `server` (the SAME cli/server
// asymmetry US2 already found for the owner's own signing key; `server/setup/knowledge.ts` stays a pure
// repository scan because of it). Reuses, never reinvents: `createRealWorkers`/`realWikiPort` are the EXACT
// same wiring `kiln owner` already starts with.
//
// Found during implementation: a ticked source's own real ingest is a genuine, multi-turn keeper conversation
// against a real model — `keeper.ts`'s own comments record real runs taking anywhere from ~28s to ~167s, with
// a 600s ceiling. FR-061 requires this to never block any LATER STEP, but an in-process, unawaited promise
// chain still keeps `kiln init`'s own Node process alive until it settles (nothing here unrefs its timers) —
// so the whole CLI invocation would not actually exit until ingest finished, even though every step's own
// output already printed. That is wrong for `--no-browser` specifically: first-run.md's own goal is control
// back in a reasonable time. The fix mirrors FR-021's OWN already-established precedent for model downloads
// (`models.ts`'s `pullModel`): a genuinely DETACHED, unref'd child process does the real ingest, independent
// of `kiln init`'s own lifetime — `kiln init` itself only ever writes the starter schema and spawns it.
import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import { labelled } from "#knowledge/labels.ts";
import { addRawSource, commitUnitWork, ensureVault, findCommitForUnit, writeVaultFile, inTurn } from "#knowledge/vault.ts";
import type { MachineReport } from "#server/setup/machine.ts";
import type { CheckedModel } from "#server/setup/models.ts";
import type { KnowledgeSource } from "#server/setup/knowledge.ts";
import { flags, need } from "./cli-flags.ts";
import { createRealWorkers } from "./real-workers.ts";
import { whenFree } from "./when-free.ts";
import { makeWikiPort } from "./wiki-port.ts";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const WORKSHOP_SEED_UNIT = "setup-workshop-seed";

/** FR-062: the workshop's own wiki seeded with what setup itself already measured to be true — the checked
 * models and the measured machine. A direct, deterministic write (no model involved — there is nothing here
 * for a keeper to summarize or decide); idempotent across a resumed `kiln init` via `findCommitForUnit`, the
 * SAME discipline every other US2 commit site already follows. */
export async function seedWorkshopKnowledge(workshopWikiPath: string, report: MachineReport, checked: CheckedModel[]): Promise<{ commit: string | null; pages: string[] }> {
  await ensureVault(workshopWikiPath);
  const pages = ["pages/machine.md", "pages/models.md"];
  const already = await findCommitForUnit(workshopWikiPath, WORKSHOP_SEED_UNIT);
  if (already) return { commit: already, pages };

  const machineRaw = `# The measured machine\n\nMeasured by \`kiln doctor\` during setup.\n\n\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\`\n`;
  const modelsRaw = `# The checked models\n\nMeasured by \`kiln check model\` during setup.\n\n\`\`\`json\n${JSON.stringify(checked, null, 2)}\n\`\`\`\n`;
  return inTurn(workshopWikiPath, async () => {
    await addRawSource(workshopWikiPath, "setup-machine", machineRaw);
    await addRawSource(workshopWikiPath, "setup-models", modelsRaw);

    const machinePage = `# The machine\n\nWhat \`kiln doctor\` measured about this machine during setup — see [the raw measurement](../raw/setup-machine.md).\n\n- ${report.checks.length} check(s) run\n- recommendation: ${JSON.stringify(report.recommendation)}\n`;
    const modelsPage = `# The models\n\nWhat \`kiln check model\` measured about each bound model during setup — see [the raw measurement](../raw/setup-models.md).\n\n${checked.map((m) => `- \`${m.id}\` (${m.provider}, ${m.family} ${m.version})`).join("\n")}\n`;
    await writeVaultFile(workshopWikiPath, "pages/machine.md", labelled(machinePage, "ingest"));
    await writeVaultFile(workshopWikiPath, "pages/models.md", labelled(modelsPage, "ingest"));
    await writeVaultFile(workshopWikiPath, "index.md", `# Index\n\nEvery page in this vault, one line each. Kept current by the keeper on every ingest.\n\n- [machine](pages/machine.md) — the measured machine\n- [models](pages/models.md) — the checked models\n`);

    const commit = await commitUnitWork(workshopWikiPath, WORKSHOP_SEED_UNIT, ["raw/setup-machine.md", "raw/setup-models.md", ...pages, "index.md"], "wiki: seed workshop knowledge from setup");
    return { commit, pages };
  });
}

export interface IngestKickoff {
  /** The detached worker's own pid — tests wait on this to settle (`wiki.ingest-completed`, polled from the
   * record directly) rather than on the (intentionally un-awaited) child itself. */
  pid: number | undefined;
}

/** Writes the starter wiki schema (FR-061, before any ingest begins) via `ensureVault`, then spawns a
 * detached, unref'd worker process that ingests the ticked sources sequentially, one at a time, on the lane —
 * mirroring `pullModel`'s own exact precedent for a genuinely background, non-blocking operation (see this
 * file's own header comment for why an in-process chain was rejected). Nothing here waits for that worker. */
export async function startKnowledgeIngest(opts: {
  wikiPath: string;
  storePath: string;
  configDir: string;
  factoryId: string;
  repoPath: string;
  ticked: KnowledgeSource[];
  by: string;
}): Promise<IngestKickoff> {
  await ensureVault(opts.wikiPath);
  if (opts.ticked.length === 0) return { pid: undefined };
  const sourcesDir = await mkdtemp(join(tmpdir(), "k28-knowledge-ingest-"));
  const sourcesFile = join(sourcesDir, "sources.json");
  await writeFile(sourcesFile, JSON.stringify(opts.ticked), "utf8");
  const args = [
    "_knowledge-ingest-worker",
    "--wiki-path", opts.wikiPath,
    "--store", opts.storePath,
    "--config-dir", opts.configDir,
    "--factory-id", opts.factoryId,
    "--repo-path", opts.repoPath,
    "--sources-file", sourcesFile,
    "--by", opts.by,
  ];
  const log = openSync(join(dirname(opts.storePath), "knowledge-ingest.log"), "a"); // nobody watches this process: what went wrong is read here
  const child = spawn(process.execPath, [MAIN, ...args], { stdio: ["ignore", log, log], detached: true });
  closeSync(log);
  child.on("error", () => {});
  child.unref();
  return { pid: child.pid };
}

/** The detached worker's own entry point (`kiln _knowledge-ingest-worker`, dispatched from `main.ts` exactly
 * like every other durable-needing subcommand) — opens the SAME real lane/workers/wiki-port wiring `kiln
 * owner` uses, ingests every source named in `--sources-file` IN ORDER, one at a time (awaited — this whole
 * process exists only to do this), then closes the factory and exits. One source's own failure (a thrown
 * error, not an ordinary refusal — `factory.wikiIngest` already returns refusals as plain objects, never
 * throws for them) is caught and never stops the sources still queued behind it, mirroring FR-021's own "a
 * model download failure... does not block the rest of setup." Never reached by a person directly — it has
 * no usage text of its own, matching every other internal-only dispatch in `main.ts`. */
export async function knowledgeIngestWorkerCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) {
    console.error(f.error);
    return 2;
  }
  const bad = need(f, ["wiki-path", "store", "config-dir", "factory-id", "repo-path", "sources-file", "by"]);
  if (bad) {
    console.error(bad);
    return 2;
  }
  const ticked: KnowledgeSource[] = JSON.parse(await readFile(f["sources-file"], "utf8"));
  const real = createRealWorkers(f["config-dir"]);
  const factory: Factory = await whenFree(() => openFactory({
    store: f.store,
    lane: real.lane.api,
    tasks: real.lane.kinds,
    workers: real.workers,
    policy: real.policy,
    wiki: makeWikiPort(f["repo-path"]),
    configDir: f["config-dir"],
    factoryId: f["factory-id"],
    vaultPath: f["wiki-path"],
  }), { waitMs: 30 * 60_000 }); // the roadmap step has it first
  try {
    await factory.ready;
    for (const source of ticked) {
      try {
        const content = await readFile(join(f["repo-path"], source.path), "utf8");
        const slug = source.path.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9/-]+/gi, "-");
        const done = await factory.wikiIngest(slug, content, undefined, f.by);
        console.log(`${source.path}: ${JSON.stringify(done).slice(0, 500)}`);
      } catch (e) {
        console.error(`${source.path}: ${(e as Error).name}: ${(e as Error).message}`);
        // this source's own failure is this source's own problem — every other ticked source still runs
      }
    }
  } finally {
    await factory.close();
    await rm(join(f["sources-file"], ".."), { recursive: true, force: true });
  }
  return 0;
}
