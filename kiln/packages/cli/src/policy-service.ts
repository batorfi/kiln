// r61 T039, T041, T042 (FR-032, FR-033, FR-034, research R8): what may run where, leave the machine and cost, for the page Models & policy and for the terminal. The files of the settings stay the source: a person can edit them, and nothing
// here goes round the checks that the terminal makes. A change is shown first, before and after, and only exactly that is done. The front door answers these itself, so they work also for a factory that does not run.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { v2 } from "#contracts/flow/v2.ts";
import { BUILDER, stepsAt } from "#contracts/flow/work.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { STORE_FILE } from "#durable/library/open.ts";
import { applyConfigChange, pendingConfig, type ApplyRefusal, type ApplyResult } from "#durable/record/config-apply.ts";
import { configChangeLog, fileHistory, latestModelCheckedEvents } from "#durable/record/config-events.ts";
import { MAKER } from "#knowledge/concepts/page.ts";
import { checkConfig } from "#record/config/check.ts";
import { mergedFactorySettings, type FactorySettingsPatch } from "#record/config/factory-settings.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, writeFactoryFile, type ParsedConfig } from "#record/config/read.ts";
import { researchPolicy, webChosen, webPolicyFor } from "#record/config/research-policy.ts";
import { EGRESS_BLOCKED_CONDITION_KEY, spendForHost } from "#server/health/pause-rules.ts";
import type { Route } from "#server/http.ts";
import { gateName } from "#server/in-words.ts";
import { ensureRoles, newsInWords, roleNews, shippedRole, shippedRoles, versionIn } from "#server/setup/roles.ts";
import { benchModelFor } from "./bench-port.ts";
import { planSetup, settleSetup, trySetup, type SetupWishes } from "./concept-setup.ts";
import { Fault, twice } from "./confirm.ts";
import { flowsOf, inFolder } from "./flow-service.ts";
import { coursesOf, keepCourses } from "./course-service.ts";
import { again, keep, send, tracesOf, type TracesAt } from "./trace-service.ts";
import type { Exporter } from "#server/insight/export.ts";
import { factoryHome } from "./factory-home.ts";
import { atHealth } from "./health-service.ts";
import { checkModel, ModelCheckError } from "./model-check.ts";
import { changesOf } from "./models-and-policy-screen.ts";
import { differences, fileInWords, KINDS, lines, list, mayGo, named, PROFILES, roleModel, rulesOf, whyNot, whyNotAll, withRule } from "./policy-words.ts";
import { act, look, modelSaid, only, query, text, type Fields } from "./web-acts.ts";

/** Through the factory while it runs, because a second writer beside it breaks it; otherwise by itself. */
export async function applyHere(store: string, dir: string, by: string): Promise<ApplyResult | ApplyRefusal> {
  const running = await connect(channelSocketPath(store)).catch(() => null);
  if (!running) return applyConfigChange(store, dir, by);
  try { return await running.configApply(by, dir); } finally { running.close(); }
}
/** One factory's settings, changed: checked with everything else first, then written, then recorded. What is refused leaves the file as it was. */
export async function changeSettings(store: string, dir: string, factoryId: string, patch: FactorySettingsPatch, by: string): Promise<ApplyResult | ApplyRefusal> {
  const file = mergedFactorySettings(readConfig(dir), factoryId, patch), check = checkConfig(dir, v2.roster, { factoryId, file }); if (!check.ok) return { refused: check.failures };
  const at = join(dir, "factories", `${factoryId}.yaml`), before = existsSync(at) ? readFileSync(at) : null, undo = (): void => { if (before) writeFileSync(at, before); else rmSync(at, { force: true }); };
  writeFactoryFile(dir, factoryId, file);
  let out; try { out = await applyHere(store, dir, by); } catch (e) { undo(); throw e; }
  if ("refused" in out && !out.applied?.length) undo(); return out;
}

/** A factory, and where its settings stand. `sure`: it has said itself under which name they do. */
export interface PolicyFactory { id: string; own: string; name: string; store: string; sure: boolean }
export interface PolicyDeps { hostDir: string; configDir: string; me: () => string; factories: () => PolicyFactory[]; changed?: () => void; /** r36: the one that sends the traces, so that "now" goes through it. */ exporter?: Exporter; env?: Record<string, string | undefined> }
interface At { id: string; name: string; store: string; dir: string; own: string; /** Why nothing can be changed here now. */ closed: string | null }
const SOURCE = { local: "on this machine", private: "on your own network", remote: "elsewhere" };
const did = (out: ApplyResult | ApplyRefusal): string[] => { if ("refused" in out) throw new Fault(422, `${out.applied?.length ? "Only a part of it could be recorded" : "Nothing was changed"}. ${whyNotAll(out.refused)}`); return out.applied.map((a) => a.file); };
const others = (file: string, own: string): boolean => file.startsWith("factories/") && file !== `factories/${own}.yaml`;

export class PolicyService {
  private readonly d: PolicyDeps;
  constructor(d: PolicyDeps) { this.d = d; }

  private at(id: string): At {
    const f = this.d.factories().find((x) => x.id === id); if (!f) throw new Fault(404, "there is no such factory on this machine", { stale: true });
    if (!existsSync(join(f.store, STORE_FILE))) return { id, name: f.name, store: f.store, dir: this.d.configDir, own: f.own, closed: "The folder of this factory is not there, so its settings cannot be recorded" };
    let home; try { home = factoryHome(f.store); } catch (e) { return { id, name: f.name, store: f.store, dir: this.d.configDir, own: f.own, closed: (e as Error).message }; }
    return { id, name: f.name, store: f.store, dir: home?.configDir ?? this.d.configDir, own: home?.factoryId ?? f.own, closed: home || f.sure ? null : "Start this factory once. Until then KILN does not know under which name its settings stand" };
  }
  private config(at: At): ParsedConfig { try { return readConfig(at.dir); } catch (e) { throw new Fault(422, `The settings cannot be read: ${(e as Error).message}`); } }
  private open(a: Fields): At { const at = this.at(text(a, "factory", 200, true, "choose a factory")!); if (at.closed) throw new Fault(409, at.closed); return at; }
  private key(credentials: unknown): { name: string; set: boolean } | null { const m = /^(?:env:([A-Za-z_][A-Za-z0-9_]*)|\$\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Z_][A-Z0-9_]*))$/.exec(String(credentials ?? "")), name = m?.[1] ?? m?.[2] ?? m?.[3]; return name ? { name, set: Boolean((this.d.env ?? process.env)[name]) } : null; }

  // ── what stands on the page ──
  /** Files that say something else than the record. `refused`: why they cannot come into use. */
  private async disk(at: At): Promise<{ files: { file: string; words: string }[]; refused: string[]; first: boolean }> {
    const check = checkConfig(at.dir, v2.roster); let c: ParsedConfig; try { c = check.parsed ?? readConfig(at.dir); } catch { return { files: [], refused: check.failures.map(whyNot), first: false }; }
    const { candidates, violations } = await pendingConfig(at.store, at.dir, c), mine = candidates.filter((x) => !others(x.file, at.own));
    return { files: mine.map((x) => ({ file: x.file, words: fileInWords(x.file) })), refused: [...check.failures, ...violations].map(whyNot), first: mine.length > 0 && mine.every((x) => x.last === undefined) };
  }
  async page(id: string): Promise<object> {
    const all = this.d.factories().map((f) => ({ id: f.id, name: f.name })), one = id || all[0]?.id; if (!one) return { factories: [] };
    const at = this.at(one), base = { factories: all, factory: one, name: at.name, closed: at.closed, profiles: PROFILES, kinds: KINDS }; if (!existsSync(join(at.store, STORE_FILE))) return { ...base, trouble: at.closed };
    const disk = await this.disk(at); let c: ParsedConfig; try { c = readConfig(at.dir); } catch { return { ...base, trouble: "The settings cannot be read", disk }; }
    const f = c.factories.get(at.own), b = (f?.budget ?? {}) as { factory_usd?: number; rows?: Record<string, number> }, floor = (c.policies?.budgets as { factory_usd?: unknown } | undefined)?.factory_usd, spent = spendForHost(this.d.hostDir, at.own, "").factoryUsd, networks = [...c.providers.values()].some((p) => p.type === "openai-compatible");
    const checked = await latestModelCheckedEvents(at.store), tiers = [...new Set([...c.models.values()].flatMap((m) => (typeof m.tier === "string" ? [m.tier] : [])))];
    return {
      ...base, file: `factories/${at.own}.yaml`, folder: at.dir, disk, profile: String(f?.profile ?? "local-only"),
      goes: Object.keys(KINDS).map((k) => ({ kind: k, remote: mayGo(f, k, "remote"), ...(networks ? { private: mayGo(f, k, "private") } : {}) })), special: rulesOf(f).filter((r) => r.roles !== undefined || r.category === "path-pattern").map((r) => (r.roles === undefined ? "a rule for certain texts, written in the file" : `${r.allow === true ? "allowed" : "never"}: ${KINDS[String(r.category)] ?? String(r.category)}, for the ${list((Array.isArray(r.roles) ? r.roles : []).map((x) => String(x).replaceAll("-", " ")))} alone`)),
      budget: { usd: b.factory_usd ?? null, spent, most: typeof floor === "number" ? floor : null, features: Object.entries(b.rows ?? {}).map(([feature, usd]) => ({ feature, usd, spent: spendForHost(this.d.hostDir, at.own, feature).rowUsd })) },
      keys: [...c.providers].flatMap(([name, p]) => { const k = this.key(p.credentials) ?? (p.type === "openrouter" ? this.key("OPENROUTER_API_KEY") : p.type === "anthropic" ? this.key("ANTHROPIC_API_KEY") : null); return k ? [{ provider: name, ...k }] : []; }),
      roles: this.roles(c, at.own), tiers: tiers.map((t) => { const m = [...c.models.values()].find((x) => x.tier === t)!; return { tier: t, model: String(m.id), place: SOURCE[modelLocalityOf(c, m) ?? "remote"] }; }),
      models: [...c.models.keys()].map((m) => { const e = checked.get(m), can = (e?.data as { capabilities?: Record<string, unknown> } | undefined)?.capabilities; return { ...modelSaid(c, m), tier: String(c.models.get(m)!.tier ?? ""), used: this.roles(c, at.own).filter((r) => r.model === m).map((r) => r.name), checked: e && can ? { at: Date.parse(e.time), says: canDo(can) } : null }; }),
      agents: this.agents(c, at), concepts: this.concepts(c, at.own), traces: tracesOf(this.d.hostDir, at.own, this.d.me()), courses: coursesOf(this.d.hostDir, at.own),
      blocked: atHealth(this.d.hostDir, (s) => s.listSignals().filter((x) => x.conditionKey === EGRESS_BLOCKED_CONDITION_KEY).map((x) => { const e = x.evidence as { role?: unknown; reason?: unknown } | null; return { role: named(String(e?.role ?? "a role")), why: blockedWhy(String(e?.reason ?? "")), times: x.recurrenceCount + 1, last: x.updatedAt }; })),
      changes: await changesOf(at.store, this.d.hostDir), seqs: (await configChangeLog(at.store)).slice(0, 50).map((e) => { const x = e.data as { file?: string; role?: string; fromVersion?: number | null; toVersion?: number }, file = x.file ?? `agents/${x.role}.md`; return { seq: e.seq, file, words: fileInWords(file), at: Date.parse(e.time), by: e.actor.replace(/^human@/, ""), version: x.toVersion ?? null }; }),
    };
  }
  private roles(c: ParsedConfig, own: string): { role: string; name: string; judge: boolean; model: string | null; place: string; tier: string; own: boolean; version: string }[] {
    return [...c.roles].map(([role, r]) => { const m = roleModel(c, own, role), e = m.model === null ? undefined : c.models.get(m.model); return { role, name: named(role), judge: r.kind === "judge", ...m, place: e ? SOURCE[modelLocalityOf(c, e) ?? "remote"] : "", version: String(r.version ?? "") }; }).sort((x, y) => Number(y.judge) - Number(x.judge) || x.name.localeCompare(y.name));
  }
  /** r63 T046 (design 4): who writes and who judges at each gate, which files KILN has newer, and where a judge would read the work of its own kind of model. */
  private agents(c: ParsedConfig, at: At): object {
    const one = (role: string, more: string | null = null): { role: string; more: string | null; there: boolean } => ({ role, more, there: c.roles.has(role) }), used = new Set<string>(), family = (role: string): string => { const m = roleModel(c, at.own, role).model; return m === null ? "" : String(c.models.get(m)?.family ?? ""); }, alike: { gate: string; judge: string; writer: string }[] = [];
    const gates = v2.gates.map((g) => {
      const steps = stepsAt(v2, g.key) ?? [], by = (judge: boolean): string[] => [...new Set(steps.filter((s) => (s.place === "judge") === judge).map((s) => s.role))], kit = (role: string): string | null => { const all = steps.filter((s) => s.role === role && s.command).map((s) => s.command!); return all.length > 0 ? `Spec Kit: ${all.join(", ")}` : null; };
      const judges = by(true), writes = by(false), build = judges.length > 0 && writes.length === 0; // these judge the code, and the one who builds repairs it
      const w = g.key === v2.gates[0]!.key ? [one("planner")] : build ? [one(BUILDER, g.key === "7-verification" ? "for repairs" : null)] : writes.map((r) => one(r, kit(r))), j = judges.map((r) => one(r)); for (const x of [...w, ...j]) used.add(x.role);
      for (const x of j) for (const y of w) if (x.there && y.there && family(x.role) !== "" && family(x.role) === family(y.role)) alike.push({ gate: g.name, judge: named(x.role), writer: named(y.role) });
      return { name: g.name, writes: w, judges: j };
    });
    let news: object[] = []; try { news = roleNews(at.dir).filter((n) => n.newer).map((n) => ({ role: n.role, own: n.own, says: newsInWords(n) })); } catch { /* a file that cannot be read is named above */ }
    return { gates, others: [...c.roles.keys()].filter((r) => !used.has(r)).sort(), news, alike, all: shippedRoles().length, missing: shippedRoles().filter((r) => !c.roles.has(r)) };
  }
  /** The agents that a project lacks, as setup writes them: for one that began with an older KILN. Tried on a copy first, so that what is shown is what is done. */
  private async addRoles(a: Fields): Promise<object> {
    only(a, ["factory"]); const at = this.open(a), check = checkConfig(at.dir, v2.roster); if (!check.ok) throw new Fault(422, `Not possible yet. ${whyNotAll(check.failures)}`); const more = await this.also(at, check.parsed!, "agents");
    const copy = mkdtempSync(join(tmpdir(), "kiln-agents-")); let plan: { added: string[]; bound: string[] }, models: string[], after;
    try { cpSync(at.dir, copy, { recursive: true, filter: (x) => { const rel = relative(at.dir, x).split(sep)[0]!; return rel === "" || ["agents", "providers", "policies", "factories", "models.yaml", "tiers.yaml", "health.yaml", "team.yaml", "workshop.yaml"].includes(rel) && !/[\\/]store(?:[\\/]|$)/.test(x); } }); plan = ensureRoles(copy); after = checkConfig(copy, v2.roster); const c = readConfig(copy); models = plan.added.map((r) => { const m = roleModel(c, at.own, r); return `${named(r)}: ${m.model ?? "no model yet. Choose one below"}`; }); } finally { rmSync(copy, { recursive: true, force: true }); }
    if (plan.added.length === 0 && plan.bound.length === 0) throw new Fault(422, "no agent is missing", { stale: true }); if (!after.ok) throw new Fault(422, `Not possible. ${whyNotAll(after.failures)}`);
    return twice(a, { title: `Add ${plan.added.length === 1 ? "one agent" : `${plan.added.length} agents`} to ${at.name}?`, says: [...more.says, `${models.join(". ")}.`, "No file that is there is changed. A line for each new agent is added to tiers.yaml, where one is needed. It holds from the next step on."] }, [at.own, at.dir, plan, models, more.of], async () => {
      const tiers = join(at.dir, "tiers.yaml"), was = existsSync(tiers) ? readFileSync(tiers) : null, did_ = ensureRoles(at.dir), undo = (): void => { for (const r of did_.added) rmSync(join(at.dir, "agents", `${r}.md`), { force: true }); if (was) writeFileSync(tiers, was); else rmSync(tiers, { force: true }); };
      let out; try { out = await applyHere(at.store, at.dir, this.d.me()); } catch (e) { undo(); throw e; } if ("refused" in out && !out.applied?.length) undo(); const files = did(out); this.d.changed?.(); return { done: "role-add", files, added: did_.added.length };
    });
  }
  private concepts(c: ParsedConfig, own: string): object {
    const f = c.factories.get(own), web = webPolicyFor(c, own, MAKER), source = researchPolicy(c).search, research = !webChosen(f) ? null : !web.allow ? "off" : web.search && source ? "search" : "named";
    let model = null; try { const m = benchModelFor(c, own, MAKER); model = { ...modelSaid(c, m.model) }; } catch { /* no role or no model for it */ }
    return { model, research, own: Object.hasOwn((f?.tierOverrides ?? {}) as object, MAKER), byDefault: researchPolicy(c).searchByDefault, key: source?.credentialEnv ? this.key(`env:${source.credentialEnv}`) : null, can: [...c.models.values()].filter((m) => typeof m.tier === "string" && [...c.models.values()].filter((x) => x.tier === m.tier).length === 1).map((m) => String(m.id)) };
  }
  /** What one change did to a file. */
  async change(id: string, seq: number): Promise<object> {
    const at = this.at(id), e = (await configChangeLog(at.store)).find((x) => x.seq === seq); if (!e) throw new Fault(404, "there is no such change");
    const x = e.data as { file?: string; role?: string }, file = x.file ?? `agents/${x.role}.md`, all = await fileHistory(at.store, file), n = all.findIndex((v) => v.event.seq === seq);
    return { file, words: fileInWords(file), at: Date.parse(e.time), by: e.actor.replace(/^human@/, ""), first: n <= 0, lines: lines(n > 0 ? all[n - 1]!.content : "", all[n]?.content ?? "") };
  }
  /** What the files on disk say otherwise than the record, and whether they can come into use. */
  async waiting(id: string): Promise<object> {
    const at = this.at(id), check = checkConfig(at.dir, v2.roster); let c: ParsedConfig; try { c = check.parsed ?? readConfig(at.dir); } catch { return { files: [], refused: check.failures.map(whyNot) }; }
    const { candidates, violations } = await pendingConfig(at.store, at.dir, c), files = [];
    for (const x of candidates.filter((y) => !others(y.file, at.own))) files.push({ file: x.file, words: fileInWords(x.file), first: x.last === undefined, lines: lines(x.last ? ((await fileHistory(at.store, x.file)).at(-1)?.content ?? "") : "", x.content) });
    return { files, refused: [...check.failures, ...violations].map(whyNot) };
  }

  // ── roles, for reading ──
  async role(id: string, role: string): Promise<object> {
    const at = this.at(id), c = this.config(at), r = c.roles.get(role); if (!r) throw new Fault(404, "there is no such role");
    const past = existsSync(join(at.store, STORE_FILE)) ? await fileHistory(at.store, r.file) : [], body = (s: string): string => s.replace(/^---\n[^]*?\n---\n?/, "").trim(), here = body(readFileSync(join(at.dir, r.file), "utf8")), m = roleModel(c, at.own, role), tools = Array.isArray(r.tools) ? r.tools.map(String) : [];
    const recorded = past.at(-1), inUse = recorded === undefined || body(recorded.content) === here, before = inUse ? past.at(-2) : recorded, checked = m.model === null ? undefined : (await latestModelCheckedEvents(at.store)).get(m.model), can = (checked?.data as { capabilities?: Record<string, unknown> } | undefined)?.capabilities;
    return { role, name: named(role), judge: r.kind === "judge", gate: typeof r.judgesGate === "string" ? gateName(r.judgesGate) : null, tools: tools.map((t) => TOOLS[t] ?? t.replaceAll("-", " ")), model: m.model === null ? null : modelSaid(c, m.model), tier: m.tier, own: m.own, file: r.file, folder: at.dir, version: String(r.version ?? ""), text: here, words: here.split(/\s+/).filter(Boolean).length, past: past.map((v) => ({ seq: v.event.seq, version: String((v.event.data as { toVersion?: unknown }).toVersion ?? ""), at: Date.parse(v.event.time), by: v.event.actor.replace(/^human@/, "") })).reverse().slice(0, 30), kilns: this.kilns(at, role), inUse, before: before ? { version: String((before.event.data as { toVersion?: unknown }).toVersion ?? ""), at: Date.parse(before.event.time), lines: lines(body(before.content), here) } : null, checked: checked && can ? { at: Date.parse(checked.time), says: canDo(can) } : null, closed: at.closed };
  }

  /** How it differs from the file that KILN delivers now. Null: it does not, or KILN has none. */
  private kilns(at: At, role: string): { version: number; newer: boolean; says: string; lines: ReturnType<typeof lines> } | null {
    const n = shippedRoles().includes(role) ? roleNews(at.dir).find((x) => x.role === role) : undefined; if (!n) return null;
    return { version: n.kilns, newer: n.newer, says: n.newer ? newsInWords(n) : "You have changed this file.", lines: lines(readFileSync(join(at.dir, "agents", `${role}.md`), "utf8"), shippedRole(role)) };
  }

  // ── what a person changes ──
  /** r63 T046: the instructions of a role in a person's own words, or the file as KILN has it now. What a role may do stands in the head of the file, and only the second changes that. */
  private async words(a: Fields, act: "role-text" | "role-take"): Promise<object> {
    only(a, act === "role-text" ? ["factory", "role", "text"] : ["factory", "role"]); const at = this.open(a), c = this.config(at), role = text(a, "role", 100, true, "choose a role")!, r = c.roles.get(role); if (!r) throw new Fault(404, "there is no such role", { stale: true });
    const path = join(at.dir, r.file), was = readFileSync(path, "utf8"), head = /^---\n[^]*?\n---\n?/.exec(was)?.[0]; if (head === undefined) throw new Fault(422, `${r.file} cannot be read`);
    const last = Number(((await fileHistory(at.store, r.file)).at(-1)?.event.data as { toVersion?: unknown } | undefined)?.toVersion ?? 0), next = Math.max(versionIn(was), last) + 1, raise = (t: string, n: number): string => t.replace(/^version:.*$/m, `version: ${n}`); let now: string;
    if (act === "role-take") { if (!this.kilns(at, role)) throw new Fault(422, "this is the file that KILN has: nothing would change", { stale: true }); const k = shippedRole(role); now = versionIn(k) >= next ? k : raise(k, next); }
    else { const said = text(a, "text", 60_000, true, "write what it should do")!.replace(/\r\n/g, "\n").trim(); if (said === was.slice(head.length).trim()) throw new Fault(422, "nothing was changed"); now = raise(head, next) + `${said}\n`; }
    const check = checkConfig(at.dir, v2.roster); if (!check.ok) throw new Fault(422, `Not possible yet. ${whyNotAll(check.failures)}`); const more = await this.also(at, check.parsed!, r.file), beside = this.d.factories().filter((f) => f.id !== at.id && this.at(f.id).dir === at.dir).map((f) => f.name);
    return twice(a, { title: act === "role-take" ? `Take KILN's ${role}.md for ${at.name}?` : `Change what the ${named(role).toLowerCase()} is told, in ${at.name}?`, lines: lines(was, now), says: [...more.says, `It becomes version ${versionIn(now)}, and holds from the next step on. The version before it stays in the record.`, ...(beside.length > 0 ? [`${list(beside)} ${beside.length === 1 ? "uses" : "use"} the same file. There it waits until you say that it is used.`] : [])] }, [at.own, at.dir, was, now, more.of], async () => {
      writeFileSync(path, now); let out; try { out = await applyHere(at.store, at.dir, this.d.me()); } catch (e) { writeFileSync(path, was); throw e; }
      if ("refused" in out && !out.applied?.length) writeFileSync(path, was); const files = did(out); this.d.changed?.(); return { done: act, files, version: versionIn(now) };
    });
  }
  private async change_(a: Fields): Promise<object> {
    only(a, ["factory", "profile", "budgetUsd", "features", "send", "models", "clear"]); const at = this.open(a), c = this.config(at), was = c.factories.get(at.own), patch: FactorySettingsPatch = {};
    const map = (name: string): [string, unknown][] => { const v = a[name]; if (v === undefined) return []; if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Fault(400, `${name} is not readable`, { field: name }); return Object.entries(v); };
    if (a.profile !== undefined) { if (typeof a.profile !== "string" || !Object.hasOwn(PROFILES, a.profile)) throw new Fault(400, "choose where models may run", { field: "profile" }); if (a.profile !== (was?.profile ?? "local-only")) patch.profile = a.profile; }
    const amount = (v: unknown, field: string): number => { if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > 1e6) throw new Fault(400, "a budget is an amount in dollars, more than zero", { field }); return v; };
    const budget = { ...((was?.budget ?? {}) as Record<string, unknown>) }, rows = { ...((budget.rows ?? {}) as Record<string, unknown>) };
    if (a.budgetUsd === null) delete budget.factory_usd; else if (a.budgetUsd !== undefined) budget.factory_usd = amount(a.budgetUsd, "budgetUsd");
    for (const [feature, usd] of map("features")) { if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(feature)) throw new Fault(400, "write the feature as it is named in its record", { field: "features" }); if (usd === null) delete rows[feature]; else rows[feature] = amount(usd, "features"); }
    if (a.budgetUsd !== undefined || a.features !== undefined) { if (Object.keys(rows).length > 0) budget.rows = rows; else delete budget.rows; patch.budget = Object.keys(budget).length > 0 ? budget : null; }
    if (a.clear !== undefined && typeof a.clear !== "boolean") throw new Fault(400, "say whether the rules go too");
    if (a.clear === true) { if (a.profile !== "local-only" || a.send !== undefined || a.models !== undefined) throw new Fault(400, "the rules go only when models may run on this machine alone"); patch.egress = null; patch.tierOverrides = null; }
    let rules = rulesOf(was); for (const [kind, may] of map("send")) { if (!Object.hasOwn(KINDS, kind) || typeof may !== "boolean") throw new Fault(400, "say what may go, or may not", { field: "send" }); rules = withRule(rules, kind, "remote", may); }
    if (a.send !== undefined && rules !== rulesOf(was) && JSON.stringify(rules) !== JSON.stringify(rulesOf(was))) patch.egress = { ...((was?.egress ?? {}) as object), rules };
    const tiers = { ...((was?.tierOverrides ?? {}) as Record<string, unknown>) }; for (const [role, tier] of map("models")) { if (!c.roles.has(role)) throw new Fault(400, "there is no such role", { field: "models" }); if (tier === null) delete tiers[role]; else if (typeof tier !== "string" || ![...c.models.values()].some((m) => m.tier === tier)) throw new Fault(400, "there is no such model", { field: "models" }); else tiers[role] = tier; }
    if (a.models !== undefined) patch.tierOverrides = Object.keys(tiers).length > 0 ? tiers : null;
    const now = mergedFactorySettings(c, at.own, patch), said = differences(was, now); if (said.length === 0) throw new Fault(422, "this is how it is already: nothing would change");
    const check = checkConfig(at.dir, v2.roster, { factoryId: at.own, file: now }); if (!check.ok) throw new Fault(422, `Not possible. ${whyNotAll(check.failures)}`);
    const more = await this.also(at, check.parsed!, `factories/${at.own}.yaml`);
    return twice(a, { title: `Look at it once more. From the next step on, in ${at.name}:`, changes: said, says: [...more.says, "The step that runs now is not touched, and a feature that has begun keeps the models it began with.", `The file factories/${at.own}.yaml is changed. You can edit it yourself as well.`] }, [at.own, at.dir, was ?? null, now, more.of], async () => { const files = did(await changeSettings(at.store, at.dir, at.own, patch, this.d.me())); this.d.changed?.(); return { done: "change", files }; });
  }
  /** Recording takes in everything that is different on disk. So a person hears of the rest too. */
  private async also(at: At, c: ParsedConfig, but?: string): Promise<{ says: string[]; of: string[]; files: string[] }> {
    const { candidates, violations } = await pendingConfig(at.store, at.dir, c); if (violations.length > 0) throw new Fault(422, `Not possible yet. ${whyNotAll(violations)}`);
    const rest = candidates.filter((x) => x.file !== but), known = rest.filter((x) => x.last !== undefined && !others(x.file, at.own)); // a file that the record never named is in use as it is
    return { files: rest.map((x) => x.file), of: rest.map((x) => `${x.file}:${x.afterDigest}`), says: known.length > 0 && but ? [`These were changed on disk too, and come into use with it: ${list(known.map((x) => x.file))}.`] : [] };
  }
  private async use(a: Fields): Promise<object> {
    only(a, ["factory"]); const at = this.open(a), check = checkConfig(at.dir, v2.roster); if (!check.ok) throw new Fault(422, `They cannot be used. ${whyNotAll(check.failures)}`);
    const all = await this.also(at, check.parsed!); if (all.files.length === 0) throw new Fault(422, "the settings on disk are in use already", { stale: true });
    return twice(a, { title: `Use the settings on disk in ${at.name}?`, says: [`Changed: ${list(all.files)}.`, "They were checked, and nothing is wrong with them. They hold from the next step on."] }, [at.own, at.dir, all.of], async () => { const files = did(await applyHere(at.store, at.dir, this.d.me())); this.d.changed?.(); return { done: "use", files }; });
  }
  private async tryModel(a: Fields): Promise<object> {
    only(a, ["factory", "model"]); const at = this.open(a), c = this.config(at), id = text(a, "model", 200, true, "choose a model")!; if (!c.models.has(id)) throw new Fault(404, "there is no such model in the settings", { stale: true });
    const model = c.models.get(id)!, first = Array.isArray(model.providers) ? (model.providers[0] as { name?: unknown } | undefined)?.name : model.provider, asked = c.providers.get(String(first)); let host = ""; try { host = new URL(String(asked?.endpoint)).host; } catch { /* a vendor whose address KILN knows by itself */ }
    const m = modelSaid(c, id), go = async (): Promise<object> => {
      try { const x = await checkModel(at.store, at.dir, id, this.d.me()); this.d.changed?.(); return { done: "try", model: id, at: Date.now(), says: canDo(x.capabilities as unknown as Record<string, unknown>) }; }
      catch (e) { if (!(e instanceof ModelCheckError)) throw e; throw new Fault(e.code === "model-check-refused" ? 503 : 422, TRIED[e.code]?.(id) ?? e.message); }
    };
    return m.left ? twice(a, { title: `Try ${id} now?`, says: ["KILN sends it two short questions of its own, and nothing of your work.", ...(host ? [`They go to ${host}, with the key that is set for it.`] : [])], model: m }, [at.own, id, m, model, asked ?? null], go) : go();
  }
  private async concept(a: Fields): Promise<object> {
    only(a, ["factory", "research", "model", "local", "onlyHere"]); const at = this.open(a), c = this.config(at), research = text(a, "research", 10, false), model = text(a, "model", 200, false);
    if (research !== undefined && !["off", "named", "search"].includes(research)) throw new Fault(400, "choose what research may read", { field: "research" }); for (const x of ["local", "onlyHere"]) if (a[x] !== undefined && typeof a[x] !== "boolean") throw new Fault(400, `${x} is yes or no`); if (model !== undefined && a.local === true) throw new Fault(400, "choose one model"); if (research === undefined && model === undefined && a.local !== true) throw new Fault(422, "nothing would change");
    const w: SetupWishes = { factoryId: at.own, store: at.store, configDir: at.dir, by: this.d.me(), at: "", ...(research ? { research } : {}), ...(model ? { model } : {}), ...(a.local === true ? { local: true } : {}), thisFactoryOnly: a.onlyHere === true };
    let plan; try { plan = planSetup(w); } catch (e) { throw new Fault(422, `Not possible. ${(e as Error).message}`); }
    const now = mergedFactorySettings(c, at.own, { profile: plan.settings.profile ?? null, egress: plan.settings.egress ?? null, budget: plan.settings.budget ?? null, tierOverrides: plan.settings.tierOverrides ?? null }), { check, added } = trySetup(w, plan); if (!check.ok) throw new Fault(422, `Not possible. ${whyNotAll(check.failures)}`);
    const more = await this.also(at, c, `factories/${at.own}.yaml`), READS: Record<string, string> = { off: "nothing outside this machine", named: "only pages you name, and links in them", search: "the public web, by search" };
    return twice(a, { title: `For concepts in ${at.name}, from the next conversation on:`, changes: differences(c.factories.get(at.own), now).filter((x) => !x.what.startsWith("Rules for")), says: [...(research ? [`Research may read ${READS[research]}.`] : []), ...plan.toConfirm.flatMap((t) => t.split("\n")).map((t) => t.replace(/ \(to leave them as they are: --this-factory-only\)/, "").trim()).filter((t) => t !== ""), ...(added.length > 0 ? [`KILN adds the instructions of these roles to your settings: ${list(added.map((r) => r.replaceAll("-", " ")))}.`] : []), ...more.says] }, [at.own, at.dir, now, plan.firstSearch, plan.makeDefault, added, more.of], async () => {
      const client = await connect(channelSocketPath(at.store)).catch(() => null); try { const x = await settleSetup({ ...w, ...(client ? { client: client as NonNullable<SetupWishes["client"]> } : {}), ...(this.d.env ? { env: this.d.env } : {}) }, plan); this.d.changed?.(); return { done: "concepts", model: x.model, noKey: x.noKey ? x.source!.credentialEnv : null }; } catch (e) { throw e instanceof Fault ? e : new Fault(422, `Not done: ${(e as Error).message}`); } finally { client?.close(); }
    });
  }
  /** r36: traces. They are not of the settings that a team can share, so no file of the settings changes. */
  private async traces(a: Fields, act: "traces" | "traces-again" | "tools-kept"): Promise<object> {
    only(a, act === "traces" ? ["factory", "address", "off"] : act === "tools-kept" ? ["factory", "days"] : ["factory"]); const at = this.open(a), o: TracesAt = { own: at.own, store: at.store, hostDir: this.d.hostDir, name: at.name, me: this.d.me() }, address = text(a, "address", 200, false); if (a.off !== undefined && a.off !== true) throw new Fault(400, "off is yes, or is not there");
    const r = act === "traces" ? await send(o, { ...(address === undefined ? {} : { address }), ...(a.off === true ? { off: true } : {}), confirmed: a.confirmed }) : act === "tools-kept" ? await keep(o, { days: a.days, confirmed: a.confirmed }) : await again(o, this.d.exporter); if ("done" in r) this.d.changed?.(); return r;
  }
  async act(a: Fields): Promise<object> {
    switch (a.act) { case "traces": case "traces-again": case "tools-kept": return this.traces(a, a.act); case "courses-kept": { only(a, ["factory", "days"]); const at = this.open(a), r = await keepCourses({ own: at.own, name: at.name, hostDir: this.d.hostDir, me: this.d.me() }, { days: a.days, confirmed: a.confirmed }); if ("done" in r) this.d.changed?.(); return r; } case "role-add": return this.addRoles(a); case "role-text": case "role-take": return this.words(a, a.act); case "change": return this.change_(a); case "use": return this.use(a); case "try": return this.tryModel(a); case "concepts": return this.concept(a); default: throw new Fault(400, "KILN does not know this here"); }
  }
  routes(): Route[] {
    return [look("/policy", (q) => this.page(query(q, "factory"))), look("/policy/disk", (q) => this.waiting(query(q, "factory"))), look("/policy/change", (q) => this.change(query(q, "factory"), Number(query(q, "seq")))), look("/policy/flows", (q) => { const at = this.at(query(q, "factory")); return flowsOf(at.dir, inFolder(at.dir, this.d.configDir, this.d.factories())); }), look("/policy/role", (q) => this.role(query(q, "factory"), query(q, "role"))), act("/policy/act", (a) => this.act(a))];
  }
}
const TOOLS: Record<string, string> = { "read-file": "read files", "write-file": "write files", "edit-file": "change a place in a file", "list-files": "see which files there are", "find-in-files": "search in the files", "run-command": "run commands in its own folder", "change-file": "change files", "list-sources": "see which sources there are", "read-source": "read a source: a page, a note or a file of the code", "search-sources": "search in the sources", "read-web": "read pages of the web, when research allows it", "submit-verdict": "say what it thinks of the work" };
const TRIED: Record<string, (id: string) => string> = {
  "model-unreachable": (id) => `${id} did not answer. Is its server running, and is its key set where KILN was started?`,
  "model-not-catalogued": (id) => `${id} is not known to the version of KILN's model library that is installed`,
  "model-check-refused": (id) => `${id} answered, but the answer could not be recorded. Try it again`,
};
const blockedWhy = (reason: string): string => (/secret-shaped/.test(reason) ? "It held something that looks like a password or a key" : /category "([a-z]+)"/.test(reason) ? `It held ${KINDS[/category "([a-z]+)"/.exec(reason)![1]!] ?? "something"}, and no rule allows that to go there` : "The settings do not allow it");
const canDo = (c: Record<string, unknown>): string => `${c.toolCalling === true ? "it can use tools" : "it cannot use tools"}, ${c.streaming === true ? "answers piece by piece" : "does not answer piece by piece"}, and reads up to ${Number(c.contextWindow).toLocaleString("en")} tokens at once`;
