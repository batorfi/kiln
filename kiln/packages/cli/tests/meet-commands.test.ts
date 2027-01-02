// r66 T029 (design f8): the words of the terminal, whom a person means, and what is refused. The commands at a gate are in `meet-browser.test.ts`, beside the page that says the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { v2 } from "#contracts/flow/v2.ts";
import type { OnBoard } from "#contracts/meetings.ts";
import { othersOn } from "#server/board-port.ts";
import { fold, newReadModel } from "#server/read-model.ts";
import { factoriesCommand, factoriesText, meantBy, meeting, meetWords } from "../src/meet-commands.ts";
import { renderBrief } from "../src/brief-text.ts";
import { inWordsOnly, meetText, meetView, refId, refIn } from "../src/meet-view.ts";
import { trackOf } from "../src/track-view.ts";
import { workshop } from "./support/workshop-room.ts";

const row = (x: object = {}): any => ({ feature: "vouchers", title: "Vouchers", branch: "v", head: null, base: "b", baseName: "main", documents: "specs/002", gate: "@build", gateName: "Implementation", place: 8, places: 12, round: 1, state: "working", task: 3, of: 9, built: false, planned: [], changed: ["src/a.ts"], began: Date.now(), since: Date.now(), at: Date.now(), ...x });
const on = (x: object): OnBoard => ({ store: "/other", factory: "shop-web", project: "p", projectName: "shop", repo: "/r", waitsFor: null, ...row(x) });
test("what each factory builds, where they meet, and a machine without a board", () => workshop(async (w) => {
  assert.match(await factoriesText(w.hostDir, w.configDir, false, false), /^billing\n {2}nothing is under way$/); assert.match(await factoriesText(join(w.dir, "nowhere"), w.configDir, false, false), /^billing\n/, "r32: a factory that setup has made is known before KILN has run once"); assert.match(await factoriesText(w.hostDir, w.configDir, true, false), /^No two features change the same file\./); assert.equal(await factoriesText(join(w.dir, "nowhere"), join(w.dir, "nowhere"), false, false), "This workshop has no factory.");
  const repo = join(w.dir, "shop"); mkdirSync(repo); writeFileSync(join(repo, "a"), "a"); for (const a of [["init", "-q", "-b", "main"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "a"]]) execFileSync("git", a, { cwd: repo });
  const mine = othersOn({ hostDir: w.hostDir, store: w.store, factory: "billing", repo }), other = othersOn({ hostDir: w.hostDir, store: join(w.dir, "other"), factory: "shop-web", repo });
  try {
    await mine.tell([row({ feature: "retry", title: "Retry a payment", gateName: "Work plan", planned: [{ path: "src/a.ts", task: { n: 7, title: "Show", built: null } }], changed: [], task: null, of: null })], true); await other.tell([row()], true); await mine.wait("retry", { store: join(w.dir, "other"), feature: "vouchers" });
    assert.equal(await factoriesText(w.hostDir, w.configDir, false, false), "billing\n  Retry a payment   shop   Work plan, waits for “Vouchers” in shop-web\n\n1 file is changed by two features. kiln factories --meetings shows which.");
    assert.match(await factoriesText(join(w.dir, "nowhere"), w.configDir, false, false), /^billing\n/, "r32: a factory that setup has made is known before KILN has run once"); assert.match(await factoriesText(join(w.dir, "nowhere"), w.configDir, false, false), /^billing\n/, "r32: a factory that setup has made is known before KILN has run once"); assert.match(await factoriesText(w.hostDir, w.configDir, true, false), /^src\/a\.ts {3}\(shop\)\n {2}Retry a payment {3}billing {3}planned as task 7\n {2}Vouchers {3}shop-web {3}changed in its branch, not in its plan\n {2}billing waits for shop-web\n\n2 features of "shop" compared at \d\d:\d\d\.$/);
    const j = await factoriesText(w.hostDir, w.configDir, true, true); assert.equal(JSON.parse(j).meetings.length, 1); assert.ok(!j.includes(w.dir)); assert.equal(JSON.parse(await factoriesText(w.hostDir, w.configDir, false, true))[0].features[0].waitsFor.name, "Vouchers");
  } finally { mine.close(); other.close(); }
}));
test("wrong use is said with how it is meant, and nothing is sent", async () => {
  const said: string[] = [], was = console.error; console.error = (x) => { said.push(String(x)); }; try { assert.deepEqual([await factoriesCommand(["--no-warning", "a"]), await factoriesCommand(["--undo"]), await factoriesCommand(["x"]), await factoriesCommand(["--in"])], [2, 2, 2, 2]); } finally { console.error = was; } assert.match(said[0]!, /^say with --in/); assert.match(said[2]!, /usage: kiln factories/);
  const never = { meetAct: () => { throw new Error("sent"); } }, of = { client: never as never, store: "/none", hostDir: "/none", me: "human@anna", name: "billing" }; for (const a of [[], ["--end", "--for", "x"]]) assert.equal((await meeting(of, "wait", a)).code, 2);
  const r = await meeting({ ...of, client: { meetAct: async () => ({ status: "refused", reason: "invalid", detail: "it is no path" }) } as never }, "no-warning", ["--no-warning", ".."]); assert.deepEqual(r, { code: 1, text: "it is no path" }); assert.deepEqual([...meetWords(["--end"]).on], ["end"]);
});
test("another feature is meant by its name or its title, with its factory where that is not enough", () => {
  const me = { store: "/me", feature: "retry" }, all = [on({ store: "/me", feature: "retry", title: "Retry" }), on({}), on({ store: "/third", factory: "billing", feature: "vouchers" }), on({ feature: "old", title: "Old", state: "merged" }), on({ feature: "far", title: "Far", project: "q" }), on({ feature: "secret", title: null })];
  assert.throws(() => meantBy("Vouchers", all, me), /more than one feature is called that.*shop-web\/vouchers, billing\/vouchers/); assert.equal(meantBy("shop-web/Vouchers", all, me).store, "/other"); for (const n of ["old", "far", "secret", "retry"]) assert.throws(() => meantBy(n, all, me), (e: Error) => /no other feature/.test(e.message) && !/secret,|, shop-web\/secret/.test(e.message), n);
});
test("a gate that knows of nobody, of no board, and of one with a restricted title", () => {
  const none = { known: true, compared: 0, at: 5, with: [] }, by = (): string => "you"; assert.deepEqual(meetText(meetView(null, "4-plan", by), { at: "" }), ["– What other features do is not known now."]); assert.deepEqual(meetText(meetView(none as never, "4-plan", by), { at: "" }), ["✓ No other feature of this project is under way."]);
  const x = { store: "/secret/place", feature: "salaries", factory: "shop-web", title: null, gateName: "Work plan", state: "working", task: null, of: null, files: [{ path: "a.ts", here: { path: "a.ts", known: "design", task: null }, there: { path: "a.ts", known: "branch", task: null } }], folders: [] }, m = { ...none, compared: 1, with: [x] } as never, v = meetView(m, "4-plan", by)!;
  assert.ok(!/salaries|secret/.test(JSON.stringify(v)), "neither its name nor its place"); assert.equal(v.with[0]!.files[0]!.shows, false); assert.deepEqual(refIn(m, refId(x)), { store: "/secret/place", feature: "salaries" }); assert.equal(refIn(m, "x"), undefined); assert.deepEqual(meetView(m, "2-architecture", by)!.canWait, [], "it warns there, and does not wait");
});
test("a brief that leaves the owner names no place of another factory, and nothing of a restricted feature", () => {
  const one = { store: "/secret/place", feature: "salaries", factory: "shop-web", title: null, gate: "4-plan", gateName: "Work plan", state: "working", task: null, of: null, folders: [] }, b = (evidence: object): never => ({ headline: { gateId: "g:retry:4-plan:1", gateKey: "4-plan", feature: "retry", waitingSince: 0 }, briefRef: "r", stateVersion: "s", evidence }) as never;
  for (const e of [{ meets: { known: true, compared: 1, at: 5, with: [{ ...one, files: [{ path: "a.ts", here: { path: "a.ts", known: "plan", task: null }, there: { path: "a.ts", known: "branch", task: null } }] }] } }, { underWay: { known: true, features: [one] } }]) { assert.doesNotMatch(JSON.stringify(inWordsOnly(b(e))), /salaries|secret/); const t = renderBrief(b(e)); assert.doesNotMatch(t, /salaries|secret/); assert.match(t, /Other features of this project\n.*another feature/i); }
});
test("a gate that waits for another feature does not count as one that waits for a person, and the drawing of the gates says so", () => {
  const model = newReadModel(), send = (type: string, seq: number, data: object = {}): void => fold(model, { type, seq, id: `e${seq}`, at: seq, time: new Date(seq).toISOString(), subject: "gate:retry:4-plan:1", feature: "retry", data } as never), held = (): boolean[] => model.factory.openGates.map((g) => g.held === true);
  send("gate.opened", 1, { gateKey: "4-plan" }); assert.deepEqual(held(), [false]); send("gate.waits", 2); assert.deepEqual(held(), [true]); send("gate.wait-ended", 3); assert.deepEqual(held(), [false]);
  const o = { flow: v2, rail: [], at: "4-plan", gates: [], now: "Work plan", gate: { gateKey: "4-plan", opened: 1 }, step: null } as never as Parameters<typeof trackOf>[0], t = trackOf({ ...o, held: { for: "“Vouchers”", factory: "shop-web", since: 5 } }); assert.equal(t.is, "held"); assert.match(JSON.stringify(t), /Waits for a feature/); assert.match(JSON.stringify(t), /Work plan waits for “Vouchers” in shop-web/); assert.equal(trackOf(o).is, "waits");
});
