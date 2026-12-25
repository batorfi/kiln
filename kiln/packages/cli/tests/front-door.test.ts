// r61 T009 (US1, contracts/front-door.md): the front door with real owners and a real workshop, each its own process: one address that stays, all factories behind it, and what a page hears when one of them ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { raw, type Got } from "../../server/tests/door/support.ts";
import { AUDIT, CHROME, withChrome } from "./support/chrome.ts";
import { json, kiln, startKilnOwner, startKilnWorkshop, type KilnOwner } from "./support/kiln.ts";

const FIXTURE = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
function configOf(dir: string): string {
  const to = join(dir, "config"); for (const d of ["agents", "providers"]) mkdirSync(join(to, d), { recursive: true });
  for (const f of ["tiers.yaml", "models.yaml", "providers/ollama-local.yaml", ...["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"].map((r) => `agents/${r}.md`)]) writeFileSync(join(to, f), readFileSync(join(FIXTURE, f), "utf8"));
  return to;
}
interface At { port: number; secret: string; get(path: string): Promise<Got> }
const at = (o: KilnOwner): At => { const m = /^web: http:\/\/127\.0\.0\.1:(\d+)\/\?secret=([0-9a-f]+)$/m.exec(o.stdout()); assert.ok(m, o.stdout() + o.stderr()); const [port, secret] = [Number(m[1]), m[2]!]; return { port, secret, get: (path) => raw(port, path, { headers: { host: `127.0.0.1:${port}`, "x-kiln-secret": secret } }) }; };
const until = async (what: string, ok: () => Promise<unknown>): Promise<void> => { for (const end = Date.now() + 10_000; Date.now() < end; await new Promise((r) => setTimeout(r, 40))) if (await ok()) return; throw new Error(`it did not come: ${what}`); };
async function place(run: (x: { dir: string; host: string; config: string; owner(name: string): Promise<KilnOwner>; workshop(): Promise<KilnOwner>; end(o: KilnOwner, how?: NodeJS.Signals): Promise<void> }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-e2e-"))), host = join(dir, "host"), config = configOf(dir), all: KilnOwner[] = []; mkdirSync(host);
  const end = async (o: KilnOwner, how: NodeJS.Signals = "SIGKILL"): Promise<void> => { o.kill(how); await o.exited; }, began = async (o: KilnOwner): Promise<KilnOwner> => { all.push(o); await o.ready; return o; };
  try { await run({ dir, host, config, end, owner: (name) => began(startKilnOwner(join(dir, name), {}, 20_000, config, ["--host-dir", host])), workshop: () => began(startKilnWorkshop(host, dir, {}, 20_000, ["--config-dir", config])) }); } finally { for (const o of all) await end(o); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const factories = async (a: At): Promise<any[]> => (await a.get("/api/frame")).json.factories;

test("an owner that runs alone has the same pages, at an address that is the same after it was ended", () => place(async ({ dir, owner, end }) => {
  const one = await owner("shop"), a = at(one), root = await a.get("/"), page = String(root.headers.location); assert.equal(root.status, 302); assert.match(page, /^\/f\/[^/]+\/$/);
  const now = await a.get(page); assert.equal(now.status, 200); assert.match(String(now.headers["content-security-policy"]), /default-src 'none'/); assert.equal((await a.get(`${page}api/needs`)).status, 200); assert.equal((await a.get("/shared.css")).status, 200);
  for (const p of ["/..%2f..%2f..%2fetc%2fpasswd", "/data", "/data/shared.js", "/front-door.json", "/kiln.json", "/s5-feature-record.html/x"]) assert.equal((await a.get(p)).status, 404, p);
  assert.equal(statSync(join(dir, "shop", "front-door.json")).mode & 0o777, 0o600);
  await end(one); const again = at(await owner("shop")); assert.deepEqual([again.port, again.secret], [a.port, a.secret]); assert.equal((await again.get(`${page}api/needs`)).status, 200);
}));
test("a workshop shows every factory at one address: owners before it and after it, one that ends, and the workshop itself again", () => place(async ({ dir, owner, workshop, end }) => {
  await owner("orders"); const shop = await workshop(), a = at(shop); // one that nobody registered, and that began first, is not known yet
  const bills = await owner("bills"); assert.match(bills.stdout(), new RegExp(`^web: http://127\\.0\\.0\\.1:${a.port}/$`, "m"), "it prints the workshop's address, and no secret"); assert.match(bills.stderr(), /its address shows this factory too/);
  await until("the factory", async () => (await factories(a)).some((f) => f.state === "idle")); const id = (await factories(a)).find((f) => f.state === "idle").id;
  writeFileSync(join(dir, "brief.json"), JSON.stringify({ kind: "roadmap" })); assert.equal(json(await kiln(["gate", "open", "--store", join(dir, "bills"), "--key", "k1", "--gate", "gate:f1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", join(dir, "brief.json")])).status, "opened");
  await until("the gate", async () => (await factories(a)).find((f) => f.id === id)?.state === "waiting"); assert.equal((await a.get(`/f/${id}/api/gate?id=gate%3Af1%3Agate0%3A1`)).json.headline.gateKey, "gate0");
  await end(shop); const back = at(await workshop()); assert.deepEqual([back.port, back.secret], [a.port, a.secret]);
  await end(bills); await owner("bills"); await until("it is there again", async () => (await factories(back)).some((f) => f.state === "waiting"));
}));
test("in a browser: the page hears that KILN ended, keeps what was typed, and goes on by itself; the address opens again without the secret", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => place(async ({ owner, end }) => {
  const one = await owner("shop"), a = at(one);
  await withChrome(`http://127.0.0.1:${a.port}/?secret=${a.secret}`, async (p) => {
    await p.until("document.querySelector('.nav-rail__factory')"); assert.doesNotMatch(await p.run("return location.href;"), /secret/); const found: string[] = [];
    for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).filter((f) => /nav-rail|contrast/i.test(f)).map((f) => `${w} ${dark}: ${f}`)); } assert.deepEqual(found, []);
    await p.run("location.href = window.kiln.to('roadmap#/add');").catch(() => {}); await p.until("document.querySelector('main form input[type=text]') && document.querySelector('.nav-rail__factory')"); await p.run("document.querySelector('main form input[type=text]').value = 'half a sentence';"); await end(one);
    await p.until("document.getElementById('kiln-away')"); assert.match(await p.run("return document.getElementById('kiln-away').textContent;"), /KILN does not answer/); assert.equal(await p.run("return document.querySelector('main form input[type=text]').value;"), "half a sentence");
    await owner("shop"); await p.until("!document.getElementById('kiln-away')"); assert.equal(await p.run("return document.querySelector('main form input[type=text]').value;"), "half a sentence");
    await p.run("location.href = '/f/' + window.kiln.factory + '/bench';").catch(() => {}); await p.until("document.querySelector('main h1')"); assert.deepEqual(p.dialogs, []); assert.ok(p.requests.every((u) => u.startsWith(`http://127.0.0.1:${a.port}/`)));
  });
}));
