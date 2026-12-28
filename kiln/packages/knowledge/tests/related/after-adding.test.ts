// r64 T012, T013 (FR-007 to FR-010, SC-001, SC-002): something is added, and KILN looks by itself for what belongs with it; taking the addition back takes all of that back too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import type { TurnInput } from "#durable/types.ts";
import { showRecord } from "#durable/record/tools.ts";
import { digestOfPage } from "#knowledge/file-answer.ts";
import { savePage } from "#knowledge/edit-page.ts";
import { runIngest, runRevert } from "#knowledge/operations.ts";
import { lookAgain, makeRelatedConsumer, type Linking } from "#knowledge/related/after-adding.ts";
import { decideRelated, follow, standOf } from "#knowledge/related/decide.ts";
import { linksToTake } from "#knowledge/related/take.ts";
import { relationKey } from "#knowledge/related/view.ts";
import { nextEvent } from "#knowledge/story.ts";
import { planTakeBack, type BackPlan } from "#knowledge/take-back.ts";
import { relatedBase } from "../support/related-base.ts";
import { room, type Room } from "../support/related-room.ts";
import { page, put } from "../support/vaults.ts";

const ALL = relatedBase(), { "pages/payment-retries.md": NEW, ...OLD } = ALL;
const ANSWER = { related: [{ page: "bank-rules", kind: "rests on", reason: "Three tries, because the bank allows three.", here: "after 1, 5 and 30 minutes", there: "at most three times in 24 hours" }] };
interface Play { keeper?: (i: TurnInput) => { pagesWritten: string[]; summary: string }; list?: string | Error; judge?: string | Error }
/** A keeper that writes a page, and a model that links, both played. */
const says = (p: Play, r: () => Room) => (told: string, i: TurnInput): string => {
  if (i.role === "keeper") return JSON.stringify({ operation: "ingest", ...(p.keeper ?? (() => { put(r().vaults.factory, { "pages/payment-retries.md": NEW }); return { pagesWritten: ["pages/payment-retries.md"], summary: "x" }; }))(i) });
  const a = told.startsWith("Step 1") ? (p.list ?? '{"pages": []}') : (p.judge ?? JSON.stringify(ANSWER)); if (a instanceof Error) throw a; return a;
};
const linking = (r: Room, model: string | null = "ollama:played"): Linking => ({ f: r.f, vaults: r.vaults, storeDir: r.store, model: () => model });
const found = async (r: Room): Promise<Record<string, unknown>[]> => (await showRecord(r.store)).filter((e) => e.type === "wiki.related-found").map((e) => e.data as Record<string, unknown>);
async function until(ok: () => Promise<boolean>): Promise<void> { for (let i = 0; i < 400; i++) { if (await ok()) return; await new Promise((d) => setTimeout(d, 25)); } throw new Error("it did not happen in ten seconds"); }
const place = (r: Room) => ({ f: r.f, vaults: r.vaults, scope: "factory" as const, storeDir: r.store });
const ingest = async (r: Room, name = "bank"): Promise<{ unit: string; commit: string }> => { const x = await runIngest(r.f, r.vaults.factory, r.store, "ollama:played", name, "# a source\n", undefined, "human@anna"); assert.ok(!("refused" in x), JSON.stringify(x)); return x as never; };
async function with_(p: Play, run: (r: Room) => Promise<void>, files = OLD, model: string | null = "ollama:played", workshop: Record<string, string> = {}): Promise<void> {
  let here: Room; await room({ factory: files, workshop }, async (r) => { here = r; r.f.backbone.register(makeRelatedConsumer(linking(r, model), await nextEvent(r.store))); await run(r); }, says(p, () => here));
}
const older = (r: Room, but: string[] = []): void => { for (const [path, text] of Object.entries(OLD)) if (path.startsWith("pages/") && !but.includes(path)) assert.equal(r.page(path.slice(6, -3)), text, path); };
const key = relationKey("factory", "payment-retries", "bank-rules"), LINE = "- Rests on [[bank-rules]]: Three tries, because the bank allows three.";

test("a document is added: its page gets the line at once, the older one a suggestion, and no older page changes", () => with_({}, async (r) => {
  const a = await ingest(r); await until(async () => (await found(r)).length === 1);
  assert.deepEqual((await found(r))[0], { from: a.unit, scope: "factory", set: 1, suggested: 1, dropped: 0, model: "ollama:played", usd: 0 });
  assert.ok(r.page("payment-retries").endsWith(`\n## Related\n\n${LINE}\n`)); older(r); assert.deepEqual(standOf((await r.view()).docs.get(key)!), { state: "set", lines: ["payment-retries"], wants: ["bank-rules"], down: [] });
}));
test("a page that a person writes is an addition too; one they change is not", () => with_({}, async (r) => {
  const s = await savePage(r.f, r.vaults.factory, "factory", { name: "payment-retries", text: NEW }, "human@anna"); assert.ok(!("code" in s), JSON.stringify(s)); await until(async () => (await found(r)).length === 1);
  assert.match(r.page("payment-retries"), /Rests on \[\[bank-rules\]\]/); const asked = r.asked.length;
  const now = await savePage(r.f, r.vaults.factory, "factory", { name: "bank-rules", text: `${r.page("bank-rules")}\nMore.\n`, digest: digestOfPage(r.page("bank-rules")) }, "human@anna");
  assert.ok(!("code" in now), JSON.stringify(now)); await new Promise((d) => setTimeout(d, 200)); assert.equal(r.asked.length, asked); assert.equal((await found(r)).length, 1);
}));
test("a page is restricted through KILN: the open page that names it loses its line at once, without a look", () => with_({}, async (r) => {
  await ingest(r); await until(async () => (await found(r)).length === 1); assert.ok(r.page("payment-retries").includes(LINE));
  const now = r.page("bank-rules"), s = await savePage(r.f, r.vaults.factory, "factory", { name: "bank-rules", text: now.replace(/^---\n/, "---\nrestricted: true\n"), digest: digestOfPage(now) }, "human@anna"); assert.ok(!("code" in s), JSON.stringify(s)); assert.ok((await r.view()).closed.has("bank-rules"));
  await until(async () => !r.page("payment-retries").includes("bank-rules")); assert.equal(r.asked.filter((x) => x.role === "page-linker").length, 2, "no model was asked for it");
}));

test("nothing belongs with it: that is said too, and no page changes", () => with_({ judge: '{"related": []}' }, async (r) => {
  await ingest(r); await until(async () => (await found(r)).length === 1); const f = (await found(r))[0]; assert.deepEqual([f.set, f.suggested, f.dropped, f.failed], [0, 0, 0, undefined]); older(r); assert.ok(!r.page("payment-retries").includes("## Related"));
}));
test("what does not stand up is dropped and counted; more than five never get in", () => {
  const words = (n: string): string => OLD[`pages/${n}.md`].split("\n\n")[1].split("\n")[0].split(" ").slice(0, 5).join(" "), near = ["bank-rules", "card-rules-2024", "refunds", "billing-job", "safe-repeat", "returns", "checkout-flow", "card-form"];
  return with_({ list: JSON.stringify({ pages: near }), judge: JSON.stringify({ related: [{ ...ANSWER.related[0], there: "words that stand nowhere" }, ...near.map((n) => ({ page: n, kind: "see also", reason: "Both.", here: "after 1, 5 and 30 minutes", there: words(n) }))] }) }, async (r) => {
    await ingest(r); await until(async () => (await found(r)).length === 1); const f = (await found(r))[0] as { set: number; dropped: number }; assert.equal(f.set, 5); assert.ok(f.dropped >= 2); assert.equal(r.page("payment-retries").match(/^- See also/gm)!.length, 5); older(r);
  });
});
test("the model fails: the addition stands, it is tried once more with the next one, and then a person can ask again", () => {
  const p: Play = { list: new Error("402 no credits") };
  return with_(p, async (r) => {
    const a = await ingest(r); await until(async () => (await found(r)).length === 1); assert.equal((await found(r))[0].failed, true); assert.equal(r.page("payment-retries").includes("## Related"), false);
    assert.ok("status" in (await lookAgain(linking(r), "factory", a.unit))); await until(async () => (await found(r)).length === 2); assert.equal((await found(r))[1].failed, true);
    await savePage(r.f, r.vaults.factory, "factory", { name: "third", text: "# Third\n\nWords.\n" }, "human@anna"); await until(async () => (await found(r)).length === 3); assert.notEqual((await found(r))[2].from, a.unit, "twice is enough by itself");
    p.list = undefined; assert.ok("status" in (await lookAgain(linking(r), "factory", a.unit))); await until(async () => (await found(r)).length === 4); assert.equal((await found(r))[3].set, 1);
    const more = await lookAgain(linking(r), "factory", a.unit); assert.ok("refused" in more && /looked at this addition already/.test(more.detail)); assert.ok("refused" in (await lookAgain(linking(r), "factory", "999")));
  });
});
test("no model is set: nothing is asked, and nothing is said", () => with_({}, async (r) => { await ingest(r); await new Promise((d) => setTimeout(d, 200)); assert.equal((await found(r)).length, 0); assert.equal(r.asked.filter((x) => x.role === "page-linker").length, 0); assert.ok("refused" in (await lookAgain(linking(r, null), "factory", "1"))); }, OLD, null));
test("pages that were there before are not asked about", () => with_({}, async (r) => { await new Promise((d) => setTimeout(d, 200)); assert.equal(r.asked.length, 0); }));
test("a page of the workshop: the new page gets the line, and nothing is suggested for the workshop", () => {
  const { "pages/bank-rules.md": bank, ...rest } = OLD;
  return with_({ judge: JSON.stringify({ related: [{ ...ANSWER.related[0], page: "workshop/bank-rules" }] }) }, async (r) => { await ingest(r); await until(async () => (await found(r)).length === 1); assert.deepEqual([(await found(r))[0].set, (await found(r))[0].suggested], [1, 0]); assert.match(r.page("payment-retries"), /\[\[bank-rules\]\]/); assert.equal(r.page("bank-rules", "workshop"), bank); }, rest, "ollama:played", { "pages/bank-rules.md": bank });
});
test("killed between the answer and the page: the event comes again, and nothing is asked twice or written twice", () => with_({}, async (r) => {
  await ingest(r); await until(async () => (await found(r)).length === 1); const asked = r.asked.length, log = r.log().length, all = await showRecord(r.store), e = all.find((x) => x.type === "wiki.ingest-completed")!;
  const { linkAdded } = await import("#knowledge/related/after-adding.ts"); await linkAdded(linking(r), { from: (e.data as { unit: string }).unit, scope: "factory", pages: ["payment-retries"] }, 1);
  assert.equal(r.asked.length, asked); assert.equal(r.log().length, log); assert.equal((await found(r)).length, 1);
}));

test("taken back: the page goes with its lines, also after the older page has one, and every older page is as before", () => with_({}, async (r) => {
  const a = await ingest(r); await until(async () => (await found(r)).length === 1); const yes = await decideRelated(place(r), "k1", "human@anna", { do: "accept", relations: [{ key }] }); assert.ok(!("refused" in yes) && yes.done.length === 1);
  assert.match(r.page("bank-rules"), /Is the ground for \[\[payment-retries\]\]/); const plan = (await planTakeBack(r.vaults.factory, a.unit, linksToTake(place(r)))) as BackPlan;
  assert.deepEqual(plan.changes.filter((c) => c.path.startsWith("pages/")), [{ path: "pages/bank-rules.md", what: "changes" }, { path: "pages/payment-retries.md", what: "goes" }]);
  const commits = r.log().length, back = await runRevert(r.f, r.vaults.factory, a.unit, "human@anna", plan.digest, place(r)); assert.ok(!("refused" in back), JSON.stringify(back)); assert.equal(r.log().length, commits + 1); older(r);
  const v = await r.view(); assert.ok(!v.pages.has("payment-retries")); assert.deepEqual(standOf(v.docs.get(key)!).wants, []); assert.equal(standOf(v.docs.get(key)!).state, "dropped");
}));
test("taken back after a second addition: only what belongs to the first one goes", () => {
  const second = page("Second", "The bank allows three tries, and this page says it too."); let n = 0;
  let here: Room; return room({ factory: OLD }, async (r) => {
    here = r; r.f.backbone.register(makeRelatedConsumer(linking(r), await nextEvent(r.store))); const a = await ingest(r); await until(async () => (await found(r)).length === 1); await ingest(r, "two"); await until(async () => (await found(r)).length === 2);
    assert.match(r.page("second"), /See also \[\[payment-retries\]\]/); assert.match(r.page("second"), /See also \[\[bank-rules\]\]/);
    const back = await runRevert(r.f, r.vaults.factory, a.unit, "human@anna", undefined, place(r)); assert.ok(!("refused" in back), JSON.stringify(back)); older(r); assert.doesNotMatch(r.page("second"), /payment-retries/); assert.match(r.page("second"), /See also \[\[bank-rules\]\]/);
  }, (told, i) => { if (i.role === "keeper") { const one = n++ === 0; put(here.vaults.factory, one ? { "pages/payment-retries.md": NEW } : { "pages/second.md": second }); return JSON.stringify({ operation: "ingest", pagesWritten: [one ? "pages/payment-retries.md" : "pages/second.md"], summary: "x" }); }
    if (told.startsWith("Step 1")) return '{"pages": []}'; if (/<page-\w+ name="payment-retries"/.test(told)) return JSON.stringify(ANSWER);
    return JSON.stringify({ related: [{ page: "bank-rules", kind: "see also", reason: "Both say three.", here: "allows three tries", there: "at most three times in 24 hours" }, { page: "payment-retries", kind: "see also", reason: "Both say three.", here: "allows three tries", there: "after 1, 5 and 30 minutes" }] }); });
});
test("an addition that changed an older page is taken back too, and what the older page was linked with before stays", () => { let here: Room; return room({ factory: ALL }, async (r) => {
  here = r; const { asChange, change } = await import("#knowledge/related/decide.ts"), v = await follow(place(r));
  await change(place(r), v, { decision: "t0", what: "found", by: "factory", person: false, summary: "x" }, [asChange({ key, a: "bank-rules", b: "payment-retries", kind: "is the ground for", reason: "Three.", quotes: { a: "", b: "" }, places: ["bank-rules", "payment-retries"] }, "look", ["bank-rules", "payment-retries"])]);
  const before = r.page("bank-rules"), a = await ingest(r); assert.match(r.page("bank-rules"), /Four tries now/); assert.match(r.page("bank-rules"), /payment-retries/, "a keeper that forgets the section does not take it away");
  const back = await runRevert(r.f, r.vaults.factory, a.unit, "human@anna", undefined, place(r)); assert.ok(!("refused" in back), JSON.stringify(back)); assert.equal(r.page("bank-rules"), before);
}, (_told, i) => { if (i.role !== "keeper") return '{"related": []}'; put(here.vaults.factory, { "pages/bank-rules.md": `${OLD["pages/bank-rules.md"].trimEnd()} Four tries now.\n` }); return JSON.stringify({ operation: "ingest", pagesWritten: ["pages/bank-rules.md"], summary: "x" }); }); });
