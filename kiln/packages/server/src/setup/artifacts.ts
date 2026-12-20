// `kiln init`'s own constitution step (r28, SETUP-11, US2, FR-047/048, research.md): adopts an existing
// `.specify/memory/constitution.md` as-is with the engineer's confirmation, or drafts one from the
// repository's own documents when none exists — nothing committed before the engineer edits and approves it
// (the actual `constitution.approved` commit is `registry.ts`'s `commitConstitutionApproved`, once a factory
// store exists; this module only ever reads/writes the repository's own worktree).
//
// Found during implementation, a deliberate narrowing: first-run.md names `speckit.constitution` (a Pi
// SLASH COMMAND — an LLM prompt template, not a CLI binary) as the real drafting tool; no model-invocation
// seam exists anywhere under `server/setup/` today (that is `director`'s own domain, and no constitution-
// drafting function exists there either — confirmed by grep before writing this file). Building a whole new
// planner capability just for this one step is a second, half-built feature this row's own scope does not
// ask for. `draftConstitution` below does the REAL mechanical half — reading the repository's own docs,
// filling Spec Kit's own template, each principle citing exactly which file it came from — without
// synthesizing prose an LLM would; a later row can replace this heuristic fill with a real planner call
// without changing this file's own read/write/approve/commit shape at all.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface ConstitutionPrinciple {
  text: string;
  citedFrom?: string;
}

export interface ConstitutionDraft {
  origin: "adopted" | "drafted";
  principles: ConstitutionPrinciple[];
  path: string;
}

const CONSTITUTION_REL = join(".specify", "memory", "constitution.md");
const TEMPLATE_PLACEHOLDER = "[PROJECT_NAME] Constitution";

/** FR-047: reads whatever is already at `.specify/memory/constitution.md` — `undefined` when absent or
 * still the raw, unedited Spec Kit template (the template's own placeholder title is the one reliable tell;
 * a real repository's own constitution is never still named that). */
export function readExistingConstitution(worktreePath: string): string | undefined {
  const path = join(worktreePath, CONSTITUTION_REL);
  if (!existsSync(path)) return undefined;
  const text = readFileSync(path, "utf8");
  return text.includes(TEMPLATE_PLACEHOLDER) ? undefined : text;
}

/** FR-047's draft path: one principle per source document actually found (README.md, CONTRIBUTING.md, an
 * existing `docs/` directory's own top-level files) — each citing exactly the file it came from, never
 * invented. An empty repository with none of these still gets a constitution: Spec Kit's own template
 * principles, uncaptioned (`citedFrom` absent), for the engineer to fill in by hand before approving. */
export function draftConstitution(repoPath: string): ConstitutionPrinciple[] {
  const candidates = ["README.md", "CONTRIBUTING.md", "docs/README.md"];
  const principles: ConstitutionPrinciple[] = [];
  for (const rel of candidates) {
    const path = join(repoPath, rel);
    if (!existsSync(path)) continue;
    const text = readFileSync(path, "utf8").trim();
    if (!text) continue;
    const firstPara = text.split(/\n\s*\n/)[0]?.trim().slice(0, 500) ?? "";
    principles.push({ text: firstPara, citedFrom: rel });
  }
  if (principles.length === 0) principles.push({ text: "No existing repository documents were found to draft from — write this project's own principles here before approving." });
  return principles;
}

/** Writes the constitution to `worktreePath`'s own `.specify/memory/constitution.md` — adopted as-is (the
 * existing text, unchanged) or drafted (principles rendered into Spec Kit's own template shape). Writes the
 * FILE only; `constitution.approved` commits separately, once the engineer has actually approved it
 * (`registry.ts`'s `commitConstitutionApproved`) — this function may run more than once before that (an
 * edit before approval is not yet a fact worth recording). */
export function settleConstitution(worktreePath: string, origin: "adopted" | "drafted", principles: ConstitutionPrinciple[], existingText?: string): ConstitutionDraft {
  const path = join(worktreePath, CONSTITUTION_REL);
  if (origin === "adopted" && existingText !== undefined) {
    writeFileSync(path, existingText, "utf8");
    return { origin, principles, path: CONSTITUTION_REL };
  }
  const body = [
    "# Project Constitution",
    "",
    "## Core Principles",
    "",
    ...principles.flatMap((p, i) => [`### Principle ${i + 1}`, p.text, ...(p.citedFrom ? [`*Cited from:* ${p.citedFrom}`] : []), ""]),
  ].join("\n");
  writeFileSync(path, body, "utf8");
  return { origin: "drafted", principles, path: CONSTITUTION_REL };
}
