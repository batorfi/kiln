// r36 T030 (FR-043, research R8): the file of the tools. It holds times and names, it ages out, and nothing that is wrong with it stops anybody.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { ageOut, noteTool, toolsOf, toolsPath, tracesDir } from "#server/insight/tools-file.ts";
import { setTraces, traceSettings } from "#server/insight/trace-settings.ts";

const DAY = 86_400_000, NOW = Date.UTC(2026, 11, 20), at = (f: (dir: string) => void) => () => { const dir = mkdtempSync(join(tmpdir(), "kiln-tools-file-")); try { f(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const use = (over: object = {}) => ({ factory: "billing", row: "r7", unit: 7, tool: "read-file", at: NOW - 1000, ms: 12, failed: false, ...over });

test("a use is a line of five facts, in a file that only this person can read", at((dir) => {
  noteTool(dir, { ...use(), path: "/Users/anna/secret", content: "the plan" } as never); noteTool(dir, use({ unit: 8, tool: "write-file", failed: true }));
  const file = toolsPath(dir, "billing", "r7"), lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines[0], { unit: 7, tool: "read-file", at: NOW - 1000, ms: 12, failed: false }); assert.equal(lines.length, 2); assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(toolsOf(dir, "billing", "r7", NOW).uses.map((u) => [u.unit, u.tool, u.failed]), [[7, "read-file", false], [8, "write-file", true]]);
}));
test("no name leads out of the folder, and names that a disk takes for one stay apart", at((dir) => {
  for (const row of ["../../x", "/etc/x", "R7", "r7", ".", "..", "a/b", "é", ""]) noteTool(dir, use({ row, tool: `t${row}` }));
  assert.equal(readdirSync(tracesDir(dir, "billing")).length, 9); assert.deepEqual(readdirSync(dir), ["traces"]); assert.deepEqual(toolsOf(dir, "billing", "R7", NOW).uses.map((u) => u.tool), ["tR7"]);
  assert.notEqual(tracesDir(dir, "export.json"), join(dir, "traces", "export.json"));
}));
test("a disk that takes nothing, a folder that is a file and half a line stop nobody", at((dir) => {
  mkdirSync(join(dir, "traces")); chmodSync(join(dir, "traces"), 0o500); noteTool(dir, use()); chmodSync(join(dir, "traces"), 0o700); assert.deepEqual(toolsOf(dir, "billing", "r7", NOW), { uses: [], goneAt: null });
  writeFileSync(join(dir, "traces", "billing"), ""); noteTool(dir, use()); assert.equal(ageOut(dir, "billing", NOW), 0); rmSync(join(dir, "traces", "billing"));
  noteTool(dir, use()); appendFileSync(toolsPath(dir, "billing", "r7"), '{"unit":9,"tool":"wri\n[1]\nnull\n{"unit":-1,"tool":"x","at":1,"ms":1}\n'); noteTool(dir, use({ unit: 10 })); assert.deepEqual(toolsOf(dir, "billing", "r7", NOW).uses.map((u) => u.unit), [7, 10]);
}));
test("90 days after the last tool of a feature they go, all at once, and the day is still known", at((dir) => {
  const old = NOW - 91 * DAY; noteTool(dir, use({ at: old, ms: 0 })); noteTool(dir, use({ row: "r8", at: old })); noteTool(dir, use({ row: "r8", at: NOW - DAY }));
  assert.deepEqual(toolsOf(dir, "billing", "r7", NOW), { uses: [], goneAt: old + 90 * DAY }, "not told, though nobody has taken them away yet"); assert.equal(toolsOf(dir, "billing", "r8", NOW).uses.length, 2);
  for (const r of ["r7", "r8"]) utimesSync(toolsPath(dir, "billing", r), new Date(old), new Date(old));
  assert.equal(ageOut(dir, "billing", NOW), 1); assert.doesNotMatch(readFileSync(toolsPath(dir, "billing", "r7"), "utf8"), /read-file/); assert.deepEqual(toolsOf(dir, "billing", "r7", NOW), { uses: [], goneAt: old + 90 * DAY });
  assert.equal(ageOut(dir, "billing", NOW + DAY / 2), 0); noteTool(dir, use({ unit: 12 })); assert.deepEqual(toolsOf(dir, "billing", "r7", NOW), { uses: [{ unit: 12, tool: "read-file", at: NOW - 1000, ms: 12, failed: false }], goneAt: old + 90 * DAY }, "taken up again: the new ones stand, and that older ones are gone too");
}));
test("how long is a person's to say, for each factory, and it is noted who said it", at((dir) => {
  noteTool(dir, use({ at: NOW - 10 * DAY })); assert.equal(traceSettings(dir, "billing").keepDays, 90); setTraces(dir, "billing", { keepDays: 7 }, "human@anna", NOW);
  assert.equal(toolsOf(dir, "billing", "r7", NOW).uses.length, 0); assert.equal(traceSettings(dir, "orders").keepDays, 90); assert.deepEqual([traceSettings(dir, "billing").on, traceSettings(dir, "billing").by], [false, null]);
  const e = readEvents(join(dir, "events.jsonl")).at(-1)!; assert.deepEqual([e.type, e.actor, e.data], ["trace.settings-changed", "human@anna", { factory: "billing", export: "off", port: 4318, keepDays: 7 }]);
  for (const bad of [{ keepDays: 0 }, { keepDays: 1.5 }, { port: 0 }, { port: 70_000 }, { host: "10.0.0.7" as never }]) assert.throws(() => setTraces(dir, "billing", bad, "human@anna", NOW), RangeError); assert.equal(readEvents(join(dir, "events.jsonl")).length, 1);
}));
test("a settings file that somebody spoilt, or that names another machine, sends nothing", at((dir) => {
  const file = join(dir, "traces", "export.json"); setTraces(dir, "billing", { on: true, from: 4 }, "human@anna", NOW); assert.equal(traceSettings(dir, "billing").on, true); assert.equal(traceSettings(dir, "__proto__").on, false);
  for (const text of ["", "[]", "{", '{"billing":null}', '{"billing":{"on":true,"host":"traces.example.com","port":4318,"from":0}}', '{"billing":{"on":true,"host":"127.0.0.1","port":"4318","from":0}}', '{"billing":{"on":"yes","host":"127.0.0.1","port":4318,"from":0}}']) { writeFileSync(file, text); assert.equal(traceSettings(dir, "billing").on, false, text); }
  assert.ok(existsSync(file));
}));
