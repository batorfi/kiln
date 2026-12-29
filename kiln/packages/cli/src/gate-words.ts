// r61 T018 (FR-021, FR-022): the ten parts of a gate brief as blocks that a page shows as they are. What KILN knows by a key, a path or a code is said in words here; what a person, a model or the code wrote is passed on as text and never as markup.
// It says what is there and what is missing, and recommends nothing.
import { roleSaid } from "#contracts/flow/work.ts";
import type { Begins, SpendState } from "#durable/types.ts";
import type { FindingPlace } from "#durable/types.ts";
import type { Shown } from "./place-service.ts";
import type { FlowDefinition, GateDefinition } from "#contracts/flow/types.ts";
import type { ConceptContext, GateMarks } from "#durable/concept/brief.ts";
import type { ConceptEvidence } from "#durable/concept/coverage.ts";
import { gateName, inWords, MOVED, whoIs } from "#server/in-words.ts";
import type { FeatureRecord, GateLine } from "#server/records.ts";
import { inPlain } from "#bench/spike/command.ts";
import { shortId } from "./brief-text.ts";
import type { EvidenceView } from "./candidate-service.ts";
import type { ForGate } from "./gate-links.ts";
import type { Beginning, RoadmapEvidence } from "./roadmap-evidence.ts";

/** `to`: an address inside the factory's pages. */
/** r44: `named` and `paths` are what the brief says; `gate-service.ts` makes `places` of them, which a page can open. */
export interface Item { text: string; meta?: string; more?: string[]; to?: string; named?: FindingPlace[]; paths?: string[]; places?: (Shown | { missing: string })[]; pill?: { kind: "ok" | "wait" | "danger" | "info" | "neutral"; word: string } }
export type Block =
  | { kind: "say"; text: string; strong?: true } | { kind: "note"; text: string } | { kind: "title"; text: string } | { kind: "missing"; text: string }
  | { kind: "facts"; rows: [string, string][] } | { kind: "items"; items: Item[] } | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "rail"; gates: RailGate[] } | { kind: "quote"; title: string; text: string };
export interface RailGate { name: string; state: "done" | "now" | "next" | "out" | "back"; say: string }
export interface Part { n: number; title: string; blocks: Block[] }

const NONE = "not yet available", day = (at: number | string): string => new Date(at).toISOString().slice(0, 10), t = (x: unknown): string => inPlain(String(x)).text.replace(/\s+/g, " ").trim(), one = (n: number, w: string, many = `${w}s`): string => `${n} ${n === 1 ? w : many}`;
const has = (x: unknown): boolean => x !== undefined && x !== null && x !== NONE && !(Array.isArray(x) && x.length === 0);
const knowledge = (ref: string): string => (ref.startsWith("shared/") ? "bench#/" : "knowledge#") + ref.split("/").map(encodeURIComponent).join("/");
const pageTo = (page: string): string => { const base = /^(factory|workshop|team):/.exec(page)?.[1] ?? "factory"; return knowledge(`${base}/${page.replace(/^[a-z]+:/, "").replace(/^pages\//, "").replace(/\.md$/, "")}`); };
const evidenceItem = (e: Pick<EvidenceView, "ref" | "title" | "says" | "labels" | "flags"> & { why?: string }): Item => ({ text: t(e.title), to: knowledge(e.ref), meta: e.labels || "the page is gone", more: [t(e.says), ...e.flags, ...(e.why ? [`It does not count towards “ready”: ${e.why}`] : [])] });

/** Where a feature is. `at`: the gate that waits, or that is worked on. */
export function railOf(flow: FlowDefinition, gates: readonly GateLine[], at: string | null): RailGate[] {
  const here = flow.gates.findIndex((g) => g.key === at);
  return flow.gates.map((g, i): RailGate => {
    const last = gates.findLast((x) => x.gateKey === g.key), name = g.name;
    if (last?.state === "does not apply") return { name, state: "out", say: "does not apply" };
    if (last?.state === "left out") return { name, state: "out", say: "left out for a small change" };
    if (g.key === at) return { name, state: "now", say: last && last.round > 1 ? `now, round ${last.round}` : "now" };
    if (!last && g.key === "gate0" && here > 0) return { name, state: "done", say: "approved: it began this feature" }; // r63: that was the factory's own gate
    if (here >= 0 && i > here) return last ? { name, state: "back", say: "is crossed again" } : { name, state: "next", say: "not yet" };
    return last?.state === "decided" && last.move === "approved" ? { name, state: "done", say: `approved by ${last.by}` } : { name, state: "next", say: "not yet" };
  });
}

const LOOKS_AT_CODE = new Set(["code-reviewer", "ui-reviewer", "verifier"]);
/** r44 T014 (FR-006, design 1): a finding never hides that its place is missing or wrong. */
export function notThere(p: FindingPlace): string {
  const at = `The judge named ${t(p.file)}${p.from > 0 ? `:${p.from}` : ""}.`;
  return p.found === undefined ? `${at} KILN could not look there.` : p.why === "no line" ? `${at} The file has ${one(p.lines ?? 0, "line")}, so KILN does not open it.` : `${at} There is no such file in the judged code, so KILN does not open it.`;
}
/** Of the findings, how many KILN can show in the code. Null: nobody named a place, or this judge does not look at code. */
export function placedIn(v: any, who: string | null): string | null {
  if (!has(v?.findings) || (!LOOKS_AT_CODE.has(who ?? "") && !v.findings.some((f: any) => f.places))) return null;
  const n = v.findings.filter((f: any) => f.places?.some((p: FindingPlace) => p.found)).length, all = v.findings.length;
  return `It has ${one(all, "finding")}. ${n === all ? `KILN found the place${all === 1 ? "" : "s"} in the judged code.` : n === 0 ? `KILN has no place in the code for ${all === 1 ? "it" : "any of them"}.` : `For ${n} of them KILN found the place in the judged code.`}`;
}
/** `counted`: each objection stands beside this with its number and its answer. */
function judged(v: any, who: string | null, counted = false): Block[] {
  if (!who) return [{ kind: "note", text: "No judge looks at this gate." }];
  const by = roleSaid(who);
  if (!v) return [{ kind: "missing", text: `The ${by} has not said anything about this round.` }];
  const out: Block[] = [{ kind: "say", text: v.verdict === "objection" ? `The ${by} objects.` : `The ${by} has no objection.`, strong: true }, ...(v.note ? [{ kind: "say", text: t(v.note) } as const] : [])];
  if (v.basisNamed !== undefined && !v.findings) out.push({ kind: "note", text: "The judge did not say what its findings rest on." });
  const placed = placedIn(v, who); if (placed) out.push({ kind: "say", text: placed });
  if (has(v.findings) && !counted) out.push({ kind: "items", items: v.findings.map((f: any): Item => ({ text: t(f.text), meta: `rests on: ${f.basis.join(", ")}`, ...(f.places ? { named: f.places } : placed ? { places: [{ missing: "The judge named no place." }] } : {}), ...(f.restsOnlyOnBackground ? { more: ["Only on a concept, which is background: the work is not measured against it"] } : {}) })) });
  return out;
}
const READY = { ready: ["ok", "Ready"], thin: ["wait", "Thin"], unknown: ["neutral", "Unknown"] } as const;
function planned(e: RoadmapEvidence | { problem: string }): Block[] {
  if ("problem" in e) return [{ kind: "missing", text: `${e.problem}. This stops no decision.` }];
  return [
    { kind: "title", text: "What speaks for the planned features" },
    ...(e.features.length === 0 ? [{ kind: "note", text: "No planned feature waits." } as const] : [{ kind: "items", items: e.features.map((x): Item => { const [kind, word] = READY[x.readiness.word as keyof typeof READY] ?? READY.unknown; return { text: t(x.name), pill: { kind, word }, more: [x.readiness.because, t(x.from), ...x.evidence.map((y) => `${t(y.title)}: ${t(y.says)}`), ...x.assumptions.filter((a) => !a.proven).map((a) => `Unproven: ${t(a.text)}`), ...(x.evidence.some((y) => y.spike) ? ["The spike’s code is not taken over."] : [])] }; }) } as const]),
    { kind: "title", text: e.learned.since === null ? "Learned so far. This gate was never approved" : `Learned since your last approval, on ${day(e.learned.since)}` },
    e.learned.pages.length === 0 ? { kind: "note", text: "Nothing." } : { kind: "items", items: e.learned.pages.map((p) => ({ text: t(p.title), to: knowledge(p.ref), meta: `${p.labels}, ${day(p.at)}` })) }, ...(e.learned.more > 0 ? [{ kind: "note", text: `And ${e.learned.more} more.` } as const] : []),
    ...(e.corrections.length > 0 ? [{ kind: "title", text: "Speaks against a planned feature" } as const, { kind: "items", items: e.corrections.map((c): Item => ({ text: t(c.name), to: knowledge(c.ref), meta: `${t(c.title)}, marked by ${t(c.by)} on ${day(c.at)}`, more: [t(c.why), "The roadmap has not changed."] })) } as const] : []),
    { kind: "note", text: e.note },
  ];
}
function besideConcept(e: ConceptEvidence & Partial<GateMarks>): Block[] {
  if (e.offered) return [{ kind: "note", text: "This codebase has no concept set that rows can point to. Nothing here waits for it." }];
  const row = (id: string): string => t(e.rows[id] ?? shortId(id)), c = e.coverage, list = (x: string[]): string => x.join(", ") || "none";
  return [
    { kind: "title", text: "The roadmap beside the concept" }, ...(e.missing.length > 0 ? [{ kind: "say", text: `Not approved yet, and needed before the first feature: ${e.missing.join(", ")}.` } as const] : []),
    ...(!c ? [{ kind: "note", text: "There is no approved PRD, so nothing can be compared with the roadmap." } as const] : [
      { kind: "facts", rows: [["Requirements with a row", c.covered.map((x) => `${x.id} (${x.rows.map(row).join(", ")})`).join(", ") || "none"], ["Requirements with no row", list(c.uncovered)], ["Deferred", c.deferred.map((x) => `${x.id}: ${t(x.reason)}`).join("; ") || "none"], ["Rows that serve no requirement", list(c.rowsServingNone.map(row))], ...(c.gone.length > 0 ? [["Rows that name a requirement which is gone", c.gone.map((x) => `${row(x.rowId)}: ${x.ids.join(", ")}`).join("; ")] as [string, string]] : [])] } as const]),
    ...(e.changed?.length ? [{ kind: "say", text: `Changed since you last approved here: ${e.changed.map((x) => (x.from > 0 ? `${x.id}, version ${x.from} to ${x.to}` : `${x.id}, new`)).join("; ")}.` } as const, ...(e.marked?.length ? [{ kind: "items", items: e.marked.map((r): Item => ({ text: row(r.rowId), meta: "look at it again", more: r.because.map((b) => `${b.concept} is at version ${b.version} (${b.requirements.join(", ")})`) })) } as const] : [{ kind: "note", text: "No waiting row rests on what changed." } as const])] : []),
    { kind: "note", text: "None of this stops a decision." },
  ];
}
function background(c: ConceptContext): Block[] {
  const name = (id: string): string => (id === "prd" ? "PRD" : id);
  return [
    { kind: "title", text: "What this product is meant to be" }, { kind: "note", text: `${c.note}${c.pinned ? "" : " This feature was admitted before versions were recorded: these are the ones in force now."}${c.source === "team" ? " It is the team’s concept set." : ""}` },
    ...(c.missing.length > 0 ? [{ kind: "say", text: `Linked, but never approved: ${c.missing.join(", ")}.` } as const] : []),
    ...(c.requirements.length > 0 ? [{ kind: "items", items: c.requirements.map((r) => ({ text: t(r.text), meta: `${r.id}, ${r.priority}` })) } as const] : []),
    ...(c.concepts.some((x) => x.id !== "prd") ? [{ kind: "items", items: c.concepts.filter((x) => x.id !== "prd").map((x): Item => ({ text: t(x.title), to: `concepts#/c/${encodeURIComponent(x.id)}`, meta: `version ${x.version}, ${x.status}, ${x.labels}`, more: [t(x.problem ?? x.sentence)] })) } as const] : []),
    ...c.newer.map((n) => ({ kind: "say", text: `Newer: ${name(n.id)} is at version ${n.to}${n.from > 0 ? `, and this feature has ${n.from}` : ""}. ${n.changed}. The feature keeps its version until a person decides otherwise.` }) as const),
    ...(c.differences ?? []).map((d) => ({ kind: "say", text: `Merged code differs from ${d.concepts.map(name).join(", ")}. It was inferred, and nobody has decided about it yet.` }) as const),
    ...c.adopted.map((a) => ({ kind: "say", text: `${whoIs(a.by)} took over ${name(a.id)} version ${a.to} in place of ${a.from}: ${t(a.reason)}` }) as const),
  ];
}
const STATE_OF: Record<string, NonNullable<Item["pill"]>> = { pass: { kind: "ok", word: "Passed" }, passed: { kind: "ok", word: "Passed" }, approve: { kind: "ok", word: "Approved" }, fail: { kind: "danger", word: "Failed" }, failed: { kind: "danger", word: "Failed" }, pending: { kind: "wait", word: "Still runs" }, settled: { kind: "ok", word: "Done" }, running: { kind: "info", word: "Runs" }, queued: { kind: "neutral", word: "Waits its turn" }, aborted: { kind: "neutral", word: "Ended" } };
const pill = (s: string): NonNullable<Item["pill"]> => STATE_OF[s] ?? { kind: "neutral", word: s };

/** What is evidence at this gate and is not said elsewhere. Everything that is known by a name is here; the test holds this to what a brief can carry. */
function proof(e: Record<string, any>, def: GateDefinition, me: string): { blocks: Block[]; missing: string[] } {
  const blocks: Block[] = [], missing: string[] = [], title = (text: string): void => { blocks.push({ kind: "title", text }); }, items = (x: Item[]): void => { blocks.push({ kind: "items", items: x }); };
  const each: Record<string, (v: any) => void> = {
    verdicts: (v) => blocks.push({ kind: "say", text: `KILN verified ${one(v.length, "time")}: ${v.map((x: string) => (x === "pass" ? "it passed" : "it failed")).join(", then ")}.` }),
    granted: (v) => { title("Evidence you asked for"); items(v.map((g: any): Item => ({ text: `Asked for by ${whoIs(g.requestedBy, me)} on ${day(g.requestedAt)}`, meta: g.cost?.model ? `model: ${g.cost.model}` : undefined, pill: g.result ? pill(g.result.status === "completed" ? "settled" : g.result.status) : pill("running"), ...(g.result?.outcome ? { more: [...(g.result.outcome.verdict ? [g.result.outcome.verdict === "approve" ? "No objection" : "An objection"] : []), ...(g.result.outcome.note ? [t(g.result.outcome.note)] : []), ...(g.result.outcome.results ?? []).map(t)] } : {}) }))); },
    comparison: (v) => blocks.push({ kind: "facts", rows: [["The approved design is judged by", roleSaid(v.approvedBy ?? "nobody")], ["What was built is checked by", (v.builtCheckedBy ?? "nobody").replace(/-/g, " ")]] }),
    proposal: (v) => blocks.push({ kind: "say", text: `The latest version of the roadmap that passed its check has ${one(v.rowIds.length, "row")}.` }),
    coverage: (v) => { const open = v.filter((j: any) => j.coveredBy.length === 0).length; blocks.push({ kind: "say", text: `${one(v.length, "journey")} in the journey map, ${open === 0 ? "each with a row" : `${open} with no row`}.` }); },
    teamRoadmap: (v) => { title("The team’s roadmap"); items(v.map((r: any): Item => ({ text: t(r.short), ...(r.owner ? { meta: `taken by ${t(r.owner)}` } : {}) }))); },
    productBrief: (v) => blocks.push({ kind: "facts", rows: [["Product brief", v.approvedBy ? `approved by ${whoIs(v.approvedBy, me)}` : "written, not approved"], ["The product has an interface", v.hasInterface ? "yes" : "no"]] }),
    openChoices: (v) => { if (v.open.length > 0) { title("Technology choices that are still open"); items(v.open.map((c: any) => ({ text: t(c.title) }))); } if (v.decided.length > 0) blocks.push({ kind: "note", text: `${one(v.decided.length, "technology choice")} ${v.decided.length === 1 ? "is" : "are"} decided.` }); },
    cleanClone: (v) => { title("Built from a clean copy of the code"); items([{ text: v.result === "pass" ? "It builds and its checks pass" : "It does not build, or a check fails", pill: pill(v.result), ...(v.verifiedAt ? { meta: day(v.verifiedAt) } : {}), more: v.steps.map((s: any) => t(typeof s === "string" ? s : `${s.name ?? s.command ?? "a step"}: ${s.exitCode === 0 || s.ok === true ? "passed" : "failed"}`)) }]); },
    decisions: (v) => { title("Technology decisions"); items(v.map((d: any): Item => ({ text: t(d.choice), to: pageTo(d.pagePath), meta: [d.status === "current" ? "in force" : d.status, d.labels].filter(Boolean).join(", ") }))); },
    addsToKnowledge: (v) => {
      const l = v.pageLabels ?? {}; if (v.pages.length > 0) { title("What this feature added to the knowledge base"); items(v.pages.map((p: any): Item => ({ text: p.page.replace(/^[a-z]+:/, "").replace(/^pages\//, "").replace(/\.md$/, ""), to: pageTo(p.page), meta: [p.type, l[p.page]].filter(Boolean).join(", "), ...(p.openFindings.length > 0 ? { more: p.openFindings.map((f: string) => `Open: ${t(f)}`) } : {}) }))); }
      if (v.queries.length > 0) blocks.push({ kind: "note", text: `${one(v.queries.length, "question")} asked of the knowledge base for this feature.` });
      if (v.workshopNewerVersionExists) blocks.push({ kind: "say", text: "The workshop’s knowledge is newer than what this feature was given." }); if (v.teamNewerVersionExists) blocks.push({ kind: "say", text: "The team’s knowledge is newer than what this feature was given." });
      if (v.learnings.length > 0) blocks.push({ kind: "note", text: `${one(v.learnings.length, "learning")} recorded.` });
    },
    rebase: (v) => blocks.push({ kind: "say", text: `Brought up to date with the main branch${v.result || v.outcome ? `: ${t(v.result ?? v.outcome)}` : ""}.`, }),
    baseline: (v) => { const bad = v.tests.filter((x: any) => /fail/.test(String(x.status ?? x.result ?? ""))).length; blocks.push({ kind: "facts", rows: [["Tests before this feature", `${v.tests.length}, of which ${bad} failed already`], ["Warnings of the build before it", String(v.buildWarnings.length)], ["Findings of the style check before it", String(v.lintFindings.length)], ["Areas without tests", v.untestedAreas.map(t).join(", ") || "none known"]] }); },
    territory: (v) => blocks.push({ kind: "facts", rows: [["Where this feature may change code", v.map(t).join(", ")]] }),
    codeOwners: (v) => { title("Who owns the code"); blocks.push({ kind: "table", head: ["Code", "Owners"], rows: v.map((r: any) => [t(r.pattern), r.owners.map(t).join(", ") || "nobody"]) }); },
    sharedPaths: (v) => blocks.push({ kind: "note", text: `Shared files outside its own code: ${v.map(t).join(", ")}.` }),
    claims: (v) => { const live = v.filter((c: any) => !c.releasedAt); if (live.length === 0) return; title("Work that teammates have claimed"); items(live.map((c: any): Item => ({ text: c.paths.map(t).join(", "), paths: c.paths, meta: `${t(c.workshop)}, ${c.kind === "exclusive" ? "for them alone" : "so that others know"}` }))); },
    overlap: (v) => { title("Overlaps with teammates"); items(v.map((o: any): Item => ({ text: o.claim.paths.map(t).join(", "), paths: o.claim.paths, meta: t(o.claim.workshop), pill: o.blocking ? { kind: "danger", word: "Blocks" } : { kind: "wait", word: "Overlaps" } }))); },
    requests: (v) => { title("What you asked teammates for"); items(v.map((r: any): Item => ({ text: `${r.kind === "opinion" ? "An opinion" : "A required review"} of ${whoIs(r.to, me)}`, pill: r.revoked ? { kind: "neutral", word: "Taken back" } : r.decision ? { kind: r.decision === "approve" ? "ok" : "info", word: r.decision === "approve" ? "Approved" : t(r.decision) } : { kind: "wait", word: "No answer yet" }, ...(r.late ? { meta: "came late" } : {}) }))); },
    pullRequest: (v) => blocks.push({ kind: "facts", rows: [["Pull request", t(v.url)], ["Opened", day(v.openedAt)]] }),
    spikeCode: (v) => blocks.push({ kind: "say", text: t(v), strong: true }),
    teammateEdits: (v) => { title("Changes that teammates pushed to it"); items(v.map((x: any): Item => ({ text: t(x.author), meta: `commit ${String(x.commitSha).slice(0, 8)}` }))); },
    ciResult: (v) => { title("Checks of the code host"); items(v.map((c: any): Item => ({ text: t(c.name), pill: pill(c.status) }))); },
    queuePosition: (v) => blocks.push({ kind: "note", text: v === "no-queue" ? "The code host has no merge queue." : `Number ${v.position} of ${v.total} in the merge queue.` }),
    requiredReviews: (v) => { title("Reviews that the team requires"); items(v.map((r: any): Item => ({ text: r.paths.map(t).join(", "), ...(r.reviewer ? { meta: `by ${whoIs(r.reviewer, me)}` } : {}), pill: r.satisfied ? { kind: "ok", word: "Given" } : { kind: "wait", word: "Missing" } }))); },
    teamKnowledgeOffer: (v) => { if (v.pages.length > 0) blocks.push({ kind: "note", text: "The pages of this feature can be offered to the team’s knowledge. Nothing is offered by itself." }); },
  };
  const SAID: Record<string, string> = { proposal: "a roadmap version that passed its check", coverage: "how the rows cover the journeys", teamRoadmap: "a team roadmap", productBrief: "a product brief", cleanClone: "a build from a clean copy", rebase: "bringing it up to date with the main branch", baseline: "how the tests stood before", codeOwners: "who owns the code", claims: "claims of teammates", overlap: "overlaps with teammates", requests: "requests to teammates", pullRequest: "a pull request", ciResult: "checks of the code host", queuePosition: "a merge queue", requiredReviews: "reviews the team requires", teamKnowledgeOffer: "team knowledge", concepts: "a concept set" };
  const ELSEWHERE = new Set(["objections", "begins", "spend", "judgeVerdict", "beganWith", "bench", "conceptContext", "fromFeed", "features", "concepts", /* r66: cards of their own */ "underWay", "meets", /* on this page as settings, or on Models & policy */ "profile", "policy", "budget", "host"]);
  for (const [k, v] of Object.entries(e)) { if (has(v)) { if (ELSEWHERE.has(k)) continue; if (each[k]) each[k]!(v); else blocks.push({ kind: "note", text: `KILN has “${k}” for this gate, and this page has no words for it yet. The terminal shows it.` }); } else if (v === NONE && SAID[k]) missing.push(SAID[k]!); }
  void def; return { blocks, missing };
}

export function partsOf(b: any, o: { flow: FlowDefinition; def: GateDefinition; record: FeatureRecord | null; me: string; name: string; whole?: boolean }): Part[] {
  const e = b.evidence as Record<string, any>, w = (k: string): string => gateName(k, o.flow), begun = e.beganWith as Beginning | { problem: string } | undefined, linked = e.bench as ForGate | { problem: string } | undefined, more = proof(e, o.def, o.me), or = b.orientation;
  const work = new Map<string, { label: string; status: string }>(); for (const s of b.work.steps) work.set(s.unit, s);
  const of = (unit: string) => o.record?.steps.find((s) => String(s.unit) === unit), re = b.risks.recross as { target: string; isTarget: boolean; changedSince: { gate: string }[]; unchanged: boolean } | null, sentBack = o.record?.gates.filter((g) => g.gateId !== b.headline.gateId && g.state !== "waits" && g.note) ?? [];
  const yard: [string, string][] = [["Judge", b.yardstick.judge ? roleSaid(b.yardstick.judge) : "none"], ...(b.yardstick.check ? [["Checked by", roleSaid(b.yardstick.check)] as [string, string]] : []), ...(b.yardstick.charter ? [["Experience charter", b.yardstick.charter === NONE ? "there is none yet" : `version ${b.yardstick.charter.version}`] as [string, string]] : []), ...(b.yardstick.designSystem ? [["Design system", b.yardstick.designSystem === NONE ? "there is none yet" : `version ${b.yardstick.designSystem.version}`] as [string, string]] : [])];
  const begins = o.whole ? (e.begins as Begins | undefined) : undefined, spend = e.spend as SpendState | undefined;
  return [
    ...(begins ? beginning(begins, o.flow) : [
    o.whole ? { n: 1, title: "What this gate is about", blocks: [{ kind: "say", text: "The whole roadmap, before the first feature begins." }] } : { n: 1, title: "Where this feature is", blocks: [{ kind: "rail", gates: railOf(o.flow, o.record?.gates ?? [], o.def.key) }, ...(or.triage?.reasoning ? [{ kind: "note", text: `Gates were left out because it is small: ${t(or.triage.reasoning)}` } as const] : [])] },
    { n: 2, title: "The decision", blocks: [{ kind: "say", text: b.decision.question ?? w(o.def.key), strong: true }, ...(or.round > 1 ? [{ kind: "say", text: `This is round ${or.round} at this gate.` } as const] : [])] },
    { n: 3, title: "The work", blocks: [...(work.size === 0 ? [{ kind: "note", text: "No step has worked on this since the gate opened." } as const] : [{ kind: "items", items: [...work].map(([u, s]): Item => { const x = of(u); return { text: inWords(s.label, o.flow), pill: pill(s.status), ...(x?.model ? { meta: `model: ${x.model}` } : {}), ...(x?.reason ? { more: [t(x.reason)] } : {}) }; }) } as const]), ...(o.record && work.size < o.record.steps.length ? [{ kind: "note", text: `${one(o.record.steps.length, "step")} in this feature so far. They are on the page of the feature.` } as const] : [])] },
    ]),
    { n: 4, title: "What it is measured against", blocks: [{ kind: "facts", rows: yard }, ...(e.conceptContext ? background(e.conceptContext) : [])] },
    { n: 5, title: o.def.judge ? "The evidence: what the judge found" : "The evidence", blocks: [...judged(e.judgeVerdict, o.def.judge ?? null, (e.objections?.here ?? []).length > 0),
      ...(begun ? [{ kind: "title", text: "It began with a spike" } as const, ...("problem" in begun ? [{ kind: "missing", text: `${begun.problem}. This stops no decision.` } as const] : [{ kind: "items", items: begun.reports.map(evidenceItem) } as const, { kind: "note", text: begun.note } as const])] : []),
      ...(linked ? ("problem" in linked ? [{ kind: "missing", text: `${linked.problem}. This stops no decision.` } as const] : linked.linked.length + linked.look.length === 0 ? [] : [{ kind: "title", text: "From the bench, for this gate" } as const, ...(linked.linked.length > 0 ? [{ kind: "items", items: linked.linked.map((p) => evidenceItem(p)) } as const] : []), ...(linked.look.length > 0 ? [{ kind: "items", items: linked.look.map((x): Item => ({ text: t(x.text), meta: x.why, ...(x.ref ? { to: knowledge(x.ref) } : {}) })) } as const, { kind: "note", text: linked.note } as const] : [])]) : []),
      ...more.blocks, ...(e.features ? planned(e.features) : []), ...(has(e.concepts) ? besideConcept(e.concepts) : []),
      ...(has(e.fromFeed) ? [{ kind: "title", text: "From the Feed" } as const, ...e.fromFeed.flatMap((f: any): Block[] => [{ kind: "note", text: `Put here by ${whoIs(f.attachedBy, o.me)}, ${day(f.attachedAt)}. KILN has not checked it, and no judge has seen it.` }, f.text === undefined ? { kind: "missing", text: `${f.title ? `${t(f.title)}: its` : "Its"} text was not kept.` } : { kind: "quote", title: f.title ? t(f.title) : "An item from the Feed", text: inPlain(f.text).text }])] : []),
      ...(more.missing.length > 0 ? [{ kind: "missing", text: `Not there: ${more.missing.join(", ")}.` } as const] : [])] },
    { n: 6, title: "Risks and open issues", blocks: [...(b.risks.fixCap !== null ? [{ kind: "say", text: b.risks.fixCap === 0 ? "KILN may not repair this by itself." : `KILN repaired it by itself ${one(b.risks.fixUsed ?? 0, "time")} of ${b.risks.fixCap}.` } as const] : []),
      ...(re ? [{ kind: "say", text: re.isTarget ? "The work was sent back to this gate." : re.unchanged ? "The work was sent back to an earlier gate. Nothing that this gate judged has changed since you approved it." : `The work was sent back to ${w(re.target)}. Changed since this gate was last approved: ${re.changedSince.map((c) => w(c.gate)).join(", ") || "not known"}.` } as const] : []), ...(b.risks.fixCap === null && !re ? [{ kind: "note", text: "KILN knows of none besides the evidence above." } as const] : [])] },
    { n: 7, title: "Where it comes from", blocks: [{ kind: "facts", rows: [...(spend ? [["Cost so far", `${usd(spend.spentUsd)} of at most ${usd(spend.limitUsd)}`] as [string, string]] : []), ["Opened", `${new Date(b.provenance.openedAt).toISOString().slice(0, 16).replace("T", " ")} UTC, by ${whoIs(b.provenance.openedBy, o.me)}`], ["Decided before", o.record?.gates.filter((g) => g.state === "decided" && g.gateId !== b.headline.gateId).map((g) => `${g.name}: ${g.by}`).join("; ") || "nothing"], ...(or.roadmapVersionId !== undefined ? [["Roadmap", or.roadmapVersionId ? "the latest version that passed its check" : "no version has passed its check yet"] as [string, string]] : [])] }] },
    { n: 8, title: "What happened before", blocks: sentBack.length === 0 ? [{ kind: "note", text: (or.round ?? 1) > 1 ? "No note was left at an earlier round." : "Nothing was sent back so far." }] : [{ kind: "items", items: sentBack.map((g): Item => ({ text: `${g.name}, round ${g.round}: ${g.by ?? "KILN"} ${g.move ?? "sent it back"}${g.target ? `, to ${g.target}` : ""}`, ...(g.ended ? { meta: day(g.ended) } : {}), more: [t(g.note)] })) }] },
  ];
}

const usd = (n: number): string => `$${n.toFixed(2)}`;
/** The features that could begin now, when there is more than one: each with the question and the parts of the page that are about it. */
export const choicesOf = (b: Begins, flow: FlowDefinition): { id: string; name: string; n: number; says: string; question: string; asksPages?: true; parts: Part[] }[] => b.ready.length < 2 || b.missing.length > 0 ? [] : b.ready.map((r, i) => ({
  id: r.id, name: r.name, n: r.n, question: beginsAsk(r.name), ...(r.asksPages ? { asksPages: true as const } : {}), says: [...(i === 0 ? ["the first one that is ready"] : []), r.needs.length > 0 ? `needs ${r.needs.map(t).join(", ")}: done` : "needs nothing", ...(r.serves.length > 0 ? [`serves ${r.serves.map(t).join(", ")}`] : []), ...(r.pinned ? ["pinned"] : [])].join(" · "),
  parts: beginning(of(b, r), flow).filter((p) => p.n === 2 || p.n === 3),
}));
export const beginsAsk = (name: string): string => `Shall KILN build “${name}” next?`;
/** The same roadmap, with another feature as the one that begins. */
const of = (b: Begins, r: Begins["ready"][number]): Begins => ({ ...b, next: r, then: [...b.then.filter((x) => x.id !== r.id), ...(b.next && b.next.id !== r.id ? [{ id: b.next.id, name: b.next.name, n: b.next.n, waitsFor: [] }] : [])].sort((x, y) => x.n - y.n) });
/** r63 T012 (design g01): the first three parts of the factory's own Roadmap gate, where approving begins a feature. */
function beginning(b: Begins, flow: FlowDefinition): Part[] {
  const n = b.next, far = b.who.filter((w) => w.where === "remote" || w.where === "private"), names = (l: string[]): string => l.map(t).join(", ");
  return [
    { n: 1, title: "Where this feature is", blocks: [{ kind: "rail", gates: railOf(flow, [], "gate0") }] },
    { n: 2, title: "The decision", blocks: [{ kind: "say", text: "Which feature next, in what order, and how does this factory run?", strong: true },
      n ? { kind: "say", text: `Approving begins “${t(n.name)}”. It decides nothing about how it is built, and merges nothing.` } : { kind: "missing", text: b.then.length > 0 ? "No feature can begin now: each one waits for another, or cannot be begun." : "Every feature of the roadmap has begun. Add one on the Roadmap page." },
      ...(b.missing.length > 0 ? [{ kind: "title", text: "Missing before it can begin" } as const, { kind: "items", items: b.missing.map((m): Item => ({ text: t(m), pill: { kind: "danger", word: "Missing" } })) } as const] : [{ kind: "items", items: [{ text: "Everything it needs is there: models, Spec Kit, a main branch, and a way to shut in its commands.", pill: { kind: "ok", word: "Ready" } }] } as const])] },
    { n: 3, title: "The work", blocks: [
      ...(n ? [{ kind: "title", text: t(n.name) } as const, ...(n.why ? [{ kind: "say", text: `Why the planner proposed it: ${t(n.why)}` } as const] : []), ...(n.note ? [{ kind: "say", text: t(n.note) } as const] : []), { kind: "facts", rows: [["Needs first", n.needs.length > 0 ? `${names(n.needs)}: done` : "nothing"], ["Serves", names(n.serves) || "no requirement is named"]] } as const,
        { kind: "title", text: "What approving begins" } as const, { kind: "items", items: [{ text: `KILN makes a branch and a copy of the project for this feature, from ${b.main ?? "the main branch"}. Your own files are not touched.` }, { text: "A researcher gathers what is known, then the concept is written. You read it at the next gate." }, { text: `${flow.gates.length - 1} gates follow. Those about an interface are left out when no page changes.` }] } as const] : []),
      ...(b.then.length > 0 ? [{ kind: "title", text: n ? "Also on the roadmap" : "On the roadmap" } as const, { kind: "items", items: b.then.map((r): Item => ({ text: `${r.n}. ${t(r.name)}`, meta: r.why ?? (r.waitsFor.length > 0 ? `needs ${names(r.waitsFor)} first` : "can begin") })) } as const] : []),
      { kind: "items", items: [{ text: "Add, change, move or drop features", to: "roadmap", meta: "on the Roadmap page" }] },
      ...(b.who.length > 0 ? [{ kind: "title", text: "Which model does what" } as const, { kind: "table", head: ["Who", "Model", "Where"], rows: b.who.map((w) => [w.name, w.model ?? "none", w.where === "local" ? "this machine" : w.where === "private" ? "your own network" : w.where === "remote" ? "elsewhere" : ""]) } as const] : []),
      ...(far.length > 0 ? [{ kind: "note", text: `Models elsewhere are used. What a step reads leaves this machine: ${names(b.leaves) || "nothing is allowed yet"}.` } as const] : []),
    ] },
  ];
}

/** Where each move leads, before it is made. `whole`: at the Roadmap gate that the factory opened itself, about the roadmap and no single feature. */
export function leadsTo(def: GateDefinition, kind: string, next: string | null, whole = false, begins?: Begins): string {
  if (whole && begins) return kind === "approve" ? "The branch is made and the first step starts." : `${kind === "reject" ? "Nothing begins. " : ""}It is written down with your note, and this gate waits again. The features are changed on the Roadmap page.`;
  if (whole) return kind === "approve" ? "The roadmap is right as it stands. No feature begins by that: each one gets its own Roadmap gate." : "It is written down with your note, and nothing else happens. The features are changed on the Roadmap page.";
  const leads = def.rules?.[kind as keyof typeof def.rules]?.leads;
  if (kind === "approve") return def.key === "9-pr" ? "The branch is sent and the pull request is opened. Main does not change yet." : def.key === "gate0" ? "The feature begins." : next ? `The work goes on to ${next}.` : "The work goes on.";
  switch (leads) {
    case "workers-then-same-gate": return "The workers change the code with your note, and it comes back here.";
    case "rebuild-then-recross": return "The code is built again from the safe point. The gates after it are crossed again.";
    case "split": return "The feature is made smaller. What is left goes back to the roadmap with your note.";
    case "not-admitted": return "The feature does not begin.";
    case "roadmap-edit": return "KILN draws the proposal again. The rows themselves are changed on the Roadmap page.";
    default: return kind === "reject" ? "The work goes back to the place that you choose. Every gate from there is crossed again." : def.key === "gate0" ? "KILN draws the proposal again, with your note." : "It is done again with your note, and it comes back here.";
  }
}
export const MOVES: Record<string, string> = { approve: "Approve", revise: "Ask for a revision", reject: "Reject", restart: "Build it again", "split+revise": "Split it and revise", "edit-rows": "Change rows first", "add-row": "Add a row first", "drop-row": "Drop a row first" };
export const movedInWords = (kind: string): string => MOVED[kind] ?? kind;
