// r54 T017, T018 (FR-020, FR-025): keep as a note, and take it back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bodyOf } from "#bench/notebook.ts";
import { git } from "./support/acts.ts";
import { bench, feedOne, halfDone } from "./support/feed.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, type World } from "./support/research.ts";

const withBench = (run: (x: ReturnType<typeof bench>, w: World) => Promise<void>) => async (): Promise<void> => { const w = makeWorld(); writeFileSync(join(w.config, "workshop.yaml"), "name: w\nowner: human@ana\n"); const x = bench(w); try { await run(x, w); } finally { x.close(); w.remove(); } };

test("the note holds what was fed, unchanged, says that it was fed and where from; taken back, it is gone and the item waits again", withBench(async ({ desk, feed }, w) => {
  const words = "# A thread\n\n  két szó, `code`\n\nno end", id = feedOne(w.host, words, { origin: { file: "src/a b.ts", lines: "2-4", commit: "abc1234", uncommitted: true } });
  const { routing } = await feed.route(id, "note"), { note, text } = desk.notebook.read(routing!.made!), file = join(desk.notebook.folder(), note.path);
  assert.equal(bodyOf(text), words); assert.equal(note.source, "fed"); assert.match(text, new RegExp(`from: fed\nitem: "?feed:${id}"?\nfile: src/a b.ts\nlines: 2-4\ncommit: abc1234\nuncommitted: true`));
  assert.equal(feed.view(feed.must(id)).standing, "dealt-with"); await assert.rejects(feed.route(id, "note"), /already/);
  const back = await feed.unroute(routing!.id); assert.equal(back.state, "taken-back"); assert.equal(back.detail.why, undefined); assert.ok(!existsSync(file)); assert.equal(feed.view(feed.must(id)).standing, "unsorted");
  assert.match(git(desk.notebook.folder(), "log", "--all", "--name-only", "--format="), new RegExp(note.path), "its history has it");
  assert.notEqual((await feed.route(id, "note")).routing!.made, routing!.made, "chosen again, it is another note");
}));

test("a picture lies beside its note, unchanged; so does text that is very long; what looks like a secret is marked in the note too", withBench(async ({ desk, feed }, w) => {
  const png = Buffer.from([0x89, 0x50, 0, 1, 2, 255]), long = "word ".repeat(300_000);
  for (const [bytes, name, more] of [[png, ".png", { kind: "screenshot", source: "cli-file:/tmp/shot one.png" }], [Buffer.from(long), "", {}]] as const) {
    const { note, text } = desk.notebook.read((await feed.route(feedOne(w.host, bytes, more), "note")).routing!.made!);
    assert.equal(bodyOf(text), ""); assert.ok(note.attachment!.endsWith(name)); assert.deepEqual(readFileSync(join(desk.notebook.folder(), note.attachment!)), bytes);
  }
  const s = await feed.route(feedOne(w.host, `api_key: ${["sk", "live", "4f9aB2cD8eF1gH6jK3mN7pQ5rS0tU"].join("-")}`, { secretFlagged: true }), "note"); assert.ok(desk.store.note(s.routing!.made!)!.secretFlag);
}));

test("a note that was changed, linked, named, shared or made knowledge since stays, and KILN says why; the item waits again all the same", withBench(async ({ desk, feed }, w) => {
  let n = 0;
  const kept = async (what: string | Buffer = `text ${n++}`): Promise<{ id: string; note: string; choice: string; file: string }> => { const id = feedOne(w.host, what), r = (await feed.route(id, "note")).routing!; return { id, note: r.made!, choice: r.id, file: join(desk.notebook.folder(), desk.store.note(r.made!)!.path) }; };
  const why = async (k: Awaited<ReturnType<typeof kept>>, is: RegExp): Promise<void> => { const r = await feed.unroute(k.choice); assert.equal(r.state, "taken-back"); assert.match(r.detail.why ?? "", is); assert.ok(existsSync(k.file)); assert.equal(feed.view(feed.must(k.id)).standing, "unsorted"); };
  const changed = await kept(); writeFileSync(changed.file, `${readFileSync(changed.file, "utf8")}\nmine`); await why(changed, /stays, because you changed it/);
  const beside = await kept(Buffer.from([1, 0, 2])); writeFileSync(join(desk.notebook.folder(), desk.store.note(beside.note)!.attachment!), "other"); await why(beside, /file beside it/);
  const linked = await kept(); desk.store.links.add({ what: "note", id: linked.note, to: "cd-0123456789", factoryId: "f" }); await why(linked, /linked/);
  const named = await kept(); desk.notebook.add({ source: "cli-text", text: `see [[${named.note}]]` }); await why(named, /another note names it/);
  const known = await kept(); desk.store.addPromotion({ noteIds: [known.note], tier: "factory", factoryId: "f", origins: [] }); await why(known, /made knowledge/);
  const gone = await kept(); git(desk.notebook.folder(), "rm", "-q", "-f", gone.file); assert.match((await feed.unroute(gone.choice)).detail.why!, /not in your notebook any more/);
}));

test("ended half way: carried on once, by any window; and a note that was changed meanwhile is not KILN's to delete", withBench(async ({ desk, feed }, w) => {
  const count = (): number => desk.notebook.list().length, id = feedOne(w.host, "one"), r = (await feed.route(id, "note")).routing!;
  halfDone(feed, r.id); await feed.carryOn(); assert.equal(count(), 1); assert.deepEqual([feed.store.getRouting(r.id)!.state, feed.store.getRouting(r.id)!.made], ["active", r.made]);
  halfDone(feed, r.id); const file = join(desk.notebook.folder(), desk.store.note(r.made!)!.path); writeFileSync(file, `${readFileSync(file, "utf8")} two`); await feed.carryOn();
  assert.match((await feed.unroute(r.id)).detail.why!, /you changed it/); assert.equal(count(), 1);
  // before the note was made, by a window that is gone
  const again = feed.store.beginRouting(id, "note", null, "human@ana", 1, { detail: {}, sender: 999_999_999 }); await Promise.all([feed.carryOn(), feed.carryOn()]); assert.equal(feed.store.getRouting(again.id)!.state, "active"); assert.equal(count(), 2);
}));

test("in the terminal: kept, shown in the trail, taken back; Note this is the same act", withBench(async (_x, w) => {
  const at = ["--host-dir", w.host, "--config-dir", w.config], id = feedOne(w.host, "words"), k = json(await kiln(["feed", "route", "--id", id, "--destination", "note", ...at, "--json"])).routing;
  const item = await kiln(["feed", "item", "--id", id, ...at]); assert.match(item.stdout, new RegExp(`Note \\(${k.made}\\): stands`));
  assert.equal(json(await kiln(["note", "add", "--item", `feed:${id}`, ...at, "--json"])).id, k.made);
  const back = await kiln(["feed", "unroute", "--routing", k.id, ...at]); assert.equal(back.code, 0, back.stderr); assert.match(back.stdout, /Note \(n-\w+\): taken back\. The item waits again/);
}));
