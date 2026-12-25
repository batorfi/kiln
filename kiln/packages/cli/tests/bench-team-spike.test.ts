// r35 T048 (FR-072): a spike goes to a colleague: what a push would take along is looked at first, and what a person allowed does not travel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spikeRefusal } from "#workshop/spike-guard.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { everSaid, twoBenches, type Bench } from "./support/bench-shops.ts";

const KEY = ["AKIA", "Z7Q2M4X9", "K1T8W3PD"].join("");
const look = (b: Bench) => b.ok("team", "shared", "--look");
const begin = async (b: Bench): Promise<{ id: string; folder: string; branch: string }> => { const s = await b.data("spike", "start", "Can the export be faster?", "--judged-by", "under a second"); return b.store.spikes.must(s.id) as { id: string; folder: string; branch: string }; };
const keep = (b: Bench, folder: string, file: string, text: string): void => { writeFileSync(join(folder, file), text); runGit(folder, "add", "-A"); runGit(folder, "commit", "-q", "-m", `about ${file}`); };

test("a secret in any commit of the spike keeps the branch here, also one that a later commit removed; a line that is none is let through by name", () => twoBenches(async ({ ann, ben, product }) => {
  const s = await begin(ann);
  keep(ann, s.folder, "config.mjs", `// one\nexport const key = "${KEY}";\n`); const commit = runGit(s.folder, "rev-parse", "--short=7", "HEAD");
  keep(ann, s.folder, "config.mjs", "// one\nexport const key = process.env.KEY;\n");
  const said = await ann.no(new RegExp(`The branch was not pushed\\.\\s+Commit ${commit} holds what looks like a secret, in config\\.mjs, line 2\\. A later commit removed it, but a push takes the history along`), "spike", "hand-on", s.id, "--to", "ben", "--yes");
  assert.ok(!said.includes(KEY)); assert.equal(runGit(product, "branch", "--list", "spike/*"), ""); assert.equal(ann.store.spikes.must(s.id).state, "open"); assert.equal(existsSync(join(ann.s.space, "bench")), false);
  await ann.ok("spike", "hand-on", s.id, "--to", "ben", "--not-secret", `${commit}:config.mjs:2`, "--yes");
  assert.match(runGit(product, "branch", "--list", "spike/*"), /spike/);
  await look(ben); assert.match(await ben.ok("spike", "take"), /Can the export be faster/);
}));

test("what stops handing on: a base the team does not have, nobody to give it to, something that runs, and no yes", () => twoBenches(async ({ ann, product }) => {
  const s = await begin(ann); keep(ann, s.folder, "a.mjs", "1\n");
  await ann.no(/is no member of the team/, "spike", "hand-on", s.id, "--to", "carl", "--yes"); await ann.no(/that is you/, "spike", "hand-on", s.id, "--to", "ann", "--yes");
  const shown = await ann.no(/To agree: --yes/, "spike", "hand-on", s.id, "--to", "ben");
  assert.match(shown, /pushes the branch spike\/\S+ with its 1 commit to\s+\S+product\.git[\s\S]*KILN opens no pull request/);
  assert.equal(runGit(product, "branch", "--list", "spike/*"), "");
  writeFileSync(join(ann.repo, "mine.txt"), "not pushed\n"); runGit(ann.repo, "add", "mine.txt"); runGit(ann.repo, "commit", "-q", "-m", "mine");
  const later = await begin(ann);
  await ann.no(/began from a commit of \S+ that the team's repository does not have/, "spike", "hand-on", later.id, "--to", "ben", "--yes");
  assert.equal(runGit(product, "branch", "--list", "spike/*"), "");
}));

test("the colleague goes on from the same commit: earlier runs are shown as another's, no yes travels, and the code still cannot become a feature", () => twoBenches(async ({ ann, ben, product }) => {
  const PRINTED = "the otter printed forty-two quietly", s = await begin(ann);
  writeFileSync(join(s.folder, "try.mjs"), `console.log("${["the otter printed", "forty-two quietly"].join(" ")}")\n`);
  const ran = await ann.data("spike", "run", s.id, "--", "node", "try.mjs"), secret = await ann.data("spike", "run", s.id, "--", "node", "-e", `console.log("AKIA" + "Z7Q2M4X9" + "K1T8W3PD")`);
  assert.ok(ran && secret);
  ann.store.spikes.setWarned(s.id);
  const without = await ann.no(/What 1 run printed stays here\. To send it along: --outputs[\s\S]*1 run left out: it may hold a secret/, "spike", "hand-on", s.id, "--to", "ben");
  assert.ok(!without.includes(PRINTED));
  assert.ok((await ann.no(/To agree/, "spike", "hand-on", s.id, "--to", "ben", "--outputs")).includes(PRINTED));
  const sent = (await ann.data("spike", "hand-on", s.id, "--to", "ben", "--outputs", "--yes")).id;
  assert.equal(ann.store.spikes.must(s.id).state, "handed-on"); assert.equal(existsSync(s.folder), false); assert.match(await ann.ok("spike", "show", s.id), /Handed on +to ben/);
  await look(ben); await look(ann);
  await ann.no(/ann handed it to ben/, "spike", "take", sent);
  assert.ok(!everSaid(ben.s.space).includes(KEY));
  const mine = await ben.data("spike", "take", sent, "--minutes", "30"), at = ben.store.spikes.must(mine.id);
  assert.notEqual(at.id, s.id); assert.equal(runGit(at.folder!, "rev-parse", "HEAD"), runGit(product, "rev-parse", s.branch)); assert.equal(at.warnedAt, null); assert.equal(ben.store.spikes.commands(at.id).length, 0); assert.equal(at.minutes, 30);
  const shown = await ben.ok("spike", "show", at.id);
  assert.match(shown, /From +ann, on [\s\S]*somebody else's[\s\S]*they ran node try\.mjs[\s\S]*1 run left out/); assert.ok(shown.includes(PRINTED));
  await ben.no(/you took it over already/, "spike", "take", sent);
  runGit(ben.repo, "checkout", "-q", "-b", "feature"); runGit(ben.repo, "merge", "-q", "--no-edit", at.branch);
  assert.match((await spikeRefusal(ben.repo))!, /spike/); // the guard of T010, at a clone that never ran it
}));

test("stopped between the push and the word to the team, it is done again and goes on", () => twoBenches(async ({ ann, ben, remote }) => {
  const s = await begin(ann); keep(ann, s.folder, "a.mjs", "1\n");
  runGit(remote, "config", "receive.denyAll", "x"); const hook = join(remote, "hooks", "pre-receive"); writeFileSync(hook, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  assert.match(await ann.ok("spike", "hand-on", s.id, "--to", "ben", "--yes"), /did not reach the team yet[\s\S]*kiln team publish/);
  rmSync(hook); await ann.ok("team", "publish"); await look(ben);
  assert.match(await ben.ok("spike", "take"), /from ann/);
}));

test("a run whose output holds a key that looks like a checksum stays here when outputs go along, until its owner cleared it", () => twoBenches(async ({ ann }) => {
  const s = await begin(ann); writeFileSync(join(s.folder, "try.mjs"), `console.log("access_" + "tok" + "en=" + "9f3c1a7be24d5806".repeat(4))\n`);
  const ran = await ann.data("spike", "run", s.id, "--", "node", "try.mjs"), hand = ["spike", "hand-on", s.id, "--to", "ben"];
  assert.doesNotMatch(await ann.no(/To agree/, ...hand), /left out/, "no output goes along");
  const shown = await ann.no(/To agree/, ...hand, "--outputs"); assert.match(shown, /1 run left out: it may hold a secret/); assert.doesNotMatch(shown, /9f3c1a7be24d5806/);
  assert.ok(ran);
}));
