// r65 T016 (FR-018, SC-004): KILN ends at each point of a clarification. Started again it goes on: no answer is lost and none stands there twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { G, ME, openClarifying, resting, SPEC } from "./support-child-clarifying.ts";

const child = (dir: string, at: string, back: boolean): Promise<string | null> => new Promise((done) => { const { NODE_TEST_CONTEXT: _, ...env } = process.env, p = spawn(process.execPath, [join(import.meta.dirname, "support-child-clarifying.ts"), dir, at, ...(back ? ["back"] : [])], { stdio: "ignore", env }), t = setTimeout(() => p.kill("SIGTERM"), 60_000); p.on("exit", (_c, signal) => { clearTimeout(t); done(signal); }); });
// looking: ask 1, take 1; the answer: entry, kept 1, written 1, ask 2, take 2, apply, kept 2, written 2; taking back: back, kept 3, written 3
for (const [at, back] of [["feature.clarify-ask", false], ["feature.clarify-take", false], ["feature.clarify-entry", false], ["feature.clarify-kept", false], ["feature.clarify-written", false], ["feature.clarify-ask#2", false], ["feature.clarify-take#2", false], ["feature.clarify-apply", false], ["feature.clarify-kept#2", false], ["feature.clarify-written#2", false], ["feature.clarify-back", true], ["feature.clarify-kept#3", true], ["feature.clarify-written#3", true]] as const) test(`killed at ${at}, it goes on where it was`, { concurrency: false }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k65k-")); try {
    assert.equal(await child(dir, at, back), "SIGKILL"); const f = await openClarifying(dir); try {
      await f.ready; const spec = join(dir, "copy/retry/specs/001-retry/spec.md"); let v = await resting(f);
      if (v.now!.question?.n === 1) { assert.equal(readFileSync(spec, "utf8"), SPEC); const r = await f.clarify.act(G, "one", ME, { do: "answer", n: 1, text: "90 seconds" }); assert.equal(r.status, "applied"); v = await resting(f); }
      const now = readFileSync(spec, "utf8"); assert.equal(v.now!.state, "asking"); assert.equal(v.now!.question!.name, "the pause"); assert.equal(v.now!.answers.length, 1);
      if (back) { assert.equal(now, SPEC); assert.equal(v.now!.answers[0]!.state, "taken-back"); assert.equal((await f.inspect()).outbox.filter((e) => e.type === "gate.clarify-taken-back").length, 1); }
      else { assert.equal((now.match(/^- Q: /gm) ?? []).length, 1); assert.equal((now.match(/FR-003/g) ?? []).length, 1); assert.match(now, /within 90 seconds\./); assert.equal(v.now!.answers[0]!.state, "written"); assert.equal(v.now!.change, 2); assert.equal((await f.clarify.act(G, "one", ME, { do: "answer", n: 1, text: "90 seconds" })).status, "repeat"); }
      const paper = (await f.clarify.of(G))!; assert.equal(paper.now!.nth, 2);
    } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
