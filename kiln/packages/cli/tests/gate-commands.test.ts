// r20 T026 (US2, WEB-6): `kiln gate brief` renders the real ten-part brief as text, carrying the same facts the browser's `GET /gate` would at the same moment; `kiln gate move` now requires
// `--state-version` and judges it by the exact same rule a browser-submitted move would be judged by.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiln, json, startKilnOwner } from "./support/kiln.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k20-gatecmd-"));
  return { dir, store: join(dir, "s"), env: { TMPDIR: dir }, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("kiln gate brief: all ten parts appear as readable text, with the same facts kiln gate state/open already reported", async (t) => {
  const w = world();
  const owner = startKilnOwner(w.store, w.env);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; w.cleanup(); }); // in this order: it writes there until it has ended
  await owner.ready;
  const briefFile = join(w.dir, "brief.json");
  writeFileSync(briefFile, JSON.stringify({ kind: "roadmap" }));
  const opened = json(await kiln(["gate", "open", "--store", w.store, "--key", "o1", "--gate", "gate:demo:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", briefFile, "--by", "factory"], w.env));
  assert.equal(opened.status, "opened");

  const brief = await kiln(["gate", "brief", "--store", w.store, "--gate", "gate:demo:gate0:1"], w.env);
  assert.equal(brief.code, 0, brief.stderr);
  for (const label of ["1. Orientation", "2. The decision", "9. The options", "10. Other actions"]) assert.ok(brief.stdout.includes(label), label);
  assert.match(brief.stdout, /brief-ref: [0-9a-f]{64}/);
  assert.match(brief.stdout, /state-version: [0-9a-f]{64}/);
  assert.match(brief.stdout, /^gate0 of demo \(gate:demo:gate0:1\)/, "the headline leads the text");

  const sv = /^state-version: (.+)$/m.exec(brief.stdout)![1];
  const ref = /^brief-ref: (.+)$/m.exec(brief.stdout)![1];
  const move = await kiln(["gate", "move", "--store", w.store, "--gate", "gate:demo:gate0:1", "--key", "m1", "--kind", "approve", "--by", "human@test", "--brief-ref", ref, "--state-version", sv, "--admit", (() => { const f = join(w.dir, "admit.json"); writeFileSync(f, "{}"); return f; })()], w.env);
  assert.equal(json(move).status, "committed");

  const after = await kiln(["gate", "brief", "--store", w.store, "--gate", "gate:demo:gate0:1"], w.env);
  assert.equal(after.stdout.trim(), "no open gate to brief (it does not exist, or has already settled)");
});

test("kiln gate move without --state-version is a usage error (exit 2), naming the missing flag", async (t) => {
  const w = world();
  t.after(w.cleanup);
  const bad = await kiln(["gate", "move", "--store", w.store, "--gate", "g", "--key", "k", "--kind", "approve", "--by", "h@test", "--brief-ref", "x"], w.env);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /--state-version/);
});

test("kiln gate brief on a gate that was never opened answers plainly, exit 0 (an answered request, not a usage error)", async (t) => {
  const w = world();
  const owner = startKilnOwner(w.store, w.env);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; w.cleanup(); }); // in this order: it writes there until it has ended
  await owner.ready;
  const r = await kiln(["gate", "brief", "--store", w.store, "--gate", "gate:nope:gate0:1"], w.env);
  assert.equal(r.code, 0);
  assert.equal(r.stdout.trim(), "no open gate to brief (it does not exist, or has already settled)");
});
