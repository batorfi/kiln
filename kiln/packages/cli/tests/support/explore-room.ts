// r61 T064, T065: Explore behind the real front door, with a played model, before a prepared repository. No model of this machine is asked, and no real KILN home is touched.
import { join } from "node:path";
import { openDoor } from "#server/door/door.ts";
import type { TurnInput } from "#durable/types.ts";
import { played, PRICES, sourceWith, withWorld, type World } from "../../../explore/tests/support/world.ts";
import type { Files } from "../../../scan/tests/support/repo.ts";
import { ExploreService } from "../../src/explore-service.ts";
import type { PlaceService } from "../../src/place-service.ts";
import { pageFiles } from "../../src/front-door.ts";
import { withChrome, type Page } from "./chrome.ts";

export const DISCOUNT = "Above the limit, ten percent go off the total.";
export const good = (i: TurnInput): unknown => ({ answer: "Above the limit of 100, ten percent go off. The limit stands in the code and not in a setting.", claims: [{ text: DISCOUNT, source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }, { text: "The limit can be set by an administrator.", source: sourceWith(i, "def apply_discount"), quote: "limit from settings" }], unknown: ["who changes the limit"] });
export interface Room { w: World; s: ExploreService; at(path: string, run: (p: Page, go: (path: string, until: string) => Promise<void>) => Promise<void>): Promise<void> }
export async function exploreRoom(run: (r: Room) => Promise<void>, o: { files?: Files; answer?: (i: TurnInput) => unknown; places?: (hostDir: string) => PlaceService } = {}): Promise<void> {
  await withWorld(o.files ?? PRICES, async (w) => {
    const configDir = join(w.root, "no-config"), hostDir = w.home.hostDir, me = (): string => "human@ana"; let s!: ExploreService;
    const door = await openDoor({ dir: hostDir, hostDir, me, alone: false, factories: () => [], files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }), workshop: ({ look }) => (s = new ExploreService({ ...(o.places ? { places: o.places(hostDir) } : {}), hostDir, configDir, me, changed: look, model: async () => played(() => "", { answer: o.answer ?? good }), installed: () => ["played:1"] })).routes() });
    try { await run({ w, s, at: (path, go) => { const [p, hash] = path.split("#"); return withChrome(`http://127.0.0.1:${door.port}${p}?secret=${door.secret}${hash ? `#${hash}` : ""}`, (page) => go(page, async (to, until) => { await page.run(`location.assign(${JSON.stringify(to)});`); await page.until(`location.pathname + location.hash === ${JSON.stringify(to)} && document.querySelector("main") && ${until}`); })); } }); } finally { await door.close(); }
  });
}
