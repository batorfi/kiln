// r69 T032 (FR-007, SC-009): KILN is killed at any moment of a step. The course loses at most the line that was being written, and the step goes on in the same course.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coursePath } from "#server/insight/course.ts";
import { stepView } from "#server/insight/step-view.ts";
import { featureRecord } from "#server/records.ts";

const CHILD = join(import.meta.dirname, "support/course-owner.ts"), linesOf = (p: string): string[] => (existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean) : []);
const child = (dir: string, host: string) => { const c = spawn(process.execPath, [CHILD, dir, host], { stdio: ["ignore", "ignore", "pipe"] }); let err = ""; c.stderr!.on("data", (d) => { err += d; }); return { c, end: new Promise<{ code: number | null; err: string }>((r) => c.once("exit", (code) => r({ code, err }))) }; };
for (const at of [1, 7, 40, 150]) test(`killed after ${at} pieces: what was written is there, and the step goes on`, { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k69-kill-")), host = join(dir, "host"), noted = join(dir, "noted.txt"); try {
    const a = child(dir, host); for (let i = 0; linesOf(noted).length < at; i++) { if (i > 6000 || a.c.exitCode !== null) throw new Error((a.c.kill(), (await a.end).err || "it did not come so far")); await new Promise((r) => setTimeout(r, 5)); } a.c.kill("SIGKILL"); await a.end; const had = linesOf(noted);
    const q = { store: join(dir, "s"), hostDir: host, factory: "shop", feature: "retry" }, r = (await featureRecord(q))!, unit = r.steps.find((s) => /T001$/.test(r.labels.get(s.unit)!))!.unit, file = coursePath(host, "shop", "retry", unit), before = readFileSync(file, "utf8"), words = (t: string): string => t.split("\n").flatMap((l) => { try { return JSON.parse(l).add ?? ""; } catch { return []; } }).join("");
    assert.ok(words(before).startsWith(had.map((x) => `${x} `).join("")), "nothing that was written is lost");
    const b = await child(dir, host).end; assert.equal(b.code, 0, b.err); const after = readFileSync(file, "utf8"); assert.ok(after.startsWith(before)); const v = (await stepView({ ...q, unit, running: false }))!; assert.equal(v.state, "done"); assert.equal(v.again, 1); assert.equal(v.course.lines.filter((l) => l.k === "begin").length, 2); assert.match(words(after.slice(before.length)), /b0 b1 b2 (all passed\n)?$/); assert.equal(v.course.lines.at(-1)!.k === "end" || v.course.lines.some((l) => l.k === "end"), true);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});
