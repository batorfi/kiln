// r63 T036 (FR-021, FR-030 to FR-034, FR-042, designs g07 to g10, 3-building, 3-task-stopped): what KILN built, as a page and the terminal show it: tasks, commits, files, what KILN itself ran, and how each requirement stands. Read from the record and from the feature's copy; nothing is changed.
import type { FeatureRecord } from "#server/records.ts";
import type { BuildDocData, BuildItem } from "#durable/tasks/build-task.ts";
import type { CommandRun, FeatureWorkDocData } from "#durable/types.ts";
import type { BuildTask } from "#contracts/documents/tasks.ts";
import type { CommandsView } from "#durable/walk/commands.ts";
import type { MoveDocData } from "#durable/gate/documents.ts";
import type { ProofDocData } from "#durable/walk/proof.ts";
import { requirementsOf, sameId, type RequirementState, type RequirementStateDocData } from "#durable/walk/requirements.ts";
import type { WalkDoc } from "#durable/walk/doc.ts";
import type { GateKey } from "#contracts/moves.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { roleSaid, stepsAt } from "#contracts/flow/work.ts";
import { remarkIn } from "#durable/walk/objections.ts";
import type { StopView } from "#durable/walk/stop.ts";
import type { WalkState } from "#durable/walk/state.ts";
import { git } from "#scan/git.ts";
import { mainIn } from "#server/copies-port.ts";
import { inPlain } from "#bench/spike/command.ts";

export type Reads = <T extends object>(name: string, key: string) => Promise<T | undefined>;
export interface RunView { text: string; packages: boolean; ok: boolean; how: string; ms: number; output: string; cut: boolean; /** It failed before anything was built, too. */ before?: true; /** It wanted a server of its own on this machine, and KILN did not let it. */ server?: true }
export interface TaskView { id: string; title: string; state: BuildItem["state"]; repair: boolean; commit: string | null; tries: number; at: number | null; endedAt: number | null; putBack: string[]; byHand?: true }
export interface BuildView { done: number; all: number; state: "building" | "done"; tasks: TaskView[]; files: number; commits: number; /** Of the one that is worked on. */ now: { id: string; n: number; title: string; went: { ok: boolean; text: string }[]; does: string } | null }
export interface CodeFile { path: string; added: number | null; removed: number | null; test: boolean; commits: string[]; requirements: string[] }
export interface CodeCommit { commit: string; title: string; task: string | null; repair: boolean; files: string[]; putBack: string[]; at: number | null }
/** What the worker said with a commit. Several, where it took several tries. Its own words, which nobody has checked. */
export interface WorkerSays { commit: string; title: string; task: string | null; repair: boolean; files: number; says: { by: string; text: string; words: number }[] }
export interface CodeView {
  from: string; head: string; files: CodeFile[]; commits: CodeCommit[]; requirements: { id: string; asks: string; files: string[]; tests: string[] }[]; /** How many changed files are not listed. */ more: number; /** Files that no requirement stands behind. */ others: string[];
  /** Null: KILN has no output at this commit. */ runs: RunView[] | null; /** Why no command proves it, in words. */ unproven: string | null; loose: string[];
  /** What the judge of this gate wrote with its verdict: what it could not check, and what it only asks. Null: it said nothing here. */ says: { by: string; text: string } | null;
  /** What the worker said, to each commit that this gate looks at first. Without a remark: `says` is empty. Null: there is no such commit. */ worker: WorkerSays[] | null;
  /** At Verification. `before`: what a person said to it in an earlier round. */ states: (RequirementState & { before?: { met: boolean; text: string; round: number } })[] | null;
  /** What came since the last round of this gate. */ since: { from: string; round: number; files: CodeFile[]; commits: string[] } | null;
}
/** Colours of a terminal are taken away and tabs become spaces; every other sign that does not print is shown as its code. */
const plain = (s: string): string => inPlain(s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ")).text, short = (c: string): string => c.slice(0, 8);
export const isTest = (path: string): boolean => /(?:^|\/)(?:tests?|specs?|__tests__)\/|[._-](?:test|spec)s?\.[a-z0-9]+$|(?:^|\/)test_[^/]+\.py$|_test\.go$|Tests?\.cs$/i.test(path);
const lasts = (ms: number): string => (ms < 1000 ? "less than a second" : ms < 90_000 ? `${Math.round(ms / 1000)} second${Math.round(ms / 1000) === 1 ? "" : "s"}` : `${Math.round(ms / 60_000)} minutes`);
/** How the languages say that a program may not listen at an address of this machine. A socket that is a file is another matter: servers of this machine do not open that. */
const NO_SERVER = /\blisten EPERM\b(?![^\n]* \/)|\blisten tcp[^\n]*\bbind: operation not permitted|\bbind\([^\n]*\n(?:[^\n]*\n){0,2}PermissionError\b[^\n]*not permitted/i;
export function runView(r: CommandRun, red: readonly string[] = []): RunView {
  const ok = r.exit === 0, how = ok ? `worked, in ${lasts(r.ms)}` : r.ended === "time" ? `was ended after ${lasts(r.ms)}: it took too long` : r.ended === "not-started" ? "could not be started" : r.exit === null ? "was ended before it was done" : `failed, with exit code ${r.exit}, after ${lasts(r.ms)}`;
  return { text: r.text, packages: r.kind === "packages", ok, how: `${how}${r.refused ? ". It tried something that KILN does not allow" : ""}`, ms: r.ms, output: plain(r.output), cut: r.cut, ...(!ok && red.includes(r.text) ? { before: true as const } : {}), ...(!ok && r.refused && NO_SERVER.test(r.output) ? { server: true as const } : {}) };
}

/** Null: a command worked, or none ran. Otherwise why nothing that KILN ran shows that this feature works. */
export function unproven(runs: readonly RunView[] | null): string | null {
  const all = (runs ?? []).filter((r) => !r.packages); if (all.length === 0 || all.some((r) => r.ok)) return null;
  const names = all.map((r) => `“${r.text}”`).join(", "), one = all.length === 1;
  return all.every((r) => r.before) ? `${names} failed before the build began, and ${one ? "it still fails" : "they still fail"}. So KILN held ${one ? "it" : "them"} against no task.` : `${names} ${one ? "fails" : "fail"}.`;
}

// ── while it is built ──
export async function buildView(read: Reads, feature: string, w: WalkState | undefined, /** A step of a model runs. */ works: boolean): Promise<BuildView | null> {
  if (!w?.build || w.build.aside) return null; const d = await read<BuildDocData>("kiln.build", `${feature}:${w.build.n}`); if (!d?.items?.length) return null;
  const tasks = d.items.map((x): TaskView => ({ id: x.id, title: plain(x.title), state: x.state, repair: x.kind === "repair", commit: x.commit ? short(x.commit) : null, tries: Math.max(0, (x.went?.length ?? 1) - 1), at: x.at ?? null, endedAt: x.endedAt ?? null, putBack: x.putBack ?? [], ...(x.byHand ? { byHand: true as const } : {}) }));
  const i = d.items.findIndex((x) => x.state === "running" || x.state === "stopped"), at = i >= 0 ? i : d.items.findIndex((x) => x.state === "waiting"), it = d.state === "done" ? undefined : d.items[at], ran = it?.runs ?? [];
  return {
    done: d.items.filter((x) => x.state === "committed").length, all: d.items.length, state: d.state ?? "building", tasks, files: new Set(d.items.flatMap((x) => x.changed ?? [])).size, commits: new Set(d.items.flatMap((x) => x.commit ?? [])).size,
    now: it ? { id: it.id, n: at + 1, title: plain(it.title), does: it.state === "stopped" ? "It stands still" : works ? "The worker writes" : it.state === "waiting" ? "It begins next" : "KILN runs the commands, then makes one commit",
      went: [...(it.went ?? []).map((g, k) => ({ ok: !g.failed, text: g.failed ? `${k === 0 ? "First try" : `Repair ${k}`}: “${plain(g.failed.command)}” failed` : `${k === 0 ? "The worker wrote" : `Repair ${k} was written`}` })), ...ran.filter((r) => r.exit === 0).map((r) => ({ ok: true, text: `“${plain(r.text)}” passed` }))] } : null,
  };
}
/** T051: all tasks of `tasks.md`, each with how it stands, for the screen of the Implementation gate: before it is approved, while KILN builds, and after it. Repairs that a later gate asked for stand below them. */
export type Progress = "not-started" | "in-work" | "completed" | "stopped";
export interface ProgressView { state: "waits" | "building" | "stopped" | "done"; done: number; all: number; tasks: { id: string; title: string; state: Progress; /** Its test is written and waits for the task that makes it pass. */ held: boolean; repair: boolean; test: boolean; files: string[]; requirements: string[]; commit: string | null; tries: number; byHand: boolean; at: number | null; endedAt: number | null }[] }
const STANDS: Record<string, Progress> = { waiting: "not-started", running: "in-work", held: "in-work", committed: "completed", stopped: "stopped" };
export async function progressView(read: Reads, feature: string, w: WalkState | undefined, plan: BuildTask[]): Promise<ProgressView | null> {
  const d = w?.build && !w.build.aside ? await read<BuildDocData>("kiln.build", `${feature}:${w.build.n}`) : undefined, items = d?.items ?? [], of = new Map(items.map((x) => [x.id, x])), own = items.filter((x) => x.kind === "task"), list = [...(own.length > 0 ? own : plan), ...items.filter((x) => x.kind === "repair")]; if (list.length === 0) return null;
  const tasks = list.map((t) => { const x = of.get(t.id); return { id: t.id, title: plain(t.title), state: STANDS[x?.state ?? "waiting"] ?? "not-started", held: x?.state === "held", repair: x?.kind === "repair", test: t.test, files: t.files.map(plain), requirements: t.requirements, commit: x?.commit ? short(x.commit) : null, tries: Math.max(0, (x?.went?.length ?? 1) - 1), byHand: x?.byHand === true, at: x?.at ?? null, endedAt: x?.endedAt ?? null }; });
  return { state: tasks.some((t) => t.state === "stopped") ? "stopped" : items.length === 0 ? "waits" : tasks.every((t) => t.state === "completed") ? "done" : "building", done: tasks.filter((t) => t.state === "completed").length, all: tasks.length, tasks };
}
export interface StopShown { n: number; kind: string; what: string; why: string; at: number | null; run: RunView | null; ways: { kind: string }[]; models: StopView["models"]; tried: { text: string; output: string | null }[]; role: string | null }
export async function stopShown(read: Reads, stop: StopView, w: WalkState | undefined): Promise<StopShown> {
  const d = w?.build ? await read<BuildDocData>("kiln.build", `${stop.feature}:${w.build.n}`) : undefined, it = d?.items?.find((x) => x.state === "stopped");
  return { n: stop.n ?? 0, kind: stop.kind ?? "step", what: plain(stop.what ?? ""), why: plain(stop.why ?? ""), at: stop.at ?? null, run: stop.run ? runView(stop.run, d?.red) : null, ways: (stop.ways ?? []).map((kind) => ({ kind })), models: stop.models, role: stop.role ? roleSaid(stop.role) : null,
    tried: (it?.went ?? []).map((g, k) => ({ text: `${k === 0 ? "First try" : `Repair ${k}`}: ${g.failed ? `“${plain(g.failed.command)}” failed` : "it was written"}`, output: g.said ? plain(g.said) : null })) };
}

// ── the safe point ──
export interface SafeView { allowed: { commands: string[]; packages: string | null; local: number[] | "all" | null; variables: string[]; minutes: number; by: string; at: number } | null; suggested: { commands: string[]; packages: string | null }; packagesChanged: boolean; state: "none" | "running" | "failed" | "asks" | "done"; why: string | null; runs: RunView[]; ready: boolean; commit: { id: string; subject: string } | null; tasks: { id: string; title: string }[] }
export async function safeView(v: CommandsView, o: { by: (who: string) => string; tasks: { id: string; title: string }[]; place: string }): Promise<SafeView> {
  const a = v.now.allowed, s = v.safe, same = a !== null && s?.digest === a.digest, log = s?.commit ? await git(o.place, ["log", "-1", "--format=%s", s.commit, "--"]).catch(() => null) : await git(o.place, ["log", "-1", "--format=%s", "HEAD", "--"]).catch(() => null), id = s?.commit ?? (await git(o.place, ["rev-parse", "HEAD"]).catch(() => "")).trim();
  const renew = a !== null && a.packages !== null && v.now.packagesChanged;
  return { allowed: a && { commands: a.commands, packages: a.packages, local: a.local ?? null, variables: a.variables, minutes: a.minutes, by: o.by(a.by), at: a.at }, suggested: v.now.suggested, packagesChanged: renew, state: s?.state === "running" ? "running" : same || s?.state === "asks" || s?.state === "failed" ? s?.state ?? "none" : "none", why: s?.why ? plain(s.why) : null, runs: same ? (s?.runs ?? []).map((r) => runView(r)) : [],
    ready: same && s?.state === "done" && !renew, commit: id ? { id: short(id), subject: plain((log ?? "").trim()) } : null, tasks: o.tasks };
}

// ── at a gate that judges what was built ──
const MOST_FILES = 1000;
async function counted(place: string, from: string, to: string): Promise<Pick<CodeFile, "path" | "added" | "removed">[]> {
  const out = await git(place, ["diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--ignore-submodules=all", "--numstat", "-z", from, to, "--"]);
  return out.split("\0").filter(Boolean).map((l) => { const [a, r, ...p] = l.split("\t"), n = (x?: string): number | null => (x === "-" || x === undefined ? null : Number(x)); return { path: p.join("\t"), added: n(a), removed: n(r) }; });
}
export async function codeView(read: Reads, feature: string, gateId: string, w: WalkState | undefined, record: FeatureRecord | null): Promise<CodeView | null> {
  if (!w?.build?.done || w.build.aside) return null;
  const copy = await read<FeatureWorkDocData>("kiln.feature-work", feature), d = await read<BuildDocData>("kiln.build", `${feature}:${w.build.n}`); if (!copy?.place || !copy.documents || !d?.items || !d.from) return null;
  const place = copy.place, docs = `${copy.documents}/`, from = (await mainIn({ place, base: copy.base! })) ?? d.from, head = (await git(place, ["rev-parse", "HEAD"])).trim(), own = (x: { path: string }): boolean => !x.path.startsWith(docs);
  const spec = await git(place, ["show", `${head}:${docs}spec.md`]).catch(() => ""), asked = requirementsOf(spec), asWritten = new Map(asked.map((r) => [sameId(r.id), r.id]));
  const items = d.items, by = (path: string): BuildItem[] => items.filter((x) => x.changed?.includes(path)), wants = (path: string): string[] => [...new Set(by(path).flatMap((x) => x.requirements.map((r) => asWritten.get(sameId(r)) ?? r)))];
  const seen = (all: Awaited<ReturnType<typeof counted>>): CodeFile[] => all.filter(own).slice(0, MOST_FILES).map((f) => ({ ...f, test: isTest(f.path), commits: [...new Set(by(f.path).flatMap((x) => (x.commit ? [short(x.commit)] : [])))], requirements: wants(f.path) }));
  const every = await counted(place, from, head), files = seen(every);
  const commits: CodeCommit[] = []; for (const x of items) if (x.commit && x.state === "committed" && !commits.some((c) => c.commit === short(x.commit!))) { const mine = items.filter((y) => y.commit === x.commit), main = mine.at(-1)!; commits.push({ commit: short(x.commit), title: plain(main.title), task: main.kind === "task" ? mine.map((y) => y.id).join(", ") : null, repair: main.kind === "repair", files: [...new Set(mine.flatMap((y) => y.changed ?? []))], putBack: [...new Set(mine.flatMap((y) => y.putBack ?? []))], at: main.endedAt ?? null }); }
  // Code review reads every commit. A later gate reads only the repairs that were made since Code review had opened.
  const reviewed = record?.gates.findLast((g) => g.gateKey === "6-review" && g.opened !== null)?.opened, here = gateId.split(":")[2] === "6-review" ? commits : commits.filter((c) => c.repair && reviewed !== null && reviewed !== undefined && items.some((x) => x.commit && short(x.commit) === c.commit && (x.at ?? 0) >= reviewed));
  // what it repeats after another try stands there once
  const worker = here.map((c): WorkerSays => { const mine = items.filter((x) => x.commit && short(x.commit) === c.commit), says = mine.flatMap((x) => { const all = x.went ?? [], told = all.map((t, i) => ({ i, text: plain(remarkIn(t.said)) })).filter((t, i, l) => t.text !== "" && !l.slice(i + 1).some((o) => o.text === t.text)); return told.map((t) => ({ by: `Worker${mine.length > 1 ? `, ${x.id}` : ""}${told.length > 1 ? `, try ${t.i + 1} of ${all.length}` : ""}`, text: t.text })); }); return { commit: c.commit, title: c.title, task: c.task, repair: c.repair, files: c.files.length, says: says.map((t) => ({ ...t, words: t.text.split(/\s+/).length })) }; });
  const requirements = asked.map((r) => { const mine = files.filter((f) => f.requirements.includes(r.id)); return { id: r.id, asks: plain(r.asks), files: mine.filter((f) => !f.test).map((f) => f.path), tests: mine.filter((f) => f.test).map((f) => f.path) }; });
  const proof = await read<ProofDocData>("kiln.proof", `${feature}:${head}`), states = await read<RequirementStateDocData>("kiln.requirement-state", `${feature}:${head}`), [, , key, round] = gateId.split(":");
  // the repairs that were made after the gate had opened the last time before this
  const last = Number(round) > 1 ? record?.gates.findLast((g) => g.gateKey === key && g.gateId !== gateId && g.opened !== null) : undefined, fresh = last ? items.filter((x) => x.kind === "repair" && x.commit && (x.at ?? 0) >= last.opened!) : [];
  let since: CodeView["since"] = null; if (last && fresh.length > 0 && !(await git(place, ["rev-parse", "--verify", "--quiet", `${fresh[0]!.commit}^2`]).catch(() => "")).trim()) { const base = (await git(place, ["rev-parse", "--verify", "--quiet", `${fresh[0]!.commit}^`]).catch(() => "")).trim(); if (base) since = { from: base, round: last.round, files: seen(await counted(place, base, head)), commits: [...new Set(fresh.map((x) => short(x.commit!)))] }; }
  const said = w.lastVerdict?.gate === key ? w.lastVerdict.note?.trim() : undefined, verdicts = key === "7-verification" ? states?.list ?? null : null, before = new Map<string, { met: boolean; text: string; round: number }>();
  if (verdicts?.some((x) => x.state === "for-person")) for (let r = 1; r < Number(round); r++) for (const l of (await read<MoveDocData>("kiln.move", `gate:${feature}:${key}:${r}`))?.record?.move.looked ?? []) before.set(l.id, { met: l.met, text: plain(l.text ?? ""), round: r });
  const runs = proof?.state === "done" ? (proof.runs ?? []).map((r) => runView(r, proof.red)) : null;
  return { from, head, files, more: every.filter(own).length - files.length, commits, requirements, others: files.filter((f) => !requirements.some((r) => f.requirements.includes(r.id))).map((f) => f.path), runs, unproven: unproven(runs), loose: proof?.loose ?? [], says: said ? { by: (stepsAt((await read<WalkDoc>("kiln.walk", feature))?.pinnedFlow ?? flowOf(CURRENT_FLOW), key as GateKey) ?? []).filter((x) => x.place === "judge").map((x) => roleSaid(x.role))[0] ?? "judge", text: plain(said) } : null, worker: worker.length > 0 ? worker : null, states: verdicts?.map((s) => { const b = s.state === "for-person" ? before.get(s.id) : undefined; return { ...s, asks: plain(s.asks), shows: plain(s.shows), ...(b ? { before: b } : {}) }; }) ?? null, since };
}
export interface DiffLine { kind: "same" | "gone" | "new" | "skip"; was: number | null; now: number | null; text: string }
const MOST_LINES = 1500, MOST_SIGNS = 2000;
/** What changed in one file. `file` has to be one that the view names; Git gets it as a plain name. */
export async function diffOf(place: string, from: string, head: string, file: string): Promise<{ lines: DiffLine[]; more: number; binary: boolean }> {
  const out = await git(place, ["diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--no-color", "--unified=3", from, head, "--", `:(literal)${file}`]), lines: DiffLine[] = []; let was = 0, now = 0, on = false, more = 0;
  for (const l of out.split("\n")) {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l); if (m) { was = Number(m[1]); now = Number(m[2]); if (on || was > 1 || now > 1) lines.push({ kind: "skip", was: null, now: null, text: "" }); on = true; continue; }
    if (!on || l === "" || l.startsWith("\\")) continue; if (lines.length >= MOST_LINES) { more++; continue; } const text = plain(l.slice(1, MOST_SIGNS + 1)) + (l.length > MOST_SIGNS + 1 ? " …" : "");
    if (l.startsWith("+")) lines.push({ kind: "new", was: null, now: now++, text }); else if (l.startsWith("-")) lines.push({ kind: "gone", was: was++, now: null, text }); else if (l.startsWith(" ")) lines.push({ kind: "same", was: was++, now: now++, text });
  }
  return { lines, more, binary: !on && /^Binary files /m.test(out) };
}

/** What each of these gates asks, and what an approval does. */
export const ABOUT_CODE: Record<string, { asks: string; fixes: string }> = {
  "5-checkpoint": { asks: "Shall KILN begin to write code?", fixes: "Approving begins the build, one task after the other, each with a commit of its own. You can watch it and say something to it. Nothing is pushed or merged." },
  "6-review": { asks: "Is the code right?", fixes: "Approving says that the code may be tried. It merges nothing." },
  "6a-ui-review": { asks: "Does the page match what you approved?", fixes: "Approving accepts the page as it is built, with the differences that you accept." },
  "7-verification": { asks: "Does it really work?", fixes: "Approving says that the feature does what was promised, but for what you accept here by name." },
};
