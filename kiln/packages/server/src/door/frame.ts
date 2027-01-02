// r61 T008 (FR-003): what every page shows around itself: the factories as they are, how much waits, and the memory of this machine. Measured, or said to be unknown. One stream tells each page when something changed.
import { totalmem } from "node:os";
import type { IncomingMessage, ServerResponse } from "../http.ts";
import type { FactoryNow } from "./factories.ts";
import { DEMO_MENU, menu, type MenuEntry } from "./pages.ts";

export interface Frame { /** r32: only a demo to read. */ demo?: true; /** One factory without a workshop around it, or all of them. */ alone: boolean; factories: FactoryNow[]; usual: string | null; /** What waits in all factories that run, and in the team. */ waits: number; /** Null: no factory runs that could say it. */ fed: number | null; /** What needs a look on Health. Null: not known. */ health: number | null; memory: { used: number; total: number } | null; menu: MenuEntry[] }
/** In whole gigabytes, so that the frame does not change with every breath of the machine. Null: this system does not say it. */
export function memoryNow(): Frame["memory"] {
  try { const total = totalmem(), free = process.availableMemory(), gb = (n: number): number => Math.round(n / 1024 ** 3); return total > 0 && free > 0 && free <= total ? { used: gb(total - free), total: gb(total) } : null; } catch { return null; }
}
/** `asks`: what waits and belongs to no factory. */
type Made = Omit<Frame, "menu" | "memory" | "waits"> & { asks?: number };
const ALIVE_MS = 3000;
export class Frames {
  private readonly open = new Set<ServerResponse>();
  private last = "";
  private waiting: NodeJS.Timeout | null = null;
  private readonly make: () => Made;
  private readonly memory: () => Frame["memory"];
  /** A sign of life, so that a page notices within ten seconds when nobody is there any more, also when the connection still looks open (R20). */
  private readonly alive = setInterval(() => { for (const r of this.open) r.write(": here\n\n"); }, ALIVE_MS).unref();
  constructor(make: () => Made, memory = memoryNow) { this.make = make; this.memory = memory; }
  now(): Frame { const { asks, ...f } = this.make(); return { ...f, waits: f.factories.reduce((n, x) => n + (x.waits ?? x.gates.filter((g) => !g.held).length), asks ?? 0), memory: this.memory(), menu: f.demo ? DEMO_MENU : menu() }; }
  /** Many changes at once are one message, and none that says nothing new. */
  changed(): void { this.waiting ??= setTimeout(() => { this.waiting = null; const text = JSON.stringify(this.now()); if (text === this.last) return; this.last = text; for (const r of this.open) r.write(`data: ${text}\n\n`); }, 50).unref(); }
  follow(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    this.open.add(res); res.on("close", () => this.open.delete(res)); req.resume();
    res.write(`data: ${JSON.stringify(this.now())}\n\n`);
  }
  close(): void { clearInterval(this.alive); if (this.waiting) clearTimeout(this.waiting); for (const r of this.open) r.end(); this.open.clear(); }
}
