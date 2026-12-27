// r34 T028 (FR-038, FR-039, SC-002): a reference to something that was not read, and a quotation that is not in the source, never reach the draft.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, MOST_FINDINGS, renderDraft } from "#bench/citations.ts";
import type { SourceRow } from "#bench/store.ts";

const src = (ref: string, text: string): SourceRow => ({ id: ref, sessionId: "s", type: "code", ref, commit: "c".repeat(40), url: null, readAt: 0, digest: "", text, restricted: false });
const READ = [src("code:src/lease.ts, lines 1-1", "export const LEASE_SECONDS = 30;"), src("factory:leases, lines 1-2", "Leases are\n  renewed every ten seconds.")];
const one = (finding: Record<string, unknown>) => checkAnswer(JSON.stringify({ findings: [finding], confidence: { level: "high", why: "read" }, notFound: [] }), READ)!.findings[0];

test("valid references stay, in every way a model writes them", () => {
  for (const sources of [["S1"], ["[S1]"], [1], "S1", ["s1"]]) assert.deepEqual(one({ text: "a", sources }), { text: "a", sources: [1], removed: false }, JSON.stringify(sources));
  assert.deepEqual(one({ text: "leases last 30 s [S1] [S2]" }), { text: "leases last 30 s", sources: [1, 2], removed: false });
});
test("the exact name of a source that was read is a reference; a digit in a name is not a number", () => {
  for (const name of ["factory:leases", "factory:leases, lines 1-2"]) assert.deepEqual(one({ text: "a", sources: [name], quote: "renewed every ten seconds" }), { text: "a", sources: [2], quote: "renewed every ten seconds", removed: false });
  assert.deepEqual(one({ text: "a", sources: ["S1 (code:src/lease.ts)"] }).sources, [1]);
  for (const name of ["workshop:step-1", "code:src/s2/1.ts", "note:n-1", "the page", "factory:lease"]) assert.deepEqual(one({ text: "a", sources: [name] }), { text: "a", sources: [], removed: true }, name);
});
test("a false reference is removed every time, alone or among true ones", () => {
  assert.deepEqual(one({ text: "a", sources: ["S9"] }), { text: "a", sources: [], removed: true });
  assert.deepEqual(one({ text: "a", sources: ["S0", "S2", "S3"] }), { text: "a", sources: [2], removed: true });
  assert.deepEqual(one({ text: "a [S7]", sources: [] }), { text: "a", sources: [], removed: true });
});
test("an invented quotation is removed; a true one survives different spacing and quotation marks", () => {
  assert.equal(one({ text: "a", sources: ["S1"], quote: "LEASE_SECONDS = 60" }).quote, undefined);
  assert.equal(one({ text: "a", sources: ["S1"], quote: "LEASE_SECONDS = 60" }).removed, true);
  assert.equal(one({ text: "a", sources: ["S2"], quote: "Leases are renewed every ten seconds." }).quote, "Leases are renewed every ten seconds.");
  assert.equal(one({ text: "a", sources: ["S1"], quote: "renewed every ten seconds" }).quote, undefined, "it is in another source, not in the one cited");
  assert.doesNotMatch(one({ text: 'it says "leases never expire at all"', sources: ["S2"] }).text, /never expire/);
  assert.match(one({ text: "it says “renewed every ten seconds”", sources: ["S2"] }).text, /renewed every ten seconds/);
});
test("an answer that is not in the agreed form is null; text around the JSON is tolerated", () => {
  for (const bad of ["", "I think 30 seconds", "{", '{"answer": 1}', "[1]"]) assert.equal(checkAnswer(bad, READ), null, bad);
  assert.equal(checkAnswer('```json\n{"findings": []}\n```', READ)!.findings.length, 0);
});
test("the draft marks what has no source, and lists confidence, gaps, refusals and what was read", () => {
  const answer = checkAnswer(JSON.stringify({ findings: [{ text: "true", sources: ["S1"] }, { text: "guess", sources: ["S5"] }], confidence: { level: "low", why: "one file" }, notFound: ["who set it"] }), READ);
  const text = renderDraft({ question: "Why\n30?", answer, read: READ, refused: [{ what: "read-source code:x", why: "not in the plan" }] });
  assert.match(text, /^# Why 30\?\n/);
  assert.match(text, /- true \[S1\]\n- guess \*no source\*\n/);
  assert.match(text, /## Confidence\n\nlow — one file/);
  assert.match(text, /## Not found\n\n- who set it/);
  assert.match(text, /## Could not read\n\n- read-source code:x: not in the plan/);
  assert.match(text, /- \[S1\] code:src\/lease\.ts, lines 1-1, at cccccccccccc\n- \[S2\] .*\(read, not cited\)/);
  const none = renderDraft({ question: "q", answer: null, unread: "free text [S1]", read: [], refused: [], incomplete: "you cancelled it" });
  assert.match(none, /\*\*Incomplete\*\*: you cancelled it\./);
  assert.match(none, /nothing in it could be checked/);
});
test("the draft begins with the answer, which cites nothing itself; without one it is as it was, and what comes after the eighth finding is counted", () => {
  const draft = (a: object): string => renderDraft({ question: "q", answer: checkAnswer(JSON.stringify(a), READ, MOST_FINDINGS), read: READ, refused: [] }), found = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `finding ${i + 1}`, sources: ["S1"] }));
  assert.match(draft({ answer: "It is 30 seconds [S1].\n## Not a heading ![x](http://a.example)", findings: found(1) }), /^# q\n\n## In short\n\nIt is 30 seconds\. ## Not a heading \\!\[x\]\(http:\/\/a\.example\)\n\n## Findings\n\n- finding 1 \[S1\]\n/);
  assert.match(draft({ answer: "It never ends.", findings: [{ text: "a guess", sources: [] }] }), /It never ends\. \*no source\*/);
  assert.match(draft({ answer: 'It says "leases never expire at all".', findings: found(1) }), /a quotation that no source contains was removed/);
  const nine = draft({ findings: found(9) }); assert.doesNotMatch(nine, /In short|finding 9/); assert.match(nine, /- finding 8 \[S1\]\n\n1 more finding was left out: a draft has at most 8\.\n/); assert.doesNotMatch(draft({ findings: found(8) }), /left out/);
});
