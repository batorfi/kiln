// r60 T031 (FR-021, FR-022, research.md R8): what KILN can say about a product as it is from the scan's facts alone. The sentences are KILN's own and each has its place, so each is *measured*. No numbers that change with
// every commit: a sentence that is still true is still the same sentence, and drafting again proposes only what has really changed.
import { groupModules, MOST } from "#scan/map.ts";
import type { Entry } from "#scan/entries.ts";
import type { ReconciliationResult } from "#scan/reconciliation.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { dependencyIds, moduleId, moduleRoot, type ModuleStructure } from "#scan/structure.ts";
import { systemsOf } from "#scan/systems.ts";
import { isTestFile, matchTests } from "#scan/tests.ts";
import type { CodeLabel, Citation } from "#knowledge/concepts/page.ts";
import type { Material } from "../sources.ts";

/** One claim about the system, before it has a number on a page. */
export interface Statement { section: string; text: string; label: CodeLabel; citations: Citation[]; item: boolean }
export interface AsIsPage {
  /** The concept's name, which begins with `as-is-`. */
  name: string;
  title: string;
  statements: Statement[];
  /** Said on the page and no claim about the system: what it does not cover. */
  scope?: string;
  oneSentence: string;
  /** Statements that were left out because they have no place, or none that could be found. */
  dropped: number;
}
export const MAP = "as-is-map", VOCABULARY = "as-is-vocabulary";
export const AREAS = "Functional areas", BLOCKS = "Building blocks", RELATE = "How they relate", DATA = "Where data is kept, and what is outside", DISAGREE = "Where documents and code disagree";
export const PURPOSE = "", PLACE = "Where it is", ENTERS = "What enters it", USES = "What it uses", USED_BY = "What uses it", TESTS = "Tests", BEHAVIOUR = "How it works";
const LISTED = 6, GROUPS = 10;
/** What a stream, a socket or a process says of itself: how a file is written, and nothing that enters the product. */
const PLUMBING = new Set(["abort", "close", "connect", "data", "drain", "end", "error", "exit", "finish", "listening", "readable", "message", "timeout"]);

export const placeRef = (file: string, from: number, to = from): string => `${file}:${from}${to === from ? "" : `-${to}`}`;
const listed = (all: string[]): string => (all.length <= 1 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
const code = (s: string): string => `\`${s.replace(/`/g, "'")}\``;
const some = (all: string[]): string => (all.length > LISTED ? `${all.slice(0, LISTED).map(code).join(", ")} and others` : listed(all.map(code)));

export function measurer(m: Material) {
  const structure = m.structure!, modules = [...structure.modules].sort((a, b) => (moduleId(a) < moduleId(b) ? -1 : 1));
  const at = m.commit.slice(0, 12), cite = (file: string, line: number): Citation => ({ ref: placeRef(file, line), at });
  const say = (section: string, text: string, citations: Citation[]): Statement[] => (citations.length === 0 ? [] : [{ section, text: withholdSecrets(text).text, label: "measured", citations: citations.slice(0, 12), item: true }]);
  const home = (x: ModuleStructure): Citation[] => {
    const file = x.declaredBy && m.files.has(x.declaredBy) ? x.declaredBy : (x.entryPoints.find((f) => m.files.has(f)) ?? x.files.find((f) => m.files.has(f) && !isTestFile(f)) ?? x.files.find((f) => m.files.has(f)));
    return file === undefined ? [] : [cite(file, 1)];
  };
  const whereIs = (section: string, x: ModuleStructure): Statement[] => say(section, `${code(moduleId(x))} is ${moduleRoot(x) === "" ? "the whole repository" : `the folder ${code(moduleRoot(x))}`}${x.language ? `, written in ${x.language}` : ""}.`, home(x));
  const uses = (section: string, x: ModuleStructure, inside = new Set<string>()): Statement[] => {
    const deps = x.dependsOn.flatMap((d) => (typeof d === "string" || inside.has(d.module) ? [] : [d])).sort((a, b) => (a.module < b.module ? -1 : 1));
    const one = (which: typeof deps, how: string): Statement[] => (which.length === 0 ? [] : say(section, `${how} ${listed(which.map((d) => code(d.module)))}.`, which.map((d) => cite(d.evidence.file, d.evidence.line))));
    return [...one(deps.filter((d) => !d.testsOnly), `${code(moduleId(x))} uses`), ...one(deps.filter((d) => d.testsOnly), `Only the tests of ${code(moduleId(x))} use`)];
  };
  const outside = (section: string, only?: Set<string>): Statement[] => systemsOf(structure.externalUses ?? [], structure.services ?? []).flatMap((s) => {
    const by = s.usedBy.filter((u) => !only || only.has(u.module)).sort((a, b) => (a.module < b.module ? -1 : 1));
    return [
      ...(by.length > 0 ? say(section, `${listed(by.map((u) => code(u.module)))} ${by.length === 1 ? "uses" : "use"} ${s.name}.`, by.map((u) => cite(u.file, u.line))) : []),
      ...(only ? [] : s.services.flatMap((v) => say(section, `${code(v.file)} starts ${s.name}, as ${code(v.image)}.`, [cite(v.file, v.line)]))),
    ];
  });
  const modulesOf = (ids: ReadonlySet<string>): ModuleStructure[] => modules.filter((x) => ids.has(moduleId(x)));

  return {
    modules,
    async map(): Promise<{ statements: Statement[]; dropped: number }> {
      const found = (await m.fact<ReconciliationResult>("reconciliation"))?.contradictions ?? [], disagree: Statement[] = [];
      let dropped = 0;
      for (const c of found) {
        const seen = m.files.has(c.source) ? c.source : null;
        if (seen === null || c.line === undefined) { dropped++; continue; } // a scan made earlier did not keep the line, and a statement without a place is none
        disagree.push(...say(DISAGREE, `${code(seen)} ${c.docClaim.replace(/^mentions /, "names ")}, and ${c.actualFinding.replace(/^pass \d+ found/, "the code has")}.`, [cite(seen, c.line), ...(c.actual && m.files.has(c.actual.file) ? [cite(c.actual.file, c.actual.line)] : [])]));
      }
      // a page of hundreds of lines is read by nobody: then it names the groups, and what each module uses is on the page of its area
      const blocks = modules.length <= MOST ? [...modules.flatMap((x) => whereIs(BLOCKS, x)), ...modules.flatMap((x) => uses(RELATE, x))] : groupModules(modules).flatMap((g) => say(BLOCKS, `${code(g.name)} holds ${some(g.members.map(moduleId))}.`, g.members.slice(0, LISTED).flatMap(home)));
      return { statements: [...blocks, ...outside(DATA), ...disagree], dropped };
    },
    area(ids: ReadonlySet<string>): Statement[] {
      const mine = modulesOf(ids), files = new Set(mine.flatMap((x) => x.files)), out: Statement[] = mine.flatMap((x) => whereIs(PLACE, x));
      const entries = (m.entries ?? []).filter((e) => files.has(e.file) && !(e.kind === "event" && PLUMBING.has(e.name.toLowerCase()))), kind: Record<Entry["kind"], string> = { http: "takes the requests", job: "runs the jobs", event: "listens to the events", command: "has the commands" };
      const groups = [...Map.groupBy(entries, (e) => `${e.kind} ${e.file}`).values()].sort((a, b) => b.length - a.length || (a[0].file < b[0].file ? -1 : 1));
      for (const g of groups.slice(0, GROUPS)) out.push(...say(ENTERS, `${code(g[0].file)} ${kind[g[0].kind]} ${some([...new Set(g.map((e) => e.name))].sort())}.`, g.slice(0, LISTED).map((e) => cite(e.file, e.line))));
      out.push(...mine.flatMap((x) => uses(USES, x, new Set(ids))), ...outside(USES, new Set(ids)));
      for (const x of modules) if (!ids.has(moduleId(x)) && dependencyIds(x).some((d) => ids.has(d))) {
        const deps = x.dependsOn.flatMap((d) => (typeof d !== "string" && ids.has(d.module) && !d.testsOnly ? [d] : []));
        if (deps.length > 0) out.push(...say(USED_BY, `${code(moduleId(x))} uses ${listed(deps.map((d) => code(d.module)).sort())}.`, deps.map((d) => cite(d.evidence.file, d.evidence.line))));
      }
      for (const t of matchTests(modules, structure.testUses).filter((x) => ids.has(x.module) && !x.onlyTests)) {
        const [first] = [...t.testFiles].sort();
        out.push(...(first ? say(TESTS, `${code(t.module)} has tests, for example ${code(first)}.`, [cite(first, 1)]) : say(TESTS, `KILN found no tests for ${code(t.module)}.`, home(mine.find((x) => moduleId(x) === t.module)!))));
      }
      return out;
    },
  };
}

/** The modules a page of an area names. Read from its text, so it is known on every machine. */
export const modulesNamed = (text: string, all: ModuleStructure[]): Set<string> => {
  const ids = new Set(all.map(moduleId)), named = [...text.matchAll(/^\s*[-*]\s+`([^`]+)` is (?:the folder|the whole)/gm)].map((x) => x[1]);
  return new Set(named.filter((n) => ids.has(n)));
};
/** One module, by its name or its folder; or all below a folder. */
export function modulesAt(name: string, all: ModuleStructure[]): Set<string> {
  const wanted = name.replace(/^\.\/|\/+$/g, ""), exact = all.filter((x) => moduleId(x) === wanted || x.name === wanted || (moduleRoot(x) !== "" && moduleRoot(x) === wanted));
  return new Set((exact.length > 0 ? exact : all.filter((x) => moduleRoot(x).startsWith(`${wanted}/`))).map(moduleId));
}
/** A name that can be a concept's. */
export const areaName = (title: string): string => `as-is-${title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "area"}`;
/** Order of the parts of a page. */
export const ORDER = [AREAS, BLOCKS, RELATE, DATA, DISAGREE, BEHAVIOUR, PLACE, ENTERS, USES, USED_BY, TESTS, "Terms"];
