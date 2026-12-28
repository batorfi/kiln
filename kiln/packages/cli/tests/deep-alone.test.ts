// r67 T037 (SC-001, SC-004, SC-009): a whole research with KILN as it is started by a person: a real `kiln owner` on a factory that setup made, its own page in a real browser that is closed in between, and a kill while it researches. The model and the sites are played, each on a port of this machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { shippedRole } from "#server/setup/roles.ts";
import { ANSWERS, sites } from "../../bench/tests/support/deep.ts";
import { withSites } from "../../bench/tests/support/site.ts";
import { CHROME, withChrome, type Page } from "./support/chrome.ts";
import { GIVEN } from "./support/deep.ts";
import { kiln, startKilnOwner, type KilnOwner } from "./support/kiln.ts";
import { made } from "./support/made-factory.ts";

const MODELS = ["gemma4:12b", "gemma4:4b"], has = (s: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(s)})`;
/** Answers as Ollama does. `hold`: the reading of a source waits until it is let go. */
async function playedModel(run: (m: { port: number; steps: string[]; hold: boolean; free(): void }) => Promise<void>): Promise<void> {
  const waiting: (() => void)[] = [], counts = new Map<string, number>(), loaded = new Set<string>(), m = { port: 0, steps: [] as string[], hold: false, free: () => { m.hold = false; waiting.splice(0).forEach((f) => f()); } };
  const server = createServer((req, res) => {
    let text = ""; req.on("data", (d) => (text += d)); req.on("end", async () => {
      const say = (o: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));
      if (req.url === "/api/tags") return say({ models: MODELS.map((name) => ({ name, model: name, size: 1000, digest: "d" })) });
      if (req.url === "/api/ps") return say({ models: [...loaded].map((name) => ({ name, model: name, size: 1000, size_vram: 1000 })) });
      if (req.url === "/api/generate") { const g = JSON.parse(text); if (g.keep_alive === 0) loaded.delete(g.model); else loaded.add(g.model); return say({ done: true }); }
      if (!req.url!.includes("chat/completions")) return say({ capabilities: ["completion", "tools"], model_info: { "small.context_length": 32768 } });
      const body = JSON.parse(text), told = (body.messages as { content: unknown }[]).map((x) => (typeof x.content === "string" ? x.content : (x.content as { text?: string }[] | null)?.map((c) => c.text ?? "").join("") ?? "")).join("\n"), probing = text.includes("probe_tool"), step = /^Step: (\S+)/m.exec(told)?.[1];
      if (step) { m.steps.push(step); counts.set(step, (counts.get(step) ?? 0) + 1); if (m.hold && step === "source") await new Promise<void>((r) => waiting.push(r)); }
      const content = step && ANSWERS[step] ? JSON.stringify(ANSWERS[step]!(told, counts.get(step)!, undefined as never)) : told.includes("Say OK.") ? "OK" : '{"pages": [], "related": []}';
      const call = { index: 0, id: "p", type: "function", function: { name: "probe_tool", arguments: '{"value":1}' } }, usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, message = probing ? { role: "assistant", content: null, tool_calls: [call] } : { role: "assistant", content }, finish = probing ? "tool_calls" : "stop";
      if (!body.stream) return say({ id: "c", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, message, finish_reason: finish }], usage });
      const chunk = (choice: unknown, more = {}) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: body.model, choices: [choice], ...more })}\n\n`;
      res.writeHead(200, { "content-type": "text/event-stream" }).end(`${chunk({ index: 0, delta: message, finish_reason: null })}${chunk({ index: 0, delta: {}, finish_reason: finish }, { usage })}data: [DONE]\n\n`);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); m.port = (server.address() as AddressInfo).port;
  try { await run(m); } finally { m.free(); server.closeAllConnections(); server.close(); }
}

test("a whole research with a real owner: the browser is closed in between, KILN is killed while it reads, and the page joins the knowledge base", { skip: CHROME ? false : "there is no Chrome on this machine", timeout: 170_000 }, () => withSites(sites(), (web) => playedModel((model) => made(async (w) => {
  const put = (at: string, text: string): void => { mkdirSync(join(w.config, at, ".."), { recursive: true }); writeFileSync(join(w.config, at), text); }, change = (at: string, f: (s: string) => string): void => put(at, f(readFileSync(join(w.config, at), "utf8")));
  change("providers/ollama-local.yaml", (s) => s.replace("11434", String(model.port))); for (const role of ["deep-researcher", "page-linker", "concept-maker", "researcher"]) put(`agents/${role}.md`, shippedRole(role));
  const worker = /^worker: *(\S+)/m.exec(readFileSync(join(w.config, "tiers.yaml"), "utf8"))![1]; change("tiers.yaml", (s) => `${s.trimEnd().split("\n").filter((l) => !/^(deep-researcher|page-linker|concept-maker|researcher):/.test(l)).join("\n")}\ndeep-researcher: ${worker}\npage-linker: ${worker}\nconcept-maker: ${worker}\nresearcher: ${worker}\n`);
  put("policies/research.yaml", "search: { provider: parallel, default: on }\n"); const mine = `factories/${w.factory.factoryId}.yaml`; put(mine, `name: ${w.factory.factoryId}\nprofile: hybrid\negress: { rules: [], web: { allow: true, hosts: ["*"], roles: [concept-maker, researcher], search: true } }\n`);
  const env = { NODE_OPTIONS: `--import=${fileURLToPath(new URL("./support/played-web.mjs", import.meta.url))}`, PLAYED_WEB_PORT: String(web.net.dial("", 443).port), PARALLEL_API_KEY: "test-key", OPENROUTER_API_KEY: undefined };
  const start = async (): Promise<{ o: KilnOwner; url: string }> => { const o = startKilnOwner(w.factory.storePath, env, 40_000, undefined, ["--host-dir", w.host]); await o.ready; const url = /http:\/\/127\.0\.0\.1:\d+\/\S*/.exec(o.stdout())?.[0]; assert.ok(url, o.stdout() + o.stderr()); return { o, url: url! }; };
  let k = await start();
  const browser = (go: (p: Page, open: (at: string, ready: string) => Promise<void>) => Promise<void>): Promise<void> => withChrome(k.url, async (p) => {
    await p.until("localStorage.getItem('kiln_secret') && document.querySelector('h1')"); await p.look(1280, false);
    await go(p, async (at, ready) => { await p.run(`location.href = "/f/" + location.pathname.split("/")[2] + "/bench#${at}";`).catch(() => {}); await p.until(`location.pathname.endsWith("/bench") && location.hash === ${JSON.stringify(`#${at}`)} && document.querySelector("main h1") && (${ready})`); }).catch((e) => { throw new Error(`${e.message}\nsteps: ${model.steps.join(" ")}\n${k.o.stderr().slice(-1500)}`); });
    assert.deepEqual(p.dialogs, []); assert.ok(p.requests.every((u) => u.startsWith(new URL(k.url).origin) || u === "about:blank"));
  });
  const click = (p: Page, name: string) => p.until(`(() => { const b = [...document.querySelectorAll("main button")].find((e) => e.textContent.trim() === ${JSON.stringify(name)} && !e.disabled); if (b) b.click(); return b; })()`), write = (p: Page, label: string, value: string) => p.run(`const e = [...document.querySelectorAll("main textarea, main input")].find((x) => [...(x.labels ?? [])].some((l) => l.textContent.startsWith(${JSON.stringify(label)}))); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event("input", { bubbles: true }));`);
  let id = "";
  try {
    await browser(async (p, open) => {
      await open("/research/new", has("What happens next")); await write(p, "What is it about?", GIVEN.scope!); await write(p, "1", GIVEN.questions![0]!); await write(p, "2", GIVEN.questions![1]!); await write(p, "Who reads it?", GIVEN.audience!); await p.run("document.querySelector('input[value=short]').click();"); await click(p, "Go on");
      await p.until(has("Question 1 of 1")); id = await p.run<string>("return location.hash.split('/')[2];"); await click(p, "Take the suggestion"); await p.until(has("Before it runs")); assert.equal(web.asked.length, 0, "nothing is searched before the plan is approved");
      model.hold = true; await click(p, "Approve and start"); await p.until(has("Read so far"));
    });
    for (let i = 0; i < 200 && !model.steps.includes("source"); i++) await new Promise((r) => setTimeout(r, 50)); assert.ok(model.steps.includes("source"), "it goes on without a browser");
    k.o.kill("SIGKILL"); await k.o.exited; const searches = (): number => web.asked.filter((a) => a.host === "eu.parallel.ai").length, before = searches(); model.free(); k = await start();
    await browser(async (p, open) => {
      await open(`/research/${id}`, "true"); await p.until(has("Your review")).catch(() => p.until(has("Your review"))); assert.ok(before >= 1); assert.equal(searches(), 2, "no search is paid for twice"); assert.ok(await p.run("return document.querySelectorAll('main .passage').length > 0;"));
      await p.run(`location.hash = "#/research/${id}/complete";`); await p.until(has("What is added")); await click(p, "Complete the research"); await p.until(has("It is in the knowledge base"));
    });
    const r = await kiln(["research", "read", id, "--store", w.factory.storePath, "--config-dir", w.config, "--host-dir", w.host]); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /The designs differ/);
    assert.ok(!`${k.o.stdout()}${k.o.stderr()}`.includes("test-key")); assert.ok(web.asked.every((a) => !JSON.stringify(a.headers).includes("test-key") || a.host === "eu.parallel.ai"));
    const page = join(w.config, "workshop/wiki/pages/research/how-apps-work-without-a-connection.md"); assert.ok(existsSync(page), "the page is a file of the workshop"); assert.match(readFileSync(page, "utf8"), /## Key insights/);
  } finally { model.free(); k.o.kill("SIGTERM"); await k.o.exited; }
}))));
