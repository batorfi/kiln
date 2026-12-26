// r44 T017: the clients of a workshop, those that nobody allowed, and the one question at a time.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { WorkshopStore } from "#workshop/store.ts";

const withStore = (run: (s: WorkshopStore, dir: string) => void): void => { const dir = mkdtempSync(join(tmpdir(), "k44-clients-")), s = new WorkshopStore(dir); try { run(s, dir); } finally { s.close(); rmSync(dir, { recursive: true, force: true }); } };
const ONE = { name: "claude", where: "elsewhere" as const, about: [{ key: "factory:billing", place: "/x/store" }], allowedBy: "human@anna", allowedAt: 5 };

test("a client is allowed, changed, ended and allowed again; capital letters make no second one", () => withStore((s) => {
  assert.equal(s.client("claude"), null); s.setClient(ONE); assert.deepEqual(s.client("Claude"), { ...ONE, endedAt: null });
  assert.equal(s.endClient("CLAUDE", 9), true); assert.equal(s.endClient("claude", 10), false, "once"); assert.equal(s.client("claude")!.endedAt, 9);
  s.setClient({ ...ONE, name: "Claude", where: "here" }); assert.equal(s.clients().length, 1); assert.deepEqual([s.clients()[0]!.where, s.clients()[0]!.endedAt], ["here", null]);
}));

test("one that nobody allowed is noted once a minute at most, whatever names it uses, and the rest is counted", () => withStore((s) => {
  const T = 1_000_000; assert.deepEqual(s.knock("codex", T), { note: true, more: 0 });
  for (let i = 1; i <= 5; i++) assert.equal(s.knock("codex", T + i).note, false); assert.equal(s.knock("other", T + 6).note, false, "a new name does not help");
  assert.deepEqual(s.knock("codex", T + 60_000), { note: true, more: 5 }); assert.deepEqual(s.knocks().map((k) => [k.name, k.times]), [["codex", 7], ["other", 1]]);
  for (let i = 0; i < 80; i++) s.knock(`n${i}`, T + 60_001 + i); assert.equal(s.knocks().length, 50, "the list does not grow without end");
  s.setClient({ ...ONE, name: "n79" }); assert.ok(!s.knocks().some((k) => k.name === "n79"), "who is allowed is on the list no more"); assert.equal(s.hideKnock("n78"), true); s.knock("n78", T + 70_000); assert.ok(!s.knocks().some((k) => k.name === "n78"), "nor who a person does not want to hear of again");
}));

test("one question at a time, for every process of this machine", () => withStore((s, dir) => {
  const other = new WorkshopStore(dir); try {
    assert.equal(s.beginAgentQuestion({ token: "a", pid: 1, since: 1, place: "/x" }), true); assert.equal(other.beginAgentQuestion({ token: "b", pid: 2, since: 2, place: "/y" }), false);
    s.nameAgentQuestion("a", "s-1"); assert.equal(other.agentQuestion()!.session, "s-1"); other.endAgentQuestion("b"); assert.ok(s.agentQuestion(), "nobody ends the question of another"); s.endAgentQuestion("a"); assert.equal(other.beginAgentQuestion({ token: "b", pid: 2, since: 2, place: "/y" }), true);
  } finally { other.close(); }
}));
