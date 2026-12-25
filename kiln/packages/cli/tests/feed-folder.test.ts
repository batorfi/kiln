// r54 T031 to T033 (FR-050 to FR-054): the watched folder where a person meets it: in the terminal, on the page, under *Changes*, and as the running factory looks after it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, realpathSync, renameSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { modelsAndPolicyScreenData } from "../src/models-and-policy-screen.ts";
import { FEED_CAP_BYTES } from "../src/feed-service.ts";
import { feedWeb, type FeedWeb } from "./support/feed-web.ts";
import { json } from "./support/kiln.ts";

const KEY = `api_key: ${["sk", "live", "4f9aB2cD8eF1gH6jK3mN7pQ5rS0tU"].join("-")}`;
const folderIn = (x: FeedWeb, name = "for-kiln"): string => { const d = join(x.w.root, name); mkdirSync(d, { recursive: true }); return realpathSync(d); };
const settings = (x: FeedWeb, ...a: string[]) => x.run("feed", "settings", ...a, "--host-dir", x.w.host, "--config-dir", x.w.config);
const looks = async (x: FeedWeb): Promise<number> => (await x.o.bench.lookInFolder()) + (await x.o.bench.lookInFolder());

test("in the terminal: shown first, on after a yes, with what is left out, and off again", () => feedWeb(async (x) => {
  const dir = folderIn(x); writeFileSync(join(dir, "before.txt"), "from before");
  assert.match((await settings(x)).stdout, /Watched folder: off/);
  const asked = await settings(x, "--folder", dir); assert.equal(asked.code, 1); assert.match(asked.stdout, /Watch .*for-kiln\?[\s\S]*The file that is there now is not[\s\S]*only reads there[\s\S]*Nothing was done\. To agree: --yes/); assert.match((await settings(x)).stdout, /Watched folder: off/);
  const yes = await settings(x, "--folder", dir, "--yes"); assert.equal(yes.code, 0, yes.stderr); assert.match(yes.stdout, /Watched folder: .*for-kiln \(ana, /);
  assert.equal(await looks(x), 0); writeFileSync(join(dir, "a.md"), "# A thought\n\nworth keeping"); writeFileSync(join(dir, "key.txt"), KEY); symlinkSync("/etc/hosts", join(dir, "hosts")); writeFileSync(join(dir, "film.mov"), ""); truncateSync(join(dir, "film.mov"), FEED_CAP_BYTES + 1);
  assert.equal(await looks(x), 2); assert.equal(await looks(x), 0);
  const items = json(await x.run("feed", "list", "--host-dir", x.w.host, "--config-dir", x.w.config, "--json")); assert.deepEqual(items.map((i: any) => [i.source, i.kind, i.secretFlagged]).sort(), [["folder:a.md", "file", false], ["folder:key.txt", "file", true]]);
  const now = await settings(x); assert.match(now.stdout, /Left out:\n\s+film\.mov: It is 25\.0 MB\. The limit is 25 MB\.\n\s+hosts: It is a link to another place\./);
  assert.equal((await settings(x, "--folder", dir)).code, 0, "it is on already: there is nothing to agree to"); assert.equal(json(await settings(x, "--json")).folder.state, "on");
  renameSync(dir, `${dir}-away`); assert.match((await settings(x)).stdout, /It is not there\. KILN creates nothing/); assert.equal(await looks(x), 0); renameSync(`${dir}-away`, dir);
  assert.match((await settings(x, "--folder", "off")).stdout, /Watched folder: off \(ana/); writeFileSync(join(dir, "later.txt"), "x"); assert.equal(await looks(x), 0);
  assert.doesNotMatch(readFileSync(join(x.w.host, "events.jsonl"), "utf8"), /for-kiln|a\.md|key\.txt|worth keeping/, "no event says which folder, which file or what is in it");
}));

test("what is KILN's own, private or shared is refused in the terminal and on the page", () => feedWeb(async (x) => {
  const notebook = join(x.w.config, "notebook"); mkdirSync(notebook, { recursive: true }); mkdirSync(join(x.w.repo, "docs"), { recursive: true }); await x.run("note", "add", "--text", "mine", "--host-dir", x.w.host, "--config-dir", x.w.config, "--by", "ana");
  for (const [dir, why] of [[x.w.host, /KILN's own folder/], [x.w.config, /KILN's settings/], [notebook, /your notebook, so your private notes would be fed/], [x.wiki, /a knowledge base/], [join(x.w.repo, "docs"), /in a repository/], [x.w.repo, /holds your notebook/], [x.w.root, /It holds/], [join(x.w.root, "nowhere"), /not there/], ["/", /It holds/]] as const) {
    const t = await settings(x, "--folder", dir, "--yes"); assert.equal(t.code, 1, dir); assert.match(t.stderr, dir === x.wiki ? /knowledge base|repository/ : why, dir); // the terminal does not know which knowledge base a factory was started with
    const p = await x.post("/feed/act", { command: "settings", folder: dir }); assert.equal(p.status, 422, dir); assert.match(p.body.error, dir === x.w.root ? /holds/ : why, dir);
  }
  assert.match((await x.post("/feed/act", { command: "settings", folder: "for-kiln" })).body.error, /whole path/); assert.equal((await x.post("/feed/act", { command: "settings" })).status, 400); assert.equal((await x.post("/feed/act", { command: "settings", folder: "off", sorting: "off" })).status, 400);
  assert.equal((await x.get("/feed")).body.folder.state, "off");
}));

test("on the page it takes two steps, and what changed in between is shown again", () => feedWeb(async (x) => {
  const dir = folderIn(x), first = await x.did("settings", { folder: dir }); assert.deepEqual([first.seen.files, first.seen.sorting], [0, "local"]); assert.equal((await x.get("/feed")).body.folder.state, "off", "nothing before the yes");
  writeFileSync(join(dir, "b.txt"), "b"); const late = await x.post("/feed/act", { command: "settings", folder: dir, confirmed: first.digest }); assert.equal(late.status, 409); assert.equal(late.body.seen.files, 1);
  const on = await x.did("settings", { folder: dir, confirmed: late.body.digest }); assert.deepEqual([on.folder.state, on.folder.before, on.folder.by], ["on", 1, "ana"]);
  writeFileSync(join(dir, "new.txt"), "A new thought"); assert.equal(await looks(x), 1); const [i] = (await x.get("/feed")).body.items; assert.deepEqual([i.way, i.file, i.title], ["folder", "new.txt", "A new thought"]);
  mkdirSync(join(dir, ".git")); const no = (await x.get("/feed")).body.folder; assert.equal(no.state, "refused"); assert.match(no.why, /repository/); writeFileSync(join(dir, "c.txt"), "c"); assert.equal(await looks(x), 0);
  assert.equal((await x.did("settings", { folder: "off" })).folder.state, "off");
}));

test("both settings stand under Changes with the person and in order of time, and never which folder it is", () => feedWeb(async (x) => {
  const dir = folderIn(x); await settings(x, "--sorting", "elsewhere"); await settings(x, "--folder", dir, "--yes"); await settings(x, "--folder", "off");
  loadConfigRoster(fileURLToPath(new URL("../../../../kiln.config", import.meta.url)), v2.roster); const { changes } = (await modelsAndPolicyScreenData(x.w.storeDir, x.w.host, "alpha")) as { changes: { time: string; title: string; detail: string }[] };
  assert.deepEqual(changes.filter((c) => /of the Feed/.test(c.title)).map((c) => [c.title, c.detail]), [["Watched folder of the Feed", "turned off · by human@ana"], ["Watched folder of the Feed", "turned on · by human@ana"], ["Sorting of the Feed", "a model elsewhere may sort · by human@ana"]]);
  assert.ok(changes.every((c) => c.time !== "" && !JSON.stringify(c).includes("for-kiln")));
}));

test("a factory that ends lets another one look at once", () => feedWeb(async (x) => {
  const dir = folderIn(x); await settings(x, "--folder", dir, "--yes"); await x.o.bench.lookInFolder(); writeFileSync(join(dir, "a.txt"), "a");
  await x.again(); assert.equal(await looks(x), 1);
}));
