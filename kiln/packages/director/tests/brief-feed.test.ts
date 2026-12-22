// r29 (T012, FR-003): an approved brief feeds the roadmap brief without duplicating or overwriting anything.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_BRIEF } from "#record/config/roadmap-brief.ts";
import { itemsOf, mergeBriefIntoRoadmapBrief } from "#director/roadmap/brief-feed.ts";

const brief = "## Outcomes\n- Ship a CLI\n- Fast startup\n## Non-goals\n- A GUI\n## Constraints\nMust run offline\n";

test("Outcomes become goals, Non-goals become mustNots, Constraints become constraints (bare lines too)", () => {
  const m = mergeBriefIntoRoadmapBrief(EMPTY_BRIEF, brief);
  assert.deepEqual(m.goals, ["Ship a CLI", "Fast startup"]);
  assert.deepEqual(m.mustNots, ["A GUI"]);
  assert.deepEqual(m.constraints, ["Must run offline"]);
});

test("an entry already present is not duplicated and a person's own entries are kept in place", () => {
  const existing = { ...EMPTY_BRIEF, goals: ["Our own goal", "Ship a CLI"], appetite: "6 weeks" };
  const m = mergeBriefIntoRoadmapBrief(existing, brief);
  assert.deepEqual(m.goals, ["Our own goal", "Ship a CLI", "Fast startup"]);
  assert.equal(m.appetite, "6 weeks");
  assert.deepEqual(mergeBriefIntoRoadmapBrief(m, brief), m);
});

test("itemsOf prefers bullets, falls back to lines, drops blanks", () => {
  assert.deepEqual(itemsOf("- a\n\n* b"), ["a", "b"]);
  assert.deepEqual(itemsOf("one\ntwo"), ["one", "two"]);
});
