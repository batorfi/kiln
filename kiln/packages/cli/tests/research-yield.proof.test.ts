// r34 T037 (FR-036, SC-005): on the REAL lane, feature work waits for research at most for the reply in progress, and research never runs on a lane held for a judge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { until, wait } from "../../bench/tests/support/factory.ts";
import { json } from "./support/kiln.ts";
import { MODEL, makeWorld, openResearch, reply } from "./support/research.ts";

const READ = { tool: "read-source", args: { ref: "code:src/lease.ts" } };
const DONE = JSON.stringify({ findings: [], confidence: { level: "low", why: "" }, notFound: [] });

test("feature work gets the lane after one reply, every time; research then finishes; a held lane is left alone", async () => {
  const w = makeWorld();
  let replies = 0;
  let open: (() => void) | null = null;
  const o = await openResearch(w, async (i) => { replies++; await new Promise<void>((r) => { open = r; }); open = null; return reply(i, [READ, READ, READ, READ, DONE]); });
  const letGo = async (): Promise<void> => { await until("a reply is in progress", () => open !== null); open!(); };
  try {
    const S = ["--store", w.storeDir];
    const { id, digest } = json(await w.run("q", ...S, "--json"));
    // held for a judge: the research waits, and says why
    await o.lane.api.acquire(9001, { model: MODEL, hold: true });
    await o.lane.api.release(9001);
    await w.run("confirm", id, "--digest", digest, ...S);
    await wait(300);
    assert.equal(replies, 0);
    assert.match((await w.run("status", id, ...S)).stdout, /the model is held for a judge/);
    await o.lane.api.acquire(9002, { model: MODEL });
    await o.lane.api.release(9002);
    for (let n = 1; n <= 3; n++) {
      await until("a reply is in progress", () => replies === n && open !== null);
      let served = false;
      const feature = o.lane.api.acquire(9100 + n, { model: MODEL }).then(() => { served = true; });
      await wait(50);
      assert.equal(served, false, "a reply in progress is not cut short");
      await letGo();
      await feature;
      assert.equal(replies, n, "no further reply was started while feature work waited");
      await wait(50);
      assert.equal(replies, n);
      await o.lane.api.release(9100 + n);
    }
    await letGo();
    await letGo();
    await until("the research ends", () => o.store.session(id)!.state === "complete");
    assert.equal(replies, 5, "giving way repeated nothing");
  } finally {
    (open as (() => void) | null)?.();
    await o.close();
    w.remove();
  }
});
