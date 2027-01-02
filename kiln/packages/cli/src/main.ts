// kiln — the command line. r12: `kiln check [name…] [--json]` (contracts/cli-check.md).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CHECK_NAMES, runChecks } from "#checks/index.ts";
import { checkConfig } from "#checks/config.ts";
import { askedBy } from "./acting.ts";
import { helpFor, helpText, notKnown } from "./help.ts";
import { startAgain } from "./start-again.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import type { CheckName, CheckResult } from "#checks/index.ts";
import { PASS } from "#record/report.ts";
import { isEntryPoint } from "#record/entry.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { release } from "#record/release.ts";

const USAGE = `usage: kiln check [${CHECK_NAMES.join("|")}]… [--json]\n       kiln check config --dir <path> [--json]  (check a kiln.config/-shaped tree other than the repository root's)\n${GATE_USAGE}\n       kiln confirm [--list] | <number> [--drop]  (what Claude Code prepared, and what waits for your yes)\n       kiln brief draft|approve|show  ·  kiln constitution|charter|design-system draft|approve|amend  ·  kiln decision propose|approve-list|list|decide|show  ·  kiln skeleton init|verify  (a new product — run any with no arguments for its own usage)`;

function render(r: CheckResult): string {
  const count = r.scanned === undefined ? "" : ` — scanned ${r.scanned} files`;
  if (r.ok) return [`${PASS} ${r.name}${count}`, ...r.notes.map((n) => `note: ${n}`)].join("\n");
  const lines = [`FAIL ${r.name} — ${r.failures.length} failure${r.failures.length === 1 ? "" : "s"}${count}`];
  for (const f of r.failures) lines.push(`  ${f.code}${f.file ? ` ${f.file}` : ""}: ${f.detail}`);
  for (const n of r.notes) lines.push(`note: ${n}`);
  return lines.join("\n");
}

/** r32: these look after the program itself and do not use the workshop. */
const NO_HOME = new Set(["uninstall", "update", "doctor", "_try", "demo", "help", "--version", "--help", undefined]);
export async function main(argv: readonly string[]): Promise<number> {
  const said = helpFor(argv); if (said !== null) return said; const no = notKnown(argv); if (no !== null) { console.error(no); return 2; }
  if (release().installed && !NO_HOME.has(argv[0])) { const { usedHere } = await import("./update.ts"), why = await usedHere(argv[0]); if (why !== null) { console.error(why); return 1; } }
  const agent = askedBy(); // r68: every command goes through here, so nothing that is for the person can be done by another way
  if (argv[0] !== "check" || argv.includes("--apply")) { const { withFactoryNamed } = await import("./pick-factory.ts"), whole = withFactoryNamed(argv, agent !== null); if (typeof whole === "string") { console.error(`${whole}.`); return 2; } argv = whole; } // the checks of KILN's own source run also where none of its parts is installed
  return agent === null ? asked(argv) : import("./prepared-commands.ts").then((m) => m.asAgent(agent, argv, asked));
}
function asked(argv: readonly string[]): number | Promise<number> {
  const [command, ...rest] = argv;
  // r43 (FR-008): a space has no gates. Looked at only when a store is named that has a space's file beside it.
  const at = rest.indexOf("--store");
  if (command !== undefined && at !== -1 && rest[at + 1] !== undefined && existsSync(join(rest[at + 1], "..", "space.json"))) {
    return import("./explore-commands.ts").then((m) => m.refuseInSpace(command, rest) ?? run(argv));
  }
  return run(argv);
}

function run(argv: readonly string[]): number | Promise<number> {
  const [command, ...rest] = argv;
  // loaded on demand: `kiln check` must not pull in the durable package (and the library behind it)
  if (command === "confirm") return import("./prepared-commands.ts").then((m) => m.confirmCommand(rest)); // r68
  if (command === "owner") return import("./gate-commands.ts").then((m) => m.ownerCommand(rest));
  if (command === "gate" && ["read", "comment", "answer", "change", "approve", "revise", "reject", "look-again"].includes(rest[0] ?? "")) return import("./gate-paper-commands.ts").then((m) => m.paperCommand(rest[0]!, rest.slice(1))); // r63 T021
  if (command === "gate" && (rest[0] === "wait" || rest[0] === "try-together")) return import("./meet-commands.ts").then((m) => m.meetCommand(rest[0] as "wait", rest.slice(1))); // r66 T029
  if (command === "factories") return import("./meet-commands.ts").then((m) => m.factoriesCommand(rest)); // r66 T029
  if (command === "gate" && rest[0] === "clarify") return import("./gate-clarify-command.ts").then((m) => m.clarifyCommand(rest.slice(1))); // r65 T019
  if (command === "feature" && (rest[0] === "publish" || rest[0] === "merge")) return import("./merge-commands.ts").then((m) => m.mergeCommand(rest[0] as "publish" | "merge", rest.slice(1))); // r63 T041
  if ((command === "gate" && (rest[0] === "commands" || rest[0] === "built")) || (command === "feature" && rest[0] === "go-on")) return import("./build-commands.ts").then((m) => m.buildCommand(rest[0] as "commands" | "built" | "go-on", rest.slice(1))); // r63 T036
  if (command === "gate") return import("./gate-commands.ts").then((m) => m.gateCommand(rest[0], rest.slice(1)));
  if (command === "record") return import("./record-commands.ts").then((m) => m.recordCommand(rest[0], rest.slice(1)));
  if (command === "feature") return import("./feature-commands.ts").then((m) => m.featureCommand(rest[0], rest.slice(1)));
  // r20 (DIR-6/WEB-6): `kiln needs` and `kiln status` — the same channel-only discipline as owner/gate/feature above.
  if (command === "now") return import("./now-commands.ts").then((m) => m.nowCommand(rest)); // r63
  if (command === "needs") return import("./needs-commands.ts").then((m) => m.needsCommand(rest));
  if (command === "insights") return import("./insight-commands.ts").then((m) => m.insightsCommand(rest)); // r36
  if (command === "flow") return import("./flow-commands.ts").then((m) => m.flowCommand(rest[0], rest.slice(1))); // r36
  if (command === "watch") return import("./watch-commands.ts").then((m) => m.watchCommand(rest)); // r69
  if (command === "trace") return import("./trace-commands.ts").then((m) => m.traceCommand(rest[0], rest.slice(1))); // r36
  if (command === "status") return import("./needs-commands.ts").then((m) => m.statusCommand(rest));
  // r21 (HITL-1/HITL-2/WEB-5): `kiln unit steer|decide-risky` and `kiln notify set` — same channel-only discipline.
  if (command === "unit") return import("./unit-commands.ts").then((m) => m.unitCommand(rest[0], rest.slice(1)));
  if (command === "notify") return import("./notify-commands.ts").then((m) => m.notifyCommand(rest[0], rest.slice(1)));
  // r18: `kiln director accept|reject` needs the owner channel; `ask-draft`/`ask` need durable's offline
  // reader — none of the four is reachable from bare `kiln check`, same reasoning as owner/gate/feature above.
  if (command === "director") return import("./director-commands.ts").then((m) => m.directorCommand(rest[0], rest.slice(1)));
  // r22 (US1-US6): `kiln roadmap *` — brief show/edit are pure `kiln.config/` file ops; everything else needs the owner channel, same reasoning as owner/gate/feature above.
  if (command === "roadmap") return import("./roadmap-commands.ts").then((m) => m.roadmapCommand(rest[0], rest.slice(1)));
  // r23 (research.md R10): `kiln wiki *` — every op needs the owner channel, same reasoning as roadmap above.
  if (command === "wiki") return import("./wiki-commands.ts").then((m) => m.wikiCommand(rest[0], rest.slice(1)));
  // r25 (HOST-1/LANE-4/WORK-6): `kiln workshop start|register|retire|list` — the supervisor process and its
  // own channel, same reasoning as owner/gate/feature above.
  if (command === "workshop") return import("./workshop-commands.ts").then((m) => m.workshopCommand(rest[0], rest.slice(1)));
  // r27 (contracts/kiln-health-cli.md, research.md R7): `kiln health [ack|snooze]` — reads/writes the
  // workshop's own `WorkshopStore` directly, same reasoning as workshop above.
  if (command === "health") return import("./health-commands.ts").then((m) => m.healthCommand(rest[0], rest.slice(1)));
  // r53: `kiln feed capture|list|item|route|unroute` — reads/writes the workshop's own `WorkshopStore`
  // directly, same reasoning as health above; `route`'s gate-evidence/knowledge-page destinations only need
  // the owner channel when `--store` is given.
  // r34 (BENCH-1): a person's private notebook.
  if (command === "note") return import("./note-commands.ts").then((m) => m.noteCommand(rest));
  if (command === "research") return import("./research-commands.ts").then((m) => m.researchCommand(rest)); // r34 (BENCH-4)
  if (command === "candidate") return import("./candidate-commands.ts").then((m) => m.candidateCommand(rest)); // r35 (BENCH-10)
  if (command === "spike") return import("./spike-commands.ts").then((m) => m.spikeCommand(rest)); // r35 (BENCH-5)
  if (command === "concept") return import("./concept-commands.ts").then((m) => m.conceptCommand(rest)); // r59
  if (command === "explore") return import("./explore-commands.ts").then((m) => m.exploreCommand(rest)); // r43
  if (command === "editor") return import("./editor-commands.ts").then((m) => m.editorCommand(rest)); // r44
  if (command === "here") return import("./here-commands.ts").then((m) => m.hereCommand(rest)); // r44
  if (command === "mcp") return import("./agent-commands.ts").then((m) => m.mcpCommand(rest)); // r44: another agent starts it
  if (command === "agent") return import("./agent-commands.ts").then((m) => m.agentCommand(rest)); // r44
  if (command === "feed") return import("./feed-commands.ts").then((m) => m.feedCommand(rest[0], rest.slice(1)));
  // r17 T034: `kiln check model <id>` needs lane's real residency.probe(), which transitively pulls in durable
  // — never reached through the static checks/index.ts path, exactly like owner/gate/record/feature above.
  if (command === "check" && rest[0] === "model") return import("./model-commands.ts").then((m) => m.modelCheckCommand(rest.slice(1)));
  // r17 T042: `kiln check config --apply` needs durable's admin writer (research R17) — dynamically imported
  // only for this path; the bare `kiln check config` (no --apply) stays on the static checks/index.ts route below, untouched.
  if (command === "check" && rest[0] === "config" && rest.includes("--apply")) return import("./config-commands.ts").then((m) => m.configCommand(rest.slice(1).filter((a) => a !== "--apply")));
  // r33 (data-model.md §3, research.md R2, T021): `kiln factory set-profile <name> <profile>` — "a recorded
  // command" outside any gate, the SAME write-then-check-then-apply path gate0 admission uses.
  if (command === "factory") return import("./config-commands.ts").then((m) => m.factoryCommand(rest[0], rest.slice(1)));
  // r38 (TEAM-1/2/3/8): `kiln team init|join|subscribe|publish|members|roadmap|rules` — a workshop-level
  // fact, committed to the host's own event log (`durable/record/simple-log.ts`), never a factory's own
  // `--store`; no live `kiln owner` channel needed by any of these.
  if (command === "team") return import("./team-commands.ts").then((m) => m.teamCommand(rest[0], rest.slice(1)));
  // r39 (PPL-1): `kiln roster show|grant|revoke` — a workshop-level fact (`kiln.config/workshop.yaml`'s own
  // `roster` field), the SAME no-live-`kiln owner`-channel-needed shape `kiln team *` above already has.
  if (command === "roster") return import("./roster-commands.ts").then((m) => m.rosterCommand(rest[0], rest.slice(1)));
  // r28 (SETUP-1/2): `kiln doctor` and `kiln init` — a machine's own measurement never needs durable; `init`'s
  // own browser/`--no-browser` path does, loaded dynamically for the same reason owner/gate/feature are above.
  if (command === "doctor") return import("./doctor-commands.ts").then((m) => m.doctorCommand(rest));
  if (command === "_try") return import("./update.ts").then((m) => m.tryHere());
  if (command === "update") return import("./update-commands.ts").then((m) => m.updateCommand(rest));
  if (command === "demo") return import("./demo.ts").then((m) => m.demoCommand(rest));
  if (command === "uninstall") return import("./update-commands.ts").then((m) => m.uninstallCommand(rest)); // r32
  if (command === "init") return import("./init-commands.ts").then((m) => m.initCommand(rest));
  // r28 (US3, FR-061): the knowledge step's own detached ingest worker — never invoked directly by a person,
  // spawned only by `init-commands.ts`'s own `startKnowledgeIngest` (see `knowledge-ingest.ts`'s header).
  if (command === "_knowledge-ingest-worker") return import("./knowledge-ingest.ts").then((m) => m.knowledgeIngestWorkerCommand(rest));
  // r30 (SETUP/BROWN-1/BROWN-11): `kiln scan profile|correct|start|status|report` — profile/correct commit
  // through durable's own ownerless admin writer (no live `kiln owner` needed), same reasoning as `check model` above.
  if (command === "scan") return import("./scan-commands.ts").then((m) => m.scanCommand(rest[0], rest.slice(1)));
  // r29 (GREEN-2/3/4): framing and decisions for a brand-new product.
  if (command === "skeleton") return import("./skeleton-commands.ts").then((m) => m.skeletonCommand(rest[0], rest.slice(1)));
  if (command === "decision") return import("./decision-commands.ts").then((m) => m.decisionCommand(rest[0], rest.slice(1)));
  if (command === "brief") return import("./brief-commands.ts").then((m) => m.briefCommand(rest[0], rest.slice(1)));
  if (command === "constitution" || command === "charter" || command === "design-system") return import("./framing-commands.ts").then((m) => m.framingCommand(command, rest[0], rest.slice(1)));
  if (command !== "check") {
    console.error(helpText());
    return 2;
  }
  const json = rest.includes("--json");
  const dirIndex = rest.indexOf("--dir");
  const dir = dirIndex === -1 ? undefined : rest[dirIndex + 1];
  if (dirIndex !== -1 && dir === undefined) {
    console.error(`--dir requires a path\n${USAGE}`);
    return 2;
  }
  const words = rest.filter((a, i) => a !== "--json" && (dirIndex === -1 || (i !== dirIndex && i !== dirIndex + 1)));
  const flag = words.find((a) => a.startsWith("-"));
  if (flag) {
    console.error(`unknown flag "${flag}"\n${USAGE}`);
    return 2;
  }
  if (dir !== undefined && !(words.length === 1 && words[0] === "config")) {
    console.error(`--dir is only valid with "kiln check config"\n${USAGE}`);
    return 2;
  }
  const unknown = words.find((a) => !(CHECK_NAMES as readonly string[]).includes(a));
  if (unknown) {
    console.error(`unknown check "${unknown}"; known: ${CHECK_NAMES.join(", ")}\n${USAGE}`);
    return 2;
  }
  if (dir !== undefined) {
    const r = checkConfig(dir);
    console.log(json ? JSON.stringify([r]) : render(r));
    return r.ok ? 0 : 1;
  }
  // r32: the other checks look at the source of KILN itself, and a package has only a part of that. The settings are the person's own
  const own = release().installed ? CHECK_NAMES.filter((n) => n === "config") : CHECK_NAMES, notHere = words.find((n) => !own.includes(n as CheckName));
  if (notHere) { console.error(`"${notHere}" checks the source of KILN, and this one is installed. kiln check config looks at your settings`); return 2; }
  if (release().installed && !existsSync(DEFAULT_CONFIG_DIR)) { console.log("There is no workshop yet. Set yours up with: kiln init"); return 0; }
  const names = (words.length ? own.filter((n) => words.includes(n)) : own) as CheckName[];
  const results = runChecks(names);
  console.log(json ? JSON.stringify(results) : results.map(render).join("\n"));
  return results.every((r) => r.ok) ? 0 : 1;
}

// The entry guard is shared and symlink-safe (see #record/entry.ts); `import.meta.main` is not available on every supported Node.
if (isEntryPoint(import.meta.url)) { const argv = process.argv.slice(2); process.exitCode = await main(argv); startAgain(argv); }
