// r63 T044 (FR-041, SC-006, research R20): the track in the Chrome of this machine. It moves only while a step runs, stands still for a person who asked for less motion and when KILN is not heard, and says every state in words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { states } from "./support/track-states.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

const motion = (p: Page, reduce: boolean): Promise<unknown> => p.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }] });
/** The states in which something moves. */
const moving = (p: Page): Promise<string[]> => p.run(`return [...new Set(document.getAnimations().filter((a) => a.playState === "running" && /^track-/.test(a.animationName || "")).map((a) => a.effect.target.closest("[data-of]").dataset.of))].sort();`);
async function shot(p: Page, name: string): Promise<void> { const dir = process.env.KILN_SHOTS; if (!dir) return; mkdirSync(dir, { recursive: true }); for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); const m = await p.send("Page.getLayoutMetrics"), r = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(3200, m.cssContentSize.height), scale: 1 } }); writeFileSync(join(dir, `${name}-${width}${dark ? "-dark" : ""}.png`), Buffer.from(r.data, "base64")); } }

test("every state is told in words, moves only while KILN works, and stands still without a connection or with less motion", { skip: CHROME ? false : "there is no Chrome on this machine", timeout: 60_000 }, () => workshop((w) => atDoor(w, (a) => withChrome(`http://127.0.0.1:${a.door.port}/?secret=${a.door.secret}`, async (p) => {
  await p.until("document.querySelector('main .thirds')"); await motion(p, false);
  await p.run(`const kit = window.kilnScreen({ link: (n, l) => l || n }), track = window.kilnTrack(kit), all = ${JSON.stringify(states(Date.now()))}, host = document.querySelector("main"); host.replaceChildren(Object.assign(document.createElement("h1"), { textContent: "Every state" }));
    for (const [k, t] of Object.entries(all)) { const c = track.card(t, "Retry a payment"), s = document.createElement("section"); c.dataset.of = k; s.className = "card"; s.dataset.of = k + "-small"; s.append(track.small(t, "Retry a payment", "$1.02 of $5.00")); host.append(c, s); }`);
  const run = ["back", "builds", "judge", "works"]; assert.deepEqual(await moving(p), run.flatMap((k) => [k, `${k}-small`]).sort());
  const words = await p.run<string[]>(`return [...document.querySelectorAll("section[data-of]:not([data-of$=small])")].map((c) => c.querySelector(".when-heard .status-pill").textContent.trim() + " | " + c.querySelector("p.when-heard strong").textContent);`); assert.equal(new Set(words).size, words.length, "no two states say the same"); assert.ok(words.every((x) => /works|reads|Waits for you|Sent back|builds|Stopped|code host|Nothing runs/.test(x)), words.join("\n"));
  const time = "return document.querySelector('[data-of=works] time').textContent;", then = await p.run<string>(time); assert.match(then, /^For 2:1\d$/); await p.until(`document.querySelector('[data-of=works] time').textContent !== ${JSON.stringify(then)}`);
  await motion(p, true); assert.deepEqual(await moving(p), [], "less motion"); for (const [width, dark] of [[1280, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${width}${dark ? ", dark" : ""}`); } await p.look(390, false); assert.ok(await p.run(`return document.querySelector("[data-of=waits] .track-place").innerText === "Specification, gate 5 of 12";`)); await shot(p, "states");
  await p.look(1280, false); await motion(p, false); assert.equal((await moving(p)).length, 8); await a.door.close(); await p.until("document.body.dataset.why === 'gone'"); assert.deepEqual(await moving(p), [], "nobody is heard"); assert.match(await p.run("return document.querySelector('[data-of=works]').innerText;"), /No connection[\s\S]*Last heard from KILN at \d/); assert.doesNotMatch(await p.run("return document.querySelector('[data-of=works]').innerText;"), /KILN works/); await shot(p, "states-gone");
}))));
