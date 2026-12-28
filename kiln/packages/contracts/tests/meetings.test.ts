// r66 T010 (FR-002, SC-001): which features meet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { circle, foldersOf, meet, meetings, meetingsOnce, samePlace, sidesOf, type FeatureRef, type OnBoard } from "#contracts/meetings.ts";

const f = (feature: string, x: Partial<OnBoard> = {}): OnBoard => ({ store: "/s/a", feature, factory: "a", project: "p", projectName: "shop", title: feature, repo: "/r", branch: feature, head: null, base: "b", baseName: "main", documents: `specs/001-${feature}`, gate: "5-tasks", gateName: "Work plan", place: 6, places: 12, round: 1, state: "waits", task: null, of: null, built: false, planned: [], changed: [], waitsFor: null, began: 1, since: 1, at: 1, ...x });
const plan = (...paths: string[]): OnBoard["planned"] => paths.map((path, i) => ({ path, task: { n: i + 1, title: `task ${i + 1}`, built: null } }));
const files = (a: OnBoard, b: OnBoard, quiet: string[] = []): string[] => meet(a, b, quiet).files.map((x) => x.path);

test("SC-001: of ten pairs, five change a common file, and exactly these five are named", () => {
  const pairs: [string[], string[], string | null][] = [
    [["src/checkout/summary.ts"], ["src/a.ts", "src/checkout/summary.ts"], "src/checkout/summary.ts"], [["src/pay/**"], ["src/pay/api/take.ts"], "src/pay/api/take.ts"], [["src/pay/take.ts"], ["src/pay/*.ts"], "src/pay/take.ts"],
    [["src/pay/**"], ["src/pay/api/*.ts"], "src/pay/api/*.ts"], [["package.json"], ["package.json", "src/z.ts"], "package.json"],
    [["src/checkout/summary.ts"], ["src/checkout/total.ts"], null], [["src/pay/*.ts"], ["src/pay/api/take.ts"], null], [["src/pay/**"], ["src/payments/a.ts"], null], [["a/index.ts"], ["b/index.ts"], null], [["a/*.ts"], ["b/*.ts"], null],
  ];
  for (const [a, b, both] of pairs) for (const [x, y] of [[a, b], [b, a]] as const) assert.deepEqual(files(f("one", { planned: plan(...x) }), f("two", { planned: plan(...y) })), both ? [both] : [], `${x} and ${y}`);
});
test("two files of one folder are a remark, unless the folder is the top of the project", () => {
  const m = meet(f("one", { planned: plan("src/checkout/a.ts", "README.md", "src/x/common.ts", "src/x/mine.ts") }), f("two", { planned: plan("src/checkout/b.ts", "LICENSE", "src/x/common.ts") }));
  assert.deepEqual([m.files.map((x) => x.path), m.folders], [["src/x/common.ts"], ["src/checkout"]]);
});
test("documents of each feature, Spec Kit's own files and what needs no warning do not count", () => {
  const all = ["specs/001-one/plan.md", "specs/002-two/tasks.md", ".specify/feature.json", "docs/one/plan.md", "src/routes.ts", "gen/api/x.ts", "specs/README.md"], a = f("one", { changed: all, documents: "docs/one" }), b = f("two", { changed: all });
  assert.deepEqual(files(a, b), ["gen/api/x.ts", "specs/README.md", "src/routes.ts"]);
  assert.deepEqual(files(a, b, ["src/routes.ts", "gen"]), ["specs/README.md"]); assert.deepEqual(files(a, b, ["gen/**", "specs/README.md"]), ["src/routes.ts"]);
});
test("a file is known with its task, from the plan or from the branch; what is built counts as the branch has it", () => {
  const a = f("one", { planned: plan("src/a.ts", "src/pay/**"), changed: ["src/pay/x.ts", "src/not-planned.ts"] });
  assert.deepEqual(sidesOf(a).map((s) => [s.path, s.known, s.task?.n ?? null]), [["src/pay/x.ts", "branch", 2], ["src/not-planned.ts", "branch", null], ["src/a.ts", "plan", 1], ["src/pay/**", "plan", 2]]);
  assert.deepEqual(sidesOf({ ...a, built: true }).map((s) => s.path), ["src/pay/x.ts", "src/not-planned.ts"], "a file that was planned and never changed meets nobody");
  assert.equal(sidesOf(f("d", { planned: [{ path: "src/a.ts", task: null }] }))[0].known, "design");
  const both = meet(a, f("two", { changed: ["src/pay/x.ts"] })).files; assert.deepEqual([both.length, both[0].here.task?.n, both[0].there.known], [1, 2, "branch"]);
});
test("only features under way of the same project count, and each meeting is there once", () => {
  const p = { planned: plan("src/a.ts") }, a = f("one", p), all = [a, f("two", { ...p, store: "/s/b" }), f("three", { ...p, state: "merged" }), f("four", { ...p, project: "q" }), f("five", { ...p, state: "dropped" }), f("one", { ...p, store: "/s/c" }), f("six")];
  assert.deepEqual(meetings(a, all).map((m) => [m.other.store, m.other.feature, m.meeting.files.length]), [["/s/b", "two", 1], ["/s/c", "one", 1], ["/s/a", "six", 0]]);
  assert.equal(meetingsOnce(all).length, 3); assert.equal(meetingsOnce(all, () => ["src"]).length, 0);
});
test("the folders of a feature, those with most files first", () => {
  assert.deepEqual(foldersOf(f("one", { planned: plan("src/v/a.ts", "src/v/b.ts", "src/c/x.ts", "config/**", "package.json"), changed: ["specs/001-one/spec.md"] })), ["src/v", "config", "package.json", "src/c"]);
});
test("a wait that closes a circle is seen, also over three", () => {
  const w = new Map<string, FeatureRef>([["b", { store: "s", feature: "c" }], ["c", { store: "s", feature: "a" }]]), at = (x: string): FeatureRef => ({ store: "s", feature: x }), next = (r: FeatureRef): FeatureRef | null => w.get(r.feature) ?? null;
  assert.deepEqual(circle(at("a"), at("b"), next)?.map((x) => x.feature), ["b", "c", "a"]); assert.equal(circle(at("a"), at("d"), next), null); assert.ok(circle(at("a"), at("a"), next)); assert.equal(circle(at("x"), at("b"), next), null);
});
test("four features with 500 files each are compared in well under a second (SC-006)", () => {
  const many = (n: number): OnBoard => f(`f${n}`, { store: `/s/${n}`, planned: plan(...Array.from({ length: 40 }, (_, i) => `src/m${n}/p${i}/**`)), changed: Array.from({ length: 500 }, (_, i) => `src/m${i % 7}/f${n}-${i}.ts`) }), all = [1, 2, 3, 4].map(many);
  const from = performance.now(); meetingsOnce(all); const ms = performance.now() - from; assert.ok(ms < 1000, `${ms} ms`);
});
test("samePlace is the same both ways", () => { for (const [a, b] of [["src/**", "src/a/b.ts"], ["src/a", "src/a"], ["*.md", "docs/x.md"], ["src/a/**", "src/ab/**"]]) assert.equal(samePlace(a, b), samePlace(b, a), `${a} ${b}`); });
