// r32 T025 (FR-017, FR-018, designs p2, p3): `kiln demo`: one finished feature of an invented shop, to read. It is fetched after a yes, checked like the program, and lies beside the versions of KILN: not in the workshop, not in its record and not in its costs. Setup offers the same.
// It is opened by a front door of its own that only reads (`server/src/door/door.ts`). No factory is started and no model is asked.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { release, versionsAt } from "#record/release.ts";
import { DEMO_FACTORY, DEMO_HOST, drawingsAt, storyAt } from "#server/door/demo.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import type { Route } from "#server/http.ts";
import { benchArgs } from "./bench-args.ts";
import { Fault } from "./confirm.ts";
import { pageFiles } from "./front-door.ts";
import { fetchTo, NoRelease, offered, type Offered, type OneFile } from "./releases.ts";
import { terminal, type Asker } from "./spike-commands.ts";
import { unpacked } from "./update.ts";
import { act, look, only } from "./web-acts.ts";

/** Beside the versions of an installed KILN. One that runs from its source folder writes nothing beside that folder. */
export const demoAt = (): string => join(release().installed ? versionsAt() : join(homedir(), ".local/share/kiln"), "demo");
const size = (bytes: number): string => `${(bytes / 1e6).toFixed(1)} MB`, dot = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`), cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export interface Offer { of: Offered; file: OneFile }
/** The demo that belongs to this KILN: another one could have a record that it cannot read. */
export async function demoOffer(): Promise<Offer> { const of = await offered(release().version); if (of.demo === null) throw new NoRelease("none", `KILN ${of.version} has no demo`); return { of, file: of.demo }; }
/** Unpacks beside and renames, so there is a whole demo or none. */
export async function takeDemo(from: Offer | string, at = demoAt()): Promise<void> {
  mkdirSync(dirname(at), { recursive: true }); const room = mkdtempSync(`${at}.new-`);
  try {
    let file: string; if (typeof from === "string") file = from; else { file = join(room, "demo.tgz"); await fetchTo(from.of, from.file, file); }
    if (!unpacked(file, room)) throw new NoRelease("wrong", "the demo could not be unpacked. Is the disk full?");
    const made = join(room, "demo"); if (!existsSync(made) || readdirSync(made, { recursive: true, withFileTypes: true }).some((e) => !e.isFile() && !e.isDirectory()) || storyAt(made) === null) throw new NoRelease("wrong", "this is no demo that this KILN can read"); // no link in it leads out of it
    removeDemo(at); renameSync(made, at);
  } finally { rmSync(room, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
}
/** Only what KILN put there itself. */
export function removeDemo(at = demoAt()): boolean { const there = lstatSync(at, { throwIfNoEntry: false }); if (!there) return false; if (!there.isDirectory()) throw new NoRelease("wrong", `${at} is not from KILN, so it stays`); rmSync(at, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); return true; }
/** `leave`: the page that the person came from. `gone`: the demo was removed on its own page. */
export async function openDemo(o: { at?: string; leave?: string; gone?: () => void; port?: number } = {}): Promise<Door> {
  const at = o.at ?? demoAt(), story = storyAt(at); if (story === null) throw new NoRelease("wrong", "this is no demo that this KILN can read"); let door: Door | null = null;
  const store = join(at, DEMO_FACTORY); door = await openDoor({ dir: at, hostDir: join(at, DEMO_HOST), me: () => "human@nobody", alone: false, factories: () => [{ id: story.factory, name: story.factory, store }], files: pageFiles(), started: "kiln demo", memory: () => null, ...(o.port === undefined ? {} : { port: o.port }),
    demo: { story, drawings: drawingsAt(at, story), leave: o.leave ?? null, remove: async () => { removeDemo(at); setTimeout(() => { void door?.close(); o.gone?.(); }, 500).unref(); } } }); // the page still gets its answer
  return door;
}

export const DEMO_USAGE = `usage: kiln demo [--file <package>] [--yes]     fetches one finished feature of an invented shop after a yes, and opens it to read
       kiln demo --remove                        removes it again`;
export async function demoCommand(args: string[], asker: Asker = terminal, stop?: AbortSignal): Promise<number> {
  const a = benchArgs(args, { values: ["file", "port"], switches: ["yes", "remove"] }); if ("error" in a || a.words.length > 0) { console.error(`${"error" in a ? a.error : `"${a.words[0]}" is no word of this command`}\n${DEMO_USAGE}`); return 2; }
  const at = demoAt(), file = a.one("file"), port = a.one("port"); if (port !== undefined && !/^\d{1,5}$/.test(port)) { console.error(`--port is a number\n${DEMO_USAGE}`); return 2; }
  try {
    if (a.has("remove")) { console.log(removeDemo(at) ? "The demo is removed. Nothing of it is left." : "There is no demo here."); return 0; }
    if (file !== undefined) { if (!existsSync(file)) { console.error(`There is no file ${file}.`); return 1; } let of: Offer | null = null; try { of = await demoOffer(); } catch { /* a file is also taken without the net */ } if (of !== null && createHash("sha256").update(readFileSync(file)).digest("hex") !== of.file.sha256) { console.error("The file is not the one that was published."); return 1; } await takeDemo(file, at); }
    else if (storyAt(at) === null) {
      const o = await demoOffer(); console.log(`One finished feature of an invented tea shop: what each of the twelve gates asked, what was said and what was decided.\n${size(o.file.bytes)} from github.com. It stands apart from your workshop, and kiln demo --remove takes it away.`);
      if (!a.has("yes")) { const said = await asker.ask("Fetch it? [y/N] "); if (said === null) { console.error("Nobody can be asked here, so nothing was fetched. --yes fetches it."); return 1; } if (!/^y(es)?$/i.test(said.trim())) { console.log("Nothing was fetched."); return 1; } }
      await takeDemo(o, at); console.log("Fetched, and it is what was published  ✓");
    }
    let end: () => void = () => {}; const over = new Promise<void>((yes) => { end = yes; }), door = await openDemo({ at, gone: () => { console.log("The demo is removed."); end(); }, ...(port === undefined ? {} : { port: Number(port) }) });
    for (const s of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.once(s, end); stop?.addEventListener("abort", end); console.log(`The demo is open:\n  ${door.url}\nCtrl+C ends it.`); await over; await door.close(); return 0;
  } catch (e) { if (!(e instanceof NoRelease)) throw e; console.error(e.why === "silent" ? "GitHub could not be reached, so the demo cannot be fetched now." : e.why === "none" ? "There is no demo for this KILN on GitHub yet." : dot(cap(e.message))); return 1; }
}

/** The same, offered on the first page of setup. */
export class DemoService {
  private offer: Offer | null = null; private door: Door | null = null; private word: string | null = null; private readonly at: string; private busy = false;
  constructor(o: { at?: string } = {}) { this.at = o.at ?? demoAt(); }
  async end(): Promise<void> { const d = this.door; this.door = null; await d?.close(); }
  private there(): object { return { there: storyAt(this.at) !== null, bytes: null, word: null }; }
  /** GitHub is asked only when somebody presses. */
  private async ask(): Promise<object> { if (storyAt(this.at)) return this.there(); try { this.offer = await demoOffer(); } catch (e) { throw new Fault(503, (e as NoRelease).why === "silent" ? "GitHub could not be reached, so the demo cannot be fetched now" : (e as NoRelease).why === "none" ? "there is no demo for this KILN on GitHub yet" : (e as Error).message); } this.word = randomUUID(); return { there: false, bytes: this.offer.file.bytes, word: this.word }; }
  /** `from`: the page of setup, for the way back. Only one of this machine is taken. */
  private async open(word: unknown, from: unknown): Promise<object> {
    if (typeof from !== "string" || !/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}\/setup$/.test(from)) throw new Fault(400, "KILN does not know this page");
    if (this.busy) throw new Fault(409, "the demo is being opened already"); this.busy = true;
    try {
      if (storyAt(this.at) === null) { if (this.offer === null || word !== this.word) throw new Fault(409, "look at its size first", { stale: true }); try { await takeDemo(this.offer, this.at); } catch (e) { throw new Fault(503, (e as NoRelease).why === "silent" ? "GitHub could not be reached, so nothing was fetched" : (e as Error).message); } }
      this.door ??= await openDemo({ at: this.at, leave: from, gone: () => { this.door = null; } }); return { url: this.door.url };
    } finally { this.busy = false; }
  }
  routes(): Route[] { return [look("/setup/demo", async () => this.there()), act("/setup/demo", async (a) => { only(a, ["word", "from"]); return a.act === "look" ? this.ask() : a.act === "open" ? this.open(a.word, a.from) : Promise.reject(new Fault(400, "KILN does not know this")); })]; }
}
