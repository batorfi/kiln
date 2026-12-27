# Contract: steps, commands and commits

## Who works at which gate

| Gate | Steps, in order | Document | Command of Spec Kit |
|---|---|---|---|
| Concept | `researcher`, `concept-writer` | `concept.md` | |
| Architecture | `architecture-designer`, `architecture-critic`, answer, second look | `design.md` | |
| Experience design | `ux-designer`, `design-critic`, answer, second look | `experience.md`, drawings | |
| Specification | `spec-writer` | `spec.md` | `specify` |
| Work plan | `plan-writer` | `plan.md` (at most 600 words), `tasks.md` (at most 120 words a task) | `plan`, `tasks` |
| Implementation | none: KILN itself | the safe point | |
| Code review | `worker` for each task, `code-reviewer` | the changes | |
| UI review | `ui-reviewer` | the report | |
| Verification | `verifier`; repairs by `worker` | a state for each requirement and success criterion | |
| Documentation | `techwriter` | `documentation.md` (at most 300 words) and the project's own Markdown documents that it changed | |
| Merge | `pr-writer` | `pr.md` (at most 250 words) | |

All documents of a feature lie in `specs/<number>-<name>/` on its branch.

## A command that KILN runs

- It starts only if exactly this text was allowed for this factory, or if a person says yes to this one run.
- It gets: `PATH`, `HOME` (an empty folder in the copy), language, time zone, `TMPDIR`, `CI=1`. No other variable, unless the person names it.
- It ends after ten minutes, or the time the person sets. What it started ends with it.
- What containment refused is said in its output: "KILN did not allow …".
- Commands of Spec Kit's scripts follow the same rules, without being asked for: they are part of what was approved with the row. Where this machine cannot contain them, KILN asks for them too.

## A commit

```text
Try again when the bank does not answer

Task 3 of 11 of "Retry a failed card payment"

KILN-Feature: retry-failed-card-payment
KILN-Step: <number of the step>
```

For approved documents the first line is "Specification approved: Retry a failed card payment".
