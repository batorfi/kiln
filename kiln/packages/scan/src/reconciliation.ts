// Pass 6 — Reconciliation (r30, BROWN-11, spec.md FR-024): checks existing docs, ADRs, Spec Kit specs, and
// agent instruction files against what passes 1-4 actually found, recording a lint-style contradiction — both
// sides shown — wherever they disagree, never silently preferring one side. No model, no network.
import type { BuildCiResult } from "./build-ci.ts";
import { buildExistingGuidance } from "./profile.ts";
import type { Reader } from "./source.ts";
import { moduleId, moduleRoot, type ModuleStructure } from "./structure.ts";
import type { WalkEntry } from "./walk.ts";

export interface Contradiction {
  source: string;
  docClaim: string;
  actualFinding: string;
  /** r60 (FR-022): where the document says it. Absent in facts of earlier scans, and of a person's correction. */
  line?: number;
  /** r60: where the code shows otherwise, when one place does. */
  actual?: { file: string; line: number };
}
export interface ReconciliationResult {
  contradictions: Contradiction[];
}
/** A person's own prior `kiln scan correct <field> <value>` (profile.ts's `ProfileCorrection`, read back from
 * the record's own `codebase.profile-corrected` events — `task.ts`'s own `reconciliation` phase, never this
 * module, does that reading; this module only ever compares what it is handed). */
export interface ProfileCorrectionFact {
  field: string;
  value: string;
  by: string;
}

const SCRIPT_MENTION_RE = /\bnpm run ([\w:-]+)/g;
const MODULE_MENTION_RE = /\b(?:packages|modules)\/([\w-]+)\b/g;

/** FR-024: a doc's own claim and the matching real finding, side by side — the doc is never assumed wrong,
 * just shown to disagree.
 *
 * FR-003/Edge Cases (spec.md): a person's own profile correction disagreeing with what the full scan later
 * measures is reconciled the SAME way — never silently preferred, never silently overwritten, just shown
 * side by side as a contradiction for a person to resolve. Only the two correction fields that have a real
 * counterpart among what passes 2/4 actually measure (`shape.modules`, `buildAndTest.buildCommands`,
 * `buildAndTest.testCommands`) are checked — a correction naming any other field (conventions, risk, free
 * text) has nothing in the full scan's own structural passes to compare against, so it is never flagged
 * (never a fabricated disagreement). The person's correction itself is never changed here — FR-003's own
 * "stays in force" is `profile.ts`/`scan-commands.ts`'s own job (the profile page always replays every
 * correction on top of a fresh read); this is only the honest, visible record that the two disagree. */
export async function runReconciliation(source: Reader, files: WalkEntry[], buildCi: BuildCiResult, modules: ModuleStructure[], corrections: ProfileCorrectionFact[] = []): Promise<ReconciliationResult> {
  const guidance = await buildExistingGuidance(files);
  const realScriptNames = new Set([...buildCi.buildCommands, ...buildCi.testCommands].map((c) => c.match(/npm run ([\w:-]+)/)?.[1]).filter((n): n is string => Boolean(n)));
  // r43 T017: a module may be deep in the repository, and a text may name it by its page, its package or a folder above it. None of these is a contradiction.
  const realModuleNames = new Set(modules.flatMap((m) => [moduleId(m), m.name, ...moduleRoot(m).split("/")]));
  const contradictions: Contradiction[] = [];
  const manifest = await source.text("package.json"), at = manifest?.split("\n").findIndex((l) => /"scripts"\s*:/.test(l)) ?? -1; // the place that names every script there is
  const scripts = manifest === null || at === -1 ? undefined : { file: "package.json", line: at + 1 };

  for (const doc of guidance) {
    const text = (await source.text(doc.path)) ?? "";
    const lineAt = (index: number): number => text.slice(0, index).split("\n").length;
    for (const m of text.matchAll(SCRIPT_MENTION_RE)) {
      const name = m[1];
      if (!realScriptNames.has(name)) {
        contradictions.push({ source: doc.path, docClaim: `mentions \`npm run ${name}\``, actualFinding: `pass 4 found no script named "${name}" in package.json`, line: lineAt(m.index), ...(scripts ? { actual: scripts } : {}) });
      }
    }
    for (const m of text.matchAll(MODULE_MENTION_RE)) {
      const name = m[1];
      if (!realModuleNames.has(name)) {
        contradictions.push({ source: doc.path, docClaim: `mentions module "${name}"`, actualFinding: `pass 2 found no module named "${name}"`, line: lineAt(m.index) });
      }
    }
  }

  for (const correction of corrections) {
    if (correction.field === "shape.modules" && !realModuleNames.has(correction.value)) {
      contradictions.push({ source: `person's correction (by ${correction.by})`, docClaim: `shape.modules corrected to "${correction.value}"`, actualFinding: `pass 2 found no module named "${correction.value}"` });
    }
    if ((correction.field === "buildAndTest.buildCommands" || correction.field === "buildAndTest.testCommands") && !realScriptNames.has(correction.value)) {
      contradictions.push({ source: `person's correction (by ${correction.by})`, docClaim: `${correction.field} corrected to "${correction.value}"`, actualFinding: `pass 4 found no script named "${correction.value}" in package.json` });
    }
  }
  return { contradictions };
}
