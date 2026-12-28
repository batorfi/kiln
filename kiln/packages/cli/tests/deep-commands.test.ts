// r67 T031 (FR-031, d11): a deep research from the terminal, against a running factory with played sites and a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deepCommand, isDeep, type Played } from "../src/deep-commands.ts";
import { planEdited, planToEdit } from "../src/deep-words.ts";
import { withDeep, type D } from "./support/deep.ts";
import { json, kiln } from "./support/kiln.ts";

interface Out { code: number; out: string; err: string }
/** In this process, so that a person can be played. */
async function said(x: D, args: string[], played: Played = {}): Promise<Out> {
  const { log, error } = console, out: string[] = [], err: string[] = [];
  console.log = (t: string) => { out.push(t); }; console.error = (t: string) => { err.push(t); };
  try { return { code: await deepCommand([...args, "--store", x.c.w.storeDir, "--host-dir", x.c.w.host, "--config-dir", x.c.w.config], played), out: out.join("\n"), err: err.join("\n") }; } finally { Object.assign(console, { log, error }); }
}
/** Answers in turn; what is asked beyond them fails. */
const person = (...answers: string[]): { ask: (q: string) => Promise<string>; asked: string[] } => { const asked: string[] = []; return { asked, ask: async (q) => { asked.push(q); const a = answers.shift(); assert.notEqual(a, undefined, `nobody expected: ${q}`); return a!; } }; };
const idIn = (t: string): string => /\br-[a-z0-9]+/.exec(t)![0];

test("which words are for a deep research, and which are a single question", () => {
  for (const a of [["new"], ["list"], ["read", "r-1"], ["plan", "r-1"], ["show", "r-1"], ["complete", "r-1"]]) assert.ok(isDeep(a), a.join(" "));
  for (const a of [["plan", "s-1"], ["why is it slow"], ["confirm", "s-1"], ["--", "new", "ways"], ["status"], []]) assert.ok(!isDeep(a), a.join(" "));
});

test("a plan as text in an editor: what is not changed is the same again, and what cannot be read is said", () => {
  const s = [{ title: "Ways", looksInto: "Which there are.", questions: [1, 2], sources: ["industrial" as const, "academic" as const], by: "kiln" as const }, { title: "Later", looksInto: "", questions: [], sources: ["academic" as const], by: "person" as const }];
  assert.deepEqual(planEdited(planToEdit("The page", s)), { title: "The page", sections: s.map(({ by: _b, ...x }) => x) });
  assert.throws(() => planEdited("words\n## A"), /before the first section/); assert.throws(() => planEdited("## A\nQuestions: 1, x"), /"x" is not the number/); assert.throws(() => planEdited("## A\nSources: blogs"), /not "blogs"/);
});

test("the whole way by hand: KILN asks for what is missing, asks about the scope, shows the plan, runs, and the page is read, changed and completed", () => withDeep(async (x) => {
  const p = person("How apps keep changes without a connection", "Which ways are there?", "What goes wrong?", "", "s", "engineers of this workshop", "b", "y", "", "Both. The browser matters more.", "n");
  const began = await said(x, ["new"], p); assert.equal(began.code, 0, began.err); const id = idIn(began.out);
  assert.match(began.out, /short: about 2 pages, at most 8 sources/); assert.match(began.out, /It reads: .*version 1/); assert.match(began.out, /KILN asks, 1 of/); assert.match(began.out, /Suggested: /); assert.match(began.out, /At most 16 searches at Parallel/); assert.match(began.out, new RegExp(`kiln research approve ${id} --digest [0-9a-f]{8}`));
  assert.equal(x.s.deep.questions(id)[0]!.answer, "Both. The browser matters more."); assert.equal(x.web.searches?.length ?? 0, 0, "nothing is searched before the yes");

  const was = x.s.planOf(id)!, edited = await said(x, ["plan", id, "--edit"], { ...person(), edit: async (t) => t.replace("## ", "## My own ") }); assert.match(edited.out, /1\. My own .*\(yours\)/);
  const stale = await said(x, ["approve", id, "--digest", was.digest.slice(0, 8)], person()); assert.equal(stale.code, 1); assert.match(stale.err, /another one now/); assert.equal(x.s.must(id).state, "plan");
  assert.equal((await said(x, ["approve", id], person("n"))).code, 1); assert.equal(x.s.must(id).state, "plan");
  const ran = await said(x, ["approve", id], person("y")); assert.equal(ran.code, 0, ran.err); assert.match(ran.out, /The page is ready/);

  const page = await said(x, ["read", id]); assert.match(page.out, /── Key insights ──/); assert.match(page.out, /answers\/1/); assert.match(page.out, /── What it means for alpha ──/); assert.match(page.out, /\[1\] .*\n {4}http/); assert.doesNotMatch(page.out, /\[F\d/);
  const part = await said(x, ["read", id, "--part", "answers/1"]); assert.doesNotMatch(part.out, /Key insights|Sources/); assert.equal((await said(x, ["read", id, "--part", "nothing"])).code, 1);
  assert.equal((await said(x, ["comment", id, "answers/2", "Is", "this", "still", "true?"])).code, 0); assert.match((await said(x, ["read", id, "--part", "answers"])).out, /You \(1\): Is this still true\?/);
  const more = await said(x, ["edit", id, "answers/1", "For our records, one way is enough."]); assert.match(more.out, /version 2/);
  const again = await said(x, ["revise", id], person()); assert.equal(again.code, 0, again.err); assert.match((await said(x, ["read", id, "--part", "answers/1"])).out, /\(your words\)\nFor our records/);
  const diff = await said(x, ["diff", id, "--from", "1"]); assert.match(diff.out, /answers\/1\n- [\s\S]*\+ For our records/); assert.match(diff.out, /All other parts are the same/);

  const seen = await said(x, ["complete", id], person("n")); assert.equal(seen.code, 1); assert.match(seen.out, /Everybody in the workshop can read it/); assert.match(seen.out, /Kept with the factory/); assert.ok(!existsSync(join(x.shop, "pages", "research")));
  const done = await said(x, ["complete", id], person("y")); assert.equal(done.code, 0, done.err); const name = /workshop: (research\/\S+)/.exec(done.out)![1]!; assert.match(readFileSync(join(x.shop, "pages", `${name}.md`), "utf8"), /For our records/);
  assert.match((await said(x, ["list"])).out, new RegExp(`${id}[\\s\\S]*in the knowledge base: ${name}`));
  assert.match((await said(x, ["drop", id], person("y"))).err, /take it back first/); assert.equal((await said(x, ["take-back", id])).code, 0); assert.ok(!existsSync(join(x.shop, "pages", `${name}.md`)));
  assert.equal((await said(x, ["drop", id], person("n"))).code, 1); assert.equal((await said(x, ["drop", id], person("y"))).code, 0); assert.match((await said(x, ["read", id])).err, /there is no research/);
}));

test("for a script: nothing is asked, each step says what is next, and a digest is needed for what counts", () => withDeep(async (x) => {
  const at = ["--store", x.c.w.storeDir, "--host-dir", x.c.w.host, "--config-dir", x.c.w.config], run = (...a: string[]) => kiln(["research", ...a, ...at]);
  const none = await run("new", "Something"); assert.equal(none.code, 2); assert.match(none.stderr, /the brief needs --question, --for/); assert.equal(x.s.list().length, 0);
  const r = await run("new", "How apps keep changes", "--question", "Which ways are there?", "--question", "What goes wrong?", "--for", "engineers", "--length", "short", "--json"); assert.equal(r.code, 0, r.stderr); const { id } = json(r); assert.match(id, /^r-/);
  await x.ends(id); const q = await run("answer", id); assert.match(q.stdout, /KILN asks, 1 of[\s\S]*--take, --skip, --enough/); assert.equal((await run("answer", id, "--take", "--enough")).code, 2); assert.equal((await run("answer", id, "--enough")).code, 0); await x.ends(id);
  const shown = await run("approve", id); assert.equal(shown.code, 1, "without a digest nothing starts"); assert.equal(x.s.must(id).state, "plan"); assert.equal((await run("approve", id, "--digest", "abc")).code, 2);
  const digest = json(await run("plan", id, "--json")).plan.digest as string, ran = await run("approve", id, "--digest", digest.slice(0, 8), "--wait"); assert.equal(ran.code, 0, ran.stderr); assert.match(ran.stdout, /The page is ready/);
  const c = await run("complete", id, "--json"); assert.equal(c.code, 1); assert.equal(x.s.must(id).state, "review"); assert.equal((await run("complete", id, "--name", "Not A Name")).code, 1);
  const kept = await run("complete", id, "--digest", json(c).digest.slice(0, 12)); assert.equal(kept.code, 0, kept.stderr); assert.equal(x.s.must(id).state, "completed");
  assert.match((await run("status", id)).stdout, /in the knowledge base/); assert.equal((await run("read", "r-nothing")).code, 1); assert.equal((await run("read")).code, 2);
  assert.equal((await run("stop", id)).code, 1);
}));

test("a brief can be changed, and pages that it shall not read are taken out by name", () => withDeep(async (x) => {
  const { id } = await x.s.start({ scope: "Something", length: "short" });
  const no = await said(x, ["brief", id, "--for", "engineers"]); assert.equal(no.code, 1); assert.match(no.out, /It does not say yet: at least one question/);
  const pages = x.s.deep.brief(id).pages; assert.ok(pages.length > 0); assert.match((await said(x, ["brief", id, "--without", "nothing-here"])).err, /is not among the pages/);
  const ok = await said(x, ["brief", id, "--question", "Which?", "--without", pages[0]!.id]); assert.equal(ok.code, 0, ok.err); assert.equal(x.s.deep.brief(id).pages.find((p) => p.id === pages[0]!.id)!.read, false); assert.notEqual(x.s.must(id).state, "brief");
}));
