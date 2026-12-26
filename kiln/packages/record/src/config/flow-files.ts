// `record/src/config/flow-files.ts` (r26, T007, research.md R1, data-model.md §1-§2): reads `kiln.config/
// gates/*.md` and `kiln.config/flows/*.yaml` into the exact `GateDefinition`/`FlowDefinition` shapes
// `contracts/src/flow/types.ts` already reserves for "added" gates — no new engine, no new validator here;
// `validateFlow` (contracts/src/flow/validate.ts) is what checks what this file only loads. A SECOND `yaml`
// import site (read.ts's own header comment calling itself "the one place" predates `roadmap-brief.ts`'s own,
// already-existing second site — this is a third, not a first violation).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { parse as parseYaml } from "yaml";
import { ConfigParseError } from "./read.ts";
import { MOVE_KINDS, type GateKey, type MoveKind } from "#contracts/moves.ts";
import type { FlowDefinition, GateDefinition, MoveRule } from "#contracts/flow/types.ts";

const CORRECTIVE: readonly MoveKind[] = ["revise", "reject", "restart", "split+revise"];

/** Splits `---\n<frontmatter>\n---\n<body>`, the SAME shape `read.ts`'s role files already use. */
function splitFrontmatter(file: string, text: string): { frontmatter: string; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new ConfigParseError(`${file}: expected YAML frontmatter between --- markers, followed by the gate's own instructions`);
  return { frontmatter: m[1], body: m[2] };
}

function parseYamlNamed(file: string, text: string): unknown {
  try {
    return parseYaml(text);
  } catch (e) {
    throw new ConfigParseError(`${file}: not valid YAML: ${(e as Error).message}`);
  }
}

function asMapping(file: string, v: unknown): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ConfigParseError(`${file}: expected a YAML mapping`);
  return v as Record<string, unknown>;
}

/** The move rule a gate file's own `moves:` entry becomes — corrective kinds default to a required note and
 * return to the same gate; `approve` defaults to an optional note and proceeds. `reject`'s `targets` always
 * allows any earlier gate, defaulting to `same-gate` (the move EVENT itself names which earlier gate, never the
 * flow definition — engine.ts's own existing design, unchanged). */
function moveRuleOf(kind: MoveKind): MoveRule {
  if (kind === "reject") return { note: "required", leads: "same-gate", targets: { earlier: true, default: "same-gate" } };
  if (CORRECTIVE.includes(kind)) return { note: "required", leads: "same-gate" };
  return { note: "optional", leads: "next" };
}

function readGateFile(dir: string, name: string): GateDefinition {
  const rel = join("gates", name);
  const text = readFileSync(join(dir, rel), "utf8");
  const { frontmatter } = splitFrontmatter(rel, text);
  const f = asMapping(rel, parseYamlNamed(rel, frontmatter));

  const id = typeof f.id === "string" ? f.id : undefined;
  if (!id) throw new ConfigParseError(`${rel}: frontmatter has no string "id"`);
  const phase = f.phase;
  if (phase !== "contract" && phase !== "build-and-prove" && phase !== "release") {
    throw new ConfigParseError(`${rel}: "phase" must be "contract", "build-and-prove", or "release" (an added gate is never phase "program" — only the Roadmap gate is)`);
  }
  const movesObj = f.moves === undefined ? {} : asMapping(rel, f.moves);
  const moves: MoveKind[] = [];
  const rules: Partial<Record<MoveKind, MoveRule>> = {};
  for (const key of Object.keys(movesObj)) {
    if (!(MOVE_KINDS as readonly string[]).includes(key)) throw new ConfigParseError(`${rel}: "${key}" under "moves" is not one of the closed set of move kinds`);
    const kind = key as MoveKind;
    moves.push(kind);
    rules[kind] = moveRuleOf(kind);
  }

  const appliesWhenRaw = f.applies_when === undefined ? undefined : asMapping(rel, f.applies_when);
  const appliesWhen = appliesWhenRaw
    ? { paths: appliesWhenRaw.paths as readonly string[] | undefined, labels: appliesWhenRaw.labels as readonly string[] | undefined }
    : undefined;
  const teamRequiredRaw = f.team_required === undefined ? undefined : asMapping(rel, f.team_required);
  const teamRequired = teamRequiredRaw
    ? { paths: teamRequiredRaw.paths as readonly string[] | undefined, labels: teamRequiredRaw.labels as readonly string[] | undefined }
    : undefined;

  return {
    key: id,
    name: typeof f.name === "string" ? f.name : id,
    question: typeof f.question === "string" ? f.question : undefined,
    appliesWhen,
    phase,
    moves,
    judge: typeof f.judges === "string" ? f.judges : Array.isArray(f.judges) ? (f.judges[0] as string) : undefined,
    origin: "added",
    after: typeof f.after === "string" ? (f.after as GateKey | string) : undefined,
    teamRequired,
    rules,
    delegable: "never",
    // Parsed, never dropped, even though `validateFlow` always refuses it for an added gate (flow-arming-
    // added-gate, FLOW-4's "never an arming point") — an honest refusal needs the field to survive loading.
    armsTail: f.arms_tail === true ? true : undefined,
  };
}

/** Every `kiln.config/gates/*.md` file, keyed by its own declared `id` (duplicates: the LAST file read wins —
 * `kiln check flow`'s own job, not this loader's, is to refuse a flow that references an unknown or ambiguous
 * gate id). */
export function readGateFiles(dir: string): Map<string, GateDefinition> {
  const gatesDir = join(dir, "gates");
  const out = new Map<string, GateDefinition>();
  if (!existsSync(gatesDir)) return out;
  for (const name of readdirSync(gatesDir)) {
    if (!name.endsWith(".md")) continue;
    const gate = readGateFile(dir, name);
    out.set(gate.key as string, gate);
  }
  return out;
}

/** One `kiln.config/flows/<name>.yaml`, spliced onto `builtin`'s own gates at each added gate's own `after`
 * placement (data-model.md §2). `extends` must name `"standard"` — the only value this row ships (research.md
 * R2: keeps cycle/placement reasoning one level deep). */
function readFlowFile(dir: string, name: string, builtin: FlowDefinition, gates: Map<string, GateDefinition>): { flow: FlowDefinition; file: string } {
  const rel = join("flows", name);
  const f = asMapping(rel, parseYamlNamed(rel, readFileSync(join(dir, rel), "utf8")));
  if (f.extends !== "standard") throw new ConfigParseError(`${rel}: "extends" must be "standard"`);
  const add = Array.isArray(f.add) ? (f.add as unknown[]) : [];
  const addedGates: GateDefinition[] = [];
  for (const id of add) {
    if (typeof id !== "string") throw new ConfigParseError(`${rel}: "add" must list gate ids (strings)`);
    const g = gates.get(id);
    if (!g) throw new ConfigParseError(`${rel}: "add" names gate "${id}", which has no file under kiln.config/gates/`);
    addedGates.push(g);
  }
  const outGates = [...builtin.gates];
  for (const g of addedGates) {
    const idx = outGates.findIndex((x) => x.key === g.after);
    outGates.splice(idx < 0 ? outGates.length : idx + 1, 0, g);
  }
  const roster = {
    version: builtin.roster.version,
    judges: [...builtin.roster.judges, ...addedGates.map((g) => g.judge).filter((j): j is string => typeof j === "string")],
    producers: builtin.roster.producers,
  };
  const flow: FlowDefinition = {
    version: builtin.version,
    gates: outGates,
    roster,
    noTriageSkip: f.no_triage_skip === true ? true : builtin.noTriageSkip,
    ...(f.verify_from_clean_clone === true ? { verifyFromCleanClone: true } : {}),
  };
  return { flow, file: rel };
}

/** Every `kiln.config/flows/*.yaml` file, keyed by its own filename stem, each already spliced against
 * `builtin` and ready for `validateFlow` (research.md R1). */
export function readFlowFiles(dir: string, builtin: FlowDefinition): Map<string, { flow: FlowDefinition; file: string }> {
  const flowsDir = join(dir, "flows");
  const out = new Map<string, { flow: FlowDefinition; file: string }>();
  if (!existsSync(flowsDir)) return out;
  const gates = readGateFiles(dir);
  for (const name of readdirSync(flowsDir)) {
    if (!name.endsWith(".yaml") && !name.endsWith(".yml")) continue;
    out.set(basename(name).replace(/\.ya?ml$/, ""), readFlowFile(dir, name, builtin, gates));
  }
  return out;
}

export interface EachFlow { flows: ({ name: string; file: string; flow: FlowDefinition } | { name: string; file: string; flow: null; why: string })[]; gates: Map<string, GateDefinition>; badGates: { file: string; why: string }[] }
/** r36 (R16): every file by itself, for a page that shows what is wrong with one and still shows the others. What a feature begins with is read by `readFlowFiles`, which stops at the first broken file. */
export function readEachFlow(dir: string, builtin: FlowDefinition): EachFlow {
  const files = (at: string, of: RegExp): string[] => { try { return readdirSync(join(dir, at)).filter((n) => of.test(n)).sort(); } catch { return []; } }, gates = new Map<string, GateDefinition>(), badGates: EachFlow["badGates"] = [];
  const why = (e: unknown, file: string): string => { const m = e instanceof ConfigParseError ? e.message : "it cannot be read"; return (m.startsWith(`${file}: `) ? m.slice(file.length + 2) : m).split("\n")[0]!.replace(/[.:]$/, ""); };
  for (const n of files("gates", /\.md$/)) try { const g = readGateFile(dir, n); gates.set(g.key as string, g); } catch (e) { badGates.push({ file: join("gates", n), why: why(e, join("gates", n)) }); }
  return { gates, badGates, flows: files("flows", /\.ya?ml$/).map((n) => { const name = basename(n).replace(/\.ya?ml$/, ""), file = join("flows", n); try { return { name, file, flow: readFlowFile(dir, n, builtin, gates).flow }; } catch (e) { return { name, file, flow: null, why: why(e, file) }; } }) };
}
