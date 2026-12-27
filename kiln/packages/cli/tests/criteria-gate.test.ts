// After the paid walk of r63 (design g10b): each success criterion has a state at Verification, and what no command can show is left to a person. Their word is kept with their move and holds nothing up; Merge says where nobody looked. Git and the commands are real, and only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { moveHere } from "../../durable/tests/walk/support.ts";
import { building } from "../src/build-commands.ts";
import { looksOf, paper } from "../src/gate-paper-commands.ts";
import { put, type Shop, type Turn } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";

const skip = means() === null ? "commands cannot be shut in on this machine" : false, ME = "human@anna", SPEC = "# Specification: Retry\n\n## User Scenarios & Testing\n\nA buyer pays, and the bank does not answer.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n\n## Success Criteria\n\n- **SC-001**: No order is lost.\n- **SC-002**: A buyer understands at once that KILN tries again.\n";
const said = (t: Turn): object | undefined => { if (t.role === "spec-writer") put(t.docs, { "spec.md": SPEC }); const ran = { state: "proven", shows: "Its test passed.", command: "node --test tests/" }; return t.role === "verifier" ? { verdict: "approve", requirements: [{ id: "FR-001", ...ran }, { id: "SC-001", ...ran }, { id: "SC-002", state: "for-person", shows: "It is about what somebody understands. Look at the page." }] } : undefined; };
type At = Built & Shop & { dir: string; move(m: object): Promise<string> };
async function at(run: (b: At) => Promise<void>, turn: (t: Turn) => object | undefined = said): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k49c-"))), path = process.env.PATH; let b: (Built & Shop) | undefined, k = 0;
  try {
    b = await toMerge(dir, { to: "7-verification", turn }); const { f } = b;
    await run({ ...b, dir, move: async (m) => { const v = await f.walks.next("retry"), was = v.openGate!.gateId, r = await moveHere(f, "retry", v, { decidedBy: ME, ...m } as never, `x${++k}`); if (r.outcome.status !== "committed") return JSON.stringify(r.outcome); return (await f.walks.next("retry", was)).openGate?.gateId ?? "none"; } });
  } finally { await b?.f.close(); process.env.PATH = path; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const brief = (b: Shop, role: string): string => b.turns().findLast((t) => t.role === role)!.brief;

test("a criterion for a person needs no answer; Merge and the writer of the pull request say that nobody has looked", { skip, timeout: 90_000 }, () => at(async (b) => {
  assert.match(brief(b, "verifier"), /# The requirements and success criteria to judge[\s\S]*each of these 3: FR-001, SC-001, SC-002\.[\s\S]*`for-person`, when no command could ever show it/);
  assert.match(await b.move({ kind: "approve" }), /8-docs/); assert.match(await b.move({ kind: "approve" }), /9-pr/); assert.match(brief(b, "pr-writer"), /2 proven, 0 failed, 0 not proven, 1 left to a person\.[\s\S]*- SC-002 only a person can judge it, and nobody has looked: It is about what somebody understands/);
  assert.deepEqual((await b.f.mergeOf("retry"))!.gate!.left.map((x) => [x.id, x.look]), [["SC-002", null]]);
}));
test("what the person says goes with the move: not met sends words to the worker and is remembered in the next round, met reaches Merge", { skip, timeout: 120_000 }, () => at(async (b) => {
  const no = (looked: unknown): Promise<string> => b.move({ kind: "approve", looked }); assert.match(await no([{ id: "SC-001", met: true }]), /SC-001 is not left to a person/); assert.match(await no([{ id: "SC-002", met: false }]), /say what is missing at SC-002/); assert.match(await no([{ id: "SC-002", met: true }, { id: "SC-002", met: true }]), /twice/); assert.match(await no([{ id: "SC-002", met: true, by: "x" }]), /each entry of looked/); assert.match(await no("yes"), /is a list/);
  const o = { client: b.f as never, store: join(b.dir, "s"), me: ME, ask: null };
  const show = async (): Promise<string> => (await building({ ...o, factory: "shop", hostDir: b.dir } as never, "built", [])).text; assert.match(await show(), /● SC-002 [\s\S]*for a person: It is about[\s\S]*--looked "SC-002: met"/);
  const r = await paper({ ...o, client: { drafts: b.f.drafts, brief: (id: string) => b.f.brief(id as never), submit: (id: string, key: string, m: object) => b.f.gates.submit(id as never, key, m as never), lookAgain: null } as never }, "reject", ["--looked", "SC-002: not met, the page says nothing", "--note", "Say it on the page.", "--target", "@build", "--yes"]); assert.equal(r.code, 0, r.text);
  assert.match((await b.f.walks.next("retry", "gate:retry:7-verification:1")).openGate!.gateId, /6-review:2/); assert.match(brief(b, "worker"), /SC-002 is not met: the page says nothing\nSay it on the page\./);
  assert.match(await b.move({ kind: "approve" }), /7-verification:2/); assert.match(await show(), /in round 1 you said: not met, the page says nothing/); assert.match(await b.move({ kind: "approve", looked: [{ id: "SC-002", met: true, text: "Two colleagues found it." }] }), /8-docs/);
  assert.match(brief(b, "techwriter"), /- SC-002 met, as a person says who looked: Two colleagues found it\./); assert.match(await b.move({ kind: "approve" }), /9-pr/); assert.deepEqual((await b.f.mergeOf("retry"))!.gate!.left.map((x) => x.look), [{ id: "SC-002", met: true, text: "Two colleagues found it.", by: ME }]);
  assert.deepEqual((await b.f.inspect()).outbox.filter((e) => e.type === "criteria.looked").map((e) => e.data), [{ feature: "retry", gate: "7-verification", round: 1, met: 0, notMet: 1 }, { feature: "retry", gate: "7-verification", round: 2, met: 1, notMet: 0 }]);
}));
test("a repair that KILN has made after Code review: Verification shows what the worker said about it, and nothing of the tasks before", { skip, timeout: 90_000 }, () => { let looks = 0; return at(async (b) => {
  const show = async (): Promise<string> => (await building({ client: b.f as never, store: join(b.dir, "s"), me: ME, ask: null, factory: "shop", hostDir: b.dir } as never, "built", [])).text, text = await show();
  assert.equal(looks, 2, "it was repaired before a person was asked"); assert.match(text, /What the worker says[^\n]*\n {2}[0-9a-f]{8} {2}Repair what Verification found\n {6}Look first at the new test\.\n/); assert.doesNotMatch(text, /Said about the task|O1: changed/);
}, (t) => { if (t.role === "worker") { const task = /Your part: the task/.test(t.brief); if (!task) put(t.at, { "src/repaired.mjs": "export const n = 1;\n" }); return { results: [task ? "Said about the task." : "Look first at the new test.\n\nO1: changed — there is a test"] }; } if (t.role === "verifier" && ++looks === 1) return { verdict: "objection", note: "One is not proven.", requirements: [{ id: "FR-001", state: "not-proven", shows: "No test tries it." }, { id: "SC-001", state: "not-proven", shows: "No test." }, { id: "SC-002", state: "for-person", shows: "Look." }], findings: [{ text: "No test tries it 3 times.", basis: ["specification"], places: [] }] }; return said(t); }); });
test("the words of the terminal", () => {
  assert.deepEqual(looksOf(["sc-4: met", "SC-005 = met, I tried it", "SC-006: not met — it is slow"]), [{ id: "SC-4", met: true }, { id: "SC-005", met: true, text: "I tried it" }, { id: "SC-006", met: false, text: "it is slow" }]); for (const bad of ["SC-4", "FR-001: met", "SC-4: not met", "SC-4: metal"]) assert.throws(() => looksOf([bad]));
});
