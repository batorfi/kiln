// From the rehearsal of 2026-12-29 (design g01g): the question whether a feature changes what people see, on the page of the Roadmap gate. Models and the copy are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import { describeBegins } from "../src/brief-text.ts";
import { GateService } from "../src/gate-service.ts";
import { openPlayed } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { openRoadmap, roadmapGate, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { AUDIT, CHROME } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS;
test("yes is chosen where the roadmap cannot know it, another feature has its own answer or none, and no leaves both gates out", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63s-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  const f = await openPlayed(dir, { look: { pages: true } }), g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => "human@anna" }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] });
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a failed card payment" }, { id: "named", short: "Named", territory: ["src/**"] }]); await openRoadmap(f); const id = await roadmapGate(f);
    const words = describeBegins(((await f.brief(id))!.evidence as unknown as { begins: never }).begins); assert.match(words, /Does it change what people see\?[\s\S]*--begin retry --shows yes --limit 5/);
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", `f/shop/gate#/${encodeURIComponent(id)}`, async (p) => {
      const now = (): Promise<unknown[]> => p.run(`const b = document.querySelector('[data-key="shows"]'), o = [...document.querySelectorAll("fieldset")].find((x) => /Gates to have in any case/.test(x.textContent)); return [b ? b.querySelector("input:checked").value : null, o.hidden];`); await p.until(`document.querySelector('[data-key="shows"]')`); assert.deepEqual(await now(), ["yes", true]);
      for (const w of [1440, 390]) { await p.look(w, w === 390); assert.deepEqual(await p.run<string[]>(AUDIT), []); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `shows-${w}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } }
      const pick = (name: string, v: string): Promise<unknown> => p.run(`document.querySelector('input[name=${name}][value="${v}"]').click();`);
      await pick("shows", "no"); await pick("begins", "named"); assert.deepEqual(await now(), [null, false]); await pick("begins", "retry"); assert.deepEqual(await now(), ["no", true], "what was said about it is kept");
      await pick("move", "approve"); await p.run(`document.querySelector("form button[type=submit]").click();`); await p.until("/is decided/.test(document.querySelector('h1').textContent)");
    });
    await f.walks.next("retry"); assert.equal((await f.inspect()).outbox.filter((e) => e.type === "gate.not-applicable").length, 2);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
