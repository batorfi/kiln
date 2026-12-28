// r67 T032 (FR-020, contracts/research.md): a deep research as a browser asks for it, against a running factory with played sites and a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { passes } from "#server/door/pass-on.ts";
import { mayAskDeep } from "../src/deep-routes.ts";
import { kiln } from "./support/kiln.ts";
import { GIVEN } from "./support/deep.ts";
import { SECRET, withDeepWeb } from "./support/deep-web.ts";

const READS = ["", "/offer"].map((p) => `/bench/deep${p}`);

test("everything needs the page's secret, a change needs it in its header, and what is not on the list is refused", () => withDeepWeb(async (x) => {
  for (const p of READS) { assert.equal((await x.get(p, "")).status, 403, p); assert.equal((await x.get(p)).status, 200, p); }
  for (const p of [...READS, "/bench/deep/one", "/bench/deep/completing", "/concepts/links"]) assert.ok(passes("GET", p), p); assert.ok(passes("POST", "/bench/deep/act"));
  for (const headers of [{}, { cookie: `kiln_secret=${SECRET}` }]) assert.equal((await x.act("start", GIVEN, { headers })).status, 403);
  for (const [act, f] of [["constructor", {}], ["nothing", {}], ["start", { scope: 3 }], ["start", { scope: "a", by: "human@ben" }], ["start", { questions: "one" }], ["answer", { id: "r-1" }], ["approve", { id: "r-1" }], ["plan", { id: "r-1", sections: "x" }], ["edit", { id: "r-1", part: "summary", text: "x" }], ["go-on", { id: "r-1", most: 3 }]] as const) assert.equal((await x.act(act, f)).status, 400, `${act} ${JSON.stringify(f)}`);
  for (const act of Object.keys(mayAskDeep).filter((a) => a !== "start")) { const f = Object.fromEntries(Object.entries(mayAskDeep[act as "edit"]).map(([k, kind]) => [k, (kind as string).startsWith("number") ? 1 : (kind as string).startsWith("list") ? [] : (kind as string).startsWith("yes") ? false : "0123456789"])), r = await x.act(act, act === "answer" ? { id: "r-none", n: 1, how: "take" } : act === "plan" ? { id: "r-none", sections: [] } : act === "go-on" ? { id: "r-none" } : { ...f, id: "r-none" }); assert.equal(r.status, 404, `${act}: ${JSON.stringify(r.body)}`); }
  assert.equal((await x.get("/bench/deep/one?id=r-none")).status, 404); assert.equal(x.asked.length, 0); assert.equal(x.s.list().length, 0);
}));

test("only the author of this bench gets an answer: the pages act as its owner, and nobody can say that they are somebody else", () => withDeepWeb(async (x) => {
  const id = (await x.did("start", GIVEN)).id as string; assert.equal((await x.get(`/bench/deep/one?id=${id}`)).status, 200); assert.equal((await x.get(`/bench/deep/one?id=${id}`, "wrong")).status, 403);
  for (const words of [["list"], ["read", id], ["drop", id]]) { const r = await kiln(["research", ...words, "--by", "ben", "--store", x.c.w.storeDir, "--host-dir", x.c.w.host, "--config-dir", x.c.w.config]); assert.equal(r.code, 1); assert.match(r.stderr, /private to them/); assert.ok(!`${r.stdout}${r.stderr}`.includes(GIVEN.scope!)); }
  assert.equal(x.s.must(id).state, "brief");
}));

test("the whole way: what begins it, a question, a plan that is changed, the page with its numbers and highlights, a comment, a change, and completing with what was shown", () => withDeepWeb(async (x) => {
  const offer = (await x.get("/bench/deep/offer")).body; assert.deepEqual(offer.lengths.map((l: any) => l.length), ["short", "standard", "deep"]); assert.equal(offer.factory, "alpha"); assert.ok(offer.pages.length > 0); assert.equal(offer.without, null);
  const { id } = await x.did("start", { ...GIVEN, go: true }); await x.ends(id);
  let r = (await x.get(`/bench/deep/one?id=${id}`)).body; assert.equal(r.state, "asking"); assert.equal(r.version, null); assert.equal(r.progress, null);
  assert.equal((await x.act("answer", { id, n: 1 })).status, 400); assert.equal((await x.act("answer", { id, n: 1, how: "take", say: "x" })).status, 400);
  await x.did("answer", { id, n: 1, say: "Both." }); assert.equal((await x.act("answer", { id, n: 1, how: "take" })).status, 422); if (x.s.must(id).state === "asking") await x.did("answer", { id, n: 1, how: "enough" }); await x.ends(id);
  r = (await x.get(`/bench/deep/one?id=${id}`)).body; assert.equal(r.state, "plan"); const first = r.plan; assert.ok(first.leaves.length > 0);
  await x.did("plan", { id, digest: first.digest, sections: [...first.sections].reverse(), title: first.title });
  const late = await x.act("plan", { id, digest: first.digest, sections: first.sections }); assert.equal(late.status, 409); assert.notEqual(late.body.now.plan.digest, first.digest);
  const old = await x.act("approve", { id, digest: first.digest }); assert.equal(old.status, 409); assert.equal(x.s.must(id).state, "plan"); assert.equal((await x.act("approve", { id, digest: "a" })).status, 400);
  await x.did("approve", { id, digest: late.body.now.plan.digest }); assert.equal(await x.ends(id), "review");

  r = (await x.get(`/bench/deep/one?id=${id}`)).body; const v = r.version, runs = v.parts.flatMap((p: any) => p.runs.map((q: any) => ({ ...q, part: p.id })));
  assert.ok(runs.some((q: any) => q.for?.startsWith("insights"))); assert.ok(runs.some((q: any) => [q.for, ...(q.also ?? [])].some((f) => f?.startsWith("meaning"))), "the same words can carry an insight and a point about the factory"); assert.ok(runs.every((q: any) => !/\[F\d/.test(q.text))); assert.ok(v.parts.some((p: any) => /\[F\d/.test(p.text)), "what a person changes has the findings themselves");
  const cites = new Set(runs.flatMap((q: any) => [...q.text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))); assert.ok(cites.size > 0); for (const n of cites) assert.ok(v.sources[(n as number) - 1].quotes.length > 0, `source ${n} has the words it rests on`);
  assert.ok(r.progress.searches.length > 0); assert.equal(r.changes, null); assert.equal(v.sources[0].at, 1);
  await x.did("source", { id, n: v.sources[0].n, kind: "academic" }); assert.equal((await x.act("source", { id, n: 1, kind: "blog" })).status, 422);

  const c = await x.did("comment", { id, part: "answers/2", text: "Is this still true?" }); await x.did("uncomment", { id, n: c.n }); assert.equal((await x.act("revise", { id })).status, 422);
  await x.did("edit", { id, part: "answers/1", text: "One way is enough.", digest: v.digest }); assert.equal((await x.act("edit", { id, part: "answers/1", text: "Another.", digest: v.digest })).status, 422);
  r = (await x.get(`/bench/deep/one?id=${id}`)).body; assert.equal(r.last, 2); assert.deepEqual(r.changes.parts.map((p: any) => [p.id, p.after]), [["answers/1", "One way is enough."]]); assert.equal((await x.get(`/bench/deep/one?id=${id}&version=1`)).body.version.n, 1); assert.equal((await x.get(`/bench/deep/one?id=${id}&version=9`)).status, 404);
  await x.did("back-to", { id, n: 1 }); assert.equal(x.s.deep.version(id)!.n, 3);

  const seen = (await x.get(`/bench/deep/completing?id=${id}&name=own-name`)).body; assert.equal(seen.name, "own-name"); assert.match(seen.text, /## Key insights/);
  const no = await x.act("complete", { id, digest: "0123456789", name: "own-name" }); assert.equal(no.status, 409); assert.equal(no.body.now.completing.digest, seen.digest);
  const kept = await x.did("complete", { id, digest: seen.digest, name: "own-name" }); assert.equal(kept.page, "research/own-name");
  assert.equal((await x.get("/knowledge/page?in=workshop&name=research/own-name")).status, 200); assert.equal((await x.get("/concepts/links")).status, 200);
  assert.equal((await x.act("drop", { id })).status, 422); await x.did("take-back", { id }); await x.did("drop", { id }); assert.deepEqual((await x.get("/bench/deep")).body.research, []);
}));
