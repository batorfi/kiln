// r35 T046 to T049 (FR-070 to FR-073, SC-005): bench work between two workshops with one team repository and one product. What goes is what was shown; the rest stays where it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secretLines } from "../src/bench-team.ts";
import { needTrust } from "#team/trust.ts";
import { everSaid, twoBenches, type Bench } from "./support/bench-shops.ts";

const KEY = ["AKIA", "Z7Q2M4X9", "K1T8W3PD"].join("");
const look = (b: Bench) => b.ok("team", "shared", "--look");

test("saying what one looks into: shown first, seen by the others, ended only by who said it, and nobody is kept from anything", () => twoBenches(async ({ ann, ben }) => {
  assert.match(await ann.no(/Nothing was sent\. To agree: --yes/, "team", "research", "say", "faster", "exports"), /The team will read:\s+faster exports/);
  assert.equal(readdirSync(ann.s.space).includes("bench"), false);
  await ann.no(/may hold a secret/, "team", "research", "say", `with ${KEY}`, "--yes");
  const id = (await ann.data("team", "research", "say", "faster exports", "--yes")).id;
  await look(ben);
  assert.match(await ben.ok("team", "research", "list"), /faster exports\n {4}ann, since \d{4}/);
  await ben.no(/ann said that: only they can end it/, "team", "research", "end", id);
  await ben.ok("team", "research", "say", "faster exports", "--yes");
  await ann.ok("team", "research", "end", id); await look(ben);
  assert.doesNotMatch(await ben.ok("team", "research", "list"), /ann/);
}));

test("a key that looks like a checksum is found where the line speaks of one, and a checksum is let be", () => {
  const hex = "9f3c1a7be24d5806c1f7a9d2be03457f".repeat(2);
  for (const l of [`API_TOKEN=${hex}`, `const secret = "${hex}"`, `password: "${hex.slice(0, 40)}"`]) assert.deepEqual(secretLines(`one\n${l}\n`, "a.txt"), [2], l.slice(0, 12));
  for (const l of [`"integrity": "sha512-${hex}${hex}=="`, `resolved ${hex}`, `commit ${hex.slice(0, 40)}`, "  token: string;", "authorName: string"]) assert.deepEqual(secretLines(`${l}\n`, "a.ts"), [], l.slice(0, 20));
});

test("a shared result is the text that was shown, signed; the notes beside it leave nothing behind, and as evidence it counts in the version that was looked at", () => twoBenches(async ({ ann, ben, remote }) => {
  const PRIVATE = "the marmot sleeps under the quiet stairs", mine = await ann.note(`${PRIVATE}\n`), note = await ann.note("# Exports stream well\n\nThree products use a cursor and one stream.\n");
  const shown = await ann.no(/To agree: --yes/, "team", "share", note);
  assert.match(shown, /This is what leaves[\s\S]*maturity: exploratory[\s\S]*Three products use a cursor[\s\S]*No secret was found/);
  await ann.no(/may contain a secret/, "team", "share", await ann.note(`# Notes\n\nkey ${KEY}\n`), "--yes");
  await ann.no(/is no note, research or spike of yours/, "team", "share", "n-0000000000", "--yes");
  const fine = await ann.note("# Tokens\n\ntoken: is a word of the exam\n"); await ann.no(/may contain a secret/, "team", "share", fine, "--yes"); await ann.ok("note", "clear", fine);
  assert.match(await ann.no(/To agree: --yes/, "team", "share", fine), /is a word of the exam/, "its owner said that it is none");
  const name = (await ann.data("team", "share", note, "--yes")).id;
  assert.equal(name, `ann--${note}`);
  await ann.no(/the team has it already/, "team", "share", note, "--yes");
  await look(ben);
  assert.match(await ben.ok("team", "shared"), /Exports stream well\n {4}a note/); assert.match(await ben.ok("team", "shared", name), /Shared by ann[\s\S]*version 1[\s\S]*Three products use a cursor/);
  for (const at of [remote, ben.s.space, ann.s.space]) { const said = everSaid(at); assert.ok(said.includes("Three products use a cursor")); assert.ok(!said.includes(PRIVATE), at); assert.ok(!said.includes(mine), at); }
  for (const b of [ann, ben]) assert.doesNotMatch(readFileSync(join(b.s.w.host, "events.jsonl"), "utf8"), /Three products|marmot/); // an event names it, and never holds its words

  const c = (await ben.data("candidate", "propose", "--name", "Fast exports", "--sentence", "Customers export in seconds.", "--yes")).id;
  await ben.no(/\(shared\/ann--n-[0-9a-f]{10}@1\)[\s\S]*Before {2}Unknown[\s\S]*After {3}Thin/, "candidate", "evidence", c, "--shared", name);
  await ben.ok("candidate", "evidence", c, "--shared", name, "--yes");
  assert.equal((await ben.data("candidate", "show", c)).readiness.word, "thin");
  const at = join(ann.s.w.host, "notebook"), file = (readdirSync(at, { recursive: true }) as string[]).find((f) => f.endsWith(`${note}.md`))!;
  writeFileSync(join(at, file), readFileSync(join(at, file), "utf8").replace("and one stream", "and two streams"));
  assert.match(await ann.ok("team", "share", note, "--yes"), /takes the place of version 1/); await look(ben);
  const now = await ben.data("candidate", "show", c);
  assert.match(now.readiness.because, /its only evidence does not count: ann has shared another version of it since/); assert.match(JSON.stringify(now.evidence), /ann has shared another version of it since/);
  await ben.no(/shared another version of it since/, "candidate", "evidence", c, "--shared", `${name}@1`, "--yes");
}));

test("a candidate goes to the team as a proposal: a person reads it in words, the quorum decides, and restricted evidence keeps it here", () => twoBenches(async ({ ann, ben }) => {
  ann.page("streams", '---\norigins: ["research step"]\nmaturity: exploratory\n---\n# How others stream\n\nThree products use a cursor.\n'); ann.page("closed", '---\nrestricted: true\norigins: ["research step"]\nmaturity: exploratory\n---\n# Closed\n\nThe heron contract ends in May.\n');
  const c = (await ann.data("candidate", "propose", "--name", "Fast exports", "--sentence", "Customers export in seconds.", "--assumes", "It fits", "--yes")).id;
  await ann.ok("candidate", "evidence", c, "--page", "streams", "--yes");
  await ann.no(/This is what everybody in the team will see:\s+Fast exports[\s\S]*How others stream[\s\S]*It fits {2}\(unproven\)[\s\S]*To agree/, "candidate", "to-team", c);
  const sent = await ann.data("candidate", "to-team", c, "--yes"), items = () => needTrust(ben.s.space).roadmap.items;
  assert.deepEqual([sent.inForce, sent.asked], [false, ["ben"]]); await ann.no(/is proposed to the team already/, "candidate", "to-team", c, "--yes");
  await look(ben); assert.equal(items().length, 0, "one signature is not the quorum");
  const read = await ben.ok("team", "roadmap", "show", sent.proposal);
  assert.match(read, /the candidate "Fast exports": "Customers export in seconds\."[\s\S]*evidence "How others stream" \("research step · exploratory"\): "Three products[\s\S]*assumes "It fits" \(unproven\)/);
  await look(ben); assert.equal(items().length, 0, "reading it signs nothing");
  assert.match(await ben.ok("team", "roadmap", "vote", sent.proposal), /took effect/); await ben.ok("team", "publish"); await look(ann);
  await ann.no(/on the team's roadmap already/, "candidate", "to-team", c, "--yes");
  assert.equal(items().length, 1); assert.equal(items()[0]!.candidate!.evidence[0].title, "How others stream"); assert.equal((await ann.data("candidate", "show", c)).state, "open");
  const r = (await ann.data("candidate", "propose", "--name", "Closed one", "--sentence", "Something else.", "--yes")).id;
  await ann.ok("candidate", "evidence", r, "--page", "closed", "--yes");
  await ann.no(/factory\/closed is restricted/, "candidate", "to-team", r, "--yes"); await ann.ok("team", "publish");
  assert.ok(!everSaid(ann.s.space).includes("heron contract"));
}));
