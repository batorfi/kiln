// r32 T011 to T016 (FR-020 to FR-025, SC-003, SC-004): a newer KILN from releases that are played on this machine, and back, with a workshop that runs.
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import { releaseAt, removed, REPO, stateOf } from "./support/installed.ts";
import { later as kiln, person, run, type Place } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32up-")), shop = join(dir, "shop"), form2 = (p: string): void => { writeFileSync(join(p, "kiln/packages/record/src/form.ts"), 'import { appendFileSync } from "node:fs"; import { join } from "node:path";\nexport const FORM = 2;\nexport const STEPS: Readonly<Record<number, (home: string) => void | Promise<void>>> = { 1: (home) => appendFileSync(join(home, "workshop.yaml"), "# form 2\\n") };\n'); };
const [one] = await Promise.all([releaseAt(shop, "1.0.0"), releaseAt(shop, "1.1.0", { news: ["A gate can be read aloud", "3 faults put right"], change: (p) => { appendFileSync(join(p, "kiln.config/agents/worker.md"), "\nOne thing more.\n"); appendFileSync(join(p, "kiln.config/agents/planner.md"), "\nOne thing more.\n"); } }),
  releaseAt(shop, "1.2.0", { form: 2, change: form2 }), releaseAt(shop, "1.3.0", { change: (p) => writeFileSync(join(p, "kiln/packages/cli/src/front-door.ts"), 'throw new Error("a part is broken");\n') }), releaseAt(shop, "1.4.0", { change: (p) => { const f = join(p, "kiln/packages/cli/src/front-door.ts"); writeFileSync(f, readFileSync(f, "utf8").replace("export async function openWorkshop(", "export async function openWorkshop(...a: unknown[]): Promise<never> { throw new Error(`no ${a.length}`); }\nasync function never(")); } })]);
const web = await playReleases(shop, "1.1.0"), line = readFileSync(join(one.folder, "install.sh"), "utf8"), started: ChildProcess[] = [];
after(async () => { for (const c of started) if (c.exitCode === null && c.signalCode === null) c.kill("SIGKILL"); await web.close(); removed(dir); });
async function mine(from = web): Promise<Place> {
  const p = person(dir, from); assert.equal((await run(p, [], line)).code, 0); const home = join(p.home, "kiln"); mkdirSync(join(home, "agents"), { recursive: true }); mkdirSync(join(home, "host"));
  for (const f of ["models.yaml", "tiers.yaml"]) if (existsSync(join(REPO, "kiln.config", f))) writeFileSync(join(home, f), readFileSync(join(REPO, "kiln.config", f))); writeFileSync(join(home, "workshop.yaml"), "name: Tea\nowner: Mara\n"); mkdirSync(join(home, "providers")); for (const f of readdirSync(join(REPO, "kiln.config/providers"))) writeFileSync(join(home, "providers", f), readFileSync(join(REPO, "kiln.config/providers", f)));
  for (const f of readdirSync(join(p.root, "1.0.0/kiln.config/agents"))) writeFileSync(join(home, "agents", f), readFileSync(join(p.root, "1.0.0/kiln.config/agents", f))); appendFileSync(join(home, "agents/worker.md"), "\nUse short names.\n"); return p;
}
const now = (p: Place): string => readlinkSync(join(p.root, "current")), homeFile = (p: Place) => JSON.parse(readFileSync(join(p.home, "kiln/kiln.json"), "utf8"));
/** `kiln workshop start`, as in a terminal of the person. */
async function starts(p: Place, ...a: string[]): Promise<{ c: ChildProcess; said(): string; ready(n: number): Promise<void> }> {
  const c = spawn(p.kiln, a.length > 0 ? a : ["workshop", "start"], { env: p.env, cwd: p.home, stdio: ["ignore", "pipe", "pipe"] }); started.push(c); let out = ""; for (const s of [c.stdout!, c.stderr!]) s.setEncoding("utf8").on("data", (d: string) => { out += d; });
  const ready = async (n: number): Promise<void> => { for (const end = Date.now() + 40_000; (out.match(/^ready$/gm) ?? []).length < n; await new Promise((y) => setTimeout(y, 50))) if (Date.now() > end || c.exitCode !== null) throw new Error(`not ready ${n}:\n${out}`); }; await ready(1); return { c, said: () => out, ready };
}
const end = async (c: ChildProcess): Promise<void> => { const gone = new Promise((y) => c.once("exit", y)); c.kill("SIGTERM"); await gone; };

describe("six people, each with a KILN of their own", { concurrency: 6 }, () => {
test("it says what is new and what of the person stays, asks, and then the new one is in use; back again, and everything is as it was", async () => {
  const p = await mine(); assert.equal((await kiln(p, "check", "config")).err, ""); const theirs = async (): Promise<string[]> => (await stateOf(join(p.home, "kiln"))).filter((l) => !/kiln\.json|events\.jsonl/.test(l)), was = await theirs(), program = await stateOf(join(p.root, "1.0.0"));
  const no = await kiln(p, "update"); assert.equal(no.code, 1); assert.equal(now(p), "1.0.0"); assert.match(no.out, /^KILN 1\.1\.0 is there, you have 1\.0\.0\.\n  A gate can be read aloud\. 3 faults put right\.\n  planner\.md is newer\. You have not changed yours: .+\n  worker\.md is newer\. You changed yours, so it stays\.\n$/, no.err); assert.match(no.err, /Nobody can be asked here/);
  const look = await kiln(p, "update", "--look"); assert.equal(look.code, 0); assert.equal(now(p), "1.0.0"); assert.equal(homeFile(p).newest, "1.1.0");
  const yes = await kiln(p, "update", "--yes"); assert.equal(yes.code, 0, yes.err); assert.match(yes.out, /Fetched, and it is what was published  ✓\nKILN 1\.1\.0 runs\.\n$/); assert.equal(now(p), "1.1.0"); assert.deepEqual(await theirs(), was); assert.equal(homeFile(p).wroteLast, "1.1.0"); assert.match((await kiln(p, "update")).out, /KILN 1\.1\.0 is the newest/);
  const back = await kiln(p, "update", "--back", "--yes"); assert.equal(back.code, 0, back.err); assert.match(back.out, /KILN 1\.0\.0 runs again\./); assert.equal(now(p), "1.0.0"); assert.deepEqual(await theirs(), was); assert.deepEqual(await stateOf(join(p.root, "1.0.0")), program);
  assert.deepEqual(readFileSync(join(p.home, "kiln/host/events.jsonl"), "utf8").trim().split("\n").map((l) => { const e = JSON.parse(l); return [e.type, e.actor, e.data.from, e.data.to]; }), [["kiln.updated", "human@Mara", "1.0.0", "1.1.0"], ["kiln.taken-back", "human@Mara", "1.1.0", "1.0.0"]]);
});
test("a KILN that runs starts again in its place, and one that does not start gives it back", async () => {
  const p = await mine(), w = await starts(p), pid = w.c.pid; const r = await kiln(p, "update", "--yes"); assert.equal(r.code, 0, r.err + w.said()); await w.ready(2); assert.equal(now(p), "1.1.0"); assert.equal(w.c.pid, pid); assert.equal(w.c.exitCode, null); assert.equal(existsSync(join(p.root, "trying")), false);
  const bad = await kiln(p, "update", "--to", "1.3.0", "--yes"); assert.equal(bad.code, 1); assert.match(bad.err, /KILN 1\.3\.0 was fetched, but it did not start\. Nothing was changed\. You still have 1\.1\.0/); assert.equal(now(p), "1.1.0"); assert.equal(w.c.exitCode, null);
  const late = await kiln(p, "update", "--to", "1.4.0", "--yes"); assert.equal(late.code, 1, late.out); assert.match(late.err, /KILN 1\.4\.0 did not start, so 1\.1\.0 runs again/); await w.ready(3); assert.equal(now(p), "1.1.0"); assert.match(w.said(), /KILN 1\.4\.0 did not start, so KILN 1\.1\.0 runs again/); await end(w.c);
});
test("it does not change versions while a step runs, nor when a factory does not say what it does", async () => {
  const p = await mine(), store = join(p.home, "f"); mkdirSync(store); let answer: object = { features: [{ feature: "a", name: "A", gate: null, track: { moves: true, is: "builds", line: "A worker builds task 5 of 11." } }] };
  const site = createServer((_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer)); }); await new Promise<void>((y) => site.listen(0, "127.0.0.1", y)); const channel = await startChannel(channelSocketPath(store), { ready: () => true, webDoor: () => ({ factoryId: "tea", port: (site.address() as { port: number }).port, secret: "x" }) } as unknown as ChannelHandlers);
  try {
    const w = new WorkshopStore(join(p.home, "kiln/host")); w.registerFactory("tea", store, "Tea shop", Date.now()); w.close(); const no = await kiln(p, "update", "--yes"); assert.equal(no.code, 1); assert.match(no.err, /A worker builds task 5 of 11, in Tea shop\. KILN changes versions when nothing runs\./, no.out); assert.equal(now(p), "1.0.0"); assert.equal(existsSync(join(p.root, "1.1.0")), false);
    answer = {}; assert.match((await kiln(p, "update", "--yes")).err, /Tea shop runs, and did not say what it does\. KILN changes versions when nothing runs/); answer = { features: [{ feature: "a", name: "A", gate: { gateId: "g" }, track: { moves: false, is: "waits", line: "It waits for you." } }] }; const yes = await kiln(p, "update", "--yes"); assert.equal(yes.code, 0, yes.err); assert.match(yes.out, /KILN 1\.1\.0 runs\. 1 gate waits as before\./);
  } finally { await channel.close(); site.close(); }
});
test("the workshop and an owner run in two terminals: both start again, and the owner stands behind the workshop as before", async () => {
  const p = await mine(), store = join(p.home, "kiln/factories/tea/store"); for (const f of ["models.yaml", "tiers.yaml", "agents", "providers"]) rmSync(join(p.home, "kiln", f), { recursive: true, force: true }); cpSync(join(REPO, "kiln/fixtures/kiln.config-valid"), join(p.home, "kiln"), { recursive: true, force: true }); mkdirSync(store, { recursive: true }); const w = await starts(p), o = await starts(p, "owner", "--store", store), behind = /its address shows this factory too/g; assert.equal((o.said().match(behind) ?? []).length, 1, o.said());
  const r = await kiln(p, "update", "--yes"); assert.equal(r.code, 0, r.err + w.said() + o.said()); await Promise.all([w.ready(2), o.ready(2)]); assert.equal((o.said().match(behind) ?? []).length, 2, o.said()); assert.equal(now(p), "1.1.0"); assert.equal(w.c.exitCode, null); assert.equal(o.c.exitCode, null); await end(o.c); await end(w.c);
});
test("a new form: a copy first; the older one refuses it; and the way back takes the copy", async () => {
  const p = await mine(); await kiln(p, "check", "config"); const r = await kiln(p, "update", "--to", "1.2.0", "--yes"); assert.equal(r.code, 0, r.err); assert.match(r.out, /The records of 0 factories get a new form\. A copy of the old one is kept, \d+ MB\./); assert.equal(homeFile(p).form, 2); assert.match(readFileSync(join(p.home, "kiln/workshop.yaml"), "utf8"), /# form 2/); assert.equal(readdirSync(join(p.home, "kiln/before")).length, 1);
  rmSync(join(p.root, "current")); const { symlinkSync } = await import("node:fs"); symlinkSync("1.0.0", join(p.root, "current")); const old = await kiln(p, "now"); assert.equal(old.code, 1); assert.match(old.err, /KILN 1\.2\.0 wrote this workshop, in a form that 1\.0\.0 does not know\. Nothing was touched/); rmSync(join(p.root, "current")); symlinkSync("1.2.0", join(p.root, "current"));
  const b = await kiln(p, "update", "--back", "--yes"); assert.equal(b.code, 0, b.err); assert.match(b.out, /cannot read what was written since .+ It takes the copy from then\.\n  Nothing was decided or built since\./); assert.equal(now(p), "1.0.0"); assert.equal(homeFile(p).form, 1); assert.equal(readFileSync(join(p.home, "kiln/workshop.yaml"), "utf8"), "name: Tea\nowner: Mara\n"); assert.equal(readdirSync(join(p.home, "kiln/aside")).length, 1);
});
test("GitHub is silent, the package is another one, a withdrawn version, a wrong word: nothing changes and each says why", async () => {
  const own = await playReleases(shop, "1.1.0"), p = await mine(own), all = await stateOf(p.root); own.cut = 200_000; const cut = await kiln(p, "update", "--yes"); assert.match(cut.err, /could not be reached/); own.cut = null;
  p.env.KILN_RELEASES = "http://127.0.0.1:1/releases"; const s = await kiln(p, "update"); assert.equal(s.code, 1); assert.match(s.err, /GitHub could not be reached, so KILN does not know whether there is a newer version\. Everything works as before/); p.env.KILN_RELEASES = own.base;
  const other = join(dir, "kiln-1.1.0.tgz"); writeFileSync(other, "tea"); assert.match((await kiln(p, "update", "--file", other, "--yes")).err, /not the one that was published\. Nothing was changed\. You still have 1\.0\.0/); assert.equal((await kiln(p, "update", "--to", "x")).code, 2); assert.match((await kiln(p, "update", "--back")).err, /There is no version before this one/);
  assert.deepEqual(await stateOf(p.root), all); const f = await kiln(p, "update", "--file", join(shop, "1.1.0/kiln-1.1.0.tgz"), "--yes"); assert.equal(f.code, 0, f.err); assert.equal(now(p), "1.1.0");
  assert.equal((await kiln(p, "update", "--weekly", "on")).code, 0); assert.equal(homeFile(p).look, "weekly"); await kiln(p, "update", "--weekly", "off"); assert.equal(homeFile(p).look, "never");
  await own.close();
});
});
