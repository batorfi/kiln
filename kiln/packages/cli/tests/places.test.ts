// r61 T014 (FR-070, FR-071, SC-010): the list is held to what exists. A command that nobody gave a place, or a page that does not have the act, fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FACTORY_PAGES, WORKSHOP_PAGES } from "#server/door/pages.ts";
import { passes } from "#server/door/pass-on.ts";
import { PLACES, type Place } from "../src/places.ts";

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url)), read = (p: string): string => readFileSync(at(p), "utf8"), src = readdirSync(at("../src/")).filter((f) => /(?:-commands|-usage)\.ts$|^main\.ts$/.test(f));
const names = Object.keys(PLACES), pageOf = (p: string) => (p.startsWith("/f/x/") ? FACTORY_PAGES[p.slice(5)] : WORKSHOP_PAGES[p]);
/** Answered by the front door itself, also for a factory that does not run. */
const DOOR = new Set(["/version/", "/setup/demo", "/setup", "/setup/act", "/frame", "/needs", "/insights", "/record/feature", "/record/step", "/record/trace", "/record/entries", "/record/whole", "/record/at", "/record/why", "/health", "/health/bundle", "/health/act", "/policy", "/policy/flows", "/policy/act", "/agents", "/agents/one", "/agents/act", "/prepared", "/prepared/act", "/editor", "/editor/act", "/factories", "/factories/act", "/factories/meetings", "/team/act", "/people", "/people/act", "/explore", "/explore/act", "/explore/space", "/explore/map", "/explore/enters", "/explore/hot", "/explore/questions", "/place/open"]);
const real = Object.entries(PLACES).filter((e): e is [string, Extract<Place, { at: string }>] => "at" in e[1]);

test("every command that the program knows is on the list", () => {
  const known = [...read("../src/main.ts").matchAll(/command === "([a-z][a-z-]*)"/g)].map((m) => m[1]!); assert.ok(known.length > 30);
  assert.deepEqual([...new Set(known)].filter((c) => !names.some((n) => n === c || n.startsWith(`${c} `))), []);
});
test("every command that a usage text names is on the list, with its second word", () => {
  const missing = new Set<string>(), noun = new Set(names.map((n) => n.split(" ")[0]!)); let seen = 0;
  for (const f of src) for (const block of read(`../src/${f}`).matchAll(/usage: kiln [\s\S]*?(?:`;|";\n)/g)) {
    for (const line of block[0].replaceAll("\\n", "\n").split("\n")) {
      const m = /^(?:const \w+ = )?["`]?\s*(?:usage: )?kiln ([a-z][a-z-]*)(?: (.*))?$/.exec(line.trimEnd()); if (!m || !noun.has(m[1]!)) continue; seen++;
      // `list | show <note> | clear <note>` names three
      const said = (m[2] ?? "").split(/\s{2,}|\s--\s|\s< /)[0]!.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/--[a-z-]+(?: (?:<[^>]*>|"[^"]*"))?/g, "").split(" | ").map((w) => w.trim().split(/\s+/).filter((x) => /^[a-z][a-z-]*$/.test(x)));
      // in `resolve <difference> revise | propose` the choices are of the third word
      const words = (said[0]!.length > 1 ? said.slice(0, 1) : said).map((w) => w[0]);
      if (names.includes(m[1]!) && words[0] === undefined) continue;
      for (const w of words) if (w !== undefined && !names.includes(`${m[1]} ${w}`) && !(names.includes(m[1]!) && !names.some((n) => n.startsWith(`${m[1]} `)))) missing.add(`${m[1]} ${w} (${f})`);
    }
  }
  assert.ok(seen > 120, String(seen)); assert.deepEqual([...missing], []);
});
test("every place is a page that is built, whose script asks for that path and does that act, and the front door lets it through", () => {
  const code = (file: string): string => { const html = read(`../../web/public/${file}`); return [...html.matchAll(/<script src="\/([a-z0-9-]+\.js)"/g)].map((m) => read(`../../web/public/${m[1]}`)).join("\n"); }, routes = ["bench-routes", "deep-routes", "feed-routes", "knowledge-routes", "concept-routes", "feed-commands", "gate-service", "roadmap-service", "health-service", "policy-service", "agent-service", "editor-service", "factory-service", "team-service", "roster-service", "explore-service", "scan-service", "foundation-service", "setup-service"].map((n) => read(`../src/${n}.ts`)).join("\n"), bad: string[] = [];
  for (const [name, p] of real) {
    const page = pageOf(p.at); if (!page?.file) { bad.push(`${name}: ${p.at} is not built`); continue; }
    const js = code(page.file); if (!js.includes(`"${p.asks}`)) bad.push(`${name}: ${page.file} does not ask for ${p.asks}`);
    if (!DOOR.has(p.asks) && !passes(p.act || p.asks === "/feed/capture" || p.asks === "/notify/set-prefs" || p.asks === "/gate/draft" ? "POST" : "GET", p.asks)) bad.push(`${name}: the front door does not pass ${p.asks} on`);
    if (p.act && !new RegExp(`(?:(?:act|change|sure|turn|twice|ask)\\w*\\([^\\n]{0,60}|act: )"${p.act.replace(/[-]/g, "\\-")}`).test(js)) bad.push(`${name}: ${page.file} has no act "${p.act}"`);
    if (p.act && !routes.includes(p.act)) bad.push(`${name}: no route does "${p.act}"`);
  }
  assert.deepEqual(bad, []);
});
test("every page that has an address is built, and only three kinds of command have no place", () => {
  assert.deepEqual([...Object.entries(WORKSHOP_PAGES), ...Object.entries(FACTORY_PAGES)].filter(([, p]) => !p.file).map(([at]) => at), []);
  assert.deepEqual([...new Set(Object.values(PLACES).flatMap((p) => ("none" in p ? [p.none] : [])))].sort(), ["for scripts", "removes KILN", "repairs the record", "starts KILN"]);
});
