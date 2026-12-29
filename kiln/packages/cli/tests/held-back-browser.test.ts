// from the rehearsal of 2026-12-29 (design h): a gate that KILN could not approve under the hand-over is said on the page Now, with the reason. Models, commands and the copy are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startWebServer } from "#server/http.ts";
import { GateService } from "../src/gate-service.ts";
import { ME } from "../../durable/tests/walk/support-child/building.ts";
import { openPlayed, whole } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";
import { walkTo } from "../../durable/tests/walk/support.ts";
import { AUDIT, CHROME } from "./support/chrome.ts";
import { onPage, quietEvents } from "./support/door.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), SHOTS = process.env.KILN_SHOTS;
test("handed over, and the command fails at the safe point: the gate waits for a person, and the page Now says why", { skip: CHROME ? false : "there is no Chrome on this machine" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63h-")), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true });
  let red = true; const f = await openPlayed(dir, whole(dir, { says: () => (red ? { exit: 1, output: "no" } : undefined) })), g = new GateService({ f, storeDir: join(dir, "s"), hostDir, configDir, repoPath: dir, me: () => ME }), web = await startWebServer({ secret: "test-secret", routes: [...g.routes(), quietEvents] });
  const card = async (): Promise<{ state: string; held?: { gate: string; why: string } }> => ((await g.now()) as { features: { handOver: never }[] }).features[0]!.handOver, soon = async (is: () => Promise<boolean>): Promise<void> => { for (let i = 0; i < 400; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error("it did not come"); };
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); const v = await walkTo(f, "retry", "3-spec"), id = v.openGate!.gateId, b = (await f.brief(id))!;
    assert.equal((await f.gates.submit(id, "spec", { kind: "approve", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion })).status, "committed"); assert.equal((await f.armDelegation("retry", id, "arm", ME, false)).status, "applied");
    // the first gate after it may have opened before the hand-over: then a person decides it
    await soon(async () => { const w = await f.walks.state("retry"); if (w?.openGate?.gateKey === "4-plan") await walkTo(f, "retry", "5-checkpoint"); return w?.openGate?.gateKey === "5-checkpoint" && (await f.commandsOf("retry"))?.safe?.state !== "running"; });
    await soon(async () => /allow the commands first/.test((await card()).held?.why ?? "")); assert.notEqual((await f.allowCommands("retry", "allow-red", ME, { commands: ["npm test"] })).status, "refused"); await soon(async () => /fails at/.test((await card()).held?.why ?? ""));
    assert.deepEqual([(await card()).state, (await card()).held!.gate, (await card()).held!.why], ["on", "Implementation", "“npm test” fails at the safe point"]);
    await onPage(`http://127.0.0.1:${web.port}`, "test-secret", "f/shop/", async (p) => {
      await p.until(`/waits for you all the same/.test(document.querySelector("main").innerText)`); const t = await p.run<string>("return document.querySelector('main').innerText;"); assert.match(t, /Implementation waits for you all the same\. KILN could not approve it in your name: “npm test” fails at the safe point\./); assert.doesNotMatch(t, /undefined|\[object/);
      for (const w of [1280, 390]) { await p.look(w, w === 390); assert.deepEqual(await p.run<string[]>(AUDIT), []); if (SHOTS) { const s = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(SHOTS, `held-${w}.png`), Buffer.from(s.data ?? s.result.data, "base64")); } }
    });
    // the command works: KILN approves under the hand-over after all
    red = false; assert.notEqual((await f.allowCommands("retry", "allow-green", ME, { commands: ["npm test"] })).status, "refused"); await soon(async () => (await f.walks.state("retry"))?.openGate?.gateKey !== "5-checkpoint"); assert.equal((await card()).held, undefined);
  } finally { await web.stop(); await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
