// r44 T035, T036 (SC-001, SC-002, SC-003, SC-007): one walk through every gate there is. Each place that a brief shows opens at the line that was cited, in the copy where the work is, or KILN says first what is different; and nothing is another one afterwards.
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { v2 } from "#contracts/flow/v2.ts";
import { withReader } from "#durable/record/tools.ts";
import { fingerprint } from "../../explore/tests/support/fingerprint.ts";
import { drive, INTERFACE } from "../../durable/tests/walk/support.ts";
import { FOUND, gateRoom } from "./support/gate-room.ts";

const claim = { claimId: "c1", itemId: "i1", workshop: "Mara's workshop", paths: ["loans.ts", "not/here.ts"], kind: "exclusive", createdAt: "2026-12-01T00:00:00Z", renewedAt: "2026-12-01T00:00:00Z" };
const team = { roadmapItems: async () => null, claims: async () => [claim], overlapFor: async () => [{ claim, blocking: false }], activeGrantFor: async () => null, requestsFor: async () => [], requiredReviewsFor: async () => [], knowledgeUpdatedAfter: async () => null };
const itemsOf = (v: any): any[] => v.parts.flatMap((p: any) => p.blocks).filter((b: any) => b.kind === "items").flatMap((b: any) => b.items);
const placesOf = (v: unknown): any[] => { const out: any[] = [], into = (x: any): void => { if (x && typeof x === "object") { if (typeof x.seal === "string") out.push(x); else Object.values(x).forEach(into); } }; into(v); return out; };

test("every place in every brief opens where it was cited, a wrong one has no link, and nothing has changed after it", () => gateRoom(FOUND, async (x) => {
  const met: Record<string, number> = {}, store = join(x.ws, "../s"), record = (): Promise<string> => withReader(store, async (r) => JSON.stringify([await r.tasks(), await r.snapshot("kiln.roadmap-row", "loans"), await r.snapshot("kiln.walk", "loans")]));
  let after: string | undefined;
  for (;;) {
    const { openGate: g } = await x.f.walks.next("loans", after); if (!g) break;
    const v: any = await x.g.gate(g.gateId), all = placesOf(v), before = [fingerprint(x.ws), fingerprint(x.own), await record(), (await x.f.brief(g.gateId))!.stateVersion]; met[g.gateKey] = all.length;
    for (const p of all) {
      const n = x.zed.starts().length, r = await x.places.open(p.seal); assert.deepEqual([r.state, p.copy], ["opened", "work"], `${g.gateKey}: ${p.file}`);
      assert.deepEqual(x.zed.starts().slice(n), [p.file === "" ? [x.ws] : [x.ws, `${join(x.ws, p.file)}:${Math.max(1, p.from)}`]], g.gateKey);
    }
    for (const i of itemsOf(v)) { const said = FOUND.find((f) => f.text === i.text); if (!said) continue; const cited = (said.places ?? []).filter((p) => p.file === "loans.ts" && p.from < 90), shown = (i.places ?? []).filter((p: any) => p.seal); assert.deepEqual(shown.map((p: any) => [p.file, p.from, p.to]), cited.map((p) => [p.file, p.from, p.to]), `${g.gateKey}: ${i.text}`); assert.equal((i.places ?? []).length, Math.max(1, (said.places ?? []).length), "a wrong or missing place is told"); }
    assert.ok(!JSON.stringify(v).includes(x.ws)); assert.deepEqual([fingerprint(x.ws), fingerprint(x.own), await record(), (await x.f.brief(g.gateId))!.stateVersion], before, `${g.gateKey}: nothing is another one`);
    // the work goes on while the brief is read: moved, changed and gone are each told before anything opens
    const lines = all.filter((p) => p.from > 0), file = join(x.ws, "loans.ts"), was = readFileSync(file, "utf8"), n = x.zed.starts().length;
    try {
      writeFileSync(file, `// new\n${was}`); for (const p of lines) assert.deepEqual(await x.places.open(p.seal), { state: "moved", line: p.from + 1 }, g.gateKey);
      writeFileSync(file, was.replace("DAYS = 14", "DAYS = 15")); for (const p of lines) assert.equal((await x.places.open(p.seal)).state, "changed", g.gateKey);
      rmSync(file); for (const p of all.filter((q) => q.file !== "")) assert.equal((await x.places.open(p.seal)).state, "gone", g.gateKey);
    } finally { writeFileSync(file, was); }
    assert.equal(x.zed.starts().length, n, "none of them opened");
    await drive(x.f, "loans", (o) => (o.gateId === g.gateId ? { decidedBy: "human@anna", ...(o.gateKey === "gate0" ? { admit: {} } : {}) } : undefined)); after = g.gateId;
  }
  const every = v2.gates.map((k) => k.key).filter((k) => k !== "gate0"); assert.deepEqual(Object.keys(met).sort(), [...every].sort(), "every kind of gate after the first was read");
  assert.ok(met["6-review"]! >= 4 && met["4-plan"]! >= 3 && met["9-pr"]! >= 3, `findings, claims, overlaps and the folder: ${JSON.stringify(met)}`);
}, { stop: "1-concept", walk: INTERFACE, team }));
test("at the Roadmap gate, claimed files are places and there is no folder yet", () => gateRoom(FOUND, async (x) => {
  const v: any = await x.read(), all = placesOf(v); assert.deepEqual([...new Set(all.map((p) => [p.file, p.from, p.copy].join()))], ["loans.ts,0,work"]); assert.equal(v.folder, undefined); for (const p of all) assert.equal((await x.places.open(p.seal)).state, "opened");
}, { stop: "gate0", walk: INTERFACE, team }));
