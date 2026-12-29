// From the rehearsal of 2026-12-29 (design g01g): whether a feature changes what people see is said by the person when the roadmap cannot know it, and the changed files have the last word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pageAmong } from "#contracts/flow/index.ts";
import { moveHere } from "./support.ts";
import { begun, events, next } from "./support-child/building.ts";
import { openPlayed } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, roadmapGate, withRows } from "./support-child/roadmap.ts";

test("a page or how it looks counts, and what the flow names; what tests or documents have in them does not", () => {
  const rule = ["web/**"]; for (const f of ["public/index.html", "src/Cart.TSX", "styles/site.css", "web/list.js"]) assert.equal(pageAmong(["src/a.ts", f], rule), f); for (const f of ["src/a.ts", "tests/page.html", "docs/index.html", "coverage/index.html", "web/tests/list.js", "README.md"]) assert.equal(pageAmong([f], rule), undefined, f);
});
test("a feature without files in a project with pages does not begin before the person said it; both answers are kept to", async () => {
  for (const [require, gates] of [[["2a-experience", "6a-ui-review"], []], [[], ["2a-experience", "6a-ui-review"]]] as const) {
    const dir = mkdtempSync(join(tmpdir(), "k63s-")), f = await openPlayed(dir, { look: { pages: true } });
    try {
      await f.ready; await withRows(f, [{ id: "retry", short: "Retry" }, { id: "named", short: "Named", territory: ["src/**"] }]); await openRoadmap(f); const id = await roadmapGate(f), begins = ((await f.brief(id))!.evidence as unknown as { begins: { ready: { id: string; asksPages?: true }[] } }).begins; assert.deepEqual(begins.ready.map((r) => [r.id, r.asksPages]), [["retry", true], ["named", undefined]]);
      const no = await approveRoadmap(f, "retry") as { status: string; detail?: string }; assert.equal(no.status, "refused"); assert.match(no.detail!, /say whether it changes what people see \(--shows yes, or --shows no\)/);
      assert.equal((await approveRoadmap(f, "retry", { require: [...require] })).status, "committed"); await f.walks.next("retry"); assert.deepEqual((await events(f, "gate.not-applicable")).map((e) => (e.data as { gate: string }).gate).sort(), gates);
    } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
  }
});
test("the person said no, and the code changed a page: UI review comes in after Code review", () => begun(async (f) => {
  let v = await next(f); assert.equal(v.openGate?.gateKey, "6-review"); ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "a")); assert.equal(v.openGate?.gateKey, "6a-ui-review"); assert.equal((await events(f, "gate.became-applicable")).length, 1);
  ({ next: v } = await moveHere(f, "retry", v, { kind: "approve" }, "b")); assert.equal(v.openGate?.gateKey, "7-verification");
}, { admit: { require: [] }, does: (id) => (id === "T003" ? ["public/page.html"] : undefined), tasks: "# Tasks: Retry\n\n- [ ] T001 [test] A test that it tries again, in `tests/retry.test.ts` (FR-001)\n- [ ] T002 Try again after a wait, in `src/retry.ts` (FR-001)\n- [ ] T003 Say so on the page, in `public/page.html` (FR-002)\n" }));
test("the person said no, and no page changed: UI review stays out", () => begun(async (f) => {
  const v = await next(f); assert.equal((await moveHere(f, "retry", v, { kind: "approve" }, "a")).next.openGate?.gateKey, "7-verification"); assert.equal((await events(f, "gate.became-applicable")).length, 0);
}, { admit: { require: [] } }));
