// A page as pictures, wide, dark and narrow, for a person to look at: only when `KILN_SHOTS` names a folder.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "./chrome.ts";

export async function shot(p: Page, name: string): Promise<void> { const dir = process.env.KILN_SHOTS; if (!dir) return; mkdirSync(dir, { recursive: true }); for (const [width, dark] of [[1440, false], [1280, true], [390, false]] as const) { await p.look(width, dark); const m = await p.send("Page.getLayoutMetrics"), r = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(3200, m.cssContentSize.height), scale: 1 } }); writeFileSync(join(dir, `${name}-${width}${dark ? "-dark" : ""}.png`), Buffer.from(r.data, "base64")); } }
