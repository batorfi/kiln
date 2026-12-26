// r43 T029, T030 (FR-017, FR-040): a model elsewhere is counted, limited and named in the report; the repository's own tests run in a copy, with a short list of variables.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { showRecord } from "#durable/record/tools.ts";
import { baselineOf } from "../src/look.ts";
import { scan, withSpace } from "../src/serve.ts";
import { environmentFor } from "#bench/spike/command.ts";
import { planTests, runTests } from "../src/tests.ts";
import { played, SHOP, withWorld, type World } from "./support/world.ts";

const used = (w: World): Record<string, unknown>[] => readEvents(join(w.home.hostDir, "events.jsonl")).filter((e) => e.type === "model.request-settled").map((e) => e.data as Record<string, unknown>);

test("each reply of a model elsewhere is recorded with its cost, no memory is claimed for it, and the report says what left and to whom", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), away = played((m) => `# ${m}\n\nText.\n`, { sentTo: "far (https://far.invalid)" });
  const r = await scan(w.home, "shop", { by: "ana", model: async () => away });
  assert.equal(used(w).length, r.result.modulesWritten);
  assert.ok(used(w).every((u) => Number.isInteger(u.unit) && Number.isInteger(u.ms) && (u.ms as number) >= 0), "r36: which step asked, and how long the model took");
  assert.ok(used(w).every((u) => u.factory === "explore-shop" && u.row === "explore" && u.locality === "remote" && u.costUsd === 0.5));
  assert.ok((away.lane.api as unknown as { asked: unknown[] }).asked.every((m) => m === undefined));
  const report = readdirSync(join(s.knowledge, "pages/codebase")).find((n) => n.startsWith("Scan report"))!;
  assert.match(readFileSync(join(s.knowledge, "pages/codebase", report), "utf8"), /Left the machine: the files of each module .* to far \(https:\/\/far\.invalid\)/);
}));

test("when the budget is used up nothing more is asked, and the scan still ends", () => withWorld(SHOP, async (w) => {
  await w.open();
  const r = await scan(w.home, "shop", { by: "ana", model: async () => played((m) => `# ${m}\n\nText.\n`, { sentTo: "far" }), budgetReached: () => (used(w).length >= 1 ? "the budget is used up" : null) });
  assert.equal(used(w).length, 1);
  assert.equal(r.result.modulesWritten, 1);
}));

test("with a model on this machine the report says that nothing left", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  await scan(w.home, "shop", { by: "ana", model: async () => played((m) => `# ${m}\n\nText.\n`) });
  const report = readdirSync(join(s.knowledge, "pages/codebase")).find((n) => n.startsWith("Scan report"))!;
  assert.match(readFileSync(join(s.knowledge, "pages/codebase", report), "utf8"), /Left the machine: nothing/);
}));

test("a command gets the few variables it needs and those that were named, and no key of KILN's", () => {
  const env = environmentFor(["WANTED"], { PATH: "/bin", HOME: "/h", WANTED: "yes", ANTHROPIC_API_KEY: "no", OPENROUTER_API_KEY: "no", PARALLEL_API_KEY: "no", KILN_X: "no" }, "/t");
  assert.deepEqual(env, { TMPDIR: "/t", CI: "1", PATH: "/bin", HOME: "/h", WANTED: "yes" });
});

const FLAKY = {
  "package.json": JSON.stringify({ name: "shop", scripts: { test: "node check.js", "test:flaky": "node flaky.js", "test:bad": "node bad.js" } }),
  "check.js": 'const fs = require("fs"); if (process.env.SECRET_KEY || !fs.existsSync("installed")) process.exit(1);\n',
  "flaky.js": 'const fs = require("fs"); const f = "n"; const n = fs.existsSync(f) ? +fs.readFileSync(f) : 0; fs.writeFileSync(f, String(n + 1)); process.exit(n === 0 ? 1 : 0);\n',
  "bad.js": "process.exit(1);\n",
};
const left = (): string[] => readdirSync(tmpdir()).filter((n) => n.startsWith("kiln-explore-tests-"));

test("the repository's tests run after the setup command, in a copy that is gone afterwards, and the overview tells flaky from failing", () => withWorld(FLAKY, async (w) => {
  const s = await w.open(), before = left();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  process.env.SECRET_KEY = "x";
  try {
    const plan = await planTests(s, { setup: "echo 1 > installed" });
    assert.ok(!plan.variables.includes("SECRET_KEY"));
    const r = await withSpace(w.home, "shop", { by: "ana" }, (x) => runTests(x, plan));
    assert.deepEqual(Object.fromEntries(r.tests.map((t) => [t.name.replace("npm run ", ""), t.status])), { test: "passing", "test:flaky": "flaky", "test:bad": "failing" });
  } finally {
    delete process.env.SECRET_KEY;
  }
  assert.deepEqual(left().filter((n) => !before.includes(n)), []);
  assert.equal(existsSync(join(w.repo, "installed")), false);
  assert.equal((await baselineOf(s))?.commit, s.commit);
  assert.ok((await showRecord(s.store)).some((e) => e.type === "baseline.refreshed" && e.actor === "human@ana"));
  const page = readFileSync(join(s.knowledge, "pages/codebase/Test landscape.md"), "utf8");
  assert.match(page, /## Last run/);
  assert.match(page, /test:flaky`: flaky \(1 of 3 runs failed\)/);
}));

test("a setup command that fails is shown, and no test runs", () => withWorld(FLAKY, async (w) => {
  const s = await w.open(), before = left();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const plan = await planTests(s, { setup: "echo nothing to install from; exit 3" });
  await assert.rejects(withSpace(w.home, "shop", { by: "ana" }, (x) => runTests(x, plan)), /setup command failed[\s\S]*nothing to install from/);
  assert.equal((await baselineOf(s))?.commit, undefined);
  assert.deepEqual(left().filter((n) => !before.includes(n)), []);
  await assert.rejects(planTests(s, { env: ["NOT_THERE_1"] }), /no variable NOT_THERE_1/);
}));
