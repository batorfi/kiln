// r60 T051 (SC-013): a factory without a concept set sees nothing of r60 — in no brief, no need, no event and no command. (The briefs of r59's code and of this were also compared line by line: notes.md, T051.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { renderBrief } from "../src/brief-text.ts";
import { DECIDER, INTERFACE, PLAIN } from "../../durable/tests/walk/support.ts";
import { kiln } from "./support/kiln.ts";

test("without a concept set, a whole feature shows nothing new", async () => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k60same-"))), store = join(root, "store");
  let heads = 0;
  const f = await openFactory({ store, concepts: makeConceptsPort(join(root, "vault")), rebase: { rebase: async () => ({ status: "clean" }), head: async () => { heads++; return null; } } as never });
  try {
    await f.ready;
    for (const [feature, input] of [["plain", PLAIN], ["interface", INTERFACE]] as const) {
      await f.walks.admit(`a-${feature}`, feature, input);
      for (let after: string | undefined, n = 0; ; n++) {
        const g = (await f.walks.next(feature, after)).openGate;
        if (!g) { assert.ok(n > 5); break; }
        const b = (await f.brief(g.gateId))!, evidence = b.evidence as Record<string, Record<string, unknown> | null>;
        assert.ok(!("conceptContext" in evidence), g.gateId);
        for (const key of ["changed", "marked"]) assert.ok(!(key in (evidence.concepts ?? {})) || typeof evidence.concepts === "string", `${key} at ${g.gateId}`);
        assert.ok(!("basisNamed" in (evidence.judgeVerdict ?? {})), g.gateId);
        assert.doesNotMatch(renderBrief(b as never), /meant to be|Changed since a Roadmap|rests on:|merged code/);
        await f.gates.submit(g.gateId, `m:${g.gateId}`, { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: b.stateVersion, ...(g.gateKey === "gate0" ? { admit: {} } : {}) } as never);
        after = g.gateId;
      }
    }
    assert.equal(heads, 0, "and git is not asked where the worktree is");
    assert.doesNotMatch(JSON.stringify(await f.needs()), /concept/);
  } finally { await f.close(); }
  try {
    assert.deepEqual((await showRecord(store)).filter((e) => String(e.type).startsWith("concept.") || String(e.type).startsWith("roadmap.row-propos")), []);
    const at = ["--store", store, "--host-dir", join(root, "host"), "--vault-path", join(root, "vault"), "--factory", "default", "--by", "ana"];
    assert.match((await kiln(["concept", "differences", ...at])).stdout, /^No open differences\.\n$/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
