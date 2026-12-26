// r36 T037 (FR-060, design 5, research R16): which gates a feature passes, for each flow that there is: KILN's own, and those of the files in the settings. It reads and changes nothing. The page and `kiln flow list` say the same.
import { resolve } from "node:path";
import { flowOf } from "#contracts/flow/index.ts";
import type { AppliesWhen, GateDefinition } from "#contracts/flow/types.ts";
import { validateFlow } from "#contracts/flow/validate.ts";
import { readEachFlow } from "#record/config/flow-files.ts";
import { flowsBegun } from "#server/insight/insights.ts";
import { gateName } from "#server/in-words.ts";
import { factoryHome } from "./factory-home.ts";

export interface StopSeen { key: string; name: string; /** Always there, only sometimes, or added by a file of the settings. An added one can also be there only sometimes: `when` says it. */ look: "always" | "sometimes" | "added"; /** Below its name, when it is not always there. */ small: string | null; question: string | null; after: string | null; when: string; judge: string | null; may: string[]; /** Of the features that began with this flow: for how many it had to be decided whether the gate applies, and for how many it did. */ cases: { all: number; applied: number } | null }
export interface FlowSeen { name: string; /** Null: KILN's own. */ file: string | null; used: { name: string; features: number }[]; gates: StopSeen[]; noSkip: boolean; trouble: { why: string; /** Nothing of the file could be read, so no feature can begin with any flow of the files. */ unread: boolean } | null; /** Another file is broken, and so this one cannot be used either. */ held: boolean }
export interface FlowsSeen { flows: FlowSeen[]; /** Files of gates that cannot be read. */ gates: { file: string; why: string }[]; folder: string; /** Flows that features began with, and whose file is not there any more. */ gone: { name: string; features: number }[]; /** Factories whose record could not be counted. */ left: string[]; /** Of how many factories KILN looked for features. */ asked: number }

const MAY: Record<string, string> = { approve: "approve", revise: "ask for a revision", reject: "reject", restart: "restart", "split+revise": "split the work", "edit-rows": "edit rows", "add-row": "add rows", "drop-row": "drop rows", mitigate: "let KILN repair it" };
const or = (all: readonly string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} or ${all.at(-1)}`), folder = (glob: string): string | null => /^([^*?[{]+)\/\*\*(?:\/\*)?$/.exec(glob)?.[1] ?? null;
/** `src/auth/**` is a folder, and is called so; another pattern is shown as it is. */
function whenOf(a: AppliesWhen): string {
  const dirs = (a.paths ?? []).map(folder).filter((x) => x !== null), rest = (a.paths ?? []).filter((p) => folder(p) === null), out: string[] = [];
  if (dirs.length) out.push(`a file in ${or(dirs)} changes`); if (rest.length) out.push(`a file like ${or(rest)} changes`); if (a.labels?.length) out.push(`the feature has the label ${or(a.labels)}`); if (a.journeys) out.push("the feature belongs to a step of a journey");
  if (a.diff?.length) out.push(a.diff.every((d) => /^(ui_files|tokens|routes)/.test(d)) ? "pages, their colours and sizes, or their addresses were changed" : `the change is of this kind: ${or(a.diff)}`); if (a.fileTypes?.length) out.push(`a file of the kind ${or(a.fileTypes)} changes`); if (a.sizeOverLines !== undefined) out.push(`more than ${a.sizeOverLines} lines change`);
  return out.length ? out.join(", or ") : "never: its rule names nothing";
}
function stop(g: GateDefinition, all: readonly GateDefinition[], noSkip: boolean, cases: StopSeen["cases"]): StopSeen {
  const added = g.origin === "added", skip = g.triage === "skippable" && !noSkip, a = g.appliesWhen, dirs = (a?.paths ?? []).map((p) => folder(p) ?? p), i = all.indexOf(g), before = i > 0 ? all[i - 1]! : null;
  const small = added ? (!a ? "added" : dirs.length && dirs.length < 4 && !a.labels?.length ? `added, for ${dirs.join(" and ")}` : "added, only sometimes") : skip ? "can be skipped" : a ? "if pages change" : null;
  return { key: String(g.key), name: g.key === "gate0" ? "Roadmap" : g.name, look: added ? "added" : small === null ? "always" : "sometimes", small, question: g.question ?? null, after: before ? (before.key === "gate0" ? "Roadmap" : before.name) : null, when: a ? whenOf(a) : skip ? "always, unless a person agrees at the Roadmap gate to skip it" : "always", judge: g.judge?.replaceAll("-", " ") ?? g.check?.replaceAll("-", " ") ?? null, may: g.moves.map((m) => MAY[m] ?? m), cases: a ? cases : null };
}
const NO_FILE = /"add" names gate "([^"]*)", which has no file/;
export async function flowsOf(configDir: string, factories: readonly { name: string; store: string }[]): Promise<FlowsSeen> {
  const own = flowOf("v2"), read = readEachFlow(configDir, own), required = [...read.gates.values()].filter((g) => g.teamRequired), begun = new Map<string, { name: string; features: number }[]>(), rule = new Map<string, { all: number; applied: number }>(), left: string[] = [];
  await Promise.all(factories.map(async (f) => { let b; try { b = await flowsBegun(f.store); } catch { b = null; } if (b === null) { left.push(f.name); return; } for (const [flow, x] of b) { begun.set(flow, [...(begun.get(flow) ?? []), { name: f.name, features: x.features }]); for (const [k, n] of x.gates) { const id = `${flow} ${k}`, was = rule.get(id) ?? { all: 0, applied: 0 }; rule.set(id, { all: was.all + n.all, applied: was.applied + n.applied }); } } }));
  const broken = read.flows.some((f) => f.flow === null) || read.badGates.length > 0, used = (n: string): { name: string; features: number }[] => (begun.get(n) ?? []).sort((a, b) => a.name.localeCompare(b.name)), seen = (id: string, name: string, file: string | null, d: typeof own): FlowSeen => {
    const faults = file === null ? [] : validateFlow({ ...d, knownRequiredGates: required }).map((x) => `${x.gate ? `${d.gates.find((g) => g.key === x.gate)?.name ?? gateName(x.gate)}: ` : ""}${x.detail}`), noSkip = d.noTriageSkip === true; if (file !== null && /^v\d+$/.test(name)) faults.unshift("KILN’s own flows have names like this one, so this file is never read");
    return { name, file, used: used(id), noSkip, gates: d.gates.map((g) => stop(g, d.gates, noSkip, rule.get(`${id} ${g.key}`) ?? { all: 0, applied: 0 })), trouble: faults.length ? { why: faults.join(". "), unread: false } : null, held: file !== null && broken };
  };
  const flows = [seen("v2", "standard", null, own), ...read.flows.map((f): FlowSeen => {
    if (f.flow !== null) return seen(f.name, f.name, f.file, f.flow); const no = NO_FILE.exec(f.why)?.[1]; return { name: f.name, file: f.file, used: used(f.name), gates: [], noSkip: false, held: false, trouble: { why: no !== undefined ? `It names a gate “${no}” that has no file` : f.why, unread: true } };
  })];
  const known = new Set(["v1", "v2", "", ...read.flows.map((f) => f.name)]);
  return { flows, gates: read.badGates, folder: resolve(configDir), gone: [...begun].filter(([n]) => !known.has(n)).map(([name, x]) => ({ name, features: x.reduce((n, y) => n + y.features, 0) })), left: left.sort(), asked: factories.length };
}
/** The factories whose settings are in this folder. */
export const inFolder = <T extends { store: string }>(dir: string, otherwise: string, all: readonly T[]): T[] => all.filter((f) => { let home; try { home = factoryHome(f.store)?.configDir; } catch { home = undefined; } return resolve(home ?? otherwise) === resolve(dir); });
