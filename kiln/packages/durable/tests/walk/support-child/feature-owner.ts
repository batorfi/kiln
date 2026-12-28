// A process that owns a factory whose features KILN builds itself, with played models and a played copy. It ends itself at a chosen point, as a crash would.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { CommandRun, FeatureStart, FeatureWorkApi, Purse } from "#durable/types.ts";
import { createLane } from "#lane/lane-task.ts";
import { rolesNeeded } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";

export const ROLES = Object.fromEntries(rolesNeeded(v2).map((r) => [r, { model: "played", roleVersion: 1 }]));
/** What a role writes in its n-th turn, by the name of the document. */
export type Writes = (role: string, n: number) => Record<string, string>;
export const GOOD: Record<string, string> = { "known.md": "# Known\n\nMost failures are short.\n", "concept.md": "# Concept: Retry\n\n## The problem\n\nOrders are lost.\n\n## Premises\n\nMost failures are short.\n\n## In scope and out of scope\n\nCards only.\n" };
/** The concept is without its premises at first, `bad` times. */
export const faultyFirst = (bad: number): Writes => (role, n) => (role === "feature-researcher" ? { "known.md": GOOD["known.md"]! } : role === "concept-writer" ? { "concept.md": n <= bad ? GOOD["concept.md"]!.replace("## Premises", "## Thoughts") : GOOD["concept.md"]! } : {});
/** Commands that are played: each one that is asked for is written down. */
export interface PlayedCommands { /** The build is played too: its commits are lines of a file. */ builds?: true; says?(text: string, n: number, dir: string): Partial<CommandRun> | undefined; wait?(text: string): Promise<unknown> }
/** Commits of the build as lines of `built.txt`: step, files. What the worker changes is what it writes into `changed.txt`. */
export function playedBuild(dir: string): Partial<FeatureWorkApi> {
  const at = join(dir, "built.txt"), changes = join(dir, "changed.txt"), all = (): { steps: string[]; commit: string; files: string[]; subject: string }[] => (existsSync(at) ? readFileSync(at, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  return {
    taskCommits: async (_c, steps) => Object.fromEntries(steps.flatMap((x) => { const c = all().find((y) => y.steps.includes(x)); return c ? [[x, c.commit]] : []; })),
    since: async (_c, from, exactly) => { const l = all(); return { head: l.at(-1)?.commit ?? "5afe", files: from === null ? [] : [...new Set(l.slice(exactly ? l.findIndex((x) => x.commit === from) + 1 : 0).flatMap((x) => x.files))] }; },
    commitTask: async (_c, x) => { const had = all().find((y) => y.steps.includes(x.step)); if (had) return { commit: had.commit, made: false, files: had.files, putBack: [] }; const changed = existsSync(changes) ? [...new Set(readFileSync(changes, "utf8").split("\n").filter(Boolean))] : [], mine = changed.filter((f) => x.files === null || x.files.includes(f)), other = changed.filter((f) => !mine.includes(f)); writeFileSync(changes, ""); const commit = createHash("sha256").update(x.step).digest("hex").slice(0, 8); if (mine.length > 0) appendFileSync(at, `${JSON.stringify({ steps: [x.step, ...x.also], commit, files: mine, subject: x.subject, body: x.body })}\n`); return { commit: mine.length > 0 ? commit : all().at(-1)?.commit ?? "5afe", made: mine.length > 0, files: mine, putBack: other }; },
    keepOnly: async (_c, files) => { const changed = existsSync(changes) ? [...new Set(readFileSync(changes, "utf8").split("\n").filter(Boolean))] : [], other = changed.filter((f) => !files.includes(f)); if (other.length > 0) writeFileSync(changes, changed.filter((f) => files.includes(f)).map((f) => `${f}\n`).join("")); return other; },
    loose: async () => (existsSync(changes) ? readFileSync(changes, "utf8").split("\n").filter(Boolean) : []), putBack: async (_c, paths) => { appendFileSync(join(dir, "put-back.txt"), `${paths.join(",")}\n`); writeFileSync(changes, readFileSync(changes, "utf8").split("\n").filter((l) => l && !paths.includes(l)).map((l) => `${l}\n`).join("")); },
    setAside: async (_c, x) => { appendFileSync(join(dir, "aside.txt"), `${x.name} ${x.to}\n`); writeFileSync(at, ""); writeFileSync(changes, ""); },
    modelsFor: async () => [{ id: "stronger", tier: "strongest", where: "remote" }],
  };
}
/** Writes down each copy that it really makes. */
export function playedWork(dir: string, o: { /** Runs each time KILN looks whether a feature can begin. */ before?: () => Promise<void>; missing?: string[]; fails?: string; look?: Partial<FeatureStart>; writes?: Writes; commands?: PlayedCommands } = {}): FeatureWorkApi {
  return {
    start: async () => (await o.before?.(), { roles: ROLES, missing: o.missing ?? [], ...o.look }),
    begin: async (feature, title) => { if (o.fails) throw new Error(o.fails); const place = join(dir, "copy", feature); if (!existsSync(place)) { mkdirSync(place, { recursive: true }); appendFileSync(join(dir, "copies.txt"), `${feature}\n`); } return { place, branch: title.toLowerCase().replaceAll(" ", "-"), base: "c0ffee", baseName: "main", documents: `specs/001-${feature}` }; },
    ...(o.writes ? { list: async (c: { place: string }, folder: string) => (existsSync(join(c.place, folder)) ? readdirSync(join(c.place, folder)).sort() : []), commit: async (_c, x) => { const at = join(dir, "commits.txt"), all = existsSync(at) ? readFileSync(at, "utf8").split("\n").filter(Boolean) : [], made = !all.includes(x.step); if (made) appendFileSync(at, `${x.step}\n`); return { commit: createHash("sha256").update(x.step).digest("hex").slice(0, 40), made }; }, write: async (c, files) => { for (const f of files) writeFileSync(join(c.place, f.path), f.text); }, read: async (c, paths) => paths.filter((p) => existsSync(join(c.place, p))).map((path) => { const text = readFileSync(join(c.place, path), "utf8"); return { path, text, digest: createHash("sha256").update(text).digest("hex") }; }) } : {}),
    ...(o.commands ? {
      commands: async () => ({ allowed: existsSync(join(dir, "allowed.json")) ? JSON.parse(readFileSync(join(dir, "allowed.json"), "utf8")) : null, suggested: { commands: ["npm test"], packages: "npm ci" }, packagesChanged: existsSync(join(dir, "changed")) }),
      allow: async (_c, set, by) => { writeFileSync(join(dir, "allowed.json"), JSON.stringify({ packages: null, variables: [], minutes: 10, ...set, by, at: 1, digest: JSON.stringify(set) })); },
      run: async (_c, x) => { appendFileSync(join(dir, "ran.txt"), `${x.kind} ${x.text}\n`); await o.commands!.wait?.(x.text); return { kind: x.kind, text: x.text, commit: o.commands!.builds && existsSync(join(dir, "built.txt")) ? (readFileSync(join(dir, "built.txt"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).commit as string).at(-1) ?? "5afe") : o.commands!.builds ? "5afe" : "c0ffee", exit: 0, ms: 5, output: "all passed", cut: false, ...o.commands!.says?.(x.text, readFileSync(join(dir, "ran.txt"), "utf8").split("\n").filter(Boolean).length) }; },
    } satisfies Partial<FeatureWorkApi> : {}),
    ...(o.commands?.builds ? playedBuild(dir) : {}),
    prepare: async (_c, p) => ({ documents: p.documents.filter((d) => d.endsWith("/concept.md")).map((path) => ({ path, digest: "d".repeat(64) })), ...(p.command ? { command: { text: `HOW TO ${p.command}: ${p.words}`, source: `speckit.${p.command}.md`, digest: "e".repeat(64), writes: [`specs/001/${p.command}/**`], hooks: ["after_specify: speckit.git.commit"] } } : {}) }),
  };
}
export const TASKS = "# Tasks: Retry\n\n- [ ] T001 [test] A test that it tries again, in `tests/retry.test.ts` (FR-001)\n- [ ] T002 Try again after a wait, in `src/retry.ts` (FR-001)\n- [ ] T003 Say so on the page, in `src/page.ts` (FR-002)\n";
const WHOLE: Record<string, Record<string, string>> = {
  "feature-researcher": { "known.md": GOOD["known.md"]! }, "concept-writer": { "concept.md": GOOD["concept.md"]! }, "architecture-designer": { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" },
  "spec-writer": { "spec.md": "# Specification: Retry\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: The page says so.\n" }, techwriter: { "documentation.md": "# Documents\n\nThe page is described.\n" }, "pr-writer": { "pr.md": "# Retry\n\nIt tries again.\n" },
};
/** A feature whose documents are all right, and a worker who changes the first file that its task names. `does`: what it changes instead. */
export function whole(dir: string, o: { tasks?: string; says?: PlayedCommands["says"]; wait?: PlayedCommands["wait"]; does?(id: string, n: number): string[] | undefined; turn?(role: string, n: number): object | undefined } = {}): { writes: Writes; commands: PlayedCommands; turn: (role: string, n: number) => object } {
  return {
    writes: (role) => (role === "plan-writer" ? { "plan.md": "# Plan\n\nTwo files.\n", "tasks.md": o.tasks ?? TASKS } : WHOLE[role] ?? {}),
    turn: (role, n) => {
      if (role === "worker") { const brief = turnsIn(dir).filter((t) => t.role === "worker").at(-1)!.brief, id = /Your part: the task (T\d+)/.exec(brief)?.[1] ?? "R", files = o.does?.(id, n) ?? [/Write only these files: ([^,\s]+?)[,.]?\s/.exec(brief)?.[1] ?? "src/none.ts"]; for (const f of files) appendFileSync(join(dir, "changed.txt"), `${f}\n`); }
      return o.turn?.(role, n) ?? (role === "verifier" ? { verdict: "approve", requirements: ["FR-001", "FR-002"].map((id) => ({ id, state: "proven", shows: "Its test passed.", command: "npm test" })) } : {});
    },
    // the test of T001 fails until the file of T002 is there
    commands: { builds: true, ...(o.wait ? { wait: o.wait } : {}), says: (text, n) => o.says?.(text, n, dir) ?? (existsSync(join(dir, "changed.txt")) && readFileSync(join(dir, "changed.txt"), "utf8").includes("tests/retry.test.ts") && !readFileSync(join(dir, "changed.txt"), "utf8").includes("src/retry.ts") ? { exit: 1, output: "1 test failed: it tries again" } : {}) },
  };
}
export const turnsIn = (dir: string): { role: string; brief: string }[] => (existsSync(join(dir, "turns.txt")) ? readFileSync(join(dir, "turns.txt"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { role: string; brief: string }) : []);
/** How many requests were really sent. */
export const sentIn = (dir: string): number => (existsSync(join(dir, "sent.txt")) ? readFileSync(join(dir, "sent.txt"), "utf8").length : 0);
export async function openPlayed(dir: string, o: { before?: () => Promise<void>; at?: string; missing?: string[]; fails?: string; work?: false; turn?: (role: string, n: number) => object; pays?: { most: number; real: number }; look?: Partial<FeatureStart>; writes?: Writes; commands?: PlayedCommands } = {}): Promise<Factory> {
  const lane = createLane(), judges = v2.roster.judges;
  const workers = { runTurn: async (i: { role: string; brief?: string; workspace: string; purse?: Purse }) => { if (o.pays) { const id = await i.purse!.reserve(o.pays.most); if (id === null) throw new Error("no room"); appendFileSync(join(dir, "sent.txt"), "x"); await i.purse!.settle(id, o.pays.real); } if (o.writes) { const at = join(i.workspace, "specs/001-retry"), n = turnsIn(dir).filter((t) => t.role === i.role).length + 1; mkdirSync(at, { recursive: true }); for (const [name, text] of Object.entries(o.writes(i.role, n))) { mkdirSync(join(at, name, ".."), { recursive: true }); writeFileSync(join(at, name), text); } } appendFileSync(join(dir, "turns.txt"), `${JSON.stringify({ role: i.role, brief: i.brief ?? "", workspace: i.workspace })}\n`); return { kind: "done", result: { label: i.role, results: ["done"], ...(judges.includes(i.role) ? { verdict: "approve" } : {}), ...(o.turn?.(i.role, turnsIn(dir).filter((t) => t.role === i.role).length) ?? {}) } }; } };
  return openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds, workers: workers as never, factoryId: "shop", ...(o.work === false ? {} : { work: playedWork(dir, o) }), ...(o.at ? { hooks: { at: (p: string) => { if (p === o.at) { writeFileSync(join(dir, "killed"), p); process.kill(process.pid, "SIGKILL"); } }, fault() {} } } : {}) });
}
if (process.argv[1] === import.meta.filename) {
  setInterval(() => {}, 1000); // nothing else keeps this process alive while it waits
  const [, , dir, at] = process.argv, f = await openPlayed(dir!, { at, ...(process.argv[5] === "writes" ? { writes: faultyFirst(1) } : process.argv[5] === "answers" || process.argv[5] === "approves" ? { writes: ((role, n) => (role === "architecture-designer" && process.argv[6] === "objects" ? { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" } : faultyFirst(0)(role, n))) as Writes } : {}), ...(process.argv[6] === "objects" ? { turn: (role: string) => (role === "architecture-critic" ? { verdict: "objection", findings: [{ text: "The tries are lost.", basis: ["design"] }, { text: "The page asks too often.", basis: ["design"] }] } : {}) } : {}), ...(process.argv[5] === "commands" ? { commands: {} } : {}), ...(process.argv[5] === "builds" ? whole(dir!) : {}), ...(process.argv[5] === "pays" ? { pays: { most: 1, real: 0.25 } } : {}) }); await f.ready; const { approveRoadmap, openRoadmap, withRows } = await import("./roadmap.ts");
  // to the Implementation gate, and the commands are allowed there
  if (process.argv[5] === "commands") { const { approveRoadmap, openRoadmap, withRows } = await import("./roadmap.ts"), { walkTo } = await import("../support.ts"); await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", "human@anna", { commands: ["npm test", "npm run build"], packages: "npm ci" }); await new Promise(() => {}); }
  if (process.argv[5] === "builds") { const { walkTo, moveHere } = await import("../support.ts"); await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", "human@anna", { commands: ["npm test"] }); for (;;) { const v = await f.walks.state("retry"), r = v.openGate?.gateKey === "5-checkpoint" ? (await moveHere(f, "retry", v as never, { kind: "approve" }, `go${Math.random()}`)).outcome : null; if (!r || r.status === "committed") break; await new Promise((ok) => setTimeout(ok, 20)); } const v = await walkTo(f, "retry", "6-review"); if (process.argv[6] === "again") await moveHere(f, "retry", v, { kind: "restart", note: "Begin again." } as never, "again"); await walkTo(f, "retry", "6-review", 2).catch(() => {}); await f.close(); process.exit(0); }
  if (process.argv[4] === "open") { await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); }
  await approveRoadmap(f, "retry"); const v = await f.walks.next("retry"); if (process.argv[5] === "approves") { const b = (await f.brief(v.openGate!.gateId))!; await f.gates.submit(v.openGate!.gateId, "m1", { kind: "approve", decidedBy: "human@anna", briefRef: b.briefRef, stateVersion: b.stateVersion }); await f.walks.next("retry", v.openGate!.gateId); } if (process.argv[5] === "answers") { await f.drafts.save(v.openGate!.gateId, "human@anna", { kind: "words", file: "concept.md", part: "concept-retry/the-problem", text: "My words." }); const b = (await f.brief(v.openGate!.gateId))!, d = (await f.drafts.read(v.openGate!.gateId, "human@anna"))!; await f.gates.submit(v.openGate!.gateId, "m1", { kind: "revise", decidedBy: "human@anna", briefRef: b.briefRef, stateVersion: b.stateVersion, answers: d.digest! }); await f.walks.next("retry", v.openGate!.gateId); } await f.close(); process.exit(0);
}
