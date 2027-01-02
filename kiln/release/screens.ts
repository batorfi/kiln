// r70 (research R6): the pictures of KILN's own pages for the documentation. The story of the tea shop is played in a scratch home with played models, and Chrome without a window photographs what a person sees there. Nothing is drawn or repaired by hand.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEMO_FACTORY } from "#server/door/demo.ts";
import { programAt } from "./tests/support/installed.ts";
import { withChrome, type Page } from "../packages/cli/tests/support/chrome.ts";
import { BOOK, STAFF, type Play } from "./story/booking.ts";
import { CONCEPTS, talk, whole } from "./story/concepts.ts";
import { CHARTER, CONSTITUTION, DESIGN_SYSTEM } from "./story/rules.ts";
import { room, setUp, walk, type Room } from "./walk.ts";

const ROOT = join(import.meta.dirname, "../.."), OUT = join(ROOT, "docs/site/pictures");
class Here extends Error {}
/** Plays until `gate` waits for the `nth` time, and stops there: the factory stays at work. */
export async function until(r: Room, gate: string, nth = 1, play?: Play): Promise<void> { let n = 0; await walk(r, (at) => { if (at === gate && ++n === nth) throw new Here(gate); }, play).catch((e: unknown) => { if (!(e instanceof Here)) throw e; }); }
/** One page, as it is in a window of this size. */
export async function photo(p: Page, file: string, o: { width: number; height: number; dark: boolean }): Promise<void> {
  await p.look(o.width, o.dark); await p.send("Emulation.setDeviceMetricsOverride", { width: o.width, height: o.height, deviceScaleFactor: 2, mobile: false });
  const r = await p.send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(r.data as string, "base64"));
}
/** One picture: the page, what shows that it is there, and what a person has done on it (`first`, code for the page). */
export interface Shot { name: string; page: string; /** The gate that waits stands in the address. */ gate?: true; /** The place within the page, when it is no gate. */ at?: string; ready: string; first?: string; /** Also in the colours for the dark: for a page that can choose between two pictures. */ dark?: true; height?: number }
/** A story that is played up to a gate, and what is photographed there. */
export interface Scene { play?: Play; /** What the person does in the terminal before the pictures. */ then?: (r: Room) => Promise<void>; gate: string; nth?: number; shots: readonly Shot[] }
/** Each scene has a room of its own, so they are played side by side. */
export async function screens(out: string, scenes: readonly Scene[], said: (line: string) => void = () => {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k70-screens-"))); mkdirSync(out, { recursive: true });
  try {
    const program = await programAt(join(dir, "program"), "0.1.1", { writable: true });
    const ended = await Promise.allSettled(scenes.map(async (s, i) => {
      const at = join(dir, `room${i}`); mkdirSync(at); const r = await room(at, [process.execPath, "--disable-warning=ExperimentalWarning", join(program, "kiln/packages/cli/src/main.ts")], join(ROOT, "kiln.config/agents"), s.play ? { play: s.play } : {});
      try {
        await setUp(r, s.play); await r.owner(); await until(r, s.gate, s.nth, s.play); await s.then?.(r); said(`${s.play?.feature ?? "the demo"}: ${s.gate} waits`);
        const door = JSON.parse(readFileSync(join(r.home, "kiln", DEMO_FACTORY, "front-door.json"), "utf8")) as { port: number; secret: string }, gate = s.shots.some((x) => x.gate) ? (JSON.parse(await r.must("now", "--json")) as { factories: { features: { gate: { gateId: string } | null }[] }[] }).factories[0]!.features[0]!.gate!.gateId : "";
        for (const x of s.shots) await withChrome(`http://127.0.0.1:${door.port}/${x.page}?secret=${door.secret}${x.gate ? `#/${encodeURIComponent(gate)}` : x.at ? `#${x.at}` : ""}`, async (p) => {
          await p.until(x.ready); if (x.first) await p.run(x.first); await new Promise((y) => setTimeout(y, 600));
          for (const dark of x.dark ? [false, true] : [false]) await photo(p, join(out, `${x.name}${dark ? "-dark" : ""}.png`), { width: 1440, height: x.height ?? 900, dark }); said(x.name);
        });
      } finally { await r.close(); }
    }));
    const failed = ended.flatMap((e) => (e.status === "rejected" ? [e.reason as Error] : [])); if (failed.length) throw new AggregateError(failed, failed.map((e) => e.message).join("\n"));
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
/** What comes to Mara's mind while the factory works. */
const day = async (r: Room): Promise<void> => { await r.must("feed", "capture", "--text", "A guest asked whether the window table can be booked. We say no so far."); await r.must("feed", "capture", "--text", "https://example.org/opening-hours"); };
/** Mara has founded a team, Ben has joined it and decides too, each has taken a feature, and Ben asks for a second look. Ben's workshop is two folders beside hers, and its key lies in the same scratch home. */
const team = async (r: Room): Promise<void> => {
  const at = join(r.home, "ben"), mara = ["--by", "human@Mara"], ben = ["--by", "human@Ben", "--host-dir", join(at, "host"), "--config-dir", join(at, "config")], space = join(r.home, "kiln/host"), map = join(at, "map.json"); mkdirSync(join(at, "config"), { recursive: true }); mkdirSync(join(at, "host"));
  const t = (...a: string[]): Promise<string> => r.must("team", ...a), pass = async (from: string[], to: string[]): Promise<void> => { await t("publish", ...from); await t("subscribe", ...to); };
  await t("init", "--member", "Mara", ...mara); await t("join", join(space, "team-space.git"), "--member", "Ben", ...ben); const code = /confirm (\S+)/.exec(await t("trust", ...ben.slice(2)))![1]!; await t("trust", "confirm", code, ...ben);
  await t("subscribe", ...mara); await t("members", "admit", "Ben", ...mara); await pass(mara, ben);
  const head = JSON.parse(readFileSync(join(space, "team-space/roadmap.md"), "utf8").match(/```json\n([\s\S]*?)\n```/)![1]!) as object; writeFileSync(map, JSON.stringify({ ...head, items: [["gift-vouchers", "Gift vouchers"], ["opening-hours", "Opening hours of each shop"], ["waiting-list", "A waiting list for full days"]].map(([id, short]) => ({ id, short, deps: [] })) }));
  const change = /proposal (\S+) recorded/.exec(await t("roadmap", "propose", "--file", map, ...mara))![1]!; await pass(mara, ben); await t("roadmap", "vote", change, ...ben); await pass(ben, mara);
  const mine = /claim "([^"]+)"/.exec(await t("claim", "make", "gift-vouchers", ...mara))![1]!, his = /claim "([^"]+)"/.exec(await t("claim", "make", "opening-hours", ...ben))![1]!; await t("claim", "refine", mine, "--paths", "src/vouchers/**,src/pages/book.ts", ...mara); await t("claim", "refine", his, "--paths", "src/shops/**,src/pages/book.ts", ...ben);
  await t("request", "send", "--kind", "opinion", "--to", "Mara", "--feature", "opening-hours", ...ben); await pass(ben, mara); await t("publish", ...mara);
};
const H1 = "document.querySelector('main h1')", says = (w: string): string => `${H1} && /${w}/.test(document.querySelector('main').innerText)`;
/** Scrolls until the first smallest piece of the page with these words stands `above` points below the upper edge. */
const to = (w: string, above: number): string => `const e = [...document.querySelectorAll('main *')].filter((x) => x.children.length === 0 && x.getClientRects().length && /${w}/.test(x.textContent))[0]; if (!e) throw new Error('nothing says ${w}'); scrollTo(0, scrollY + e.getBoundingClientRect().top - ${above});`;
export const SCENES: readonly Scene[] = [
  { gate: "3-spec", shots: [{ name: "screen-factory", page: "f/tea-shop/", ready: H1, dark: true }, { name: "screen-specification", page: "f/tea-shop/gate", gate: true, ready: says("Specification") }] },
  { play: BOOK, gate: "gate0", shots: [{ name: "screen-roadmap", page: "f/tea-shop/roadmap", ready: says("Reminders") }] },
  { play: BOOK, gate: "2-architecture", shots: [{ name: "screen-architecture", page: "f/tea-shop/gate", gate: true, ready: says("Architecture"), first: to("Between looking and saving", 330) }] },
  { play: BOOK, gate: "3-spec", nth: 2, shots: [{ name: "screen-second-round", page: "f/tea-shop/gate", gate: true, ready: says("Name the holiday"), first: to("Name the holiday", 380) }] },
  { play: STAFF, gate: "2a-experience", shots: [{ name: "screen-experience", page: "f/tea-shop/gate", gate: true, ready: says("On a phone"), first: to("On a phone", 190) }] },
  { play: CONCEPTS, then: talk, gate: "gate0", shots: [{ name: "screen-concept-talk", page: "f/tea-shop/concepts", at: "/c/booking/work", ready: says("What does a guest do") }] },
  { play: CONCEPTS, then: whole, gate: "gate0", shots: [{ name: "screen-concept-set", page: "f/tea-shop/concepts", at: "/", ready: "document.querySelector('.scene')" }, { name: "screen-concept-page", page: "f/tea-shop/concepts", at: "/c/booking", ready: says("hour and a half") }] },
  { play: { ...BOOK, before: { ...BOOK.before, ".specify/memory/experience-charter.md": CHARTER, ".specify/memory/design-system/design-system.md": DESIGN_SYSTEM } }, gate: "gate0", shots: [{ name: "screen-charter", page: "f/tea-shop/foundations", at: "/charter", ready: says("Free or taken comes first") }] },
  { play: { ...BOOK, before: { ...BOOK.before, ".specify/memory/constitution.md": CONSTITUTION } }, gate: "gate0", shots: [{ name: "screen-constitution", page: "f/tea-shop/foundations", at: "/constitution", ready: says("No new package") }] },
  { play: BOOK, gate: "3-spec", then: day, shots: [{ name: "screen-needs", page: "needs", ready: says("Open the brief") }, { name: "screen-feed", page: "feed", ready: says("window table") }, { name: "screen-health", page: "health", ready: says("Free disk space") }] },
  { play: BOOK, gate: "3-spec", then: async (r) => { await r.must("agent", "allow", "Zed", "--about", "tea-shop", "--runs", "here", "--yes"); }, shots: [{ name: "screen-other-agents", page: "policy/agents", at: "/", ready: says("model runs on this machine") }] },
  { play: BOOK, gate: "gate0", then: team, shots: [{ name: "screen-team", page: "team", ready: says("Gift vouchers: you"), height: 1240 }] },
  { play: BOOK, gate: "gate0", shots: [{ name: "screen-policy", page: "policy", ready: says("Models") }] },
  { gate: "6a-ui-review", shots: [{ name: "screen-ui-review", page: "f/tea-shop/gate", gate: true, ready: says("UI review"), height: 1000 }] },
];
if (import.meta.main) { const only = process.argv[3]; await screens(process.argv[2] ?? OUT, only ? SCENES.filter((s) => s.shots.some((x) => x.name.includes(only))) : SCENES, (l) => console.log(l)); }
