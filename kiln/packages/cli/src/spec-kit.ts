// r63 T007 (FR-005, research R4): a command of Spec Kit as this project has it installed, prepared so that a step without a command line can follow it. KILN runs the scripts that the command would run, contained, and
// tells the step what is done. What a command says is the project's own; KILN writes no version of it.
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import type { RunResult } from "#bench/spike/command.ts";
import { runContained } from "#bench/spike/contained.ts";
import type { SpecCommand } from "#contracts/flow/work.ts";
import { specKitHooks, type SpecKitHook } from "#record/config/spec-kit-hooks.ts";

export class SpecKitProblem extends Error { override name = "SpecKitProblem"; }
/** Those that a feature needs. `clarify` is looked for as well, and is never missing: it is only for whoever asks for it (r65). */
const COMMANDS: readonly SpecCommand[] = ["specify", "plan", "tasks"];
const FORMS: Record<string, (c: SpecCommand) => string> = { pi: (c) => `.pi/prompts/speckit.${c}.md`, claude: (c) => `.claude/skills/speckit-${c}/SKILL.md` };
const MOST = 1024 * 1024;

/** A file of the project, or null. A link that leads out of the project counts as not there. */
async function own(project: string, path: string): Promise<string | null> {
  try {
    const top = await realpath(project), at = await realpath(join(project, path));
    if (!at.startsWith(top + sep)) return null;
    const s = await stat(at);
    return s.isFile() && s.size <= MOST ? await readFile(at, "utf8") : null;
  } catch { return null; }
}
const json = (text: string | null): Record<string, unknown> => { try { const x: unknown = JSON.parse(text ?? ""); return typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {}; } catch { return {}; } };

export interface Installed { version: string | null; /** Where each command is. */ commands: Partial<Record<SpecCommand, string>>; /** In words, for the page of the Roadmap gate. Empty: a feature can begin. */ missing: string[] }
/** What this project has. It reads and changes nothing. */
export async function installedIn(project: string): Promise<Installed> {
  const state = json(await own(project, ".specify/integration.json")), options = json(await own(project, ".specify/init-options.json"));
  const version = [state.version, options.speckit_version].find((v) => typeof v === "string") as string | undefined;
  if ((await own(project, ".specify/init-options.json")) === null && (await own(project, ".specify/integration.json")) === null) return { version: null, commands: {}, missing: ["Spec Kit is not set up in this project"] };
  const named = [state.default_integration, state.integration, options.integration, options.ai, ...(Array.isArray(state.installed_integrations) ? state.installed_integrations : [])].filter((x): x is string => typeof x === "string");
  // the form that the project chose first; one form for all three, so that they fit each other
  let commands: Partial<Record<SpecCommand, string>> = {};
  for (const f of new Set([...named, ...Object.keys(FORMS)])) {
    if (!Object.hasOwn(FORMS, f)) continue;
    const found: Partial<Record<SpecCommand, string>> = {};
    for (const c of COMMANDS) if ((await own(project, FORMS[f]!(c))) !== null) found[c] = FORMS[f]!(c);
    if (Object.keys(found).length > Object.keys(commands).length) commands = found;
  }
  for (const f of new Set([...named, ...Object.keys(FORMS)])) if (Object.hasOwn(FORMS, f) && !commands.clarify && (await own(project, FORMS[f]!("clarify"))) !== null) commands.clarify = FORMS[f]!("clarify");
  const missing = COMMANDS.filter((c) => !commands[c]).map((c) => `Spec Kit's command "${c}" is not installed in this project`);
  for (const s of ["setup-plan.sh", "setup-tasks.sh"]) if ((await own(project, `.specify/scripts/bash/${s}`)) === null) missing.push(`Spec Kit's script ${s} is not in this project`);
  if ((await own(project, ".specify/templates/spec-template.md")) === null) missing.push("Spec Kit's template for a specification is not in this project");
  return { version: version ?? null, commands, missing };
}

/** The text without its front matter, and without the parts about hooks: a step cannot run them. Lines within a fence are no headings. */
export function instructionOf(text: string): string {
  const body = text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, ""), out: string[] = [];
  let fence: string | null = null, leave = false;
  for (const line of body.split(/\r?\n/)) {
    const f = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (f && fence === null) fence = f[1]!; else if (f && f[1]![0] === fence![0] && f[1]!.length >= fence!.length && f[2]!.trim() === "") fence = null;
    else if (fence === null && /^## /.test(line)) leave = /^## (Pre-Execution Checks|Mandatory Post-Execution Hooks)\s*$/.test(line);
    if (!leave) out.push(line);
  }
  return out.join("\n").trim();
}

export interface Feature { /** `specs/<number>-<name>`, from the top of the copy. */ documents: string; branch: string; /** What the person asked for: the row, and what was approved about it. */ words: string; now?: Date }
export interface Prepared {
  text: string;
  /** For the record: which file, and its digest. */
  source: string; digest: string;
  /** What KILN did for it, in words. */
  done: string[];
  /** What the step may write, from the top of the copy. A folder ends with a slash. */
  writes: string[];
  /** Hooks of the project that KILN did not run. Null: their file cannot be read. */
  hooks: SpecKitHook[] | null;
}
export type Run = (command: string) => Promise<Pick<RunResult, "exit" | "output" | "ended">>;
const WRITES: Record<SpecCommand, string[]> = { specify: ["spec.md", "checklists/"], plan: ["plan.md", "research.md", "data-model.md", "quickstart.md", "contracts/"], tasks: ["tasks.md"], clarify: [] };

/** Writes a file of KILN's in the copy, never through a link. */
async function put(copy: string, path: string, text: string, o: { keep?: boolean } = {}): Promise<boolean> {
  const at = join(copy, path), top = await realpath(copy);
  await mkdir(dirname(at), { recursive: true });
  const folder = await realpath(dirname(at));
  if (folder !== top && !folder.startsWith(top + sep)) throw new SpecKitProblem(`${path} leads out of the copy of this project`);
  const there = await lstat(at).catch(() => null);
  if (there && !there.isFile()) throw new SpecKitProblem(`${path} is not a file`);
  if (there && o.keep) return false;
  await writeFile(at, text);
  return true;
}
/** What a script printed: one line of JSON, among whatever else it said. */
async function answer(run: Run, script: string): Promise<Record<string, unknown>> {
  const r = await run(`bash .specify/scripts/bash/${script} --json`);
  if (r.exit !== 0) throw new SpecKitProblem(`Spec Kit's script ${script} ${r.ended === "time" ? "did not end in time" : "failed"}: ${r.output.trim().slice(-600) || "it said nothing"}`);
  const said = r.output.split("\n").reverse().map((l) => (l.trim().startsWith("{") ? json(l) : {})).find((o) => Object.keys(o).length > 0);
  if (!said) throw new SpecKitProblem(`Spec Kit's script ${script} gave no answer that KILN can read`);
  return said;
}

/** Does what the command would do on a command line, and gives the text for the step. It can be done twice: what a step has already written stays. */
export async function prepare(copy: string, command: SpecCommand, f: Feature, o: { /** A folder beside the copy, for the scripts. */ own: string; run?: Run }): Promise<Prepared> {
  if (!/^specs\/[a-z0-9][a-z0-9-]*$/.test(f.documents)) throw new SpecKitProblem("the folder of this feature has a name that KILN did not give it");
  const source = (await installedIn(copy)).commands[command], text = source ? await own(copy, source) : null;
  if (!source || text === null) throw new SpecKitProblem(`Spec Kit's command "${command}" is not installed in this project`);
  const run: Run = o.run ?? ((c) => runContained(c, { copy, own: o.own, ms: 60_000 })), done: string[] = [], day = (f.now ?? new Date()).toISOString().slice(0, 10);
  let extra = "";
  await put(copy, ".specify/feature.json", `${JSON.stringify({ feature_directory: f.documents }, null, 2)}\n`);
  done.push(`The folder of this feature is ${f.documents}. .specify/feature.json names it.`, `The branch is ${f.branch}. Today is ${day}.`);
  if (command === "clarify") {
    if ((await own(copy, `${f.documents}/spec.md`)) === null) throw new SpecKitProblem("there is no specification that could be clarified");
    if ((await own(copy, ".specify/scripts/bash/check-prerequisites.sh")) !== null) {
      const said = await answer(run, "check-prerequisites.sh --paths-only"), at = typeof said.FEATURE_DIR === "string" ? await realpath(said.FEATURE_DIR).catch(() => null) : null;
      if (at !== null && at !== join(await realpath(copy), f.documents)) throw new SpecKitProblem("Spec Kit's script check-prerequisites.sh went to another folder than this feature's"); done.push("check-prerequisites.sh was run.");
    }
    done.push("KILN itself puts each question to the person, one at a time, and writes their answers into the document. You change no file: you say what to ask and what to change, in the form that is asked for above.");
  } else if (command === "specify") {
    // the project may have changed the template in one of several places: its own script knows which one counts
    const script = (await own(copy, ".specify/scripts/bash/resolve-template.sh")) !== null;
    const template = script ? String((await answer(run, "resolve-template.sh spec-template")).TEMPLATE_CONTENT ?? "") : (await own(copy, ".specify/templates/overrides/spec-template.md")) ?? (await own(copy, ".specify/templates/spec-template.md")) ?? "";
    if (template.trim() === "") throw new SpecKitProblem("Spec Kit's template for a specification is empty or not there");
    done.push((await put(copy, `${f.documents}/spec.md`, template, { keep: true })) ? `${f.documents}/spec.md was begun from the project's template.` : `${f.documents}/spec.md is there from before: go on from it.`);
  } else {
    const script = command === "plan" ? "setup-plan.sh" : "setup-tasks.sh", said = await answer(run, script), top = await realpath(copy);
    const at = typeof said.FEATURE_DIR === "string" ? await realpath(said.FEATURE_DIR).catch(() => null) : null;
    // `setup-plan.sh` of some versions names only the files
    if (at !== null && at !== join(top, f.documents)) throw new SpecKitProblem(`Spec Kit's script ${script} went to another folder than this feature's`);
    done.push(`${script} was run.`);
    if (command === "plan") { if ((await own(copy, `${f.documents}/plan.md`)) === null) throw new SpecKitProblem("Spec Kit's script made no plan.md in the folder of this feature"); done.push(`${f.documents}/plan.md is there, begun from the project's template or as you left it.`); }
    else {
      const docs = Array.isArray(said.AVAILABLE_DOCS) ? said.AVAILABLE_DOCS.filter((d): d is string => typeof d === "string") : [];
      const template = typeof said.TASKS_TEMPLATE_CONTENT === "string" ? said.TASKS_TEMPLATE_CONTENT : (await own(copy, ".specify/templates/overrides/tasks-template.md")) ?? (await own(copy, ".specify/templates/tasks-template.md"));
      if (!template?.trim()) throw new SpecKitProblem("Spec Kit's template for tasks is empty or not there");
      done.push(`Besides spec.md and plan.md there is: ${docs.join(", ") || "nothing else"}.`);
      extra = `\n\n## The template for tasks.md\n\n${template.trim()}`;
    }
  }
  const instruction = instructionOf(text).replaceAll("$ARGUMENTS", () => f.words.trim()), hooks = await own(copy, ".specify/extensions.yml");
  const head = ["KILN has already done these steps of the text below. Do not repeat them:", ...done.map((d) => `- ${d}`), "", "You have no command line. Where the text says to run something else, or to start other agents, do that part yourself with your tools, or leave it out and say so. Paths are written from the top of the project."];
  return { text: `${head.join("\n")}\n\n${instruction}${extra}\n`, source, digest: createHash("sha256").update(text).digest("hex"), done, writes: WRITES[command].map((w) => `${f.documents}/${w}`), hooks: hooks === null ? [] : specKitHooks(hooks)?.filter((h) => h.when === `before_${command}` || h.when === `after_${command}`) ?? null };
}
