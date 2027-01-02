// r32 T011 to T016 (FR-020 to FR-025, research R4 to R6, R10): a newer KILN from GitHub, and back to the one before. The command and the page do it by these functions.
// The order: look, show, fetch, check, unpack, try, change the link, start again. Broken off before the link nothing has changed. After it, a version that does not start gives its place back.
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { FORM, STEPS } from "#record/form.ts";
import { PLACES } from "#record/places.ts";
import { showRecord } from "#durable/record/tools.ts";
import { compare, listIn, PROGRAM, release, versionsAt } from "#record/release.ts";
import { gateName } from "#server/in-words.ts";
import { digestOfRole, roleNews, shippedRole, shippedRoles } from "#server/setup/roles.ts";
import { factoriesOf } from "./factory-service.ts";
import { copyBytes, keepInHome, NotThisForm, openHome, planBack, readHome, type Look } from "./home-form.ts";
import { workNow } from "./now-commands.ts";
import { fetchTo, NoRelease, offered, type Offered } from "./releases.ts";
import { beforeOf, currentOf, NotSettled, place, programs, tidy, use, useAgain, type Program } from "./settled.ts";
import { SIGNAL, TRYING } from "./start-again.ts";
import { personHere } from "./web-operator.ts";

export class NotUpdated extends Error { override name = "NotUpdated"; }
const root = (): string => versionsAt(), mainOf = (version: string): string => join(root(), version, "kiln/packages/cli/src/main.ts"), home = (): string => PLACES.home!;
const others = (): string[] => [...new Set((programs(root()) ?? []).filter((p) => p.stays && p.version !== release().version).map((p) => p.version))];

/** Before any command that uses the workshop. A text: why KILN does not go on. */
export async function usedHere(command: string | undefined): Promise<string | null> {
  try { const o = await openHome({ home: home(), version: release().version, form: FORM, steps: STEPS, others }); if (o.did === "changed") console.error(`The workshop has the form of KILN ${release().version} now. A copy of the one before is in ${o.copy}.`); if (command === "init" || command === "owner" || command === "workshop") weekly(); return null; } catch (e) { if (e instanceof NotThisForm) return e.message; throw e; }
}
/** `kiln _try`: the new version reads the settings and what it needs to run, and changes nothing. */
export async function tryHere(): Promise<number> {
  await Promise.all([import("./gate-commands.ts"), import("./workshop-commands.ts"), import("./setup-door.ts"), import("./now-commands.ts")]); const h = readHome(home()); // a file that is broken shows itself here
  const why = h === null ? null : h.form > FORM ? `it does not know form ${h.form} of this workshop` : Array.from({ length: FORM - h.form }, (_, i) => h.form + i).find((f) => STEPS[f] === undefined) !== undefined ? `it cannot read form ${h.form} of this workshop` : null;
  if (why === null && h !== null) factoriesOf(PLACES.host, PLACES.settings); console.log(JSON.stringify({ version: release().version, form: FORM, why })); return why === null ? 0 : 1;
}

export interface RoleOffered { role: string; /** The person has changed theirs, so it stays. */ own: boolean }
export interface Plan { offer: Offered; now: string; /** What stands against it, in a sentence. */ against: string | null; /** Null: the form stays. */ form: { factories: number; bytes: number } | null; roles: RoleOffered[]; withdrawn: string | null; /** Of the one that is offered. */ bad: string | null }
const system = (o: Offered): string | null => (o.system !== process.platform || o.chip !== process.arch ? `KILN ${o.version} is for ${o.system} on ${o.chip}, and this is ${process.platform} on ${process.arch}` : null);
const node = (o: Offered): string | null => { const have = process.versions.node.split(".").map(Number), need = o.node.split(".").map(Number); for (let i = 0; i < need.length; i++) if (have[i] !== need[i]) return have[i]! > need[i]! ? null : `KILN ${o.version} needs Node ${o.node} or newer, and this is ${process.versions.node}. Get it from nodejs.org first`; return null; };
/** The texts of roles that are newer there than here. */
function rolesIn(o: Offered): RoleOffered[] { const shipped = new Set(shippedRoles()), own = new Set(roleNews(PLACES.settings).filter((n) => n.own).map((n) => n.role)); return Object.entries(o.agents).filter(([role, digest]) => shipped.has(role) && existsSync(join(PLACES.settings, "agents", `${role}.md`)) && digestOfRole(shippedRole(role)) !== digest).map(([role]) => ({ role, own: own.has(role) })); }
export function planFor(offer: Offered): Plan {
  const now = release().version, h = readHome(home()); return { offer, now, against: system(offer) ?? node(offer), form: h !== null && offer.form > h.form ? { factories: factoriesOf(PLACES.host, PLACES.settings).length, bytes: copyBytes(home()) } : null, roles: h === null ? [] : rolesIn(offer), withdrawn: offer.withdrawn[now] ?? null, bad: offer.withdrawn[offer.version] ?? null };
}
/** Asks GitHub. What it said is kept for the line in Health, so that nobody has to ask twice. */
export async function look(version: string | null = null): Promise<Plan> { const o = await offered(version); if (version === null && readHome(home()) !== null) await keepInHome(home(), { lookedAt: Date.now(), newest: compare(o.version, release().version) > 0 ? o.version : null }); return planFor(o); }
export const setLook = async (l: Look): Promise<void> => { if (readHome(home()) === null) throw new NotUpdated("There is no workshop yet. Set yours up with: kiln init"); await keepInHome(home(), { look: l }); };
const WEEK = 7 * 86_400_000;
/** Only where the person has switched it on, and in the background: nothing waits for it, and nothing is said when GitHub is silent. */
function weekly(): void { const h = readHome(home()); if (h?.look !== "weekly" || Date.now() - (h.lookedAt ?? 0) < WEEK) return; void look().catch(() => { /* next time */ }); }

export type Step = "fetching" | "checking" | "trying" | "starting" | "runs";
export interface Doing { step(s: Step, says?: string): void }
export const nowDoes = (): Promise<{ does: string[]; gates: number }> => workNow(PLACES.host, PLACES.settings);
export const newer = (a: string, b: string): boolean => compare(a, b) > 0;
const RUNS = "KILN changes versions when nothing runs";
async function idle(): Promise<number> { const w = await nowDoes(); if (w.does.length > 0) throw new NotUpdated(`${w.does[0]}. ${RUNS}`); return w.gates; }
/** The new program says itself whether it can read this workshop. */
const tried = (version: string): Promise<void> => new Promise((yes, no) => execFile(process.execPath, ["--disable-warning=ExperimentalWarning", mainOf(version), "_try"], { encoding: "utf8", timeout: 60_000 }, (e, out) => { let why: unknown; try { why = (JSON.parse(out) as { why: unknown }).why; } catch { why = "it did not start"; } if (e === null && why === null) yes(); else no(new NotUpdated(`KILN ${version} was fetched, but ${typeof why === "string" ? why : "it did not start"}. Nothing was changed. You still have ${release().version}`)); }));
/** The programs that go on until somebody ends them, without those that belong to another one. */
const tops = (): Program[] => { const all = (programs(root()) ?? []).filter((p) => p.stays), pids = new Set([...all.map((p) => p.pid), process.pid]); return all.filter((p) => !pids.has(p.parent)); };
const note = (e: { type: "kiln.updated" | "kiln.taken-back"; data: object }): void => { if (existsSync(PLACES.host)) appendEvent(join(PLACES.host, "events.jsonl"), { ...e, subject: "kiln", actor: personHere(PLACES.host, PLACES.settings) }); };

/** Unpacks a package that was checked, also the one of the demo. */
export function unpacked(file: string, room: string): boolean { try { execFileSync("tar", ["-xzf", file, "-C", room], { stdio: "ignore" }); return true; } catch { return false; } }
/** Unpacks, looks at each file, and puts it beside the others. Nothing uses it yet. */
async function bring(version: string, room: string, file: string): Promise<void> {
  if (!unpacked(file, room)) throw new NotUpdated("The package could not be unpacked. Is the disk full? Nothing was changed");
  const from = join(room, `kiln-${version}`), list = existsSync(from) ? listIn(from) : null; if (list?.version !== version) throw new NotUpdated("The package holds another version than it says. Nothing was changed"); await place(from, root());
}
/** Fetches and changes to it. Comes back when the new one runs, or when nothing has to be started again. */
export async function update(p: Plan, d: Doing, o: { file?: string } = {}): Promise<{ gates: number; restarted: number }> {
  if (p.against) throw new NotUpdated(p.against); await idle(); tidy(root()); const v = p.offer.version, room = join(root(), `.new-${process.pid}`); rmSync(room, { recursive: true, force: true }); mkdirSync(room, { recursive: true });
  try {
    let file = o.file; if (file === undefined) { file = join(room, "package.tgz"); d.step("fetching"); await fetchTo(p.offer, p.offer.package, file); } d.step("checking"); await bring(v, room, file); d.step("trying"); await tried(v);
  } catch (e) { if (e instanceof NoRelease || e instanceof NotSettled) throw new NotUpdated(`${e.message}. Nothing was changed. You still have ${release().version}`); if ((e as NodeJS.ErrnoException).code === "ENOSPC") throw new NotUpdated("The disk is full. Nothing was changed"); throw e; } finally { chmodRoom(room); rmSync(room, { recursive: true, force: true, maxRetries: 5 }); }
  const gates = await idle(); note({ type: "kiln.updated", data: { from: release().version, to: v, form: { from: readHome(home())?.form ?? FORM, to: p.offer.form } } }); return { gates, restarted: await change(v, d) };
}
const chmodRoom = (room: string): void => { if (existsSync(room)) for (const f of readdirSync(room)) chmodSync(join(room, f), 0o755); };
/** The link, and then everything that runs starts again. The caller itself comes last, when it is one of them. */
async function change(version: string, d: Doing): Promise<number> {
  const was = release().version, older = beforeOf(root()), run = tops(), self = process.argv.slice(2, 4).join(" "), mine = /^(owner|init|workshop start)/.test(self); d.step("starting");
  if (run.length > 0 || mine) writeFileSync(join(root(), TRYING), `${was}\n${older ?? ""}\n`); use(root(), version);
  for (const p of run) try { process.kill(p.pid, SIGNAL); } catch { /* it has ended by itself */ } if (mine) { setTimeout(() => process.kill(process.pid, SIGNAL), 1500); return run.length + 1; } // so that the page reads the answer
  if (run.length > 0) for (const end = Date.now() + 120_000; ; await new Promise((y) => setTimeout(y, 250))) {
    if (currentOf(root()) !== version) throw new NotUpdated(`KILN ${version} did not start, so ${was} runs again. In its terminal stands why`); const now = (programs(root()) ?? []).filter((p) => p.stays); if (!existsSync(join(root(), TRYING)) && !now.some((p) => p.version === was) && now.length >= run.length) break;
    if (run.some((p) => !alive(p.pid))) throw new NotUpdated(`KILN ${version} is in use now, and one of the programs that ran has ended. In its terminal stands why. Start it again there`);
    if (Date.now() > end) throw new NotUpdated(`KILN ${version} is in its place, and what ran has not started again yet. Look at its terminal`);
  } else if (readHome(home()) !== null) await opens(version, was, older); // nobody else would change the form
  tidy(root()); d.step("runs"); return run.length;
}
/** The version opens the workshop once. If it cannot, the one before gets its place back. */
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
const opens = (version: string, was: string, older: string | null): Promise<void> => new Promise((yes, no) => execFile(process.execPath, ["--disable-warning=ExperimentalWarning", mainOf(version), "check", "config"], { encoding: "utf8", timeout: 600_000 }, (_e, _out, err) => { const h = readHome(home()); if (h?.wroteLast === version) yes(); else { useAgain(root(), was, older); no(new NotUpdated(`KILN ${version} could not open the workshop, so ${was} is in use again. ${err.trim().split("\n").at(-1) ?? ""}`.trim())); } }));

export interface Missing { factory: string; decisions: { at: number; what: string }[]; /** What was built, and which features began. */ commits: number; begun: number }
export interface Back { to: string; /** Null: the version before reads what is there now. */ copy: { at: string; missing: Missing[] } | null }
const MOVE: Record<string, string> = { approve: "approved", revise: "sent back for changes", reject: "rejected" };
/** What going back would mean: which version, and what was decided since that it cannot read. */
export async function backPlan(): Promise<Back> {
  const to = beforeOf(root()); if (to === null) throw new NotUpdated("There is no version before this one"); const h = readHome(home()), form = listIn(join(root(), to))!.form; if (h === null || h.form <= form) return { to, copy: null };
  if (!h.kept || h.kept.form > form) throw new NotUpdated(`KILN ${to} does not know the form of this workshop, and there is no copy from before. Nothing was changed`); const since = Date.parse(h.kept.at);
  const missing = await Promise.all(factoriesOf(PLACES.host, PLACES.settings).map(async (f): Promise<Missing> => {
    const all = await showRecord(f.store).catch(() => []), key = new Map(all.filter((e) => e.type === "gate.opened").map((e) => [e.subject, String((e.data as { gateKey?: string }).gateKey)])), later = all.filter((e) => Date.parse(e.time) >= since), says = (e: (typeof all)[number]): Record<string, unknown> => e.data as Record<string, unknown>;
    return { factory: f.name, decisions: later.filter((e) => e.type === "gate.settled").map((e) => ({ at: Date.parse(e.time), what: `${gateName(key.get(e.subject) ?? "")} ${MOVE[String(says(e).move)] ?? String(says(e).move)}` })), commits: later.filter((e) => e.type === "unit.settled" && says(e).commit !== undefined).length, begun: later.filter((e) => e.type === "feature.begun").length };
  })); return { to, copy: { at: h.kept.at, missing: missing.filter((m) => m.decisions.length + m.commits + m.begun > 0) } };
}
export async function goBack(b: Back, d: Doing): Promise<{ gates: number; restarted: number; aside: string | null }> {
  const gates = await idle(); d.step("trying"); if (b.copy === null) await tried(b.to); const aside = b.copy === null ? null : (await planBack(home())).aside; const restarted = await change(b.to, d);
  note({ type: "kiln.taken-back", data: { from: release().version, to: b.to, copy: b.copy !== null, missing: b.copy?.missing.reduce((n, m) => n + m.decisions.length, 0) ?? 0 } }); return { gates, restarted, aside };
}

/** From source: how the folder stands to the main branch on GitHub. */
export interface Source { folder: string; branch: string; behind: number; /** Changed by the person, or in commits of their own. */ yours: string[]; ahead: number; commit: string }
const git = (...a: string[]): Promise<string> => new Promise((yes, no) => execFile("git", ["-C", PROGRAM, ...a], { encoding: "utf8", timeout: 120_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, maxBuffer: 8 << 20 }, (e, out) => (e ? no(e) : yes(out.trimEnd()))));
export async function lookAtSource(): Promise<Source> {
  if (!existsSync(join(PROGRAM, ".git"))) throw new NotUpdated("This KILN runs from a folder that git does not know. Get a new one from github.com/batorfi/kiln");
  try { await git("fetch", "--quiet", "origin", "main"); } catch { throw new NotUpdated("GitHub could not be reached, so KILN does not know whether there is a newer version. Everything works as before"); }
  const [branch, behind, ahead, status, commit] = await Promise.all([git("rev-parse", "--abbrev-ref", "HEAD"), git("rev-list", "--count", "HEAD..FETCH_HEAD"), git("rev-list", "--count", "FETCH_HEAD..HEAD"), git("status", "--porcelain"), git("rev-parse", "--short", "HEAD")]);
  return { folder: PROGRAM.replace(/\/$/, ""), branch, behind: Number(behind), ahead: Number(ahead), yours: status.split("\n").filter(Boolean).map((l) => l.slice(3)), commit };
}
export const againstSource = (s: Source): string | null => (s.branch !== "main" ? `The folder stands on the branch ${s.branch}, and not on main. KILN does not touch it` : s.yours.length > 0 ? `${s.yours.length === 1 ? "1 file is" : `${s.yours.length} files are`} changed by you: ${s.yours.slice(0, 5).map((f) => f.split("/").at(-1)).join(", ")}${s.yours.length > 5 ? ", …" : ""}. KILN does not touch this folder. Commit them or put them aside, then try again` : s.ahead > 0 ? `The folder has ${s.ahead} commit${s.ahead === 1 ? "" : "s"} of your own. KILN does not touch it` : null);
export async function updateSource(s: Source): Promise<{ commit: string; parts: boolean }> {
  const no = againstSource(s); if (no) throw new NotUpdated(no); await idle(); const lock = join(PROGRAM, "kiln/package-lock.json"), was = readFileSync(lock, "utf8"); try { await git("merge", "--ff-only", "--quiet", "FETCH_HEAD"); } catch { throw new NotUpdated("git could not take the newer commits. Nothing was changed"); }
  const parts = readFileSync(lock, "utf8") !== was; if (parts) await new Promise<void>((yes, no2) => execFile("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: join(PROGRAM, "kiln"), timeout: 600_000 }, (e) => (e ? no2(new NotUpdated("The newer commits are here, and the parts of others could not be fetched. Run npm ci in the folder kiln")) : yes()))); return { commit: await git("rev-parse", "--short", "HEAD"), parts };
}
