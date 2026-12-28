// r65 T002 to T005: an answer goes into a document, and comes out again, and all other parts stay letter by letter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasEntry, newFaults, readReply, takenBack, withEntry, withWanted, type PartChange, type Wanted } from "#contracts/documents/clarify.ts";
import { PartError, partsOf } from "#contracts/documents/parts.ts";

const SPEC = `# Feature Specification: Retry

## In short

The shop tries again.

## Open questions

- Q: How often? → A: 3 times

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A second try (Priority: P1)

It works.

### Edge Cases

- The bank says no.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The shop tries again,
    3 times at most.
    - not for a refusal
- **FR-002**: It waits longer each time.
- **FR-004**: The page says so.

After the list.

## Success Criteria *(mandatory)*

- **SC-001**: Fewer orders are lost.
`;
const BARE = "# Notes\n\nOne.\n", DAY = "2026-12-28", E1 = { asks: "How long may it take?", answer: "90 seconds" }, E2 = { asks: "Who sees the tries?", answer: "Support" };
const texts = (t: string, but: string[] = []): string[] => partsOf(t).filter((p) => !but.includes(p.key) && p.kind !== "question" && !/clarif/i.test(p.key)).map((p) => `${p.key}|${p.text}`);
/** As the store does it: the entry first, then the changes. */
function answered(t: string, e: typeof E1, wanted: Wanted[], day = DAY, used: string[] = []): { text: string; changes: PartChange[] } { let text = withEntry(t, e, day); const changes: PartChange[] = []; for (const w of wanted) { const r = withWanted(text, w, used); text = r.text; changes.push(r.change); } return { text, changes }; }

test("an entry stands under Clarifications and the day, in front of the stories; the second goes under the same day, another day gets its own", () => {
  const one = withEntry(SPEC, E1, DAY); assert.match(one, /3 times\n\n## Clarifications\n\n### Session 2026-12-28\n\n- Q: How long may it take\? → A: 90 seconds\n\n## User Scenarios/); assert.deepEqual(texts(one), texts(SPEC));
  const two = withEntry(one, E2, DAY); assert.match(two, /90 seconds\n- Q: Who sees the tries\? → A: Support\n\n## User/); const three = withEntry(two, { asks: "And then?", answer: "a -> b\nc" }, "2026-12-29"); assert.match(three, /Support\n\n### Session 2026-12-29\n\n- Q: And then\? → A: a -> b c\n\n## User/); assert.ok(hasEntry(three, E1) && hasEntry(three, { asks: "and then?", answer: "a -> b c" }));
  assert.throws(() => withEntry(one, { ...E1, answer: "other" }, DAY), PartError); assert.throws(() => withEntry(SPEC, { asks: "how often?", answer: "5" }, DAY), /already/); assert.throws(() => withEntry(SPEC, { asks: "x?", answer: " " }, DAY), /empty/);
  assert.equal(withEntry(BARE, E1, DAY), "# Notes\n\nOne.\n\n## Clarifications\n\n### Session 2026-12-28\n\n- Q: How long may it take? → A: 90 seconds\n");
  const arrow = withEntry(SPEC, { asks: "Is it a → b?", answer: "yes" }, DAY); assert.match(arrow, /- Q: Is it a - b\? → A: yes/);
});
test("only the named part changes, and a new point gets the next free number", () => {
  const { text, changes } = answered(SPEC, E1, [{ part: "FR-002", text: "It waits longer each time, 90 seconds in all." }, { kind: "SC", after: "SC-001", text: "- **SC-009**: No payment is open after 90 seconds." }, { kind: "FR", after: "FR-001", text: "It stops.\n- also after a restart" }, { kind: "edge", text: "The clock is wrong." }]);
  assert.deepEqual(changes.map((c) => [c.key, c.before]), [["FR-002", "It waits longer each time."], ["SC-002", null], ["FR-005", null], [partsOf(SPEC).find((p) => p.title === "Edge Cases")!.key, "- The bank says no."]]);
  assert.match(text, /not for a refusal\n- \*\*FR-005\*\*: It stops\.\n  - also after a restart\n- \*\*FR-002\*\*/); assert.match(text, /- \*\*SC-002\*\*: No payment is open after 90 seconds\.\n$/); assert.match(text, /no\.\n- The clock is wrong\.\n/);
  const but = changes.map((c) => c.key); assert.deepEqual(texts(text, but), texts(SPEC, but)); assert.equal(withWanted(SPEC, { kind: "FR", text: "More." }, ["FR-011"]).change.key, "FR-012", "a number of an earlier round is not given again");
});
test("what a clarification may not touch is refused in words", () => {
  const t = withEntry(SPEC, E1, DAY), q = partsOf(t).filter((p) => p.kind === "question").map((p) => p.key), no = (w: Wanted, why: RegExp): void => { assert.throws(() => withWanted(t, w), (e) => e instanceof PartError && why.test(e.message), JSON.stringify(w)); };
  for (const k of [...q, "feature-specification-retry/clarifications", "feature-specification-retry/clarifications/session-2026-12-28"]) no({ part: k, text: "x" }, /questions/);
  no({ part: "FR-099", text: "x" }, /no part/); no({ part: "feature-specification-retry/in-short", text: "x\n\n## New" }, /heading/); no({ part: "FR-002", text: "It waits longer each time." }, /already/); no({ text: "x" }, /names a part/); no({ part: "FR-002", text: "  " }, /no words/);
  assert.throws(() => withWanted(BARE, { kind: "FR", text: "x" }), /no FR/); assert.throws(() => withWanted(BARE, { kind: "edge", text: "x" }), /edge/);
});
test("taking back gives every letter back, in any order that is possible, and names what is in the way", () => {
  for (const start of [SPEC, BARE, SPEC.replace("- Q: How often? → A: 3 times\n", ""), withEntry(SPEC, { asks: "Before?", answer: "yes" }, "2026-12-01"), SPEC.trimEnd()]) {
    const fr = start.startsWith("# F"), a = answered(start, E1, fr ? [{ part: "FR-001", text: "Other words." }, { kind: "FR", text: "New." }, { kind: "edge", text: "Edge." }] : [{ part: "notes", text: "Two." }]), b = answered(a.text, E2, fr ? [{ part: "FR-002", text: "Longer." }] : []);
    const both = takenBack(b.text, { ...E2, changes: b.changes }); assert.ok("text" in both); assert.equal(both.text, a.text); assert.deepEqual(takenBack(a.text, { ...E1, changes: a.changes }), { text: start });
    const older = takenBack(b.text, { ...E1, changes: a.changes }); assert.ok("text" in older && !hasEntry(older.text, E1) && hasEntry(older.text, E2)); assert.deepEqual(takenBack(older.text, { ...E2, changes: b.changes }), { text: start });
  }
  const a = answered(SPEC, E1, [{ part: "FR-002", text: "One." }, { part: "FR-004", text: "Two." }]), later = withWanted(a.text, { part: "FR-002", text: "Mine." }).text; assert.deepEqual(takenBack(later, { ...E1, changes: a.changes }), { inTheWay: ["FR-002"] });
  assert.deepEqual(takenBack(SPEC, { ...E1, changes: [] }), { inTheWay: ["Clarifications"] });
});
test("a fault that was there before is not blamed on the change", () => {
  const worse = SPEC.replace("The page says so.", "The page says [NEEDS CLARIFICATION: what]."); assert.deepEqual(newFaults(worse, worse.replace("Fewer", "Far fewer"), { file: "spec.md" }), []); const two = worse.replace("It works.", "It works [NEEDS CLARIFICATION: when]."); assert.deepEqual(newFaults(SPEC, two, { file: "spec.md" }).map((f) => f.kind), ["unclear"]); assert.deepEqual(newFaults(two, two, { file: "spec.md" }), []);
});
const Q = { name: "the longest time", asks: "How long may it take?", why: "Nobody can test it.", options: ["90 seconds", "3 minutes"], suggested: 0, because: "the waits are 70" }, say = (o: unknown): string => `I looked.\n\`\`\`json\n${JSON.stringify(o)}\n\`\`\``;
test("the model's answer: what can be used is used, and what is wrong is said in words", () => {
  const first = { most: 5, asked: [], first: true }, next = { most: 5, asked: [], first: false }, wrong = (t: string, o: typeof first, why: RegExp): void => { const r = readReply(t, o); assert.ok(r.wrong.some((w) => why.test(w)), `${t} → ${r.wrong.join("; ")}`); };
  assert.deepEqual(readReply(say({ questions: [Q] }), first), { changes: [], questions: [Q], wrong: [] }); assert.deepEqual(readReply(say({ questions: [] }), first).wrong, []);
  wrong("nothing", first, /no JSON/); wrong("{ broken", first, /no JSON/); wrong(say({}), first, /questions/); wrong(say({ questions: "x" }), first, /questions/); wrong(say({ questions: [{ ...Q, why: "" }] }), first, /no why/); wrong(say({ questions: [{ ...Q, suggested: 7 }] }), first, /suggested/); wrong(say({ questions: [{ ...Q, options: [] }] }), first, /suggested/); wrong(say({ questions: [null] }), first, /no name/);
  wrong(say({ questions: [] }), next, /changes/); wrong(say({ questions: [], changes: [{ part: "FR-1" }] }), next, /no text/); wrong(say({ questions: [], changes: [{ text: "x" }] }), next, /names no part/); wrong(say({ questions: [], changes: [{ kind: "US", text: "x" }] }), next, /names no part/); wrong(say({ questions: [], changes: Array(13).fill({ part: "a", text: "x" }) }), next, /12/);
  assert.equal(readReply(say({ questions: [{ ...Q, why: "" }, Q] }), first).questions.length, 1); assert.deepEqual(readReply(say({ questions: Array.from({ length: 9 }, (_, i) => ({ ...Q, asks: `Number ${i}?` })) }), { ...first, most: 2 }).questions.map((q) => q.asks), ["Number 0?", "Number 1?"]);
  assert.deepEqual(readReply(say({ questions: [Q, Q] }), { ...first, asked: ["how long  may it take?"] }).questions, [], "what was asked before is dropped, and that is no fault"); assert.equal(readReply(say({ questions: [{ ...Q, asks: "a\u001b[31m → b?\n## x" }] }), first).questions[0]!.asks, "a [31m - b? ## x");
});
