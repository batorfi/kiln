// r61 T018 (FR-020 to FR-024, FR-027): what the pages of a factory show and do at its gates and about its running step. A page names a gate, a feature or a step; everything else, also the folder and the model, is worked out here.
// Each act is the one that the terminal makes: the same function, so the same events. The person is never named by the request.
import { DRAWING_POLICY } from "#server/door/pages.ts";
import { roleSaid } from "#contracts/flow/work.ts";
import type { Way } from "#durable/walk/stop.ts";
import { commandsFault } from "#durable/walk/commands.ts";
import type { CommandSet } from "#durable/types.ts";
import { objectionsOf } from "./objections-view.ts";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { buildTasks, type BuildTask } from "#contracts/documents/tasks.ts";
import type { ObjectionsDocData } from "#durable/walk/objections.ts";
import type { GateDocumentDocData } from "#durable/walk/document-check.ts";
import { earlierThan, flowOf, CURRENT_FLOW } from "#contracts/flow/index.ts";
import type { FlowDefinition, GateDefinition } from "#contracts/flow/types.ts";
import { isJudge } from "#contracts/roles.ts";
import { git } from "#scan/git.ts";
import type { Factory } from "#durable/factory.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import type { DelegationDocData } from "#durable/gate/delegation.ts";
import type { HandOverDocData } from "#durable/gate/hand-over.ts";
import type { GateDocData, MoveDocData } from "#durable/gate/documents.ts";
import { withReader } from "#durable/record/tools.ts";
import type { Begins, FeatureWorkDocData, NotifyPrefsDocData, Refusal, WaitDocData } from "#durable/types.ts";
import type { WalkDoc } from "#durable/walk/doc.ts";
import type { Meets, UnderWay } from "#durable/walk/meet.ts";
import { standsWaiting, type MeetAct } from "#durable/walk/wait.ts";
import { Board } from "#server/board-port.ts";
import { meetView, nameOf, refIn, underWayView } from "./meet-view.ts";
import { pinsOf, type WalkState } from "#durable/walk/state.ts";
import { prepareFactorySettings } from "#record/config/factory-settings.ts";
import { creditOf, type AskCredit, type CreditView } from "./credit-view.ts";
import { readConfig, readTeamConfig, readWorkshopConfig, type ParsedConfig } from "#record/config/read.ts";
import { roleFor, rosterEntries } from "#record/config/roster.ts";
import { gateName, inWords, whoIs } from "#server/in-words.ts";
import { CopyError } from "#server/copies-port.ts";
import { listOf, notOnMain, putOnMain } from "./to-main.ts";
import { featureOfStep, featureRecord, featuresOf, type FeatureRecord } from "#server/records.ts";
import { atWork, stepView, type StepView } from "#server/insight/step-view.ts";
import type { Route } from "#server/http.ts";
import { inPlain } from "#bench/spike/command.ts";
import type { DraftKind } from "#durable/gate/answers.ts";
import { digestOf } from "./bench-views.ts";
import { Fault, twice } from "./confirm.ts";
import { clarifyDo, clarifyShown } from "./clarify-view.ts";
import { ABOUT_DOCUMENT, documentOf } from "./document-view.ts";
import { sendView, standView, foundView } from "./merge-view.ts";
import type { MergeAct } from "#durable/walk/merge.ts";
import { ABOUT_CODE, buildView, codeView, diffOf, progressView, safeView, stopShown, type CodeView, type ProgressView, type Reads } from "./code-view.ts";
import { beatOf, trackOf } from "./track-view.ts";
import { leadsTo, MOVES, notThere, partsOf, railOf, type Block, type Item, type Part, beginsAsk, choicesOf } from "./gate-words.ts";
import { inside, type FactoryPlaces, type Shown } from "./place-service.ts";
import { act, key as keyOf, look, modelSaid, only, plannerIn, query, text, type Fields } from "./web-acts.ts";

export interface GateServiceDeps { f: Factory; storeDir: string; hostDir: string; configDir: string; /** Where the code is, when a feature does not say it. */ repoPath: string; me: () => string; /** r32. A test plays the host. */ credit?: AskCredit; /** r44. Left out: places are shown as text. */ places?: FactoryPlaces }
interface Known { flow: FlowDefinition; record: FeatureRecord | null; name: string }
const at_ = (parts: Part[], n: number): Block[] => parts.find((p) => p.n === n)!.blocks;
const NOT_HERE = "there is no such gate in this factory", featureIn = (gateId: string): string | undefined => /^gate:([^:]+):/.exec(gateId)?.[1];

/** What stands before the colon says which rule it was, for whoever reads the record. */
const ofDocument = (detail: string | undefined): Fault | null => { const m = /^(open-questions|your-words|not-sent): (.*)$/s.exec(detail ?? ""); return m === null ? null : m[1] === "not-sent" ? new Fault(409, "you wrote something beside this document that this page does not show yet. Read it again, and then decide", { stale: true }) : new Fault(422, m[1] === "your-words" ? `your own words cannot stay as they are: ${m[2]!}` : m[2]!); };
/** A refusal of the factory, as a sentence. Its own words name keys and commands. */
function refusedAs(r: Refusal): Fault {
  switch (r.reason) {
    case "stale": return new Fault(409, /outside KILN|beside the document|was clarified/.test(r.detail ?? "") ? r.detail! : "something about this gate has changed since you read it. Read it again, and then decide", { stale: true });
    case "lost-race": case "key-conflict": return new Fault(409, "this gate was decided in the meantime", { stale: true });
    case "unknown-gate": return new Fault(404, NOT_HERE);
    case "not-ready": return new Fault(503, "KILN is still getting ready here. Try again in a moment");
    case "not-authorized": return new Fault(403, "you do not hold the right to decide this. Who holds which right is on the page People");
    case "store-error": return new Fault(500, "KILN could not write it down, so nothing was done");
    default: { const f = ofDocument(r.detail) ?? (/^(main|commands|private|merge): /.test(r.detail ?? "") ? new Fault(422, r.detail!.replace(/^\w+: /, ""), { stale: true }) : null); if (f) return f; } if (r.detail?.startsWith("cannot-begin: ")) return new Fault(422, `this feature cannot begin: ${r.detail.slice(14)}`, { stale: true });
      return new Fault(422, r.detail?.startsWith("clarifying: ") ? r.detail.slice(12) : /ended|over|pending|delegation|running|judge/.test(r.detail ?? "") ? "this cannot be done now: the work has moved on since the page was read" : "this gate does not take that decision", { stale: true });
  }
}
const did = <T extends { status: string }>(r: T | Refusal): T => { if (r.status === "refused") throw refusedAs(r as Refusal); return r as T; };

/** What a step wants to do, as a page shows it: nothing in it can hide or change how the rest is read. */
function saidOf(call: { name: string; arguments: Record<string, unknown> }): { shown: string; says: { name: string; text: string }[]; hidden: number } {
  let hidden = 0; const plain = (s: string): string => { const x = inPlain(s); hidden += x.hidden; return x.text; };
  return { shown: plain(call.name), says: Object.entries(call.arguments).map(([name, v]) => ({ name: plain(name), text: plain(typeof v === "string" ? v : JSON.stringify(v, null, 2) ?? "") })), hidden };
}

export class GateService {
  private readonly d: GateServiceDeps;
  constructor(d: GateServiceDeps) { this.d = d; }
  private read<T extends object>(name: string, key: string): Promise<T | undefined> { return withReader(this.d.storeDir, (r) => r.snapshot<T>(name as never, key)); }
  private readonly reads: Reads = (name, key) => this.read(name, key);
  /** Where the walk of a feature stands. */
  private walkOf(feature: string): Promise<WalkState | undefined> { return withReader(this.d.storeDir, async (r) => ((await r.tasks({ kind: "kiln.row" })).filter((t) => (t.input as { feature?: string } | null)?.feature === feature).at(-1)?.checkpoint as { w?: WalkState } | null)?.w); }
  /** What was built, at a gate that judges it, with places that a page can open. */
  private async built(gateId: string, feature: string, k: Known): Promise<CodeView | null> { return codeView(this.reads, feature, gateId, await this.walkOf(feature), k.record); }
  private async spots(ws: string, files: string[]): Promise<Record<string, Shown>> { const p = this.d.places, out: Record<string, Shown> = {}; if (p && existsSync(join(ws, "."))) for (const file of [...new Set(files)].slice(0, 200)) if (typeof inside(ws, file) === "object") out[file] = await p.at("work", { file, from: 0, to: 0 }, ws); return out; }
  private async known(feature: string, live?: string): Promise<Known> {
    const pinned = (await this.read<WalkDoc>("kiln.walk", feature))?.pinnedFlow; let flow = pinned ?? flowOf(CURRENT_FLOW); if (!pinned && live) try { flow = flowOf(live as never); } catch { /* a flow of its own that is not pinned yet: the standard names */ }
    const record = await featureRecord({ store: this.d.storeDir, feature, factory: this.d.f.factoryId, hostDir: this.d.hostDir, me: this.d.me(), flow });
    return { flow, record, name: record?.name ?? feature };
  }
  /** Where a role works for a feature. A page is never asked for it, and never told. */
  private workspace(feature: string): Promise<string> { return withReader(this.d.storeDir, async (r) => { const own = await r.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); if (own?.place) return own.place; const row = (await r.tasks({ kind: "kiln.row" })).find((t) => (t.input as { feature?: string } | null)?.feature === feature); return (row?.input as { walk?: { script?: { real?: { workspace?: string } } } } | null)?.walk?.script?.real?.workspace ?? this.d.repoPath; }); }


  /** The call that a step stands at, until somebody has said yes or no. The step itself notes the answer only later. */
  private waitingCall(unit: number): Promise<{ id: string; name: string; arguments: Record<string, unknown> } | undefined> {
    return withReader(this.d.storeDir, async (r) => { const call = ((await r.tasks({ kind: "kiln.unit" })).find((t) => t.id === unit && t.status !== "terminal")?.checkpoint as { awaitingDecision?: { id: string; name: string; arguments: Record<string, unknown> } } | null)?.awaitingDecision; return call && !(await r.snapshot<{ decision?: string }>("kiln.risky-decision", `${unit}:${call.id}`))?.decision ? call : undefined; });
  }

  // ── a gate ──
  async gate(gateId: string): Promise<object> {
    const feature = featureIn(gateId), g = feature === undefined ? undefined : await this.read<GateDocData>("kiln.gate", gateId); if (feature === undefined || !g?.gateId) return this.settled(gateId);
    const b = await this.d.f.brief(gateId); if (!b) return this.settled(gateId);
    const k = await this.known(feature, g.flow as string), def = k.flow.gates.find((x) => x.key === g.gateKey), me = this.d.me(); if (!def) throw new Fault(500, "the flow of this feature does not know this gate");
    const whole = /^roadmap-gate:/.test(g.openKey ?? ""), begins = whole ? (b.evidence as { begins?: Begins }).begins : undefined, stops = begins !== undefined && (!begins.next || begins.missing.length > 0), bare = partsOf(b, { flow: k.flow, def, record: k.record, me, name: k.name, whole }), { parts, folder } = await this.placed(feature, bare, def.key), rail = railOf(k.flow, k.record?.gates ?? [], def.key), next = rail.slice(k.flow.gates.indexOf(def) + 1).find((x) => x.state !== "out")?.name ?? null;
    const options = b.options as unknown as { available: { kind: string; note: string }[]; unavailable: { kind: string }[] }, cost = (b.otherActions as any).requestEvidence as { available: boolean; why?: string; cost: { model: string } | null }, planner = plannerIn(this.d.configDir, this.d.f.factoryId); let c: ParsedConfig | null = null; try { c = readConfig(this.d.configDir); } catch { /* said where it matters */ }
    const paper = await this.read<GateDocumentDocData>("kiln.gate-document", gateId), about = paper?.files ? ABOUT_DOCUMENT[def.key] : undefined;
    if (paper?.files) {
      const at = (n: number): Block[] => parts.find((p) => p.n === n)!.blocks;
      const before = (await documentOf({ f: this.d.f, storeDir: this.d.storeDir, me }, gateId))?.earlier ?? []; if (before.length > 0) parts.find((p) => p.n === 8)!.blocks = [...at(8).filter((b) => !(b.kind === "note" && b.text.startsWith("No note"))), { kind: "items", items: before.map((e): Item => ({ text: `Round ${e.round}: ${e.who} wrote ${[[e.comments, "comment"], [e.words, "changed part"], [e.answers, "answer"]].map(([n, w]) => `${n} ${w}${n === 1 ? "" : "s"}`).join(", ")}` })) }];
      const asked = (await this.d.f.clarify.of(gateId))?.now?.answers.filter((x) => x.state !== "taken-back") ?? []; if (asked.length > 0) at(8).push({ kind: "say", text: `Clarified at this gate: ${asked.length} question${asked.length === 1 ? "" : "s"}, ${asked.filter((x) => x.suggested).length} of the answers as KILN suggested them.` });
      if (about) at(2).push({ kind: "say", text: about.fixes }); at(5).push(...((paper.fine ?? []).length > 0 ? [{ kind: "title", text: "KILN checked it without a model" } as const, { kind: "items", items: (paper.fine ?? []).map((x): Item => ({ text: x, pill: { kind: "ok", word: "Right" } })) } as const] : []), ...((paper.tries ?? 0) > 0 ? [{ kind: "note", text: `The writer had to put faults right ${paper.tries === 1 ? "once" : `${paper.tries} times`} before this version came here.` } as const] : []));
    }
    const code = ABOUT_CODE[def.key] ? await this.built(gateId, feature, k) : null, commands = def.restorePoint ? await this.d.f.commandsOf(feature) : null, ofCode = code || commands ? ABOUT_CODE[def.key] : undefined, ws = code || commands ? await this.workspace(feature) : "";
    const safe = commands ? await safeView(commands, { by: (who) => whoIs(who, me), place: ws, tasks: await this.tasksIn(feature) }) : null, objections = paper || (await this.read("kiln.feature-work", feature)) ? objectionsOf(b.evidence, { flow: k.flow, gate: def.key, me }) : undefined;
    // r63 T038 (design g12): what goes out, before it goes
    const way = def.key === "9-pr" ? await this.d.f.mergeOf(feature) : null, merge = way?.stage === "gate" ? sendView(way, k.record, await this.read<ObjectionsDocData>("kiln.objections", feature), (w) => whoIs(w, me)) : null; if (merge && about) { const say = at_(parts, 2).findLast((b) => b.kind === "say") as { text: string } | undefined; if (say && merge.host === null) say.text = "This project has no code host, so nothing is sent. Merging into the main branch of this machine is your second step."; }
    if (merge) { const five = parts.find((p) => p.n === 5)!; five.blocks = five.blocks.filter((b) => b.kind !== "missing"); } // what it names came from the way before r63: main, the code host and its checks stand in the card of what goes out
    if (code && objections && this.d.places) for (const o of [...objections.open, ...objections.done]) if (o.places?.length) o.spots = await Promise.all(o.places.map(async (x) => (x.found ? await this.d.places!.at("work", { file: x.file, from: x.from, to: x.to, ...(x.commit ? { commit: x.commit } : {}), ...(x.mark ? { mark: x.mark } : {}) }, ws) : { missing: notThere(x) })));
    if (ofCode) parts.find((p) => p.n === 2)!.blocks.push({ kind: "say", text: ofCode.fixes });
    const drawn = code && def.key === "6a-ui-review" ? k.record?.gates.findLast((g) => g.gateKey === "2a-experience" && g.move === "approved")?.gateId : undefined, approved = drawn ? (await this.read<GateDocumentDocData>("kiln.gate-document", drawn))?.drawings?.map((x) => ({ gateId: drawn, name: x.name, digest: x.digest })) : undefined;
    const seen = b.evidence as { meets?: Meets | null; underWay?: { known: boolean; features: UnderWay[] } | null }, meets = def.key === "gate0" ? null : meetView(seen.meets, def.key, (who) => whoIs(who, me)); // r66
    const later = begins ? await notOnMain({ repo: this.d.repoPath, store: this.d.storeDir }) : null, needed = begins?.missing.some((m) => /not yet committed on/.test(m)) === true, toMain = later && (needed || later.documents.length > 0) ? { ...later, what: listOf(later), needed } : null;
    return {
      ...(toMain ? { toMain } : {}), ...(meets ? { meets } : {}), ...(def.key === "gate0" && seen.underWay !== undefined ? { underWay: underWayView(seen.underWay) } : {}),
      ...(merge ? { merge: { ...merge, ...(merge.conflicts.length > 0 ? await this.placeOf(feature) : {}) } } : {}), ...(approved?.length ? { approved } : {}), ...(safe ? { safe, ...(await this.progress(feature)) } : {}), ...(code && def.key === "6a-ui-review" ? await this.placeOf(feature) : {}), ...(code ? { code: { ...code, spots: await this.spots(ws, code.files.map((f) => f.path)) } } : {}),
      state: "open", gateId, gateKey: def.key, gate: def.name, document: paper?.files !== undefined, canHandOver: def.key === "3-spec", feature, name: k.name, round: (b.orientation as any).round, since: b.headline.waitingSince, briefRef: b.briefRef, stateVersion: b.stateVersion, roadmap: def.key === "gate0", question: def.key === "gate0" ? (whole ? (begins?.next ? beginsAsk(begins.next.name) : `Is the roadmap of ${k.name} right?`) : `May ${k.name} begin?`) : about ? about.asks : ofCode ? ofCode.asks : `Is ${k.name} good enough to go on?`, parts, ...(folder ? { folder } : {}),
      moves: options.available.filter((m) => (m.kind !== "approve" || !stops) && !(begins && /-rows?$/.test(m.kind))).map((m) => ({ kind: m.kind, name: MOVES[m.kind] ?? m.kind, note: m.note === "required", leads: leadsTo(def, m.kind, next, whole, begins), ...(merge && m.kind === "approve" ? { leads: merge.does } : {}), ...(m.kind === "reject" && def.key !== "gate0" ? { targets: this.targets(def, g, k.flow) } : {}) })),
      not: def.key === "gate0" ? (stops ? [MOVES.approve!] : []) : options.unavailable.filter((u) => ["revise", "reject", "restart", "split+revise"].includes(u.kind)).map((u) => MOVES[u.kind] ?? u.kind),
      ...(def.key === "gate0" ? { settings: { ...this.settings(c, k.flow, (b.orientation as any).triage), ...(whole ? { whole, triage: false, ...(begins ? {} : { require: [] }) } : {}), ...(begins?.next ? { begins: { id: begins.next.id, name: begins.next.name, limitUsd: begins.limitUsd, ...(begins.next.asksPages ? { asksPages: true } : {}) } } : {}) } } : {}), ...(begins ? { choices: choicesOf(begins, k.flow), notReady: begins.then.filter((r) => r.why !== undefined || r.waitsFor.length > 0).map((r) => ({ n: r.n, name: r.name, why: r.why ?? `needs ${r.waitsFor.map((x) => `“${x}”`).join(", ")} first` })) } : {}),
      /* r69: the steps that led here, to look at again */ made: (k.record?.steps ?? []).filter((s) => (s.gate ?? /^[a-z]+:([^:]+)/.exec(k.record!.labels.get(s.unit) ?? "")?.[1]) === def.key && s.began !== null).slice(-20).map((s) => ({ unit: s.unit, what: s.what, role: s.role === null ? null : roleSaid(s.role), state: s.state })),
      ...(objections !== undefined ? { objections } : {}),
      evidence: cost.available && cost.cost && c ? { ...modelSaid(c, cost.cost.model), can: true } : { can: false, why: cost.why === "the model policy is not configured" ? "no model is set for the role that gathers it" : "this gate has nothing that could be gathered again" },
      others: await this.others(gateId),
      opinion: "model" in planner && c ? { ...modelSaid(c, planner.model), can: true } : { can: false, why: "why" in planner ? planner.why : "the settings of this workshop cannot be read" },
    };
  }
  /** r44 T014 (FR-001, FR-006): what the brief names in the code becomes something that opens, in the copy where the work was done. A path that a teammate claimed is one only if it is a file here. */
  private async placed(feature: string, parts: Part[], gate: string): Promise<{ parts: Part[]; folder?: Shown }> {
    const p = this.d.places, ws = p ? await this.workspace(feature) : "", here = p !== undefined && existsSync(join(ws, ".")) && (await git(ws, ["rev-parse", "HEAD"]).then(() => true, () => false));
    const of = async ({ named, paths, places, ...i }: Item): Promise<Item> => {
      const out: NonNullable<Item["places"]> = [...(places ?? [])];
      for (const x of named ?? []) out.push(x.found && here ? await p!.at("work", { file: x.file, from: x.from, to: x.to, ...(x.commit ? { commit: x.commit } : {}), ...(x.mark ? { mark: x.mark } : {}) }, ws) : { missing: notThere(x.found ? { ...x, found: undefined } : x) });
      if (here) for (const file of paths ?? []) if (typeof inside(ws, file) === "object") out.push(await p!.at("work", { file, from: 0, to: 0 }, ws));
      return out.length > 0 ? { ...i, places: out } : i;
    };
    const all = await Promise.all(parts.map(async (x): Promise<Part> => ({ ...x, blocks: await Promise.all(x.blocks.map(async (b) => (b.kind === "items" ? { ...b, items: await Promise.all(b.items.map(of)) } : b))) })));
    if (!here || gate === "gate0") return { parts: all };
    const changed = await this.changed(feature, ws); if (changed) all.find((x) => x.n === 3)!.blocks.push({ kind: "facts", rows: changed });
    return { parts: all, folder: await p!.at("work", { file: "", from: 0, to: 0 }, ws) };
  }
  /** The approved tasks, for a person who thinks about splitting them. */
  private async progress(feature: string): Promise<{ progress?: ProgressView }> { const p = (await this.read("kiln.feature-work", feature)) ? await progressView(this.reads, feature, await this.walkOf(feature), await this.planOf(feature)) : null; return p ? { progress: p } : {}; }
  private async tasksIn(feature: string): Promise<{ id: string; title: string }[]> { return (await this.planOf(feature)).map((t) => ({ id: t.id, title: inPlain(t.title).text })); }
  private async planOf(feature: string): Promise<BuildTask[]> { const c = await this.read<FeatureWorkDocData>("kiln.feature-work", feature); if (!c?.place || !c.documents) return []; const at = join(c.place, c.documents, "tasks.md"); try { return buildTasks(await readFile(at, "utf8")); } catch { return []; } }
  /** What changed in one file that was built. */
  async change(gateId: string, file: string, since: boolean, other: string | null = null): Promise<object> {
    if (other !== null) return this.theirs(gateId, file, other);
    const feature = featureIn(gateId); if (feature === undefined) throw new Fault(404, NOT_HERE); const code = await this.built(gateId, feature, await this.known(feature)); if (!code) throw new Fault(404, "this gate has no code");
    const all = since && code.since ? code.since : { from: code.from, files: code.files }; if (!all.files.some((f) => f.path === file)) throw new Fault(404, "this file was not changed"); return diffOf(await this.workspace(feature), all.from, code.head, file);
  }
  /** r66: what another feature changed in a file that this gate names. Its copy is only read. */
  private async theirs(gateId: string, file: string, id: string): Promise<object> {
    const m = (await this.d.f.brief(gateId))?.evidence.meets as Meets | null | undefined, ref = refIn(m, id), met = m?.with.find((o) => ref && o.store === ref.store && o.feature === ref.feature), named = met?.files.find((f) => f.path === file && f.there.known === "branch")?.there.path ?? (m?.wait?.ended?.what === "merged" && ref && m.wait.for!.store === ref.store && m.wait.for!.feature === ref.feature && m.wait.changed?.some((c) => c.path === file) ? file : undefined);
    const board = ref && named ? new Board(this.d.hostDir) : null; let o; try { o = board?.one(ref!); } finally { board?.close(); }
    if (!named || !o || o.title === null || !o.head || !/^[0-9a-f]{7,64}$/.test(o.head) || !/^[0-9a-f]{7,64}$/.test(o.base)) throw new Fault(404, "what the other feature changed in this file cannot be shown"); return diffOf(o.repo, o.base, o.head, named).catch(() => { throw new Fault(404, "the commits of the other feature are not here any more"); });
  }
  /** What the feature changed, counted from where it began. Nothing where that was not recorded. */
  private async changed(feature: string, ws: string): Promise<[string, string][] | null> {
    const from = (await this.read<WalkDoc>("kiln.walk", feature))?.beganAt; if (!from) return null; const n = (x: number, one: string): string => `${x} ${one}${x === 1 ? "" : "s"}`;
    const [stat, fresh, head] = await Promise.all([git(ws, ["diff", "--no-ext-diff", "--no-textconv", "--numstat", from, "--", "."]).catch(() => null), git(ws, ["ls-files", "--others", "--exclude-standard", "--", "."]).catch(() => ""), git(ws, ["rev-parse", "--short=8", "HEAD"]).catch(() => "")]); if (stat === null) return null;
    const rows = stat.split("\n").filter(Boolean).map((l) => l.split("\t")), sum = (i: number): number => rows.reduce((k, r) => k + (Number(r[i]) || 0), 0), added = fresh.split("\n").filter(Boolean).length; if (rows.length + added === 0) return null;
    return [["Changed", [rows.length > 0 ? `${n(rows.length, "file")}, ${n(sum(0), "line")} added, ${sum(1)} removed` : null, added > 0 ? `${n(added, "new file")} that no commit holds yet` : null].filter(Boolean).join(", and ")], ["At commit", head.trim()]];
  }
  private targets(def: GateDefinition, g: GateDocData, flow: FlowDefinition): { value: string; name: string }[] {
    return [...new Set([def.key as string, ...(g.returnsTo ?? [])])].map((key) => ({ value: key, name: key === def.key ? `${def.name}: this gate again` : key === "roadmap" ? "The roadmap: it is not built now" : gateName(key, flow) }));
  }
  private async settled(gateId: string): Promise<object> {
    const feature = featureIn(gateId), k = feature === undefined ? null : await this.known(feature), line = k?.record?.gates.findLast((x) => x.gateId === gateId); if (!feature || !k?.record || !line) throw new Fault(404, NOT_HERE);
    return { state: "decided", gateId, gate: line.name, feature, name: k.name, round: line.round, by: line.by ?? null, move: line.move ?? (line.state === "sent back" ? "sent the work back" : null), at: line.ended, note: line.note ?? null, target: line.target ?? null, ...(line.gateKey === "5-checkpoint" ? await this.progress(feature) : {}), ...(line.gateKey === "3-spec" && line.move === "approved" ? { handOver: await this.handOver(feature, k) } : {}) };
  }
  /** r61 T052 (HITL-4): who else may decide here, and to whom this gate was handed. It changes who is expected to decide, not who may. */
  private async others(gateId: string): Promise<{ can: { value: string; name: string }[]; to: string | null; by: string | null; at: number | null; team: boolean }> {
    const me = this.d.me(), doc = await this.read<HandOverDocData>("kiln.hand-over", gateId); let can: { value: string; name: string }[] = [], team = false;
    try { const all = rosterEntries(readWorkshopConfig(this.d.configDir)); can = all.map((e) => actorFor(String(e.person))).filter((p, n, list) => p !== me && list.indexOf(p) === n && roleFor(all, p, "Decider")).map((p) => ({ value: p, name: whoIs(p, me) })); team = readTeamConfig(this.d.configDir) !== undefined; } catch { /* the settings are said to be unreadable where they matter */ }
    return { can, to: doc?.to ? whoIs(doc.to, me) : null, by: doc?.from ? whoIs(doc.from, me) : null, at: doc?.handedAt ?? null, team };
  }
  /** r32 (FR-015): asked here, because the key of this process is the one that pays. */
  private async credit(): Promise<CreditView> { let c: ParsedConfig; try { c = readConfig(this.d.configDir); } catch { return { hosts: [], at: Date.now() }; } return creditOf(c, this.d.f.factoryId, this.d.credit); }
  private settings(c: ParsedConfig | null, flow: FlowDefinition, triage: unknown): object {
    const mine = c?.factories.get(this.d.f.factoryId), cap = flow.gates.find((g) => g.mitigationCap)?.mitigationCap;
    return { profile: (mine?.profile as string | undefined) ?? "local-only", profiles: [{ value: "local-only", name: "Only on this machine" }, { value: "hybrid", name: "Here, and elsewhere where it is allowed" }, { value: "remote-first", name: "Elsewhere first" }], budgetUsd: ((mine?.budget as { factory_usd?: number } | undefined)?.factory_usd) ?? null,
      fixRounds: cap?.default ?? 2, fixRoundsMost: cap?.max ?? 3, require: flow.gates.filter((g) => g.appliesWhen).map((g) => ({ value: g.key, name: g.name })), triage: Boolean((triage as { proposed?: boolean } | null)?.proposed) };
  }
  private async handOver(feature: string, k: Known): Promise<object> {
    const doc = await this.read<DelegationDocData>("kiln.delegation", feature), me = this.d.me(), spec = k.record?.gates.findLast((g) => g.gateKey === "3-spec" && g.move === "approved"), covered = (merge: boolean): string[] => k.flow.gates.filter((g) => g.delegable === "default" || (merge && g.delegable === "explicit")).map((g) => g.name);
    const held = doc?.held && doc.endedAt === undefined && k.record?.gates.some((g) => g.gateId === doc.held!.gateId && g.state === "waits") ? { held: { gateId: doc.held.gateId, gate: gateName(doc.held.gateId.split(":")[2]!, k.flow), why: doc.held.why } } : {};
    if (doc?.armedAt !== undefined) return { ...held, state: doc.endedAt === undefined ? "on" : "ended", by: whoIs(doc.armedBy!, me), at: doc.armedAt, merge: doc.mergeIncluded === true, covers: covered(doc.mergeIncluded === true), ...(doc.endedAt === undefined ? {} : { ended: doc.endedAt, why: doc.endedReason === "disarmed" ? `${whoIs(doc.endedBy ?? "", me)} ended it` : "there was an objection" }) };
    const by = spec ? (await this.read<MoveDocData>("kiln.move", spec.gateId))?.record?.move.decidedBy : undefined;
    return by === me && k.record?.line.ended === null ? { state: "can", covers: covered(false), withMerge: covered(true) } : { state: "cannot", why: !spec ? "It can be handed over once the Specification is approved" : by !== me ? "Only the person who approved the Specification can hand it over" : "The work is over" };
  }

  // ── the document at a gate (r63 T020) ──
  async document(gateId: string): Promise<object> {
    const feature = featureIn(gateId), c = feature ? await this.d.f.clarify.of(gateId) : null, clarify = c ? { clarify: clarifyShown(c, await this.d.f.spend(feature!), this.d.me()) } : {}; // read before the document: a change in between makes a decision come too early, and never too late
    const v = feature ? await documentOf({ f: this.d.f, storeDir: this.d.storeDir, me: this.d.me() }, gateId) : null; if (!v) throw new Fault(404, "this gate has no document");
    const p = this.d.places, ws = p ? await this.workspace(v.feature) : ""; if (!p || !existsSync(join(ws, "."))) return { ...v, ...clarify };
    return { ...v, ...clarify, files: await Promise.all(v.files.map(async (f) => (typeof inside(ws, f.path) === "object" ? { ...f, place: await p.at("work", { file: f.path, from: 0, to: 0 }, ws) } : f))) };
  }
  /** Keeps what a person writes. It decides nothing, and it is sent only with their move. */
  async draft(a: Fields): Promise<object> {
    only(a, ["gateId", "kind", "file", "part", "text"]); for (const k of ["gateId", "kind", "file", "part"]) if (typeof a[k] !== "string" || (a[k] as string).length > 2000) throw new Fault(400, `${k} is missing`); if (a.text !== null && typeof a.text !== "string") throw new Fault(400, "text is missing");
    const r = await this.d.f.drafts.save(a.gateId as string, this.d.me(), { kind: a.kind as DraftKind, file: a.file as string, part: a.part as string, text: a.text });
    if (r.status === "refused") throw r.reason === "store-error" ? refusedAs(r) : new Fault(r.reason === "stale" ? 409 : r.reason === "unknown-gate" ? 404 : r.reason === "not-authorized" ? 403 : 422, r.detail ?? "this cannot be kept", r.reason === "stale" ? { stale: true } : {});
    return this.document(a.gateId as string);
  }

  private async placeOf(feature: string): Promise<{ folder?: Shown }> { const ws = await this.workspace(feature), p = this.d.places; return p && existsSync(join(ws, ".")) ? { folder: await p.at("work", { file: "", from: 0, to: 0 }, ws) } : {}; }

  // ── what a factory does now ──
  async now(): Promise<object> {
    const me = this.d.me(), all = await featuresOf(this.d.storeDir, me), open = all.filter((l) => ["under way", "waits", "stopped"].includes(l.outcome));
    const units = await withReader(this.d.storeDir, async (r) => ({ steps: (await r.tasks({ kind: "kiln.unit" })).filter((t) => t.status !== "terminal"), rows: await r.tasks({ kind: "kiln.row" }) })); let c: ParsedConfig | null = null; try { c = readConfig(this.d.configDir); } catch { /* then the place of a model is not told */ }
    const features = await Promise.all(open.map(async (l) => {
      const k = await this.known(l.feature), rec = k.record!, running = rec.steps.filter((s) => s.state === "runs" && units.steps.some((t) => t.id === s.unit)).at(-1), task = running && units.steps.find((t) => t.id === running.unit), input = task?.input as { role?: string; model?: string } | undefined, waiting = running && (await this.waitingCall(running.unit));
      const waits = l.gateId ? await this.read<WaitDocData>("kiln.wait", l.gateId) : undefined, held = standsWaiting(waits) ? { for: nameOf(waits!.title), factory: waits!.for!.factory, since: waits!.at! } : null, gate = l.gateId ? rec.gates.findLast((g) => g.gateId === l.gateId) : undefined, w = (units.rows.find((t) => (t.input as { feature?: string } | null)?.feature === l.feature)?.checkpoint as { w?: WalkState } | null)?.w, stop = l.gateId === null ? await this.d.f.stopOf(l.feature) : null, way = l.gateId === null && w?.cursor === "9-pr" && !running ? await this.d.f.mergeOf(l.feature) : null, merge = way ? standView(way) : null, build = await buildView(this.reads, l.feature, w, running !== undefined), at = gate?.gateKey ?? w?.cursor ?? rec.gates.at(-1)?.gateKey ?? null, rail = railOf(k.flow, rec.gates, at), judge = input?.role !== undefined && isJudge(input.role, k.flow.roster), limit = await this.d.f.spend(l.feature), failed = l.outcome === "stopped" && !stop ? rec.steps.findLast((s) => s.state === "failed") : undefined, spans = rec.gates.filter((g) => g.opened !== null && !g.delegated).map((g) => (g.ended ?? Date.now()) - g.opened!);
      // r69: what works for it, also a command that KILN runs, with its last words and how near it is to a limit
      const watched = (await atWork({ store: this.d.storeDir, hostDir: this.d.hostDir, factory: this.d.f.factoryId, record: rec })).at(-1), view = watched === undefined ? null : await stepView({ store: this.d.storeDir, hostDir: this.d.hostDir, factory: this.d.f.factoryId, feature: l.feature, unit: watched, me: this.d.me(), record: rec, brief: true });
      return {
        view: view ? { unit: view.unit, role: view.role, judge: view.judge, now: view.now, limits: view.limits, canStop: view.canStop } : null, track: trackOf({ flow: k.flow, rail, at, gates: rec.gates, now: l.now, gate, held, step: running ? { what: running.what, since: running.began, judge } : null, command: Boolean(waiting && running), limit, build, stop: stop ? { kind: stop.kind, what: stop.what, at: stop.at ?? null } : null, stopped: l.outcome === "stopped" && !stop ? { what: failed?.what ?? null } : null, merge }), beat: build?.state === "building" ? [] : beatOf(k.flow, at, rec.gates, rec.steps),
        times: { worked: rec.steps.reduce((n, s) => n + (s.began === null ? 0 : (s.ended ?? (s.state === "runs" ? Date.now() : s.began)) - s.began), 0), waited: spans.reduce((n, x) => n + x, 0) }, decided: rec.gates.filter((g) => g.state === "decided" && g.move === "approved" && g.by).map((g) => ({ name: g.name, by: g.by! })),
        feature: l.feature, name: k.name, state: l.outcome, now: l.now, rail, gate: gate ? { gateId: gate.gateId, name: gate.name, since: gate.opened, round: gate.round } : null, next: rail.slice(rail.findIndex((x) => x.state === "now") + 1).filter((x) => x.state !== "out").slice(0, 3).map((x) => x.name),
        step: running ? { unit: running.unit, what: running.what, role: input?.role ? roleSaid(input.role) : null, model: input?.model ?? null, place: c && input?.model ? modelSaid(c, input.model).place : null, since: running.began, judge, again: running.again } : null,
        command: waiting && running ? { unit: running.unit, callId: waiting.id, tool: waiting.name, ...saidOf(waiting), digest: digestOf(waiting) } : null,
        ...(merge && !stop ? { merge: { ...merge, ...(merge.bring === "conflict" ? await this.placeOf(l.feature) : {}) } } : {}), ...(way?.found?.length && stop ? { found: way.found.map(foundView) } : {}),
        build: build && { ...build, gateId: rec.gates.findLast((g) => g.gateKey === "5-checkpoint")?.gateId ?? null }, stop: stop ? { ...(await stopShown(this.reads, stop, w)), models: stop.models.map((m) => ({ id: m.id, tier: m.tier, ...(c ? modelSaid(c, m.id) : {}) })), ...(await this.placeOf(l.feature)) } : null,
        stopped: l.outcome === "stopped" && !stop ? { what: rec.steps.findLast((s) => s.state === "failed")?.what ?? null, why: rec.steps.findLast((s) => s.state === "failed")?.reason ?? null } : null,
        limit,
        handOver: await this.handOver(l.feature, k), soFar: { steps: rec.steps.filter((s) => s.state === "done").length, gates: rec.gates.filter((g) => g.state === "decided").length, usd: rec.usd, left: rec.requests.filter((q) => q.left).length },
        sendBack: w && (l.ended === null || stop) ? earlierThan(k.flow, w.cursor, pinsOf(w.pinned)).map((x) => ({ value: x as string, name: gateName(x, k.flow) })) : [],
      };
    }));
    return { features, over: all.filter((l) => l.ended !== null && l.outcome !== "stopped").slice(0, 5).map((l) => ({ feature: l.feature, name: l.name, now: l.now, ended: l.ended })), all: all.length };
  }

  // ── acts ──
  private text(a: Fields, name: string, most: number, needed: boolean): string | undefined { return text(a, name, most, needed, name === "note" ? "write a note first: it becomes the instruction for the next step" : undefined); }
  private async openGate(a: Fields): Promise<{ gateId: string; g: GateDocData; feature: string; k: Known; def: GateDefinition }> {
    const gateId = this.text(a, "gateId", 300, true)!, feature = featureIn(gateId), g = feature === undefined ? undefined : await this.read<GateDocData>("kiln.gate", gateId); if (!feature || !g?.gateId) throw new Fault(404, NOT_HERE);
    const k = await this.known(feature, g.flow as string), def = k.flow.gates.find((x) => x.key === g.gateKey); if (!def) throw new Fault(404, NOT_HERE); return { gateId, g, feature, k, def };
  }

  /** What settles something. */
  async decide(a: Fields): Promise<object> {
    switch (a.act) {
      case "move": return this.move(a);
      case "send-back": return this.sendBack(a);
      case "raise-limit": {
        only(a, ["feature", "key", "toUsd"]); const feature = this.text(a, "feature", 200, true)!; if (typeof a.toUsd !== "number") throw new Fault(400, "write the new limit as an amount in dollars");
        const r = await this.d.f.raiseLimit(keyOf(a), feature, a.toUsd, this.d.me()); if (r.status === "refused") throw r.reason === "invalid-move" && r.detail ? new Fault(422, r.detail) : refusedAs(r); return { done: "raise-limit", limitUsd: r.result.limitUsd };
      }
      case "command": {
        only(a, ["unit", "callId", "tool", "decision", "digest"]); if (!Number.isSafeInteger(a.unit) || typeof a.callId !== "string" || typeof a.tool !== "string" || typeof a.digest !== "string" || (a.decision !== "allow" && a.decision !== "refuse")) throw new Fault(400, "say which command, and whether you allow or refuse it");
        const call = await this.waitingCall(a.unit as number);
        if (!call || call.id !== a.callId || call.name !== a.tool || digestOf(call) !== a.digest) throw new Fault(409, "this command does not wait any more, or it is another one now. Nothing was allowed", { stale: true });
        did(await this.d.f.decideRisky(a.unit as number, a.callId, a.tool, a.decision, this.d.me()) as { status: string }); return { done: a.decision };
      }
      default: throw new Fault(400, "KILN does not know this act");
    }
  }
  private async move(a: Fields): Promise<object> {
    only(a, ["gateId", "key", "kind", "briefRef", "stateVersion", "note", "target", "settings", "answers", "accepts", "looked", "clarified"]); if (a.clarified !== undefined && !Number.isSafeInteger(a.clarified)) throw new Fault(400, "read the whole document first, and decide from there");
    const { gateId, g, k, def } = await this.openGate(a), key = keyOf(a), kind = String(a.kind); if (typeof a.briefRef !== "string" || typeof a.stateVersion !== "string") throw new Fault(400, "read the whole brief first, and decide from there");
    if (!def.moves.includes(kind as never)) throw new Fault(422, "this gate does not take that decision");
    if (a.answers !== undefined && typeof a.answers !== "string") throw new Fault(400, "read the whole document first, and decide from there"); const note = this.text(a, "note", 10_000, (g.noteRequired ?? []).includes(kind as never) && !(kind === "revise" && a.answers !== undefined)); if (a.target !== undefined && (kind !== "reject" || !this.targets(def, g, k.flow).some((x) => x.value === a.target))) throw new Fault(422, "this gate cannot send the work there"); if (kind === "reject" && def.key !== "gate0" && a.target === undefined) throw new Fault(400, "choose where the work goes back to");
    const { admit, changes } = a.settings !== undefined || (def.key === "gate0" && kind === "approve") ? this.admission(a.settings, def, kind, k.flow) : { admit: undefined, changes: [] };
    const go = async (): Promise<object> => { const r = did(await this.d.f.gates.submit(gateId, key, { kind: kind as never, decidedBy: this.d.me(), briefRef: a.briefRef as never, stateVersion: a.stateVersion as never, ...(note !== undefined ? { note } : {}), ...(a.answers !== undefined ? { answers: a.answers as string } : {}), ...(a.accepts !== undefined ? { accepts: a.accepts as never } : {}), ...(a.looked !== undefined ? { looked: a.looked as never } : {}), ...(a.clarified !== undefined ? { clarified: a.clarified as number } : {}), ...(a.target !== undefined ? { target: a.target as never } : {}), ...(admit !== undefined ? { admit: admit as never } : {}) })); return { done: kind, status: r.status, name: k.name, gate: def.name }; };
    // approving here ships it, or changes what this factory may do from now on: said once more before it is done. Every other decision is bound to the brief that was read, and the work can be sent back
    const sending = kind === "approve" && def.key === "9-pr" ? await this.d.f.mergeOf(featureIn(gateId)!) : null, sends = sending ? sendView(sending, null, undefined, String) : null; if (sends?.stops) throw new Fault(422, sends.stops.replace(/\.$/, ""), { stale: true });
    if (kind === "approve" && (def.key === "9-pr" || changes.length > 0)) return twice(a, { title: def.key === "9-pr" ? (!sends ? `Merge ${k.name}?` : sends.host === null ? `Approve ${k.name} for merging?` : sends.host.github === false ? `Push ${k.name}?` : `Push ${k.name}, and open the pull request?`) : /^roadmap-gate:/.test(g.openKey ?? "") ? `Approve, and change these settings of ${k.name}?` : `Begin ${k.name} with other settings?`, says: def.key === "9-pr" ? [sends?.does ?? "The feature is merged. KILN cannot take that back.", ...(sends?.host ? [`It goes to ${sends.host.name}. Whoever can read that project can read it then.`] : []), ...(sends?.others ? [`${sends.others} of these commits are not of this feature: they stand on your main branch and were never sent.`] : []), ...(note ? [`Your note: ${note}`] : [])] : changes }, [gateId, kind, a.briefRef, a.stateVersion, note ?? null, admit ?? null, changes, ...(sends ? [sends.host?.name ?? null, sends.commit, sends.commits.length] : [])], go);
    return go();
  }
  private admission(x: unknown, def: GateDefinition, kind: string, flow: FlowDefinition): { admit: object; changes: string[] } {
    if (def.key !== "gate0" || kind !== "approve") throw new Fault(422, "settings are chosen when a feature begins"); const s = (x ?? {}) as Fields; if (typeof s !== "object" || s === null || Array.isArray(s)) throw new Fault(400, "the settings are not readable"); only(s, ["profile", "budgetUsd", "fixRounds", "require", "overrideTriage", "row", "limitUsd"]);
    let c: ParsedConfig; try { c = readConfig(this.d.configDir); } catch { throw new Fault(500, "the settings of this workshop cannot be read"); } const mine = c.factories.get(this.d.f.factoryId), admit: Fields = {}, changes: string[] = [], patch: Fields = {};
    const names: Record<string, string> = { "local-only": "only on this machine", hybrid: "here, and elsewhere where it is allowed", "remote-first": "elsewhere first" }, was = (mine?.profile as string | undefined) ?? "local-only";
    if (s.profile !== undefined && s.profile !== was) { if (typeof s.profile !== "string" || !Object.hasOwn(names, s.profile)) throw new Fault(400, "choose where models may run"); patch.profile = s.profile; changes.push(`From now on, models of this factory run ${names[s.profile]}. Until now: ${names[was] ?? was}.`); }
    const budget = mine?.budget as { factory_usd?: number } | undefined; if (s.budgetUsd !== undefined && s.budgetUsd !== null && s.budgetUsd !== budget?.factory_usd) { if (typeof s.budgetUsd !== "number" || !Number.isFinite(s.budgetUsd) || s.budgetUsd <= 0) throw new Fault(400, "the budget is an amount in dollars, more than zero"); patch.budget = { ...budget, factory_usd: s.budgetUsd }; changes.push(`This factory may spend $${s.budgetUsd.toFixed(2)} in all.${budget?.factory_usd ? ` Until now: $${budget.factory_usd.toFixed(2)}.` : " Until now there was no limit of its own."}`); }
    if (Object.keys(patch).length > 0) { const p = prepareFactorySettings(this.d.configDir, this.d.f.factoryId, patch); if (!p.ok) throw new Fault(422, `these settings do not fit the rules of this workshop: ${p.detail.includes("egress") || p.detail.includes("tier") || p.detail.includes("local-only") ? "other settings of this factory still allow models elsewhere. Change them on Models & policy first" : p.detail.includes("ceiling") || p.detail.includes("exceeds") ? "the budget is above the limit of the workshop" : "look at them on Models & policy"}`); admit.factorySettings = patch; }
    if (s.fixRounds !== undefined) { if (![0, 1, 2, 3].includes(s.fixRounds as number)) throw new Fault(400, "KILN may repair by itself 0, 1, 2 or 3 times"); admit.fixRounds = s.fixRounds; }
    if (s.require !== undefined) { const can = flow.gates.filter((g) => g.appliesWhen).map((g) => g.key as string); if (!Array.isArray(s.require) || s.require.some((r) => !can.includes(r as string))) throw new Fault(400, "only the gates for an interface can be asked for"); admit.require = s.require; }
    if (s.row !== undefined) { if (typeof s.row !== "string" || s.row === "") throw new Fault(400, "say which feature begins"); admit.row = s.row; }
    if (s.limitUsd !== undefined) { if (typeof s.limitUsd !== "number" || !Number.isFinite(s.limitUsd) || s.limitUsd < 0 || s.limitUsd > 10_000) throw new Fault(400, "the most it may cost is an amount in dollars, at most 10000"); admit.limitUsd = s.limitUsd; }
    if (s.overrideTriage !== undefined) { if (typeof s.overrideTriage !== "boolean") throw new Fault(400, "say whether every gate is crossed"); if (s.overrideTriage) admit.overrideTriage = true; }
    return { admit, changes };
  }
  private async sendBack(a: Fields): Promise<object> {
    only(a, ["feature", "key", "target", "note"]); const feature = this.text(a, "feature", 200, true)!, key = keyOf(a), note = this.text(a, "note", 10_000, true)!, target = this.text(a, "target", 60, true)!, k = await this.known(feature); if (!k.record) throw new Fault(404, "there is no such feature in this factory");
    const here = ((await this.now()) as { features: { feature: string; sendBack: { value: string; name: string }[] }[] }).features.find((x) => x.feature === feature)?.sendBack.find((x) => x.value === target); if (!here) throw new Fault(422, "this feature cannot go back there now", { stale: true });
    const open = k.record.line.gateId;
    return twice(a, { title: `Send ${k.name} back to ${here.name}?`, says: ["Every gate from there is crossed again.", ...(open ? ["The gate that waits is withdrawn. It is not decided."] : ["The step that runs now is finished first."]), `Your note: ${note}`] }, [feature, target, note, open], async () => { did(await this.d.f.walks.move(feature, key, { kind: "reject", decidedBy: this.d.me(), target: target as never, note }) as { status: string }); return { done: "send-back", to: here.name }; });
  }

  /** What asks, tells or hands over, and settles nothing. */
  async act(a: Fields): Promise<object> {
    switch (a.act) {
      case "more-evidence": case "opinion": {
        only(a, ["gateId", "key"]); const { gateId, feature, k, def } = await this.openGate(a), key = keyOf(a), planner = plannerIn(this.d.configDir, this.d.f.factoryId), cost = a.act === "opinion" ? null : await this.d.f.evidenceCost(gateId);
        const model = a.act === "opinion" ? ("model" in planner ? planner.model : null) : cost?.available ? cost.cost!.model : null; if (model === null) throw new Fault(422, a.act === "opinion" && "why" in planner ? planner.why : "this gate has nothing that could be gathered again");
        if (await this.d.f.brief(gateId) === null) throw new Fault(409, "this gate was decided in the meantime", { stale: true }); const m = modelSaid(readConfig(this.d.configDir), model);
        return twice(a, { title: a.act === "opinion" ? "Ask for KILN’s opinion?" : `Gather more evidence for ${def.name}?`, says: [a.act === "opinion" ? "The planner reads the work and writes what it thinks. It is a note beside the evidence, and it decides nothing." : "The role that judges here looks again. What it finds stands with the evidence. The gate goes on waiting."], model: m }, [a.act, gateId, m], async () => {
          const workspace = await this.workspace(feature); if (a.act === "opinion") { const r = did(await this.d.f.askOpinion(gateId, key, model, workspace)); return { done: "opinion", text: r.opinion.text, model: m.model }; }
          const r = did(await this.d.f.requestEvidence(gateId, key, this.d.me(), model, workspace) as { status: string; result?: { settledWithin?: boolean } }); return { done: "more-evidence", ready: r.result?.settledWithin !== false, name: k.name };
        });
      }
      case "hand-over": {
        only(a, ["feature", "key", "merge"]); const feature = this.text(a, "feature", 200, true)!, key = keyOf(a), k = await this.known(feature); if (a.merge !== undefined && typeof a.merge !== "boolean") throw new Fault(400, "say whether it is merged too");
        const h = await this.handOver(feature, k) as { state: string; why?: string; covers: string[]; withMerge: string[] }; if (h.state !== "can") throw new Fault(409, h.why ? h.why.charAt(0).toLowerCase() + h.why.slice(1) : "this feature was handed over before. That is possible once", { stale: true });
        const spec = k.record!.gates.findLast((g) => g.gateKey === "3-spec" && g.move === "approved")!.gateId, merge = a.merge === true;
        return twice(a, { title: `Hand over the rest of ${k.name}?`, says: [`KILN approves these gates in your name as long as no judge objects: ${(merge ? h.withMerge : h.covers).join(", ")}.`, merge ? "With a code host the Merge gate still waits for you: nothing is pushed before a person approves there. Merging stays with you in any case." : "The Merge gate stays with you.", "It ends at the first objection, and you can end it at any time. A feature can be handed over once."] }, [feature, spec, merge, merge ? h.withMerge : h.covers], async () => { did(await this.d.f.armDelegation(feature, spec, key, this.d.me(), merge)); return { done: "hand-over" }; });
      }
      case "look-again": {
        only(a, ["gateId", "key"]); const { gateId } = await this.openGate(a), r = await this.d.f.lookAgain(gateId, keyOf(a), this.d.me());
        if (r.status === "refused") throw new Fault(r.reason === "stale" ? 409 : 422, r.detail ?? "the judge cannot be asked", r.reason === "stale" ? { stale: true } : {}); return { done: "look-again", role: roleSaid(r.result.role) };
      }
      case "clarify": {
        const { act: _, gateId: __, key: ___, ...what } = a; only(what, ["do", "model", "n", "text", "suggested", "part", "take"]); const { gateId } = await this.openGate(a), r = await this.d.f.clarify.act(gateId, keyOf(a), this.d.me(), clarifyDo(what));
        if (r.status === "refused") throw new Fault(r.reason === "stale" ? 409 : r.reason === "not-authorized" ? 403 : r.reason === "store-error" ? 500 : 422, r.detail ?? "this cannot be done now", r.reason === "stale" ? { stale: true } : {}); return { done: "clarify", view: await this.document(gateId) };
      }
      case "allow-commands": {
        only(a, ["feature", "key", "commands", "packages", "local", "variables", "minutes"]); const feature = this.text(a, "feature", 200, true)!, set = { commands: a.commands, packages: a.packages ?? null, ...(a.local !== undefined && a.local !== null ? { local: a.local } : {}), ...(a.variables !== undefined ? { variables: a.variables } : {}), ...(a.minutes !== undefined ? { minutes: a.minutes } : {}) };
        const wrong = commandsFault(set); if (wrong) throw new Fault(400, wrong); const r = await this.d.f.allowCommands(feature, keyOf(a), this.d.me(), set as CommandSet); if (r.status === "refused") throw new Fault(422, r.detail ?? "these commands cannot be allowed"); return { done: "allow-commands", tried: r.result.tried };
      }
      case "go-on": {
        only(a, ["feature", "key", "n", "how", "hint", "model"]); const feature = this.text(a, "feature", 200, true)!, hint = this.text(a, "hint", 10_000, false), how = a.how; if (!Number.isSafeInteger(a.n)) throw new Fault(400, "say which stop this answers"); if (typeof how !== "string" || !["again", "model", "self", "end"].includes(how)) throw new Fault(400, "say how it goes on");
        const way = how === "model" ? { kind: how, model: this.text(a, "model", 200, true)!, ...(hint ? { hint } : {}) } : how === "again" ? { kind: how, ...(hint ? { hint } : {}) } : { kind: how }, key = keyOf(a), go = async (): Promise<object> => { const r = await this.d.f.goOn(feature, key, this.d.me(), a.n as number, way as Way); if (r.status === "refused") throw new Fault(r.reason === "stale" ? 409 : 422, r.detail ?? "this cannot go on like that", r.reason === "stale" ? { stale: true } : {}); return { done: "go-on", how }; };
        if (how !== "end") return go(); const k = await this.known(feature); return twice(a, { title: `End ${k.name}?`, says: ["It is not built further, and nothing is merged.", "What is finished stays on its branch, and the record keeps everything."] }, [feature, a.n, how], go);
      }
      // r66: other features. None of these decides anything
      case "wait": case "wait-end": case "pair-again": case "no-warning": {
        only(a, a.act === "wait-end" ? ["gateId", "key"] : a.act === "no-warning" ? ["gateId", "key", "path", "on"] : ["gateId", "key", "other"]); const key = keyOf(a), free = a.act === "no-warning" && a.gateId === undefined, gateId = free ? null : (await this.openGate(a)).gateId, id = this.text(a, "other", 100, a.act === "wait");
        const ref = id === undefined ? undefined : refIn((await this.d.f.brief(gateId!))?.evidence.meets as Meets | null | undefined, id); if (id !== undefined && !ref) throw new Fault(409, "that feature does not stand at this gate any more", { stale: true }); if (a.act === "no-warning" && typeof a.on !== "boolean") throw new Fault(400, "say whether it needs a warning");
        const what: MeetAct = a.act === "wait" ? { do: "wait", for: ref! } : a.act === "wait-end" ? { do: "end-wait" } : a.act === "pair-again" ? { do: "again", ...(ref ? { other: ref } : {}) } : { do: "quiet", path: this.text(a, "path", 300, true)!, on: a.on as boolean };
        const r = await this.d.f.meetAct(gateId, key, this.d.me(), what); if (r.status === "refused") throw r.detail ? new Fault(r.reason === "stale" ? 409 : r.reason === "not-authorized" ? 403 : r.reason === "store-error" ? 500 : 422, r.detail, r.reason === "stale" ? { stale: true } : {}) : refusedAs(r); return { done: a.act };
      }
      case "to-main": {
        only(a, ["gateId", "key", "seen"]); const { def } = await this.openGate(a); keyOf(a); if (def.key !== "gate0") throw new Fault(422, "this belongs to the Roadmap gate"); if (typeof a.seen !== "string") throw new Fault(400, "look first at what would be put there");
        try { const r = await putOnMain({ repo: this.d.repoPath, store: this.d.storeDir, configDir: this.d.configDir, by: this.d.me(), seen: a.seen }); return { done: "to-main", name: r.name, commit: r.commit.slice(0, 8), files: r.files }; } catch (e) { if (e instanceof CopyError) throw new Fault(/look again/i.test(e.message) ? 409 : /only somebody/.test(e.message) ? 403 : 422, e.message.replace(/\.$/, ""), /look again/i.test(e.message) ? { stale: true } : {}); throw e; }
      }
      case "merge": return this.merge(a);
      case "to-colleague": {
        only(a, ["gateId", "key", "to"]); const { gateId } = await this.openGate(a), key = keyOf(a), to = (await this.others(gateId)).can.find((p) => p.value === a.to); if (!to) throw new Fault(400, "choose somebody who may decide in this workshop", { field: "to" });
        did(await this.d.f.handOver(gateId, key as never, this.d.me(), to.value)); return { done: "to-colleague", to: to.name };
      }
      case "end-hand-over": { only(a, ["feature", "key"]); did(await this.d.f.disarmDelegation(this.text(a, "feature", 200, true)!, keyOf(a), this.d.me())); return { done: "end-hand-over" }; }
      case "steer": { only(a, ["unit", "text"]); const text = this.text(a, "text", 10_000, true)!; if (!Number.isSafeInteger(a.unit)) throw new Fault(400, "say which step"); did(await this.d.f.steer(a.unit as number, text, this.d.me())); return { done: "steer" }; }
      case "stop-step": { only(a, ["unit", "feature"]); if (!Number.isSafeInteger(a.unit)) throw new Fault(400, "say which step"); return this.stopStep(a, a.unit as number, this.text(a, "feature", 200, false)); }
      default: throw new Fault(400, "KILN does not know this act");
    }
  }
  /** r69 (FR-013): asked once, with what is kept and what may still be paid at most. A judge can be stopped too: it decides nothing by that. */
  private async stopStep(a: Fields, unit: number, named?: string): Promise<object> {
    const v = await this.stepOf(unit, named); if (!v.canStop) throw new Fault(409, v.kiln ? "KILN runs this by itself, and it ends by itself" : "this step does not work now, so there is nothing to stop", { stale: true });
    const label = (await this.known(v.feature)).record!.labels.get(unit) ?? "", build = await buildView(this.reads, v.feature, await this.walkOf(v.feature), true);
    const task = build?.now && /^workers:[^:]+:T\d+$/.test(label) ? build : null, open = v.limits.money?.open ?? 0, usd = (n: number): string => (n < 0.01 ? "less than one cent" : `$${n.toFixed(2)}`);
    return twice(a, { no: "Let it go on", title: task ? `Stop task ${task.now!.n}?` : `Stop the ${v.role ?? "step"}?`, says: [
      task ? `Kept: ${task.done === 0 ? "" : `${task.done} finished task${task.done === 1 ? "" : "s"} with ${task.done === 1 ? "its commit" : "their commits"}, and `}what task ${task.now!.n} has written so far.` : v.judge ? "It has decided nothing. It would begin again from nothing, and the record says that you stopped it." : "What it has written so far is kept in the copy of the feature.",
      v.now?.does === "runs" ? "KILN ends the command that runs." : open > 0 ? `A reply is under way. It may still be paid for, at most ${usd(open)}.` : "Nothing more is paid for it.", "Then you say how it goes on: again, with another model, by yourself, or not at all."] }, [unit], async () => { did(await this.d.f.stopUnit(unit, this.d.me())); return { done: "stop-step" }; });
  }
  private async stepOf(unit: number, named?: string): Promise<StepView> {
    const feature = named ?? await featureOfStep(this.d.storeDir, unit), rec = feature === null ? null : (await this.known(feature)).record, v = rec && (await stepView({ store: this.d.storeDir, hostDir: this.d.hostDir, factory: this.d.f.factoryId, feature: feature!, unit, me: this.d.me(), record: rec, brief: true }));
    if (!v) throw new Fault(404, "there is no such step in this factory"); return v;
  }

  /** r63 T040, T041 (FR-037 to FR-039): the way into main. What reaches the code host or changes main is said once more before it is done. */
  private async merge(a: Fields): Promise<object> {
    only(a, ["feature", "key", "how", "way", "commit", "id", "to", "name", "sentence", "note", "ids"]); const feature = this.text(a, "feature", 200, true)!, how = String(a.how), key = keyOf(a), note = this.text(a, "note", 5000, false), words = note ? { words: note } : {}, me = this.d.me(), k = await this.known(feature);
    const go = async (m: MergeAct): Promise<object> => { const r = await this.d.f.mergeAct(feature, key, me, m); if (r.status === "refused") throw new Fault(r.reason === "stale" ? 409 : r.reason === "not-authorized" ? 403 : r.reason === "store-error" ? 500 : 422, r.detail ?? "this cannot be done now", r.reason === "stale" ? { stale: true } : {}); return { done: "merge", how }; };
    switch (how) {
      case "ask": case "rerun": case "take": case "main": case "main-worker": case "merged": case "check": return go({ kind: how, ...(how === "main-worker" ? words : {}) } as MergeAct);
      case "clear": return go({ kind: "clear", ids: a.ids as string[], why: this.text(a, "note", 2000, true)! });
      case "check-worker": return go({ kind: "check-worker", name: this.text(a, "id", 300, true)!, ...words });
      case "merge": case "close": {
        const v = await this.d.f.mergeOf(feature), s = v && standView(v); if (!v || !s || v.stage !== "stands") throw new Fault(409, "this feature does not wait to be merged", { stale: true });
        if (how === "close") return twice(a, { title: s.number ? `Close pull request ${s.number} without merging?` : `End ${k.name} without merging?`, says: [...(s.number ? ["It is closed on GitHub."] : []), "The feature ends here. Its branch and the record stay, and the roadmap opens again."] }, [feature, how, s.commit], () => go({ kind: "close" }));
        const way = s.host === null ? undefined : this.text(a, "way", 20, true)!; if (a.commit !== s.commit) throw new Fault(409, "another commit was approved since you read this", { stale: true });
        return twice(a, { title: `Merge ${k.name} into main?`, says: [s.host === null ? "The branch main on this machine changes. Nothing is sent." : `KILN merges pull request ${s.number} on GitHub, under your name: exactly the commit ${s.approved} that you approved.`, "The feature is finished then, and the roadmap opens again.", "KILN cannot take that back."] }, [feature, how, s.commit, way ?? null], () => go({ kind: "merge", commit: s.commit, ...(way ? { way: way as never } : {}) }));
      }
      case "remark": {
        const id = this.text(a, "id", 100, true)!, to = a.to; if (to !== "worker" && to !== "roadmap" && to !== "left") throw new Fault(400, "say what becomes of it: the worker, the roadmap, or nothing");
        if (to === "roadmap") { // the name and the sentence are the person's: what a colleague wrote is only offered to them
          const made = `cd-${createHash("sha256").update(`${feature}:${id}`).digest("hex").slice(0, 10)}`, r = await this.d.f.candidate({ kind: "propose", id: made, name: this.text(a, "name", 80, true)!, sentence: this.text(a, "sentence", 300, true)!, assumptions: [], from: "person" }, me); if (r.status === "refused" && !/is there already/.test(r.detail ?? "")) throw new Fault(422, r.detail ?? "it could not be put on the roadmap");
        }
        return go({ kind: "remark", id, how: to, ...words });
      }
      default: throw new Fault(400, "KILN does not know this act");
    }
  }

  /** r63 T027 (R19): a page that a model drew. It is shown in a frame of its own: no script runs in it, nothing is loaded from elsewhere, and it reaches neither this page nor its secret. */
  private async drawing(...[req, res]: Parameters<Route["handle"]>): Promise<void> {
    const q = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, d = await this.read<GateDocumentDocData>("kiln.gate-document", q.get("id") ?? "").catch(() => undefined), x = d?.drawings?.find((f) => f.name === q.get("name") && f.digest === q.get("digest"));
    res.writeHead(x ? 200 : 404, { "content-type": x ? "text/html; charset=utf-8" : "text/plain; charset=utf-8", "content-security-policy": DRAWING_POLICY, "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "cache-control": "no-store" }).end(x ? x.text : "This drawing is not here.");
  }

  // ── what a person is told of ──
  async prefs(): Promise<object> { const on = (await this.read<NotifyPrefsDocData>("kiln.notify-prefs", this.d.me()))?.notifyOn ?? []; return { on, gates: flowOf(CURRENT_FLOW).gates.map((g) => ({ value: g.key, name: g.name })) }; }

  routes(): Route[] {
    return [look("/credit", () => this.credit()), look("/gate/read", (r) => this.gate(query(r, "id"))), look("/gate/document", (r) => this.document(query(r, "id"))), look("/gate/change", (r) => this.change(query(r, "id"), query(r, "file"), new URL(r.url ?? "/", "http://127.0.0.1").searchParams.get("since") === "yes", new URL(r.url ?? "/", "http://127.0.0.1").searchParams.get("other"))), act("/gate/draft", (a) => this.draft(a)), { path: "/gate/drawing", handle: (req, res) => this.drawing(req, res) }, look("/now", () => this.now()), look("/notify/prefs", () => this.prefs()), act("/gate/decide", (a) => this.decide(a)), act("/gate/act", (a) => this.act(a))];
  }
}
