// r35 T046 (FR-070, FR-071): claims, shared results and handed-on spikes in a team space: only what a member signed, letter for letter, and in nobody else's name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { acceptedActs } from "#team/acts.ts";
import { benchName, endLooking, handOver, LOOKING_ENDS_MS, lookingNow, sayLooking, shareResult, type HandedSpike } from "#team/bench.ts";
import { needTrust, writeTrust } from "#team/trust.ts";
import { withTeam } from "./support.ts";

const HEAD = { deciders: ["ann"], revoked: [], quorum: 1, items: [] }, team = (run: Parameters<typeof withTeam>[2]) => withTeam(["ann", "ben"], HEAD, run);
const acts = (repo: string) => acceptedActs(repo, needTrust(repo));
const SPIKE: Omit<HandedSpike, "at" | "signature"> = { id: "sp-1", member: "ann", to: "ben", question: "Is it fast?", judgedBy: "a time", base: "a".repeat(40), baseName: "main", branch: "spike/sp-1", commit: "b".repeat(40), usedMinutes: 12, runs: [{ text: "node a.mjs", state: "done", exit: 0, ms: 12, output: "6.2" }], measured: [{ name: "time", value: "6.2", unit: "s" }], leftOut: 1 };

test("who looks into what: the words, who and since when; ended by its owner, and gone after fourteen days", () => team((repo, keys) => {
  const at = Date.parse("2026-12-01T10:00:00Z");
  assert.deepEqual(sayLooking(repo, { id: "l-1", member: "ann", words: "Streaming large exports" }, keys.ann!.privateKeyPem, () => at), ["bench/claims/ann--l-1.json"]);
  sayLooking(repo, { id: "l-1", member: "ben", words: "Streaming large exports" }, keys.ben!.privateKeyPem, () => at); // it keeps nobody from the same
  const all = acts(repo).bench.looking;
  assert.deepEqual(all.map((x) => [x.member, x.words, x.at]), [["ann", "Streaming large exports", "2026-12-01T10:00:00.000Z"], ["ben", "Streaming large exports", "2026-12-01T10:00:00.000Z"]]);
  assert.equal(lookingNow(all, at + 1000).length, 2);
  assert.equal(lookingNow(all, at + LOOKING_ENDS_MS).length, 0);
  assert.equal(endLooking(repo, "ann--l-1", keys.ann!.privateKeyPem).length, 1);
  assert.deepEqual(endLooking(repo, "ann--l-1", keys.ann!.privateKeyPem), [], "once");
  assert.deepEqual(lookingNow(acts(repo).bench.looking, at + 1000).map((x) => x.member), ["ben"]);
  assert.throws(() => sayLooking(repo, { id: "l-2", member: "ann", words: "two\nlines" }, keys.ann!.privateKeyPem), /not the form/);
}));

test("a shared result is what its author signed: a changed text, a changed title and another's signature are refused and named", () => team((repo, keys) => {
  const share = (id: string, by = "ann", key = by) => shareResult(repo, { id, member: by, kind: "report", title: "Fast exports", version: 1, text: `# Fast exports\n\n${id}\n` }, keys[key]!.privateKeyPem);
  for (const id of ["n-1", "n-2", "n-3"]) share(id);
  share("n-4", "ann", "ben");
  assert.deepEqual(acts(repo).bench.shared.map((x) => [benchName(x), x.text]), ["n-1", "n-2", "n-3"].map((id) => [`ann--${id}`, `# Fast exports\n\n${id}\n`]));
  writeFileSync(join(repo, "bench/shared/ann--n-1.md"), "# Fast exports\n\nSomething else\n");
  const meta = join(repo, "bench/shared/ann--n-2.json"); writeFileSync(meta, readFileSync(meta, "utf8").replace("Fast exports", "Slow exports"));
  // ben's own act under ann's file name
  shareResult(repo, { id: "n-3", member: "ben", kind: "note", title: "Mine", version: 1, text: "Mine\n" }, keys.ben!.privateKeyPem);
  writeFileSync(join(repo, "bench/shared/ann--n-3.json"), readFileSync(join(repo, "bench/shared/ben--n-3.json")));
  const now = acts(repo);
  assert.deepEqual(now.bench.shared.map(benchName), ["ben--n-3"]);
  for (const said of [/text of shared result "ann--n-1" is not the one its author signed/, /shared result "ann--n-2" is not signed by "ann"/, /ann--n-3\.json" cannot be read/, /shared result "ann--n-4" is not signed by "ann"/]) assert.ok(now.refused.some((r) => said.test(r)), String(said));
}));

test("one act cannot be passed off as another, and a branch or commit that git would read as something else is no handed-on spike", () => team((repo, keys) => {
  handOver(repo, SPIKE, keys.ann!.privateKeyPem);
  assert.deepEqual(acts(repo).bench.spikes.map(({ at: _a, signature: _s, ...x }) => x), [SPIKE]);
  for (const bad of [{ branch: "main" }, { branch: "spike/--upload-pack=x y" }, { branch: "spike/../main" }, { branch: "-spike/x" }, { commit: "HEAD" }, { base: "--all" }, { baseName: "-x" }, { to: "../x" }, { runs: [{ text: "x", state: "\x1b[2J", exit: null, ms: null }] }]) assert.throws(() => handOver(repo, { ...SPIKE, id: "sp-2", ...bad }, keys.ann!.privateKeyPem), /not the form/, JSON.stringify(bad));
  assert.ok(!existsSync(join(repo, "bench/spikes/ann--sp-2.json")));
  // a date is one as KILN writes it: `Date.parse` takes any words in brackets, and a terminal would obey them
  const file = join(repo, "bench/spikes/ann--sp-1.json"), odd = "(\x1b[2J)2026-12-25"; assert.ok(!Number.isNaN(Date.parse(odd)));
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), at: odd })); assert.equal(acts(repo).bench.spikes.length, 0);
}));

test("what a member said before they were revoked stays, and what comes after does not", () => team((repo, keys) => {
  shareResult(repo, { id: "n-1", member: "ben", kind: "note", title: "Before", version: 1, text: "Before\n" }, keys.ben!.privateKeyPem);
  const t = needTrust(repo); writeTrust(repo, { ...t, acts: acts(repo).signatures, roadmap: { ...t.roadmap, revoked: ["ben"] } });
  shareResult(repo, { id: "n-2", member: "ben", kind: "note", title: "After", version: 1, text: "After\n" }, keys.ben!.privateKeyPem);
  const now = acts(repo);
  assert.deepEqual(now.bench.shared.map((x) => x.title), ["Before"]);
  assert.match(now.refused.join("\n"), /1 claim\(s\), request\(s\) or other act\(s\) of "ben", who was revoked/);
}));
