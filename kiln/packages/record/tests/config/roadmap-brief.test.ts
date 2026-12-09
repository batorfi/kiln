// `record/src/config/roadmap-brief.ts` (r22 US1, FR-001-004): shape validation, absent-file default, and
// "previous valid content kept on an invalid write" (FR-002).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EMPTY_BRIEF, checkRoadmapBrief, readRoadmapBrief, writeRoadmapBrief, writeRoadmapBriefFromYamlText, RoadmapBriefParseError } from "#record/config/roadmap-brief.ts";

const dir = () => mkdtempSync(join(tmpdir(), "roadmap-brief-"));

test("an absent file reads as every field empty (FR-004)", () => {
  assert.deepEqual(readRoadmapBrief(dir()), EMPTY_BRIEF);
});

test("a valid write round-trips through a read", () => {
  const d = dir();
  const brief = { ...EMPTY_BRIEF, goals: ["ship r22"], mustNots: ["touch specs/ROADMAP.md"], ownRows: [{ short: "a candidate row", after: ["r21"] }] };
  const result = writeRoadmapBrief(d, brief);
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(readRoadmapBrief(d), brief);
});

test("an invalid write is refused and leaves no file behind (FR-002)", () => {
  const d = dir();
  const result = writeRoadmapBrief(d, { ...EMPTY_BRIEF, appetite: 7 as unknown as string });
  assert.equal(result.ok, false);
  assert.deepEqual(readRoadmapBrief(d), EMPTY_BRIEF);
});

test("an invalid write never clobbers previously valid content (FR-002)", () => {
  const d = dir();
  const good = { ...EMPTY_BRIEF, goals: ["keep me"] };
  assert.deepEqual(writeRoadmapBrief(d, good), { ok: true });
  const bad = { ...EMPTY_BRIEF, goals: ["x"], pointers: [7 as unknown as string] };
  assert.equal(writeRoadmapBrief(d, bad).ok, false);
  assert.deepEqual(readRoadmapBrief(d), good);
});

test("checkRoadmapBrief refuses an unknown field and a malformed own_rows entry", () => {
  assert.ok(checkRoadmapBrief({ goals: [], unknown_field: 1 }).some((f) => f.code === "roadmap-brief-field-unknown"));
  assert.ok(checkRoadmapBrief({ own_rows: [{ after: ["r1"] }] }).some((f) => f.code === "roadmap-brief-field-invalid"));
  assert.deepEqual(checkRoadmapBrief("not an object"), [{ code: "roadmap-brief-invalid", file: "roadmap-brief.md", detail: "roadmap-brief.md: expected a YAML mapping" }]);
});

test("a hand-edited, malformed file on disk throws rather than silently reading as empty", () => {
  const d = dir();
  assert.deepEqual(writeRoadmapBrief(d, EMPTY_BRIEF), { ok: true });
  const path = join(d, "roadmap-brief.md");
  const text = readFileSync(path, "utf8").replace("goals: []", "goals: 7");
  writeFileSync(path, text);
  assert.throws(() => readRoadmapBrief(d), RoadmapBriefParseError);
});

test("writeRoadmapBriefFromYamlText parses and writes (kiln roadmap brief edit's own stdin path, boundary-respecting)", () => {
  const d = dir();
  const result = writeRoadmapBriefFromYamlText(d, "goals:\n  - ship r22\nmust_nots:\n  - touch specs/ROADMAP.md\n");
  assert.deepEqual(result, { ok: true });
  const brief = readRoadmapBrief(d);
  assert.deepEqual(brief.goals, ["ship r22"]);
  assert.deepEqual(brief.mustNots, ["touch specs/ROADMAP.md"]);
});

test("writeRoadmapBriefFromYamlText refuses malformed YAML text, never writing", () => {
  const d = dir();
  const result = writeRoadmapBriefFromYamlText(d, "goals: [unterminated");
  assert.equal(result.ok, false);
  assert.deepEqual(readRoadmapBrief(d), EMPTY_BRIEF);
});

test("writeRoadmapBriefFromYamlText refuses an invalid shape, never writing", () => {
  const d = dir();
  const result = writeRoadmapBriefFromYamlText(d, "goals: 7\n");
  assert.equal(result.ok, false);
});
