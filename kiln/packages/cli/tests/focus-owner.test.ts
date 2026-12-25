// r35 T044, T045 (FR-065, FR-066): a real `kiln owner` and the page Now in the Chrome of this machine. The brief shows the page that came from linked work, focus lets only the judged gate ring, and the list stays whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { Factory } from "#durable/factory.ts";
import { mkMove, PLAIN } from "../../durable/tests/walk/support.ts";
import { AUDIT, CHROME, withChrome } from "./support/chrome.ts";
import { startKilnOwner } from "./support/kiln.ts";
import { made } from "./support/made-factory.ts";
import { promoted } from "./support/promoted.ts";

test("the page Now: linked work in the brief of its gate, focus on and ended, and only a judged gate rings meanwhile", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => made(async ({ host, factory }) => {
  const owner = startKilnOwner(factory.storePath, {}, 20_000, undefined, ["--host-dir", host]);
  try {
    await owner.ready; const page = /web: (http:\S+)/.exec(owner.stdout())![1]!, c = await connect(channelSocketPath(factory.storePath)), inside = (await c.webDoor())!, origin = `http://127.0.0.1:${inside.port}`, secret = inside.secret;
    const post = async (path: string, body: object): Promise<any> => { const r = await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json", "x-kiln-secret": secret }, body: JSON.stringify(body) }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); return b.done; };
    const get = async (path: string): Promise<any> => (await fetch(origin + path, { headers: { "x-kiln-secret": secret } })).json();
    try {
      const { id } = await post("/bench/act", { command: "note add", text: "A thought that stays here: PRIVATE-WORD" }); assert.equal((await c.admit("a", "r1", PLAIN)).status, "created");
      const like = c as unknown as Factory, on = async (gateKey: string): Promise<void> => { const v = await c.featureNext("r1"), g = v.openGate!, r = await c.submit(g.gateId, `m:${g.gateId}`, await mkMove(like, g, { decidedBy: "human@zsolt", ...(g.gateKey === "gate0" ? { admit: {} } : {}) } as never)); assert.equal(r.status, "committed", JSON.stringify(r)); const n = await c.featureNext("r1", g.gateId); assert.equal(n.openGate!.gateKey, gateKey); };
      await c.featureNext("r1"); await post("/bench/act", { command: "note link", id, gate: "r1:2-architecture" });
      await withChrome(page, async (p) => {
        const shows = (t: string) => p.until(`document.querySelector("main") && document.querySelector("main").textContent.includes(${JSON.stringify(t)})`), press = (name: string) => p.run(`[...document.querySelectorAll("#focus-region button")].find((b) => b.textContent === ${JSON.stringify(name)}).click();`), rung = () => p.run<boolean>(`return document.querySelector("main").textContent.includes("A gate came to you.");`), badge = () => p.run<string>(`return document.querySelector(".nav-rail a[href='/needs'] .nav-rail__badge")?.textContent ?? "";`);
        await shows("Turn focus on"); await shows("Notify me about"); await p.run(`for (const v of ["1-concept", "2-architecture"]) document.querySelector("input[value='" + v + "']").click(); [...document.querySelectorAll("main button")].find((b) => b.textContent === "Save").click();`); await shows("Saved."); await p.until(`document.querySelector(".nav-rail__badge")?.textContent === "1"`);
        await press("Turn focus on"); await shows("Judged gates and policy stops still reach you."); await new Promise((r) => setTimeout(r, 5));
        await on("1-concept"); await shows("r1 waits at Concept"); assert.equal(await rung(), false, "no judge has looked at it"); await p.until(`document.querySelector("#focus-region details")`); await p.until(`!document.querySelector(".nav-rail a[href='/needs'] .nav-rail__badge")`); assert.equal(await badge(), ""); assert.match(JSON.stringify(await get("/needs")), /r1/, "it is in the list");
        assert.equal((await get(`/gate?id=${encodeURIComponent((await c.featureNext("r1")).openGate!.gateId)}`)).evidence.bench, undefined);
        await on("2-architecture"); await shows("A gate came to you."); await p.until(`document.querySelector(".nav-rail a[href='/needs'] .nav-rail__badge")?.textContent === "1"`); const gate = (await c.featureNext("r1")).openGate!.gateId; assert.equal((await get(`/gate?id=${encodeURIComponent(gate)}`)).evidence.bench, undefined, "still private");
        mkdirSync(join(factory.wikiPath, "pages"), { recursive: true }); writeFileSync(join(factory.wikiPath, "pages", "cursors.md"), '---\norigins: ["research step"]\nmaturity: exploratory\n---\n# What a cursor does\n\nIt reads row by row.\n\n## What stays open\n\n- What when <img src=x onerror="document.title=1"> two run?\n');
        await promoted(join(host, "bench"), id, "cursors"); await p.run(`[...document.querySelectorAll("main a")].find((a) => a.textContent === "Open the brief").click();`).catch(() => {}); await shows("From the bench, for this gate"); await shows("What a cursor does"); await shows("research step · exploratory"); await shows("Nothing starts by itself");
        for (const [width, dark] of [[1280, false], [1280, true]] as const) { await p.look(width, dark); assert.deepEqual((await p.run<string[]>(AUDIT)).filter((f) => /focus|bench|held|cursor|Research this/i.test(f)), []); }
        assert.equal(await p.run(`return document.querySelectorAll("main img").length;`), 0); assert.deepEqual((await get("/bench/focus")).held, [], "what I decided myself is no news to me"); await p.run(`location.href = window.kiln.to("");`).catch(() => {}); await shows("End focus"); await press("End focus"); await shows("Turn focus on"); assert.doesNotMatch(await p.run(`return document.body.textContent;`), /PRIVATE-WORD/); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
      });
    } finally { c.close(); }
  } finally { owner.kill("SIGTERM"); await owner.exited; }
}));
