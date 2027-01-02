// r32 T021 (FR-015, research R9, design p7): what the account has left. The host is played on this machine; nothing here can reach the real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { v2 } from "#contracts/flow/v2.ts";
import { readConfig, type ParsedConfig } from "#record/config/read.ts";
import { startWebServer } from "#server/http.ts";
import { openRouterCredit, type Credit } from "#workers/credit.ts";
import { openPlayed } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { openRoadmap, roadmapGate, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { creditOf, creditText, type CreditView } from "../src/credit-view.ts";
import { hostsOf } from "../src/feature-start.ts";
import { GateService } from "../src/gate-service.ts";
import { AUDIT, CHROME, pictured, withChrome } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";
import { setupRoom } from "./support/setup-room.ts";

const KEY = "an-invented-key-value", HERE = join(import.meta.dirname, "../../../.."), OURS = join(HERE, "kiln.config"); // read, and changed only in memory or in a copy
interface Says { status?: number; body?: unknown; raw?: string; wait?: number; to?: string }
/** OpenRouter, played. */
async function played(says: Record<string, Says>, run: (env: Record<string, string>, asked: IncomingMessage[]) => Promise<void>): Promise<void> {
  const asked: IncomingMessage[] = [], s = createServer((q, r) => { asked.push(q); const x = says[q.url!] ?? { status: 404 }; setTimeout(() => { r.writeHead(x.status ?? 200, { "content-type": "application/json", ...(x.to ? { location: x.to } : {}) }).end(x.raw ?? JSON.stringify({ data: x.body })); }, x.wait ?? 0); });
  await new Promise<void>((y) => s.listen(0, "127.0.0.1", y)); try { await run({ OPENROUTER_API_KEY: KEY, KILN_CREDIT_AT: `http://127.0.0.1:${(s.address() as AddressInfo).port}` }, asked); } finally { s.closeAllConnections(); s.close(); }
}
const bought = (total_credits: unknown, total_usage: unknown): Says => ({ body: { total_credits, total_usage } }), limit = (limit_remaining: unknown, limit_reset: unknown = null): Says => ({ body: { limit_remaining, limit_reset } });

test("the smaller one of the account and the key counts, and only the key goes out", async () => {
  await played({ "/credits": bought(100, 78.255), "/key": limit(2.1, "monthly") }, async (env, asked) => { assert.deepEqual(await openRouterCredit({ env }), { account: 21.74, key: { left: 2.1, per: "this month" }, left: 2.1 }); assert.deepEqual(asked.map((q) => q.url).sort(), ["/credits", "/key"]); for (const q of asked) { assert.equal(q.headers.authorization, `Bearer ${KEY}`); assert.equal(q.headers["user-agent"], "KILN"); assert.equal(q.method, "GET"); } });
  await played({ "/credits": bought(10, 8.54), "/key": limit(null) }, async (env) => assert.deepEqual(await openRouterCredit({ env }), { account: 1.46, key: null, left: 1.46 }));
  await played({ "/credits": { status: 403 }, "/key": limit(5, "weekly") }, async (env) => assert.deepEqual(await openRouterCredit({ env }), { account: null, key: { left: 5, per: "this week" }, left: 5 }));
  await played({ "/credits": bought(10, 10.2), "/key": limit(null) }, async (env) => assert.equal((await openRouterCredit({ env })).left, 0, "less than nothing is nothing"));
});
test("no answer, a refusal, a wrong answer, another address or no key: KILN does not know, and says why without the key", async () => {
  const none = { account: null, key: null, left: null }, at = (says: Record<string, Says>, o: object = {}) => { let got!: Credit; return played(says, async (env) => { got = await openRouterCredit({ env, waitMs: 300, ...o }); }).then(() => got); };
  assert.deepEqual(await openRouterCredit({ env: {} }), { ...none, why: "no key" }); assert.deepEqual(await openRouterCredit({ env: { OPENROUTER_API_KEY: KEY, KILN_CREDIT_AT: "http://127.0.0.1:9" } }), { ...none, why: "silent" });
  for (const x of [{ status: 401 }, { status: 403 }]) assert.deepEqual(await at({ "/credits": x, "/key": x }), { ...none, why: "refused" });
  for (const x of [{ status: 500 }, { raw: "<html>" }, { raw: "null" }, bought("10", {}), { raw: `{"data":${"[".repeat(200_000)}` }, { wait: 900, body: {} }]) assert.deepEqual(await at({ "/credits": x, "/key": x }), { ...none, why: "silent" });
  let led = 0; const other = createServer((_q, r) => { led++; r.end("{}"); }); await new Promise<void>((y) => other.listen(0, "127.0.0.1", y)); const to = `http://127.0.0.1:${(other.address() as AddressInfo).port}/`;
  try { assert.deepEqual(await at({ "/credits": { status: 302, to }, "/key": { status: 302, to } }), { ...none, why: "silent" }); assert.equal(led, 0, "the key is not sent on to another place"); } finally { other.close(); }
});
test("a variable leads the key only to this machine", async () => {
  const real = globalThis.fetch, to: string[] = []; globalThis.fetch = (async (u: string) => { to.push(String(u)); throw new Error("not in a test"); }) as never;
  try { for (const at of ["http://example.com", "https://127.0.0.1.example.com:1", "http://127.0.0.1:80@example.com", "http://127.0.0.1:80/x"]) await openRouterCredit({ env: { OPENROUTER_API_KEY: KEY, KILN_CREDIT_AT: at } }); } finally { globalThis.fetch = real; }
  assert.equal(to.length, 8); assert.ok(to.every((u) => u.startsWith("https://openrouter.ai/api/v1/")), to.join("\n"));
});

const ours = (f: (c: ParsedConfig) => void = () => {}): ParsedConfig => { const r = readConfig(OURS), c = { ...r, models: new Map([...r.models].map(([k, m]) => [k, { ...m }])), tiers: { ...r.tiers }, providers: new Map([...r.providers].map(([k, p]) => [k, { ...p }])) } as ParsedConfig; f(c); return c; };
test("only the hosts that the factory pays are asked: none, where every model runs here", async () => {
  assert.deepEqual(hostsOf(ours(), "default", v2), [{ name: "OpenRouter", type: "openrouter", key: "OPENROUTER_API_KEY" }]); let n = 0; const ask = async (): Promise<Credit> => { n++; return { account: 3, key: null, left: 3 }; };
  const here = ours((c) => { const id = [...c.models.values()].find((m) => m.tier === "local")!; for (const m of [...c.models.keys()]) if (m !== id.id) c.models.delete(m); for (const r of Object.keys(c.tiers)) c.tiers[r] = "local"; }); assert.deepEqual((await creditOf(here, "default", ask)).hosts, []); assert.equal(n, 0);
  const other = ours((c) => { for (const p of c.providers.values()) if ((p as { type?: string }).type === "openrouter") (p as { type?: string }).type = "anthropic"; }); const v = await creditOf(other, "default", ask); assert.deepEqual([v.hosts[0]!.host, v.hosts[0]!.tells, n], ["Anthropic", false, 0]); assert.match(creditText(v, 5)[0]!, /Anthropic does not tell what is left, so KILN does not know/);
});
test("in words: enough, too little, the key ends first, and not known", () => {
  const said = (x: Credit, usd?: number): string => creditText({ at: 0, hosts: [{ host: "OpenRouter", tells: true, ...x }] }, usd).join("\n");
  assert.equal(said({ account: 21.74, key: null, left: 21.74 }, 8), "Left at OpenRouter: $21.74"); assert.equal(said({ account: 8, key: null, left: 8 }, 8), "Left at OpenRouter: $8.00", "as much as the limit is enough");
  assert.equal(said({ account: 1.46, key: null, left: 1.46 }, 8), "Left at OpenRouter: $1.46\nThat does not cover the limit of $8.00. KILN would stop in the middle, most likely at the first judge. Nothing would be lost.");
  assert.equal(said({ account: 21.74, key: { left: 2.1, per: "this month" }, left: 2.1 }), "Left at OpenRouter: $21.74\nLeft for this key: $2.10 this month. The limit of the key ends first."); assert.equal(said({ account: null, key: { left: 5, per: null }, left: 5 }, 5), "Left at OpenRouter: $5.00 for this key");
  assert.match(said({ account: null, key: null, left: null, why: "no key" }), /its key is not set here\. So KILN does not know/); assert.match(said({ account: null, key: null, left: null, why: "refused" }), /this key may not ask for it/);
});

test("the Roadmap gate shows it beside the limit; too little is said, and never stops anybody", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k32c-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(OURS, configDir, { recursive: true });
  let now: Credit = { account: 1.46, key: null, left: 1.46 }, asked = 0; const f = await openPlayed(dir, { look: { main: { name: "main", commit: "c0ffee" } } });
  const g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => "human@anna", credit: async () => { asked++; return now; } }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] }), found: string[] = [];
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a failed card payment" }]); await openRoadmap(f); const id = await roadmapGate(f);
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(id)}`, async (p) => {
      const box = `document.querySelector("[data-key=credit]")`, says = (t: string): string => `${box} && ${box}.innerText.includes(${JSON.stringify(t)})`, send = `document.querySelector("form button[type=submit]").textContent`;
      await p.until(says("The account does not cover the limit.")); assert.match(await p.run<string>(`return ${box}.innerText;`), /Left at OpenRouter\s+\$1\.46, asked at/); await p.run(`document.querySelector("input[name=move][value=approve]").click();`); assert.equal(await p.run(`return ${send};`), "Approve and begin “Retry a failed card payment” all the same");
      for (const [w, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((x) => `${w} ${dark}: ${x}`)); await pictured(p, `credit-low-${w}${dark ? "-dark" : ""}`, w); } await p.look(1280, false);
      const type = (v: string): Promise<unknown> => p.run(`const l = [...document.querySelectorAll("main label")].find((x) => x.textContent.includes("The most this feature may cost")).querySelector("input"); l.value = ${JSON.stringify(v)}; l.dispatchEvent(new Event("input", { bubbles: true }));`);
      await type("1.40"); assert.equal(await p.run(`return ${says("does not cover")};`), false, "a lower limit is covered"); assert.equal(await p.run(`return ${send};`), "Approve and begin “Retry a failed card payment”"); await type("5.00"); assert.equal(asked, 1, "typing asks nobody");
      now = { account: 21.74, key: { left: 6, per: "this month" }, left: 6 }; await p.run(`document.querySelector("[data-key=credit-again]").click();`); await p.until(says("The limit of the key ends first.")); assert.equal(asked, 2); await pictured(p, "credit-key-1280", 1280); assert.equal(await p.run(`return !!document.querySelector("[data-key=credit-again]");`), false);
      now = { account: null, key: null, left: null, why: "silent" }; await type("7.00"); await p.run(`document.querySelector("[data-key=credit-again]").click();`); await p.until(says("did not tell what is left")); await pictured(p, "credit-unknown-1280", 1280);
      await p.run(`document.querySelector("form button[type=submit]").click();`); await p.until("/is decided/.test(document.querySelector('h1').textContent)"); assert.equal((await f.spend("retry"))!.limitUsd, 7); assert.deepEqual(p.errors.filter((e) => !/404 \(Not Found\)/.test(e)), []);
    });
    assert.deepEqual(found, []);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
test("setup asks only where a key is set, and never says the key", () => setupRoom(async (x) => {
  const at = async (): Promise<CreditView> => (await fetch(`http://127.0.0.1:${x.door.port}/api/setup/credit`, { headers: { "x-kiln-secret": x.door.secret } })).json() as Promise<CreditView>;
  assert.deepEqual((await at()).hosts, []); x.env.OPENROUTER_API_KEY = KEY; const v = await at(); assert.deepEqual(v.hosts, [{ host: "OpenRouter", tells: true, account: 12.5, key: null, left: 12.5 }]); assert.ok(!JSON.stringify(v).includes(KEY));
}));
test("setup shows it beside the key of the provider", { skip: !CHROME }, () => setupRoom(async (x) => {
  x.env.OPENROUTER_API_KEY = KEY; await x.to("models"); const found: string[] = [];
  await withChrome(`http://127.0.0.1:${x.door.port}/setup?secret=${x.door.secret}`, async (p) => {
    await p.until(`document.querySelector('[data-key="place:away"]')`); await p.run(`document.querySelector('[data-key="place:away"]').click();`); await p.until(`document.querySelector("[data-key=credit]") && /Left at OpenRouter\\s+\\$12\\.50/.test(document.querySelector("[data-key=credit]").innerText)`);
    for (const [w, dark] of [[1280, false], [390, true]] as const) { await p.look(w, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${w}: ${f}`)); await pictured(p, `credit-setup-${w}`, w); } assert.ok(!(await p.run<string>("return document.documentElement.outerHTML;")).includes(KEY));
  }); assert.deepEqual(found, []);
}));
