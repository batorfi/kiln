// `packages/director/src/checks.ts` (r18 T011, FR-010-012, research R5, contracts/director-draft.md Step 2):
// `checkDraft` is a PURE function — a snapshot of committed state is an argument, never re-read mid-check, which
// is what makes "checked twice with nothing else changed reaches the same outcome" (FR-012) hold structurally
// rather than by convention.
import type { Draft, DraftCheckResult, DraftFault } from "#contracts/director/draft.ts";

/** The committed-state facts a draft is checked against — a read-only snapshot taken once by the caller
 * (`planner.ts`), never by `checkDraft` itself (research R5: purity is a property of this function's own
 * signature, not of which package it lives in). */
export interface CommittedStateSnapshot {
  roles: ReadonlySet<string>;
  rows: ReadonlySet<string>;
  /** Who a row is attributed to — only `"person"` rows can ever produce an `unattributed-change` fault; a row
   * the planner itself owns (or that nobody owns yet) cannot. */
  rowOwner: ReadonlyMap<string, "person" | "planner">;
}

function findCycle(dependencies: readonly { from: string; to: string }[]): string[] | null {
  const adjacency = new Map<string, string[]>();
  for (const { from, to } of dependencies) adjacency.set(from, [...(adjacency.get(from) ?? []), to]);
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const path: string[] = [];
  const visit = (node: string): string[] | null => {
    color.set(node, GRAY);
    path.push(node);
    for (const next of adjacency.get(node) ?? []) {
      const c = color.get(next) ?? WHITE;
      if (c === GRAY) return [...path, next];
      if (c === WHITE) {
        const found = visit(next);
        if (found) return found;
      }
    }
    path.pop();
    color.set(node, BLACK);
    return null;
  };
  for (const node of adjacency.keys()) {
    if ((color.get(node) ?? WHITE) === WHITE) {
      const found = visit(node);
      if (found) return found;
    }
  }
  return null;
}

/**
 * The deterministic check every planner draft passes through before any person sees it (FR-010-012). Three
 * rules, each producing its own named fault code:
 * - every role/row a draft names, and every dependency endpoint, resolves to something real in `snapshot`;
 * - a draft's own dependency graph has no cycle;
 * - a change folded into `draft.appliedChanges` that targets a person-attributed row must instead be present
 *   as a `DraftProposal` (data-model.md §4) — never applied as if the planner's say alone made it so.
 */
export function checkDraft(draft: Draft, snapshot: CommittedStateSnapshot): DraftCheckResult {
  const faults: DraftFault[] = [];

  for (const role of draft.references.roles ?? []) {
    if (!snapshot.roles.has(role)) {
      faults.push({ code: "unresolved-role", detail: `draft ${draft.draftId} names role "${role}", which is not a configured role` });
    }
  }
  for (const row of draft.references.rows ?? []) {
    if (!snapshot.rows.has(row)) {
      faults.push({ code: "unresolved-row", detail: `draft ${draft.draftId} names row "${row}", which does not exist` });
    }
  }
  const dependencies = draft.references.dependencies ?? [];
  const namedRows = new Set(draft.references.rows ?? []);
  for (const { from, to } of dependencies) {
    for (const endpoint of [from, to]) {
      if (!namedRows.has(endpoint) && !snapshot.rows.has(endpoint)) {
        faults.push({ code: "unresolved-dependency", detail: `draft ${draft.draftId} names a dependency endpoint "${endpoint}", which does not exist` });
      }
    }
  }
  const cycle = findCycle(dependencies);
  if (cycle) {
    faults.push({ code: "dependency-cycle", detail: `draft ${draft.draftId}'s dependencies cycle: ${cycle.join(" -> ")}` });
  }

  const proposedTargets = new Set(draft.proposals.map((p) => p.targetRef));
  for (const change of draft.appliedChanges) {
    if (proposedTargets.has(change.targetRef)) continue;
    if (snapshot.rowOwner.get(change.targetRef) === "person") {
      faults.push({ code: "unattributed-change", detail: `draft ${draft.draftId} folds in a change to "${change.targetRef}" (attributed to a person) without recording it as a proposal` });
    }
  }

  return { result: faults.length === 0 ? "pass" : "fail", faults };
}
