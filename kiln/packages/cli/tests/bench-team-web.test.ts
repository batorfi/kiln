// r35 T047 to T049 on the Bench screen: what leaves is shown first and sent as it was shown, by the same service as the terminal's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runGit } from "../../bench/tests/support/spike.ts";
import { benchScreen, twoBenches } from "./support/bench-shops.ts";

const KEY = ["AKIA", "Z7Q2M4X9", "K1T8W3PD"].join("");
test("the routes: tell, share, hand on, take and propose, each only with the digest of what was shown", () => twoBenches(async ({ ann, ben, product }) => {
  const note = await ann.note("# Exports stream well\n\nThree products use a cursor.\n"), c = (await ann.data("candidate", "propose", "--name", "Fast exports", "--sentence", "In seconds.", "--yes")).id; let handed = "";
  await benchScreen(ann, async (x) => {
    assert.equal((await x.get("/bench")).member, "ann");
    await x.did("team tell", { text: "  faster   exports " }); assert.equal((await x.act("team tell", { text: `it is ${KEY}` })).status, 422);
    const s = await x.did("team share", { id: note }); assert.match(s.seen.text, /Three products/); assert.equal((await x.get("/bench/team")).shared.length, 0);
    assert.equal((await x.act("team share", { id: note, confirmed: "0".repeat(16) })).status, 409);
    const at = (await x.did("team share", { id: note, confirmed: s.digest })).id; assert.equal(at, `ann--${note}`);
    const e = await x.did("candidate evidence", { id: c, page: `shared/${at}` }); assert.equal(e.seen.page.ref, `shared/${at}@1`); await x.did("candidate evidence", { id: c, page: `shared/${at}`, confirmed: e.digest });
    const t = await x.did("candidate to-team", { id: c }); assert.equal(t.seen.item.candidate.evidence[0].title, "Exports stream well"); assert.deepEqual((await x.did("candidate to-team", { id: c, confirmed: t.digest })).asked, ["ben"]);
    const spike = await x.did("spike start", { question: "Can it be faster?", judgedBy: "under a second" }), folder = (await x.get(`/bench/spike?id=${spike.id}`)).folder;
    writeFileSync(join(folder, "k.mjs"), `const k = "${KEY}";\n`); runGit(folder, "add", "-A"); runGit(folder, "commit", "-q", "-m", "one"); writeFileSync(join(folder, "k.mjs"), "1\n");
    const found = (await x.did("spike hand-on", { id: spike.id, to: "ben", confirmed: "0".repeat(16) })).findings; assert.equal(found.length, 1); assert.ok(!JSON.stringify(found).includes(KEY)); assert.equal(runGit(product, "branch", "--list", "spike/*"), "");
    const h = await x.did("spike hand-on", { id: spike.id, to: "ben", notSecret: [found[0].id] }); writeFileSync(join(folder, "later.mjs"), "2\n");
    assert.equal((await x.act("spike hand-on", { id: spike.id, to: "ben", notSecret: [found[0].id], confirmed: h.digest })).status, 409, "the branch is another one now"); assert.equal(runGit(product, "branch", "--list", "spike/*"), "");
    const again = await x.did("spike hand-on", { id: spike.id, to: "ben", notSecret: [found[0].id] }); handed = (await x.did("spike hand-on", { id: spike.id, to: "ben", notSecret: [found[0].id], confirmed: again.digest })).id;
  });
  await benchScreen(ben, async (x) => {
    const t = await x.did("team look"); assert.deepEqual([t.looking[0].words, t.looking[0].by, t.shared[0].title, t.handed[0].id], ["faster exports", "ann", "Exports stream well", handed]); assert.equal((await x.get("/bench")).handed, 1);
    const mine = await x.did("spike take", { id: handed }); assert.equal((await x.get(`/bench/spike?id=${mine.id}`)).from.by, "ann"); assert.equal((await x.get("/bench")).handed, 0);
  });
}));
