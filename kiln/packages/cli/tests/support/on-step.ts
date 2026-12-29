// r69: the front door before the factory of a played room, and a headless browser at one of its pages.
import assert from "node:assert/strict";
import { join } from "node:path";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import { startWebServer } from "#server/http.ts";
import { pageFiles } from "../../src/front-door.ts";
import { AUDIT, withChrome, type Page } from "./chrome.ts";
import { quietEvents } from "./door.ts";
import { shot } from "./shot.ts";
import type { Watched } from "./watch-room.ts";

const ME = "human@anna";
export type On = Page & { door: Door; text(sel?: string): Promise<string>; go(hash: string, ready: string): Promise<void>; press(key: string): Promise<void>; has(t: string): Promise<void>; looks(name: string): Promise<void> };
/** The front door before the factory of that room, and a browser at a page of it. */
export async function onStep(w: Pick<Watched, "g" | "store" | "hostDir">, at: string, run: (p: On) => Promise<void>, own = "default"): Promise<void> {
  const web = await startWebServer({ secret: "behind", routes: [...w.g.routes(), quietEvents] }), channel = await startChannel(channelSocketPath(w.store), { ready: () => true, webDoor: () => ({ factoryId: own, port: web.port, secret: "behind" }) } as unknown as ChannelHandlers);
  const door = await openDoor({ dir: join(w.hostDir, "door"), hostDir: w.hostDir, me: () => ME, alone: false, factories: () => [{ id: own, name: "shop", store: w.store }], files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }) }), url = (page: string): string => { const [path, hash] = page.split("#"); return `http://127.0.0.1:${door.port}/f/${own}/${path}?secret=${door.secret}${hash === undefined ? "" : `#${hash}`}`; };
  try {
    await withChrome(url(at), async (p) => {
      await p.send("Emulation.setFocusEmulationEnabled", { enabled: true }); const text = (sel = "main"): Promise<string> => p.run(`return document.querySelector(${JSON.stringify(sel)}).innerText;`);
      await run(Object.assign(p, { door, text, has: (t: string) => p.until(`document.querySelector("main").innerText.toLowerCase().includes(${JSON.stringify(t.toLowerCase())})`), press: async (key: string) => { await p.until(`document.querySelector('[data-key="${key}"]')`); await p.run(`const b = document.querySelector('[data-key="${key}"]'); b.focus(); b.click();`); },
        go: async (page: string, ready: string) => { await p.run("document.body.dataset.old = '1';"); await p.send("Page.navigate", { url: url(page) }); await p.until(`!document.body.dataset.old && ${ready}`); },
        looks: async (name: string) => { for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], `${name} ${width}${dark ? ", dark" : ""}`); } await shot(p, name); await p.look(1280, false); } }) as On);
      assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/ERR_|Failed to load resource/.test(e)), []); assert.ok(p.requests.every((r) => r.startsWith(`http://127.0.0.1:${door.port}/`)), "nobody else is asked");
    });
  } finally { await door.close(); await channel.close(); await web.stop(); }
}
