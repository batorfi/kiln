// r61 T056, T057 (FR-050, FR-054, SC-006, research R12): setup on a page. Every step has two halves: what was found and what would be written, and doing exactly that. The second half is the step of `setup-steps.ts` that `kiln init --no-browser` runs too, with the same `setup.yaml`, so either way goes on where the other stopped.
// Nothing is downloaded before a person has seen its name, where it comes from and how large it is. A key of a provider is never asked for: KILN says where to put it, and looks only whether one is there.
import { openRouterCredit, type Credit } from "#workers/credit.ts";
import { existsSync, mkdirSync, readFileSync, statfsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { missingParts, type Part } from "#durable/concept/documents.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { rowsInOrder } from "#director/roadmap/versions.ts";
import { ExploreError, lookAt } from "#explore/clone.ts";
import { statusView } from "#explore/look.ts";
import { listSpaces, findSpace } from "#explore/space.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { readConfig, readWorkshopConfig, writeSetupState, type ParsedConfig } from "#record/config/read.ts";
import { researchPolicy } from "#record/config/research-policy.ts";
import { GitFailure } from "#scan/git.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { tell, type Behind } from "#server/door/pass-on.ts";
import type { Route } from "#server/http.ts";
import { hasInterface, readExistingConstitution } from "#server/setup/artifacts.ts";
import { proposeSources, type KnowledgeSource } from "#server/setup/knowledge.ts";
import { ensureRoles, newsInWords, roleNews, SAME_MODEL } from "#server/setup/roles.ts";
import type { MachineReport } from "#server/setup/machine.ts";
import { downloadModel, installedWithSize, KNOWN_SIZE, recommendModels, type Binding, type CheckedModel, type Installed } from "#server/setup/models.ts";
import type { FirstFactory, KilnHome } from "#server/setup/registry.ts";
import { inspectSpecKit } from "#server/setup/speckit.ts";
import { defaultPrivateKeyPath } from "#team/keys.ts";
import { Fault, twice } from "./confirm.ts";
import { seedWorkshopKnowledge } from "./knowledge-ingest.ts";
import type { Machine } from "./machine-look.ts";
import { resolveModelFor } from "./real-workers.ts";
import type { Runs } from "./setup-owner.ts";
import { giverOf, loadState, runStep, SETUP_STEPS, spacesHome, startFrom, type SetupState, type SetupStep, type StepContext } from "./setup-steps.ts";
import { act, look, modelSaid, only, text, type Fields } from "./web-acts.ts";

export interface SetupTools { installed(): Promise<Installed[]>; download: typeof downloadModel; /** Of the disk that models are kept on. */ free(): number | null; env: Record<string, string | undefined>; /** Does one step. A test plays the models. */ step: typeof runStep; /** r32: what is left at OpenRouter. */ credit(): Promise<Credit> }
export interface SetupDeps {
  hostDir: string; configDir: string; me: () => string; changed: () => void; machine: Machine;
  /** `kiln init` runs the factory itself. Left out: a person starts it. */
  owner?: Runs;
  factories: () => { id: string; store: string; behind: Behind | null }[];
  tools?: Partial<SetupTools>;
}
type What = "models" | "factory" | "knowledge" | "space";
interface Work { what: What; since: number; state: "working" | "failed" | "done"; say: string }
const NAMES: Record<SetupStep, string> = { machine: "Machine", models: "Models", workshop_storage: "Workshop and storage", first_factory: "First factory", knowledge: "Knowledge", first_roadmap: "First roadmap" };
const PROVIDERS = { openrouter: { name: "OpenRouter", key: "OPENROUTER_API_KEY" }, anthropic: { name: "Anthropic", key: "ANTHROPIC_API_KEY" } } as const;
const PARTS: Record<Part, string> = { vision: "the vision", brief: "the product brief", prd: "the requirements" } as Record<Part, string>;
const size = (n: number): string => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(/\.0$/, "")} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
const count = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`;
/** What went wrong, in a sentence, without the options of the terminal. */
const why = (e: unknown): string => printable(e instanceof GitFailure ? e.reason : ((e as Error).message ?? String(e))).replace(/:? ?kiln init[\s\S]*$/, "").trim().slice(0, 600);
const MODEL = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*(?::[a-z0-9][a-z0-9._-]*)?$/i, idOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "factory";

export class SetupService {
  private readonly d: SetupDeps; private readonly t: SetupTools;
  private work: Work | null = null;
  private down: { model: string; percent: number; state: "working" | "failed" | "done"; say: string; stop(): void } | null = null;
  constructor(d: SetupDeps) {
    this.d = d;
    this.t = { installed: installedWithSize, download: downloadModel, env: process.env, step: runStep, credit: () => openRouterCredit({ env: this.t.env }), free: () => { try { const s = statfsSync(existsSync(join(homedir(), ".ollama")) ? join(homedir(), ".ollama") : homedir()); return s.bavail * s.bsize; } catch { return null; } }, ...d.tools };
  }

  // ── what is known ──
  private state(): SetupState { try { return loadState(this.d.configDir); } catch (e) { throw new Fault(422, `What setup has noted cannot be read: ${why(e)}`); } }
  private chosen<T>(s: SetupState, step: SetupStep): T | undefined { const x = s.steps[step] as { status?: string; choices?: T } | undefined; return x?.status === "done" ? x.choices : undefined; }
  private made(s: SetupState): FirstFactory | undefined { return this.chosen<{ factory?: FirstFactory }>(s, "first_factory")?.factory; }
  private report(s: SetupState): MachineReport | null { return this.d.machine.report ?? this.chosen<{ report?: MachineReport }>(s, "machine")?.report ?? null; }
  private config(): ParsedConfig | null { try { return existsSync(join(this.d.configDir, "models.yaml")) ? readConfig(this.d.configDir) : null; } catch { return null; } }
  /** Models that somebody has set up here without setup, by hand for example. */
  private had(s: SetupState): { models: number; judge: string | null } | null { const c = this.chosen(s, "models") ? null : this.config(); if (!c || c.models.size === 0) return null; return { models: c.models.size, judge: this.judgeIn(c) }; }
  private judgeIn(c: ParsedConfig): string | null { const role = [...c.roles].find(([name, r]) => r.kind === "judge" && c.tiers[name] === "strongest")?.[0]; return role ? resolveModelFor(c, role) : null; }
  private at(f: FirstFactory): { id: string; behind: Behind | null } | undefined { return this.d.factories().find((x) => x.store === f.storePath); }

  private fit(bytes: number | null, r: MachineReport): { kind: "ok" | "wait" | "danger" | "neutral"; word: string; say: string } {
    if (bytes === null) return { kind: "neutral", word: "Size unknown", say: "" }; const room = r.recommendation.memoryBudgetGB * 1e9, needs = bytes * 1.2; // the text it works on needs room too
    return needs > room ? { kind: "danger", word: "Too large", say: "needs more memory than this machine can give" } : needs > room / 2 ? { kind: "wait", word: "Tight", say: "would leave no room for a second factory" } : { kind: "ok", word: "Fits", say: "" };
  }
  private async models(s: SetupState, r: MachineReport): Promise<object> {
    const all = await this.t.installed(), known = this.chosen<{ bindings?: Binding[]; checked?: CheckedModel[] }>(s, "models"), room = r.recommendation.memoryBudgetGB * 1e9, by = [...all].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0)), good = by.filter((m) => m.bytes !== null && m.bytes * 1.2 <= room);
    const best = recommendModels(r, []), largest = Math.max(0, ...good.map((m) => m.bytes!)), here = new Set(all.map((m) => m.id)), suggest = [best.strongest, ...(all.length < 2 ? [best.standard] : [])].filter((id, n, l) => !here.has(id) && l.indexOf(id) === n && (KNOWN_SIZE[id] ?? 0) * 1.2 <= room && (all.length === 0 || (KNOWN_SIZE[id] ?? 0) > largest));
    const now = (role: string): string | null => known?.bindings?.find((b) => b.role === role)?.modelId ?? null;
    return {
      found: by.map((m) => { const c = known?.checked?.find((x) => x.id === m.id)?.capabilities; return { id: m.id, size: m.bytes === null ? null : size(m.bytes), fit: this.fit(m.bytes, r), tried: c ? { tools: c.toolCalling, streaming: c.streaming } : null }; }),
      suggest: suggest.map((id) => ({ id, size: size(KNOWN_SIZE[id]!), for: id === best.strongest ? "judge" : "worker" })), free: this.t.free() === null ? null : size(this.t.free()!),
      judge: now("judge") ?? good[0]?.id ?? by[0]?.id ?? null, worker: now("worker") ?? good[1]?.id ?? good[0]?.id ?? by[0]?.id ?? null, done: known ? { judge: now("judge"), worker: now("worker"), elsewhere: known.checked?.filter((c) => c.pinning).map((c) => c.id) ?? [] } : null, had: this.had(s),
      download: this.down && { model: this.down.model, percent: this.down.percent, state: this.down.state, say: this.down.say },
      providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, name: p.name, key: p.key, set: Boolean(this.t.env[p.key]) })),
    };
  }
  private async spaces(): Promise<{ name: string; repository: string }[]> {
    const out = []; for (const x of await listSpaces(spacesHome({ "host-dir": this.d.hostDir })).catch(() => [])) { if (x.state !== "ready") continue; const v = await statusView(x).catch(() => null); if (v?.scanned && v.scan.state !== "running" && v.scan.state !== "interrupted") out.push({ name: x.name, repository: x.repository }); } return out;
  }
  /** What there is to read about the product. A constitution that setup itself has begun is no source. */
  private sources(f: FirstFactory, s: SetupState): KnowledgeSource[] { const drafted = this.chosen<{ constitution?: { origin?: string } }>(s, "first_factory")?.constitution?.origin === "drafted"; return proposeSources(f.worktreePath).filter((x) => !(drafted && x.kind === "constitution")); }
  private async roadmap(f: FirstFactory): Promise<{ missing: string[]; constitution: boolean; begun: boolean }> {
    const [missing, events, rows] = await Promise.all([withReader(f.storePath, (r) => missingParts((name, key) => r.snapshot(name, key))), showRecord(f.storePath), rowsInOrder(f.storePath)]);
    return { missing: missing.map((p) => PARTS[p] ?? p), constitution: events.some((e) => e.type === "constitution.approved"), begun: rows.length > 0 && events.some((e) => e.type === "gate.opened") };
  }
  async page(): Promise<object> {
    this.d.machine.look(); const work = this.work && { ...this.work }; // before what is noted is read: a step that ends meanwhile is still at work here, and the next look shows it
    const s = this.state(), f = this.made(s), r = this.report(s), w = readWorkshopConfig(this.d.configDir), home = this.chosen<{ kilnHome?: KilnHome }>(s, "workshop_storage")?.kilnHome, know = this.chosen<{ ticked?: string[]; failed?: { path: string; why: string }[] }>(s, "knowledge");
    const road = f && existsSync(f.storePath) ? await this.roadmap(f) : null;
    if (road?.begun && !this.chosen(s, "first_roadmap")) { s.steps.first_roadmap = { status: "done", choices: { inBrowser: true } }; s.steps.team = { status: "reachable" }; writeSetupState(this.d.configDir, s); } // it came about on its own page; the terminal goes on from the same note
    const done = (n: SetupStep): boolean => this.chosen(s, n) !== undefined, now = SETUP_STEPS.find((n) => !done(n)) ?? "team", at = f && this.at(f), run = this.d.owner?.now();
    return {
      now, steps: SETUP_STEPS.map((n) => ({ key: n, name: NAMES[n], done: done(n) })), work, folder: this.d.configDir,
      machine: { busy: this.d.machine.busy !== null, failed: this.d.machine.failed, checks: this.d.machine.words() },
      models: r === null ? null : await this.models(s, r),
      storage: { done: home !== undefined, name: w?.name ?? null, owner: w?.owner ?? null, key: defaultPrivateKeyPath("…").replace(homedir(), "~"), suggested: basename(process.env.USER ?? "") },
      factory: f ? { name: idOf(f.factoryId), id: at?.id ?? f.factoryId, from: f.repoSource.kind, where: f.repoSource.pathOrUrl, folder: f.worktreePath, runs: Boolean(at?.behind), mine: this.d.owner !== undefined, state: run?.state ?? null, why: run?.state === "ended" ? run.why : null, start: `kiln owner --store ${f.storePath} --host-dir ${this.d.hostDir}` } : null,
      spaces: await this.spaces(), elsewhere: this.beyond(s),
      knowledge: f && existsSync(f.worktreePath) ? { sources: this.sources(f, s).map((x) => ({ path: x.path, size: size(x.sizeBytes), kind: x.kind })), done: know ? { read: know.ticked ?? [], failed: know.failed ?? [] } : null } : null,
      roadmap: road,
    };
  }

  // ── doing ──
  private begin(what: What, say: string, go: () => Promise<string>): object {
    if (this.work?.state === "working") throw new Fault(409, "KILN is still busy with the step before"); const w: Work = { what, since: Date.now(), state: "working", say }; this.work = w; this.d.changed();
    void go().then((said) => { w.state = "done"; w.say = said; }, (e) => { w.state = "failed"; w.say = this.wrong(e); }).then(() => this.d.changed()); return { begun: true };
  }
  /** Also when a provider says the key back in its answer, it stands nowhere. */
  private wrong(e: unknown): string { let said = why(e); for (const p of Object.values(PROVIDERS)) { const key = this.t.env[p.key]; if (key) said = said.replaceAll(key, "[key withheld]"); } return said; }
  private free(s: SetupState): void { if (this.work?.state === "working") throw new Fault(409, "KILN is still busy with the step before"); if (this.made(s)) throw new Fault(409, "The factory is made already. What it uses is changed on Models & policy", { stale: true }); }
  private need(s: SetupState, before: SetupStep): void { if (this.chosen(s, before) === undefined) throw new Fault(409, `${NAMES[before]} comes first`, { stale: true }); }
  private step(name: SetupStep, s: SetupState, flags: Record<string, string>, chosen: NonNullable<StepContext["chosen"]>, say: (l: string) => void = () => {}): Promise<void> { mkdirSync(this.d.configDir, { recursive: true }); return this.t.step(this.d.configDir, name, s, flags, { chosen, say }); }

  private async machine(a: Fields): Promise<object> {
    only(a, []); const s = this.state(), r = this.d.machine.report; if (!r) throw new Fault(409, "KILN still looks at this machine"); const stops = this.d.machine.words()!.find((c) => c.stops); if (stops) throw new Fault(422, `${stops.what} is ${stops.word}. ${stops.say ?? ""}`.trim());
    await this.step("machine", s, {}, { report: r }); return { done: true };
  }
  private async pull(a: Fields): Promise<object> {
    only(a, ["model"]); const id = text(a, "model", 120, true, "name the model")!.trim(); if (!MODEL.test(id)) throw new Fault(400, "this is not a name of a model, such as gemma4:12b", { field: "model" }); if (/(?::|-)cloud$/i.test(id)) throw new Fault(422, "this model runs elsewhere and is not downloaded", { field: "model" });
    if (this.down?.state === "working") throw new Fault(409, `${this.down.model} is still being downloaded`); if ((await this.t.installed()).some((m) => m.id === id)) throw new Fault(409, "this model is here already", { stale: true });
    const bytes = KNOWN_SIZE[id] ?? null, free = this.t.free(); if (bytes !== null && free !== null && bytes > free) throw new Fault(422, `it is ${size(bytes)}, and ${size(free)} are free on this disk`);
    return twice(a, { title: `Download ${id}?`, says: [`It comes from ollama.com, by the program Ollama on this machine.`, bytes === null ? "KILN does not know how large it is. ollama.com says it on the page of the model." : `It is about ${size(bytes)}${free === null ? "" : `, and ${size(free)} are free`}.`, "You can go on with setup meanwhile. It ends when KILN ends, and goes on from there the next time."] }, [id, bytes], async () => {
      const w: NonNullable<SetupService["down"]> = { model: id, percent: 0, state: "working", say: "", stop: () => {} }; this.down = w;
      w.stop = this.t.download(id, { part: (n) => { w.percent = n; }, end: (fault) => { if (w.state !== "working") return; w.state = fault === null ? "done" : "failed"; w.say = fault ?? `${id} is here.`; this.d.changed(); } }).stop; this.d.changed(); return { done: true };
    });
  }
  private stopPull(a: Fields): object { only(a, []); if (this.down?.state !== "working") throw new Fault(409, "nothing is being downloaded", { stale: true }); const w = this.down; w.state = "failed"; w.say = "You stopped it. Ollama keeps what has come."; w.stop(); return { done: true }; }

  private async setModels(a: Fields): Promise<object> {
    only(a, ["judge", "worker", "keep", "elsewhere"]); const s = this.state(); this.free(s); this.need(s, "machine"); const had = this.had(s);
    if (a.keep === true) return this.keepModels(s, had);
    const here = (await this.t.installed()).map((m) => m.id), one = (n: "judge" | "worker"): string => { const id = text(a, n, 120, true, n === "judge" ? "choose the model that judges" : "choose the model that works")!; if (!here.includes(id)) throw new Fault(422, `${id.slice(0, 60)} is not on this machine`, { field: n }); return id; };
    const worker = one("worker"), away = a.elsewhere === undefined ? null : this.elsewhere(a.elsewhere), judge = away ? undefined : one("judge"), report = this.report(s)!;
    const go = (): Promise<object> => Promise.resolve(this.begin("models", away ? `KILN tries ${away.model} and ${worker}.` : judge === worker ? `KILN tries ${judge}.` : `KILN tries ${judge} and ${worker}.`, async () => { await this.step("models", s, away?.flags ?? {}, { report, worker, ...(judge ? { judge } : {}) }); return `They answer and can use tools.${judge === worker ? ` ${SAME_MODEL}` : ""}`; }));
    if (!away && !had) return go();
    return twice(a, { title: away ? `Let ${away.model} judge, at ${away.name}?` : "Replace the models that are set up here?", says: [...(away ? [`KILN sends it one short test now. ${away.name} takes a little money for that.`, "A judge reads what the factory has made: specifications, designs and changes of the code. That then leaves this machine. The factory asks you once more before it is made.", away.zdr ? "Only hosts that keep nothing are asked." : `What ${away.name} keeps is told by its own terms.`] : []), ...(had ? [`${count(had.models, "model")} ${had.models === 1 ? "is" : "are"} set up in models.yaml and tiers.yaml. Setup writes both files new.`] : [])] }, [away?.flags, judge, worker, had], go);
  }
  /** Settings that were here before setup stay, and the later steps read from them what they need. */
  private async keepModels(s: SetupState, had: ReturnType<SetupService["had"]>): Promise<object> {
    const c = this.config(); if (!had || !c) throw new Fault(409, "there are no models set up here", { stale: true }); if (had.judge === null) throw new Fault(422, "no judge has a model in these settings, so they cannot be used as they are");
    const checked = [...c.models.values()].flatMap((m): CheckedModel[] => { if (!m.capabilities) return []; const away = Array.isArray(m.providers), { providers, allowFallbacks, dataCollection, zdr, requireParameters, cost } = m; return [{ id: String(m.id), provider: String(away ? ((m.providers as { name?: unknown }[])[0]?.name ?? "") : m.provider), family: String(m.family), version: String(m.version), capabilities: m.capabilities, ...(away ? { pinning: { providers, allowFallbacks, dataCollection, zdr, requireParameters, cost } as CheckedModel["pinning"] } : {}) }]; });
    const bindings = Object.entries(c.tiers).flatMap(([role, tier]): Binding[] => { const m = [...c.models.values()].find((x) => x.tier === tier); return m ? [{ role: role === [...c.roles].find(([n, r]) => r.kind === "judge" && c.tiers[n] === "strongest")?.[0] ? "judge" : role, modelId: String(m.id), tier: String(tier) }] : []; });
    s.steps.models = { status: "done", choices: { kept: true, bindings, refused: [], checked: checked.filter((m) => bindings.some((b) => b.modelId === m.id)) } }; writeSetupState(this.d.configDir, s); return { done: true };
  }
  private elsewhere(x: unknown): { name: string; model: string; zdr: boolean; flags: Record<string, string> } {
    if (typeof x !== "object" || x === null || Array.isArray(x)) throw new Fault(400, "KILN could not read this request"); const a = x as Fields; only(a, ["at", "model", "hosts", "zdr", "trains", "days", "region"]);
    const at = a.at as keyof typeof PROVIDERS; if (typeof at !== "string" || !Object.hasOwn(PROVIDERS, at)) throw new Fault(400, "choose the provider", { field: "at" }); const p = PROVIDERS[at], model = text(a, "model", 160, true, "name the model as the provider calls it")!.trim(), hosts = (text(a, "hosts", 200, false) ?? "").split(/[\s,]+/).filter(Boolean), said = (text(a, "days", 6, false) ?? "").trim(), days = Number(said), region = (text(a, "region", 60, false) ?? "").trim();
    if (!/^[\w.:/@-]+$/.test(model)) throw new Fault(400, "this is not a name of a model", { field: "model" }); if (hosts.some((h) => !/^[\w./-]+$/.test(h))) throw new Fault(400, "a host has letters, numbers and hyphens", { field: "hosts" }); if (at === "openrouter" && hosts.length === 0) throw new Fault(400, "say which hosts may serve it. Without that, OpenRouter chooses who gets your text", { field: "hosts" });
    if (said === "" || !Number.isSafeInteger(days) || days < 0) throw new Fault(400, "say for how many days it keeps what it gets. The terms of the provider say it, and 0 means that it keeps nothing", { field: "days" }); if (region === "") throw new Fault(400, "say where it is worked on, for example EU or US. The terms of the provider say it", { field: "region" }); if (a.trains === true) throw new Fault(422, "a provider that trains on what it gets cannot be used: KILN sends nothing there", { field: "trains" });
    if (!this.t.env[p.key]) throw new Fault(422, `KILN finds no key for ${p.name}. Put it into ${p.key} where you start KILN, and start KILN again. Do not write it here`);
    return { name: p.name, model, zdr: a.zdr === true, flags: { "remote-provider-name": at, "remote-provider-type": at, "remote-credentials": p.key, "remote-model-id": model, "remote-data-training": "false", "remote-data-retention-days": String(days), "remote-data-region": region, ...(hosts.length ? { "remote-hosts": hosts.join(",") } : {}), ...(a.zdr === true ? { "remote-zdr": "true" } : {}) } };
  }

  private async storage(a: Fields): Promise<object> {
    only(a, ["name", "owner"]); const s = this.state(); this.free(s); this.need(s, "models"); const there = readWorkshopConfig(this.d.configDir), before = this.chosen(s, "workshop_storage") !== undefined;
    if (there && before) throw new Fault(409, "this is done. People get their roles on People", { stale: true }); if (there) { await this.step("workshop_storage", s, { "workshop-name": there.name, owner: there.owner }, { keep: true }); return { done: true }; }
    const name = text(a, "name", 60, true, "give the workshop a name")!.trim(), said = text(a, "owner", 60, true, "write your name")!.trim(); if (/[\p{Cc}\p{Cf}]/u.test(name + said) || !/[\p{L}\p{N}]/u.test(name)) throw new Fault(400, "a name has letters or numbers", { field: "name" });
    if (!/[A-Za-z0-9]/.test(said.normalize("NFKD"))) throw new Fault(400, "KILN writes your name into every decision, with the letters A to Z. Write it that way", { field: "owner" });
    await this.step("workshop_storage", s, { "workshop-name": name, owner: actorFor(said).replace(/^human@/, "") }, {}); this.d.changed(); return { done: true };
  }

  private beyond(s: SetupState): string[] { return (this.chosen<{ checked?: CheckedModel[] }>(s, "models")?.checked ?? []).filter((m) => m.pinning).map((m) => m.id); }
  private async make(a: Fields): Promise<object> {
    only(a, ["from", "where", "name", "space"]); const s = this.state(); this.free(s); this.need(s, "workshop_storage"); const home = this.chosen<{ kilnHome?: KilnHome }>(s, "workshop_storage")!.kilnHome!, from = a.from, says: string[] = [], w = readWorkshopConfig(this.d.configDir), flags: Record<string, string> = { owner: w?.owner ?? "owner", "host-dir": this.d.hostDir, "speckit-add-approve": "true" };
    if (from !== "here" && from !== "address" && from !== "new" && from !== "space") throw new Fault(400, "say where the code is", { field: "from" });
    const spec = this.d.machine.report?.checks.find((c) => c.name === "specify"), without = spec !== undefined && spec.status !== "pass"; let path = "", asked = "", commit = "", kit: "there" | "none" | "unknown" = "unknown";
    if (from === "here" || from === "space") {
      if (from === "space") { asked = text(a, "space", 80, true, "choose the space")!; const space = (await listSpaces(spacesHome(flags))).find((x) => x.name === asked); if (!space) throw new Fault(404, "this space is not there any more", { stale: true }); path = space.repository; flags["from-space"] = asked; }
      else { const said = text(a, "where", 1000, true, "name the folder of the repository")!.trim(); path = said === "~" ? homedir() : said.startsWith("~/") ? join(homedir(), said.slice(2)) : said; if (!isAbsolute(path)) throw new Fault(400, "write the whole path of the folder, from the start of the disk", { field: "where" }); }
      let o; try { o = await lookAt(path); } catch (e) { throw new Fault(422, why(e), { field: "where" }); } path = o.path; commit = o.commit; kit = inspectSpecKit(path).outcome === "none" ? "none" : "there"; flags["repo-source-kind"] = "local-clone"; flags["repo-source-path"] = path;
    } else if (from === "address") {
      path = text(a, "where", 1000, true, "write the address of the repository")!.trim(); if (!/^(?:https:\/\/[^\s/]+\/\S+|ssh:\/\/[^\s/-][^\s/]*\/\S+|[A-Za-z0-9._]+@[A-Za-z0-9][A-Za-z0-9.-]*:[^\s-]\S*)$/.test(path)) throw new Fault(400, "write an address that git can copy from, such as https://… or git@…", { field: "where" });
      if (/^https:\/\/[^/]*@|^ssh:\/\/[^/@]*:[^/]*@/.test(path) || withholdSecrets(path).lines.length > 0) throw new Fault(422, "there is a name or a password in this address. KILN would keep it in a file. Leave it out, and let git know you by its own settings", { field: "where" }); flags["repo-source-kind"] = "remote-clone"; flags["repo-source-path"] = path;
    } else flags["repo-source-kind"] = "new-empty";
    const name = (text(a, "name", 60, false) ?? "").trim() || basename(path.replace(/[/:]+$/, "").split(":").at(-1)!).replace(/\.git$/, ""); if (!/[\p{L}\p{N}]/u.test(name) || /[\p{Cc}\p{Cf}]/u.test(name)) throw new Fault(400, "give the factory a name", { field: "name" }); flags["factory-name"] = name; const id = idOf(name), folder = join(home.factoriesDir, id);
    if (without && kit !== "there") throw new Fault(422, "Spec Kit is missing on this machine, and this repository has none of its own files yet. Install it as Machine says, and look again");
    says.push(from === "new" ? `KILN makes a new, empty repository in ${folder}-origin, and works in a copy of it.` : from === "address" ? `KILN copies the repository into ${folder}-origin. Nothing is sent back there.` : `KILN works in a copy of its own, from commit ${commit.slice(0, 8)}. Your folder ${path} stays as it is. Its repository gets one new branch, kiln/${id}.`);
    if (from === "new") says.push("Before its first roadmap you say what the product is: KILN asks for its concept."); else if (kit === "there") says.push("It has the files of Spec Kit already. They stay as they are."); if (kit !== "there") says.push(`Spec Kit is added${kit === "unknown" && from !== "new" ? ", if it is not there" : ""}: one commit on the branch of the factory, in the folders .specify and .pi.`);
    if (from === "here" || from === "space") says.push(readExistingConstitution(path) === undefined ? "It has no constitution. KILN begins one from what it finds, and you read and approve it." : "It has a constitution. You read it once more and approve it.", ...(hasInterface(path) ? ["It has screens, so an experience charter and a design system are begun too."] : []));
    if (from === "space") says.push(`It starts with what the space ${asked} has learned: its pages, corrections, kept answers and its scan. The space stays.`);
    const beyond = this.beyond(s); if (beyond.length > 0) flags.profile = "remote-capable"; says.push(beyond.length > 0 ? `This factory may send its code, specifications and designs to ${beyond.join(", ")}. Text that looks like a secret is stopped.` : "Its work stays on this machine.");
    if (beyond.length === 0 && this.searches()) says.push("It may read and search the public web, for concepts and research only. That is the default of this workshop, and it is changed on Models & policy.");
    return twice(a, { title: `Make the factory ${name}?`, says }, [flags, commit, folder], async () => this.begin("factory", `KILN makes the factory ${name}.`, async () => {
      const heard: string[] = []; try { await this.step("first_factory", s, flags, { unattended: true }, (l) => heard.push(l)); } catch (e) { throw new Error(`${why(e)}. Press again with the same name: it goes on where it stopped`); }
      const f = this.made(s)!; this.d.changed(); this.d.owner?.start(f.storePath); const news = roleNews(this.d.configDir).filter((n) => n.newer); return `The factory ${name} is made.${news.length > 0 ? ` ${news.map(newsInWords).join(" ")}` : ""}${this.d.owner ? " KILN starts it now." : ""}`;
    }));
  }
  private searches(): boolean { try { return researchPolicy(readConfig(this.d.configDir)).searchByDefault; } catch { return false; } }
  private begun(a: Fields): object { only(a, []); const f = this.made(this.state()); if (!f) throw new Fault(409, "there is no factory yet", { stale: true }); if (!this.d.owner) throw new Fault(409, "KILN was started without setup, so the factory is started in a terminal"); if (!this.at(f)?.behind) this.d.owner.start(f.storePath); return { done: true }; }

  /** The factory that runs reads them, one after the other, and goes on while the person does something else. */
  private async knowledge(a: Fields): Promise<object> {
    only(a, ["sources"]); const s = this.state(), f = this.made(s); if (!f) throw new Fault(409, "the factory comes first", { stale: true }); if (!Array.isArray(a.sources) || a.sources.some((x) => typeof x !== "string")) throw new Fault(400, "KILN could not read this request"); if (this.chosen(s, "knowledge")) throw new Fault(409, "this is done. More is given to it on Knowledge", { stale: true });
    const all = this.sources(f, s), want = new Set(a.sources as string[]), ticked = all.filter((x) => want.has(x.path)); if (ticked.length !== want.size) throw new Fault(409, "one of these texts is not there any more", { stale: true });
    const home = this.chosen<{ kilnHome?: KilnHome }>(s, "workshop_storage")!.kilnHome!, report = this.report(s), checked = this.chosen<{ checked?: CheckedModel[] }>(s, "models")?.checked ?? [], seed = () => (report ? seedWorkshopKnowledge(home.workshopWikiPath, report, checked) : Promise.resolve({ commit: null, pages: [] }));
    const note = async (failed: { path: string; why: string }[]): Promise<void> => { const gone = new Set(failed.map((x) => x.path)); s.steps.knowledge = { status: "done", choices: { proposed: all, ticked: ticked.map((x) => x.path).filter((p) => !gone.has(p)), workshopSeed: await seed(), failed } }; writeSetupState(this.d.configDir, s); };
    if (ticked.length === 0) { await note([]); return { done: true }; }
    const to = this.at(f)?.behind; if (!to) throw new Fault(409, "the factory does not run yet. It reads them itself, so wait until it does");
    const c = readConfig(this.d.configDir), model = resolveModelFor(c, "keeper", f.factoryId); if (!model) throw new Fault(422, "no model is set for reading. Choose one on Models & policy"); const texts = ticked.map((x) => ({ path: x.path, text: readFileSync(join(f.worktreePath, x.path), "utf8") }));
    return twice(a, { title: `Read ${count(ticked.length, "text")} into the knowledge base?`, says: [`${size(ticked.reduce((n, x) => n + x.sizeBytes, 0))} together. The model writes pages from them, and each page names its source. On this machine that takes some minutes for each text, and you can go on meanwhile.`], model: modelSaid(c, model) }, [texts, model], async () => this.begin("knowledge", "KILN gives the texts to the factory.", async () => {
      const failed: { path: string; why: string }[] = [];
      for (const x of texts) {
        const name = x.path.replace(/\.[^/.]+$/, "").normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "text", give = { command: "ingest", in: "factory", name, text: x.text }, plan = await tell(to, "/knowledge/act", give), digest = (plan.body.done as { plan?: { digest?: string } } | undefined)?.plan?.digest;
        const did = plan.status === 200 && digest ? await tell(to, "/knowledge/act", { ...give, confirmed: digest }) : plan; if (did.status !== 200 && !/already/.test(String(did.body.error))) failed.push({ path: x.path, why: String(did.body.error ?? "it was refused").slice(0, 300) });
      }
      if (failed.length === texts.length) throw new Error(`None of them could be read. ${failed[0]!.path}: ${failed[0]!.why}`); await note(failed); return `${count(texts.length - failed.length, "text")} ${texts.length - failed.length === 1 ? "is" : "are"} being read.`;
    }));
  }
  /** A space that was explored after the factory was made. */
  private async fromSpace(a: Fields): Promise<object> {
    only(a, ["space"]); const s = this.state(), f = this.made(s), name = text(a, "space", 80, true, "choose the space")!; if (!f) throw new Fault(409, "the factory comes first", { stale: true }); const home = spacesHome({ "host-dir": this.d.hostDir }), there = (await listSpaces(home)).find((x) => x.name === name); if (!there) throw new Fault(404, "this space is not there any more", { stale: true });
    const [mine, its] = await Promise.all([lookAt(f.worktreePath), Promise.resolve(there.firstCommit)]).catch((e: unknown) => { throw new Fault(422, why(e)); }); if (mine.firstCommit !== its) throw new Fault(422, `${f.factoryId} builds another repository. This setup has made one factory. A further one gets a folder of its own for its settings, in a terminal`);
    const runs = Boolean(this.at(f)?.behind), own = this.d.owner?.now().state; if (runs && own !== "runs") throw new Fault(409, "the factory runs in another terminal. End it there first: nothing else may write into it meanwhile");
    return twice(a, { title: `Give ${f.factoryId} what ${name} has learned?`, says: ["Copied: its pages, corrections, kept answers and its scan. What the factory has under the same name stays.", ...(runs ? ["The factory stops for that and starts again by itself."] : [])] }, [name, f.storePath, runs], async () => this.begin("space", `KILN copies from ${name}.`, async () => {
      await this.d.owner?.stop();
      try { const space = await findSpace(home, name), adopted = await startFrom(space, f, this.d.configDir, giverOf({ configDir: this.d.configDir, flags: {} }), home.hostDir, () => {}), now = this.state(); (now.steps.first_factory as { choices: Record<string, unknown> }).choices.adopted = adopted; writeSetupState(this.d.configDir, now); return `${count(adopted.pages, "page")} came from ${name}.`; } finally { this.d.owner?.start(f.storePath); }
    }));
  }
  async act(a: Fields): Promise<object> {
    switch (a.act) {
      case "measure": only(a, []); this.d.machine.look(true); return { done: true };
      case "machine": return this.machine(a); case "pull": return this.pull(a); case "stop-pull": return this.stopPull(a); case "models": return this.setModels(a);
      case "storage": return this.storage(a); case "factory": return this.make(a); case "start": return this.begun(a); case "knowledge": return this.knowledge(a); case "space": return this.fromSpace(a);
      default: throw new Fault(400, "KILN does not know this here");
    }
  }
  /** What setup itself has begun, and nobody else goes on with. */
  end(): void { if (this.down?.state === "working") this.down.stop(); }
  routes(): Route[] { return [look("/setup", () => this.page()), look("/setup/credit", async () => ({ hosts: this.t.env.OPENROUTER_API_KEY ? [{ host: "OpenRouter", tells: true, ...(await this.t.credit()) }] : [], at: Date.now() })), act("/setup/act", (a) => this.act(a).catch((e: unknown) => { if (e instanceof ExploreError || e instanceof GitFailure) throw new Fault(422, why(e)); throw e; }))]; }
}
