// `packages/director/src/roadmap/brief-feed.ts` (r29, spec FR-003, data-model.md §2): an approved product brief
// feeds the roadmap brief — Outcomes become goals, Non-goals become must-nots, Constraints become constraints.
// A pure merge: an entry already present (exact text) is never duplicated, and nothing a person already wrote
// or edited in the roadmap brief is ever overwritten or removed.
import type { RoadmapBrief } from "#record/config/roadmap-brief.ts";
import { sectionsOf } from "../framing-checks.ts";

/** The list items of one section body: `-`/`*` bullets, else each non-empty line. */
export function itemsOf(body: string): string[] {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[-*]\s+/.test(l)).map((l) => l.replace(/^[-*]\s+/, "").trim());
  return (bullets.length > 0 ? bullets : lines).filter((l) => l !== "");
}

const addAll = (into: string[], items: string[]): string[] => {
  const out = [...into];
  for (const i of items) if (!out.includes(i)) out.push(i);
  return out;
};

export function mergeBriefIntoRoadmapBrief(roadmapBrief: RoadmapBrief, briefMarkdown: string): RoadmapBrief {
  const s = sectionsOf(briefMarkdown);
  return {
    ...roadmapBrief,
    goals: addAll(roadmapBrief.goals, itemsOf(s.get("outcomes") ?? "")),
    mustNots: addAll(roadmapBrief.mustNots, itemsOf(s.get("non-goals") ?? "")),
    constraints: addAll(roadmapBrief.constraints, itemsOf(s.get("constraints") ?? "")),
  };
}
