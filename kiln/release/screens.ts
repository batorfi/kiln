// r70 (research R6): the pictures of KILN's own pages for the documentation. The story of the tea shop is played in a scratch home with played models, and Chrome without a window photographs what a person sees there. Nothing is drawn or repaired by hand.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEMO_FACTORY } from "#server/door/demo.ts";
import { programAt } from "./tests/support/installed.ts";
import { withChrome, type Page } from "../packages/cli/tests/support/chrome.ts";
import { room, setUp, waitsAt, walk, type Room } from "./walk.ts";

const ROOT = join(import.meta.dirname, "../.."), OUT = join(ROOT, "docs/site/pictures");
class Here extends Error {}
/** Plays the story until `gate` waits for the first time, and stops there: the factory stays at work. */
export async function until(r: Room, gate: string): Promise<void> { await walk(r, (at) => { if (at === gate) throw new Here(gate); }).catch((e: unknown) => { if (!(e instanceof Here)) throw e; }); }
/** One page, as it is in a window of this size. */
export async function photo(p: Page, file: string, o: { width: number; height: number; dark: boolean }): Promise<void> {
  await p.look(o.width, o.dark); await p.send("Emulation.setDeviceMetricsOverride", { width: o.width, height: o.height, deviceScaleFactor: 2, mobile: false });
  const r = await p.send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(r.data as string, "base64"));
}
export async function screens(out: string, pages: readonly { name: string; page: string; gate?: true; ready: string; /** Also in the colours for the dark: for a page that can choose between two pictures. */ dark?: true }[], said: (line: string) => void = () => {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k70-screens-"))); mkdirSync(out, { recursive: true }); mkdirSync(join(dir, "room"));
  const program = await programAt(join(dir, "program"), "0.1.1", { writable: true }), r = await room(join(dir, "room"), [process.execPath, "--disable-warning=ExperimentalWarning", join(program, "kiln/packages/cli/src/main.ts")], join(ROOT, "kiln.config/agents"));
  try {
    await setUp(r); await r.owner(); await until(r, "3-spec"); said("the Specification gate waits");
    const at = JSON.parse(readFileSync(join(r.home, "kiln", DEMO_FACTORY, "front-door.json"), "utf8")) as { port: number; secret: string };
    const gate = await waitsAt(r, "3-spec", new Set());
    for (const x of pages) await withChrome(`http://127.0.0.1:${at.port}/${x.page}?secret=${at.secret}${x.gate ? `#/${encodeURIComponent(gate)}` : ""}`, async (p) => {
      await p.until(x.ready); await new Promise((y) => setTimeout(y, 600));
      for (const dark of x.dark ? [false, true] : [false]) await photo(p, join(out, `${x.name}${dark ? "-dark" : ""}.png`), { width: 1440, height: 900, dark }); said(x.name);
    });
  } finally { await r.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
if (import.meta.main) await screens(process.argv[2] ?? OUT, [
  { name: "screen-factory", page: "f/tea-shop/", ready: "document.querySelector('main h1')", dark: true },
  { name: "screen-specification", page: "f/tea-shop/gate", gate: true, ready: "document.querySelector('main h1') && /Specification/.test(document.querySelector('main').innerText)" },
], (l) => console.log(l));
