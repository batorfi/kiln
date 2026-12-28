// r66 T025 to T029 (FR-003, FR-004, FR-011 to FR-015, FR-021): what other features have to do with this one, in words. Said here once, for the gates, the Factories page and the terminal, so that they never say different things.
import { createHash } from "node:crypto";
import type { OnBoard, Side } from "#contracts/meetings.ts";
import type { PairPlace } from "#durable/types.ts";
import type { Meets, MeetsOne, UnderWay } from "#durable/walk/meet.ts";
import type { Together, TogetherOne } from "#durable/walk/pairs.ts";
import { WAITS_AT } from "#durable/walk/wait.ts";
import { inPlain } from "#bench/spike/command.ts";

type Ref = { store: string; feature: string };
/** How a page names another feature when it asks for something. It never sends a place of this machine. */
export const refId = (r: Ref): string => createHash("sha256").update(JSON.stringify([r.store, r.feature])).digest("hex").slice(0, 16);
const t = (s: string): string => inPlain(s).text, one = (s: string): string => t(s).replace(/\s+/g, " ").trim(), many = (n: number, x: string): string => `${n} ${x}${n === 1 ? "" : "s"}`, up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), dot = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
export const nameOf = (title: string | null | undefined): string => (title ? `“${one(title)}”` : "another feature");
const Name = (title: string | null | undefined): string => up(nameOf(title));
/** Today as a time, before that with its day. */
export function clockOf(at: number, now = Date.now()): string { const d = new Date(at), time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; return new Date(now).toDateString() === d.toDateString() ? time : `${d.getDate()} ${d.toLocaleString("en", { month: "short" })}, ${time}`; }

export interface OtherView { id: string; /** Null: a document of it is restricted, and nothing of what it is about is said. */ name: string | null; feature: string | null; factory: string; at: string }
type Where = Pick<OnBoard, "gateName" | "state" | "task" | "of">;
const stands = (o: Where): string => (o.state === "merged" ? "in main" : o.state === "stands-still" ? `${o.gateName}, and stands still` : o.task !== null && o.of !== null ? `${o.gateName}, with task ${o.task} of ${o.of}` : o.gateName);
const other = (o: Ref & Where & { factory: string; title: string | null }): OtherView => ({ id: refId(o), name: o.title === null ? null : one(o.title), feature: o.title === null ? null : o.feature, factory: one(o.factory), at: stands(o) });
export interface SideView { what: string; more: string }
/** What one feature does with a file. */
export function sideOf(s: Side): SideView {
  if (s.task) return { what: `Task ${s.task.n}${s.task.title ? `: ${one(s.task.title)}` : ""}`, more: s.task.built !== null ? `built at ${clockOf(s.task.built)}` : s.known === "branch" ? "changed in its branch" : "not begun" };
  return s.known === "design" ? { what: "Named in its design", more: "no task yet" } : { what: "Changed in its branch", more: "not in its plan" };
}
export interface WaitView { on: boolean; id: string; name: string | null; feature: string | null; factory: string; title: string; facts: [string, string][]; says: string[]; points: { ok: boolean; text: string; /** What the other one changed there can be shown. */ file?: string }[]; /** It can go on waiting for the same one. */ again: boolean }
export interface PlaceView { name: string; here: SideView; there: SideView }
export interface TrialView { id: string; name: string | null; feature: string | null; factory: string; at: string; pill: [kind: "ok" | "info" | "danger" | "neutral", glyph: string, word: string]; /** Since when it runs. */ began: number | null; small: string; again: boolean; title: string | null; says: string[]; output: string | null; places: PlaceView[] }
export interface MeetView {
  known: boolean; at: number; /** The same, as words. */ when: string; compared: number;
  with: (OtherView & { files: { path: string; here: SideView; there: SideView; shows: boolean }[]; folders: string[] })[];
  wait: WaitView | null; /** Those that this feature can wait for, from what stands on this page. */ canWait: { id: string; name: string | null }[];
  found: { id: string; name: string | null; feature: string | null; factory: string; says: string[]; note: string }[];
  together: { can: boolean; trials: TrialView[]; all: { pill: TrialView["pill"]; says: string } | null; follow: string | null } | null;
  /** Files and folders that need no warning. */ quiet: string[];
  /** Something runs or can end by itself: a page looks again soon. */ live: boolean;
}

/** `by`: who let it wait, as the page names people. */
function waitOf(w: NonNullable<Meets["wait"]>, m: Meets, gate: string, by: (who: string) => string): WaitView | null {
  const to = w.for!, name = nameOf(w.title), Is = Name(w.title), e = w.ended, now = w.now, base = { id: refId(to), name: w.title == null ? null : one(w.title), feature: w.title == null ? null : to.feature, factory: one(to.factory) }, who = up(by(w.by!)), since = `${who} let this feature wait for it at ${clockOf(w.at!)}.`;
  const shares = m.with.find((o) => o.store === to.store && o.feature === to.feature)?.files.map((f) => f.path) ?? [];
  if (!e) return { on: true, ...base, title: `It waits for ${name}`, facts: [["Factory", base.factory], ...(now ? [["Is at", now.state === "stands-still" ? `${now.gateName}, and stands still` : `${now.gateName}, gate ${now.place} of ${now.places}`] as [string, string]] : []), ...(shares.length > 0 ? [["Both change", shares.slice(0, 5).map(t).join(", ") + (shares.length > 5 ? ` and ${shares.length - 5} more` : "")] as [string, string]] : []), ["Since", `${clockOf(w.at!)}, by ${by(w.by!)}`]], says: ["Nothing is decided. What stands on this page can be read and commented on. A decision ends the waiting."], points: [], again: false };
  if (e.what === "person" || e.what === "decided") return null;
  const v = (title: string, says: string[], points: WaitView["points"] = [], again = false): WaitView => ({ on: false, ...base, title, facts: [], says: [since, ...says], points, again });
  if (e.what === "stopped") return v(`${Is} stands still since ${clockOf(e.at)}`, ["It may take a while, so this gate is back."], [], now !== null && now?.state === "stands-still");
  if (e.what === "sent-back") return v(`${Is} was sent back`, [`${now ? `It is at ${now.gateName} again. ` : ""}It may take a while, so this gate is back.`], [], now !== null && now?.state !== "merged");
  if (e.what === "dropped") return v(`${Is} is not built any more`, ["What it would have changed does not come into main."]);
  const x = w.main, points: WaitView["points"] = [];
  if (x && "problem" in x) points.push({ ok: false, text: `Main could not be brought into this feature: ${dot(one(x.problem))} Merge looks again.` });
  else if (x && x.conflicts.length > 0) points.push({ ok: false, text: `Main was not brought into this feature, because lines conflict in ${x.conflicts.slice(0, 5).map(t).join(", ")}${x.conflicts.length > 5 ? ` and ${x.conflicts.length - 5} more` : ""}.` });
  else if (x?.brought) points.push({ ok: true, text: "Main was brought into this feature, and no line conflicts." });
  for (const c of w.changed ?? []) points.push({ ok: false, text: `${t(c.path)} looks different from when the plan was written.${c.task ? ` Task ${c.task} changes it.` : ""}`, ...(w.title == null ? {} : { file: c.path }) });
  return v(`${Is} is in main since ${clockOf(e.at)}`, [...(x && "ahead" in x && x.ahead > 0 ? [`Main had ${many(x.ahead, "new commit")}.`] : []), ...(gate === "9-pr" ? ["KILN looks at this gate whether main has moved."] : [])], points);
}

const PILLS = { fits: ["ok", "✓", "They fit"], lines: ["danger", "✕", "Lines conflict"], fails: ["danger", "✕", "It fails with both"], unsteady: ["neutral", "‖", "Not certain"], "not-tried": ["neutral", "‖", "Not tried"] } as const;
const spot = (p: { file: string; line: number }): string => `${t(p.file)}:${p.line}`;
function placeOf(p: PairPlace): PlaceView {
  const changed: SideView = { what: `${p.gone ? "taken away" : "changed"}${p.at.task ? `, with task ${p.at.task}` : ""}`, more: spot(p.at) }, uses: SideView = { what: `newly uses it${p.usedAt.task ? `, since task ${p.usedAt.task}` : ""}`, more: spot(p.usedAt) };
  return { name: t(p.name), ...(p.changedBy === "this" ? { here: changed, there: uses } : { here: uses, there: changed }) };
}
function trialOf(x: TogetherOne): TrialView {
  const name = nameOf(x.title), base = { id: refId(x.other), name: x.title === null ? null : one(x.title), feature: x.title === null ? null : x.other.feature, factory: one(x.other.factory), at: x.gateName, began: x.began ?? null }, none = { title: null, says: [] as string[], output: null, places: [] as PlaceView[] };
  if (x.now !== "done") return { ...base, ...none, pill: x.now === "runs" ? ["info", "ⓘ", "Runs"] : ["neutral", "◷", "Is tried next"], small: "", again: false };
  const s = x.state!, c = one(x.command ?? "a command"), places = (x.places ?? []).map(placeOf), files = (x.files ?? []).map(t);
  const d = { fits: places.length > 0 ? { title: `With ${name}: they fit, and ${places.length === 1 ? "one place is" : `${places.length} places are`} worth a look`, says: ["All commands pass with both."] } : null,
    lines: { title: `With ${name}: lines conflict`, says: [`${files.slice(0, 8).join(", ")}${files.length > 8 ? ` and ${files.length - 8} more` : ""}. Whoever is merged second settles it, as with main.`] },
    fails: { title: `With ${name}: ${c}`, says: [`This command passes in ${name} alone, and in this feature alone. With both it failed, twice.`] },
    unsteady: { title: `With ${name}: ${c}`, says: ["This command failed once with both and passed the second time. KILN does not count it."] },
    "not-tried": { title: `With ${name}: not tried`, says: [dot(up(one(x.why ?? "it could not be tried")))] } }[s];
  return { ...base, pill: [...PILLS[s]] as TrialView["pill"], small: `${clockOf(x.at!)}${x.old ? ", before the newest commits" : ""}`, again: true, title: d?.title ?? null, says: d?.says ?? [], output: s === "fails" && x.says ? t(x.says.slice(-3000)) : null, places };
}
function togetherView(g: Together): NonNullable<MeetView["together"]> {
  const trials = g.trials.map(trialOf), bad = g.trials.filter((x) => x.now === "done" && (x.state === "fails" || x.state === "lines")), a = g.all, all = g.allRuns !== undefined ? { pill: ["info", "ⓘ", "Runs"] as TrialView["pill"], says: "All that fit alone, at once." } : a ? { pill: [...PILLS[a.state]] as TrialView["pill"], says: `${a.titles.map(nameOf).join(", ")} and this feature at once${a.state === "fails" ? `: ${one(a.command ?? "a command")} fails, twice` : a.state === "not-tried" && a.why ? `: ${one(a.why)}` : ""}. ${clockOf(a.at)}${a.old ? ", before the newest commits" : ""}.` } : null;
  return { can: g.can, trials, all, follow: bad.length === 0 ? null : `Whoever is merged second has to follow. ${bad.map((x) => Name(x.title)).join(" and ")} ${bad.length === 1 ? "is" : "are"} told now.${bad.some((x) => x.state === "fails") ? " When this feature is in main, the worker there gets what failed." : ""} KILN does not say which one goes first.` };
}
const foundView_ = (f: NonNullable<Meets["found"]>[number]): MeetView["found"][number] => {
  const x = f.trial, name = nameOf(f.title), p = x.places?.[0]; // seen from the one that found it: `this` is the other feature
  const says = [...(p ? [`${Name(f.title)} ${p.changedBy === "this" ? `${p.gone ? "takes away" : "changes"} ${t(p.name)}, which this feature uses in ${spot(p.usedAt)}` : `uses ${t(p.name)}, which this feature ${p.gone ? "takes away" : "changes"} in ${spot(p.at)}`}.`] : []), x.state === "lines" ? `Lines of both conflict in ${(x.files ?? []).slice(0, 5).map(t).join(", ")}.` : `With both, ${one(x.command ?? "a command")} fails.`];
  return { id: refId(f.by), name: f.title === null ? null : one(f.title), feature: f.title === null ? null : f.by.feature, factory: one(f.by.factory), says, note: f.merged ? `${Name(f.title)} is in main now. When main is brought in and the same command fails, the worker of this feature gets what failed. You need not do anything.` : x.state === "lines" ? `It is at ${f.gateName} and not in main yet. Whoever is merged second settles it, as with main. You need not do anything.` : `It is at ${f.gateName} and not in main yet. When ${name} is, the worker of this feature gets what failed. You need not do anything.` };
};
/** `gate`: its key. Null: this gate knows of no others by design, as Concept. */
export function meetView(m: Meets | null | undefined, gate: string, by: (who: string) => string): MeetView | null {
  if (m === undefined) return null; if (!m?.known) return { known: false, at: 0, when: "", compared: 0, with: [], wait: null, canWait: [], found: [], together: null, quiet: [], live: false };
  const together = m.together ? togetherView(m.together) : null, wait = m.wait ? waitOf(m.wait, m, gate, by) : null, may = WAITS_AT.includes(gate) && !wait?.on, bad = (m.together?.trials ?? []).filter((x) => x.now === "done" && (x.state === "fails" || x.state === "lines")).map((x) => ({ ...x.other, title: x.title })), can = may ? [...bad, ...m.with.filter((o) => o.files.length > 0)].map((o) => ({ id: refId(o), name: o.title === null ? null : one(o.title) })) : [];
  return {
    known: true, at: m.at, when: clockOf(m.at), compared: m.compared, with: m.with.map((o: MeetsOne) => ({ ...other(o), files: o.files.map((f) => ({ path: t(f.path), here: sideOf(f.here), there: sideOf(f.there), shows: o.title !== null && f.there.known === "branch" })), folders: o.folders.map(t) })),
    wait, canWait: can.filter((c, i) => can.findIndex((x) => x.id === c.id) === i), found: (m.found ?? []).map(foundView_), together, quiet: (m.quiet ?? []).map(t), live: Boolean(wait?.on) || Boolean(m.together?.trials.some((x) => x.now !== "done")) || m.together?.allRuns !== undefined,
  };
}
export interface UnderWayView { known: boolean; features: (OtherView & { folders: string[] })[] }
export const underWayView = (u: { known: boolean; features: UnderWay[] } | null): UnderWayView => ({ known: Boolean(u?.known), features: (u?.features ?? []).map((o) => ({ ...other(o), folders: o.folders.map(t) })) });
/** A brief as anybody outside of the owner may get it: other features in words, without their places on this machine and without the name of a restricted one. */
export function inWordsOnly<T extends { headline: { gateKey: string }; evidence: unknown }>(b: T): T {
  const e = b.evidence as { meets?: Meets | null; underWay?: { known: boolean; features: UnderWay[] } | null } | null; if (!e || (e.meets === undefined && e.underWay === undefined)) return b;
  return { ...b, evidence: { ...e, ...(e.meets === undefined ? {} : { meets: meetView(e.meets, b.headline.gateKey, (who) => who) }), ...(e.underWay === undefined ? {} : { underWay: underWayView(e.underWay) }) } };
}
/** The one that a page or a person means, among those that a gate names. */
export function refIn(m: Meets | null | undefined, id: string): Ref | undefined { return [...(m?.wait?.for ? [m.wait.for] : []), ...(m?.with ?? []), ...(m?.together?.trials ?? []).map((x) => x.other), ...(m?.found ?? []).map((f) => f.by)].map(({ store, feature }) => ({ store, feature })).find((r) => refId(r) === id); }

// ── the terminal ──
export const underWayText = (u: UnderWayView): string[] => (!u.known ? ["– What other features do is not known now."] : u.features.length === 0 ? ["Nothing else is under way in this project."] : u.features.map((o) => `${Quoted(o.name)} (${o.factory}, at ${o.at})${o.folders.length > 0 ? `: ${o.folders.join(", ")}` : ""}`));
const quoted = (n: string | null): string => (n === null ? "another feature" : `"${n}"`), Quoted = (n: string | null): string => up(quoted(n)), small = (s: SideView): string => (/^Task (\d+)/.test(s.what) ? `${/^Task \d+/.exec(s.what)![0].toLowerCase()}, ${s.more}` : `${s.what.charAt(0).toLowerCase()}${s.what.slice(1)}`);
/** Under what a gate says already. `together`: only that. */
export function meetText(v: MeetView | null, o: { together?: boolean; at: string }): string[] {
  if (!v) return o.together ? ["This gate says nothing about other features."] : []; if (!v.known) return ["– What other features do is not known now."]; const g = v.together, out: string[] = [];
  if (!o.together) {
    if (v.wait) out.push(`${v.wait.on ? "‖" : "!"} ${v.wait.title}${v.wait.on ? ` (${v.wait.factory}), since ${v.wait.facts.at(-1)![1]}. To end it: kiln gate wait --end ${o.at}` : "."}`, ...(v.wait.on ? [] : [...v.wait.says.slice(1).map((s) => `    ${s}`), ...v.wait.points.map((p) => `    ${p.ok ? "✓" : "!"} ${p.text}`)]));
    for (const w of v.with) for (const f of w.files) out.push(`! ${f.path} is changed by ${quoted(w.name)} too (${w.factory}, ${small(f.there)}). Here: ${small(f.here)}.`);
    for (const w of v.with) if (w.folders.length > 0) out.push(`  Both this feature and ${quoted(w.name)} work in ${w.folders.join(", ")}, in different files. That is only a remark.`);
    for (const f of v.found) out.push(`! What this feature has to follow: ${f.says.join(" ")} ${f.note}`);
    if (v.with.every((w) => w.files.length === 0)) out.push(v.compared === 0 ? "✓ No other feature of this project is under way." : `✓ No other feature changes a file of this one (${many(v.compared, "feature")} compared at ${clockOf(v.at)}).`);
    if (g?.can && g.trials.length > 0) out.push(`Together with other features: ${g.trials.map((x) => `${quoted(x.name)}: ${x.pill[2].toLowerCase()}`).join(", ")}. kiln gate read together ${o.at} shows more.`); return out;
  }
  if (!g) return ["Features are tried together at Merge."]; if (!g.can) return ["KILN cannot try features together here."]; if (g.trials.length === 0) return ["No other feature of this project is past Implementation."];
  for (const x of g.trials) out.push(`${x.pill[1]} ${Quoted(x.name)} (${x.factory}, at ${x.at}): ${x.pill[2].toLowerCase()}${x.small ? `, ${x.small}` : ""}`, ...(x.title && !x.title.endsWith(": not tried") ? [`    ${x.title}`] : []), ...x.says.map((s) => `    ${s}`), ...x.places.map((p) => `    ${p.name}   here: ${p.here.what} (${p.here.more})   there: ${p.there.what} (${p.there.more})`), ...(x.output ? x.output.trimEnd().split("\n").slice(-20).map((l) => `    | ${l}`) : []));
  if (g.all) out.push(`${g.all.pill[1]} ${g.all.says}`); if (g.follow) out.push(g.follow); return out;
}
