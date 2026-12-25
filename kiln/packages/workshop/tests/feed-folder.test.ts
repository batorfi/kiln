// r54 T030, T032 (FR-050 to FR-054, SC-006, research.md R9): the watched folder. Whatever happens in it, its files stay as they are, and each new one is fed once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { captureItem, setFolder } from "#workshop/feed-events.ts";
import { checkFolder, isPassing, leftOutNow, lookInFolder, watchedFolder, WATCH_LEASE_MS, type FolderWatch, type OwnPlace } from "#workshop/feed-folder.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";
import { WorkshopStore } from "#workshop/store.ts";

const ANNA = "human@anna", MOST = 1000;
interface Rig { root: string; home: string; host: string; dir: string; store: WorkshopStore; now: number; places: OwnPlace[]; put(name: string, text: string | Buffer): string; look(o?: Partial<FolderWatch>): Promise<number>; /** Two looks: a file is complete when nothing changed in between. */ settle(): Promise<number>; on(): void; fed(): string[]; left(): string[] }
async function rig(go: (r: Rig) => Promise<void>): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "k54-folder-"))), home = join(root, "home"), host = join(root, "host"), dir = join(home, "for-kiln");
  mkdirSync(dir, { recursive: true });
  const store = new WorkshopStore(host), names: string[] = [];
  const r: Rig = {
    root, home, host, dir, store, now: 1000, places: [{ path: host, what: "KILN's own folder" }],
    put: (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; },
    look: (o = {}) => lookInFolder({ store, claim: "one", now: () => r.now, places: () => r.places, home, most: MOST, stopped: () => false, feed: (bytes, name) => { names.push(name); return captureItem(host, store, { kind: "file", contentHash: createHash("sha256").update(bytes).digest("hex"), source: `folder:${name}`, secretFlagged: false, way: "folder", by: ANNA }, r.now); }, ...o }),
    settle: async () => { const n = await r.look(); r.now += 5000; const m = await r.look(); r.now += 5000; return n + m; },
    on: () => { setFolder(host, store, dir, ANNA, r.now); }, fed: () => [...names].sort(), left: () => leftOutNow(store, dir).map((l) => `${l.name}: ${l.why}`).sort(),
  };
  try { await go(r); } finally { r.store.close(); rmSync(root, { recursive: true, force: true }); }
}
/** Everything about what is in a folder that a reader could have changed. */
const picture = (dir: string): string[] => readdirSync(dir).sort().map((n) => { const p = join(dir, n), s = lstatSync(p, { bigint: true }); return [n, s.ino, s.mode, s.size, s.mtimeNs, s.ctimeNs, s.nlink, s.isFile() && (s.mode & 0o400n) ? createHash("sha256").update(readFileSync(p)).digest("hex") : ""].join(" "); });

test("it is off until a person turns it on, and then only what comes after is fed", () => rig(async (r) => {
  r.put("before.txt", "from before");
  assert.equal(watchedFolder(r.store), null); assert.equal(await r.settle(), 0);
  r.on(); assert.equal(watchedFolder(r.store), r.dir); assert.equal(await r.settle(), 0);
  r.put("after.txt", "new"); assert.equal(await r.look(), 0, "the first look only sees it"); assert.equal(await r.look(), 1); assert.equal(await r.settle(), 0);
  assert.deepEqual(r.fed(), ["after.txt"]); assert.deepEqual(r.left(), []);
  setFolder(r.host, r.store, null, ANNA, r.now); r.put("later.txt", "off again"); assert.equal(await r.settle(), 0); assert.deepEqual(r.store.folderFiles(), []);
  r.on(); assert.equal(await r.settle(), 0, "what came while it was off was there when it was turned on"); assert.deepEqual(r.fed(), ["after.txt"]);
}));

test("turning it on and off is recorded with the person, without the folder; and doing it twice is one change", () => rig(async (r) => {
  r.on(); r.on(); setFolder(r.host, r.store, null, ANNA, r.now); setFolder(r.host, r.store, null, ANNA, r.now);
  const log = readEvents(join(r.host, EVENTS_LOG_NAME)).filter((e) => e.type === "feed.folder-changed");
  assert.deepEqual(log.map((e) => [e.actor, e.data]), [[ANNA, { to: "on" }], [ANNA, { to: "off" }]]);
  assert.doesNotMatch(readFileSync(join(r.host, EVENTS_LOG_NAME), "utf8"), /for-kiln/);
}));

test("a file that is still being written is left until it stays the same", () => rig(async (r) => {
  r.on(); let text = "a";
  for (let i = 0; i < 4; i++) { r.put("slow.txt", (text += "a")); assert.equal(await r.look(), 0); }
  assert.equal(await r.look(), 1); assert.deepEqual(r.fed(), ["slow.txt"]); assert.equal(r.store.listItems().length, 1);
}));

test("a renamed file is not fed again, a changed one is, and one that a program wrote anew under its name is the same one", () => rig(async (r) => {
  r.on(); const p = r.put("one.txt", "first"); assert.equal(await r.settle(), 1);
  renameSync(p, join(r.dir, "two.txt")); assert.equal(await r.settle(), 0);
  r.put("one.txt", "another, under the old name"); assert.equal(await r.settle(), 1);
  r.put("two.txt", "first, and more"); assert.equal(await r.settle(), 1);
  const tmp = join(r.root, "x"); writeFileSync(tmp, "saved by an editor"); renameSync(tmp, join(r.dir, "two.txt")); assert.equal(await r.settle(), 1);
  assert.deepEqual(r.fed(), ["one.txt", "one.txt", "two.txt", "two.txt"]); assert.equal(r.store.listItems().length, 4);
  r.put("before-swap.txt", "s"); assert.equal(await r.settle(), 1);
  renameSync(join(r.dir, "one.txt"), join(r.root, "keep")); renameSync(join(r.dir, "two.txt"), join(r.dir, "one.txt")); renameSync(join(r.root, "keep"), join(r.dir, "two.txt"));
  assert.equal(await r.settle(), 0, "two that change names with each other");
}));

test("what is not fed is told with its reason, and what a program keeps while it writes is not mentioned", () => rig(async (r) => {
  r.on(); writeFileSync(join(r.root, "secret.txt"), "outside");
  r.put("large.bin", Buffer.alloc(MOST + 1)); r.put("just.bin", Buffer.alloc(MOST, 1)); r.put("empty.txt", ""); mkdirSync(join(r.dir, "folder")); writeFileSync(join(r.dir, "folder", "inside.txt"), "deep");
  symlinkSync(join(r.root, "secret.txt"), join(r.dir, "link.txt")); symlinkSync(join(r.root, "nowhere"), join(r.dir, "broken"));
  for (const n of [".DS_Store", ".hidden", "x.crdownload", "y.part", "~$letter.docx", "z.tmp", "notes.txt~", ".a.swp"]) r.put(n, "passing");
  assert.equal(await r.settle(), 1); assert.deepEqual(r.fed(), ["just.bin"]);
  assert.deepEqual(r.left(), ["broken: link", "empty.txt: empty", "folder: folder", "large.bin: too-large", "link.txt: link"]);
  writeFileSync(join(r.dir, "folder", "more.txt"), "deeper"); assert.equal(await r.settle(), 0);
  r.put("empty.txt", "now with words"); assert.equal(await r.settle(), 1); rmSync(join(r.dir, "large.bin")); assert.deepEqual(r.left(), ["broken: link", "folder: folder", "link.txt: link"]);
  assert.equal(isPassing("partial results.txt"), false); assert.equal(isPassing("template.md"), false);
}));

test("a file that may not be read is left out and holds up no other", { skip: process.getuid?.() === 0 }, () => rig(async (r) => {
  r.on(); chmodSync(r.put("a-closed.txt", "mine"), 0o000); r.put("b-open.txt", "open");
  assert.equal(await r.settle(), 1); assert.deepEqual(r.left(), ["a-closed.txt: unreadable"]);
}));

test("a file that is swapped for a link between the look and the reading is not followed", () => rig(async (r) => {
  r.on(); writeFileSync(join(r.root, "secret.txt"), "outside"); r.put("a.txt", "first"); const p = r.put("b.txt", "0123456"); await r.look();
  let n = 0;
  await r.look({ feed: (bytes, name) => { assert.notEqual(bytes.toString(), "outside"); if (n++ === 0) { rmSync(p); symlinkSync(join(r.root, "secret.txt"), p); } return captureItem(r.host, r.store, { kind: "file", contentHash: name, source: `folder:${name}`, secretFlagged: false, way: "folder", by: ANNA }, r.now); } });
  assert.equal(n, 1); await r.settle(); assert.deepEqual(r.left(), ["b.txt: link"]);
}));

test("two hundred at once are all fed, each once, and the folder is as it was", () => rig(async (r) => {
  r.put("old.txt", "old"); r.on();
  for (let i = 0; i < 200; i++) utimesSync(r.put(`f${i}.txt`, `number ${i}`), 1_700_000_000 + i, 1_700_000_000 + i);
  symlinkSync(join(r.root, "x"), join(r.dir, "l")); linkSync(join(r.dir, "f0.txt"), join(r.root, "second-name"));
  const before = picture(r.dir); assert.equal(await r.settle(), 200); assert.equal(await r.settle(), 0);
  assert.deepEqual(picture(r.dir), before); assert.equal(r.store.listItems().length, 200); assert.equal(new Set(r.fed()).size, 200);
}));

test("after a restart nothing is fed twice, and what came meanwhile is fed; also when it ended in the middle of a file", () => rig(async (r) => {
  r.on(); r.put("a.txt", "a"); r.put("b.txt", "b"); await r.look();
  await assert.rejects(r.look({ feed: (_b, name) => { if (name === "b.txt") throw new Error("the end"); return captureItem(r.host, r.store, { kind: "file", contentHash: name, source: "folder:a.txt", secretFlagged: false, way: "folder", by: ANNA }, r.now); } }), /the end/);
  r.put("c.txt", "c"); r.store.close(); r.store = new WorkshopStore(r.host); r.now += WATCH_LEASE_MS * 2;
  const again: [string, boolean][] = [], next = (): Promise<number> => r.look({ store: r.store, claim: "two", feed: (_b, name, was) => { again.push([name, was]); return captureItem(r.host, r.store, { kind: "file", contentHash: `${name}2`, source: `folder:${name}`, secretFlagged: false, way: "folder", by: ANNA }, r.now); } });
  await next(); await next(); await next(); assert.deepEqual(again.sort(), [["b.txt", true], ["c.txt", false]]);
}));

test("of two owners one looks, and the other takes over when the first is gone", () => rig(async (r) => {
  r.on(); r.put("a.txt", "a"); await r.look({ claim: "one" });
  assert.equal(await r.look({ claim: "two" }), 0); assert.equal(await r.look({ claim: "one" }), 1);
  r.put("b.txt", "b"); await r.look({ claim: "one" }); r.now += WATCH_LEASE_MS + 1; assert.equal(await r.look({ claim: "two" }), 1); assert.equal(await r.look({ claim: "one" }), 0);
  r.store.endWatch("two"); r.put("c.txt", "c"); await r.look({ claim: "one" }); assert.equal(await r.look({ claim: "one" }), 1, "one that ends says so");
}));

test("a folder that is gone is not made, and goes on when it is back", () => rig(async (r) => {
  r.on(); r.put("a.txt", "a"); await r.settle(); renameSync(r.dir, join(r.root, "away")); assert.equal(await r.settle(), 0);
  assert.throws(() => lstatSync(r.dir)); assert.deepEqual(checkFolder(r.dir, r.places, r.home), { why: "It is not there.", gone: true });
  writeFileSync(join(r.root, "away", "b.txt"), "b"); renameSync(join(r.root, "away"), r.dir); assert.equal(await r.settle(), 1); assert.deepEqual(r.fed(), ["a.txt", "b.txt"]);
}));

test("turned off while it works, it stops at the next file", () => rig(async (r) => {
  r.on(); for (const n of ["a", "b", "c"]) r.put(n, n); await r.look(); let n = 0;
  await r.look({ feed: (_b, name) => { n++; setFolder(r.host, r.store, null, ANNA, r.now); return captureItem(r.host, r.store, { kind: "file", contentHash: name, source: `folder:${name}`, secretFlagged: false, way: "folder", by: ANNA }, r.now); } });
  assert.equal(n, 1); assert.deepEqual(r.store.folderFiles(), []);
}));

test("folders that are refused: by where they lead, the ones in them and the ones that hold them", () => rig(async (r) => {
  const at = (...p: string[]): string => { const d = join(r.root, ...p); mkdirSync(d, { recursive: true }); return d; }, why = (d: string): string => { const c = checkFolder(d, r.places, r.home); return "why" in c ? c.why : `watched, ${c.files}`; };
  const notebook = at("home", "Docs", "notes"); r.places.push({ path: notebook, what: "your notebook, so your private notes would be fed" });
  assert.equal(why(r.dir), "watched, 0"); assert.match(why(r.home), /your whole home folder/); assert.match(why(r.root), /holds your whole home folder/); assert.match(why("/"), /holds your whole home folder/);
  assert.equal(why(r.host), "It is KILN's own folder."); assert.equal(why(at("host", "feed-raw")), "It is in KILN's own folder."); assert.match(why(notebook), /^It is your notebook, so/); assert.match(why(at("home", "Docs")), /^It holds your notebook/);
  const repo = at("home", "code"); mkdirSync(join(repo, ".git")); assert.equal(why(at("home", "code", "docs", "deep")), "It is in a repository."); assert.equal(why(repo), "It is in a repository."); assert.match(why(at("home", ".ssh")), /hidden/); assert.match(why(at("home", ".config", "x")), /hidden/);
  symlinkSync(notebook, join(r.home, "innocent")); assert.match(why(join(r.home, "innocent")), /your notebook/); assert.equal(why(r.put("file.txt", "x")), "It is no folder.");
  symlinkSync(r.dir, join(r.home, "short")); assert.equal((checkFolder(join(r.home, "short"), r.places, r.home) as { path: string }).path, r.dir, "it is kept by where it leads");
}));

test("a folder that turned into a refused one, or into a link, is not read any more", () => rig(async (r) => {
  r.on(); r.put("a.txt", "a"); await r.look(); mkdirSync(join(r.dir, ".git")); assert.equal(await r.settle(), 0); rmSync(join(r.dir, ".git"), { recursive: true });
  renameSync(r.dir, join(r.home, "moved")); symlinkSync(join(r.home, "moved"), r.dir); assert.equal(await r.settle(), 0); assert.deepEqual(r.fed(), []);
}));

test("a look at a thousand files that are known takes less than a tenth of a second", () => rig(async (r) => {
  for (let i = 0; i < 1000; i++) r.put(`f${i}.txt`, "x"); r.on(); await r.look();
  const took: number[] = []; for (let i = 0; i < 5; i++) { const t = performance.now(); await r.look(); took.push(performance.now() - t); }
  assert.ok(Math.min(...took) < 100, `${took.map((t) => t.toFixed(0)).join(", ")} ms`);
}));

test("a file that is cut short while it is read is not kept", () => rig(async (r) => {
  r.on(); r.put("a.txt", "aaa"); const b = r.put("b.txt", "bbbbbb"); await r.look();
  await r.look({ feed: (bytes, name) => { if (name === "a.txt") truncateSync(b, 2); else assert.equal(bytes.length, 2); return captureItem(r.host, r.store, { kind: "file", contentHash: name, source: `folder:${name}`, secretFlagged: false, way: "folder", by: ANNA }, r.now); } });
  assert.equal(r.store.listItems().length, 1); assert.equal(await r.settle(), 1);
}));

test("the folder where programs keep their settings is refused, and a synchronised folder in it is not", () => rig(async (r) => {
  const at = (...p: string[]): string => { const d = join(r.home, "Library", ...p); mkdirSync(d, { recursive: true }); return d; };
  for (const d of [at(), at("Application Support", "Shop"), at("Keychains")]) assert.match((checkFolder(d, r.places, r.home) as { why: string }).why, /in Library, where programs keep/);
  for (const d of [at("Mobile Documents", "com~apple~CloudDocs", "KILN"), at("CloudStorage", "Drive", "KILN")]) assert.ok("path" in checkFolder(d, r.places, r.home), d);
}));
