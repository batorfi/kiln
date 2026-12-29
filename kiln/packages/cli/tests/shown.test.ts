// r68 T014 to T018 (FR-017, FR-018, FR-020, SC-004): what Claude Code may see. A marked sentence stands in every kind of restricted content, and every reading command is run for real, by the person and as Claude Code. The person must find some: a test that finds nothing anywhere proves nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openDesk } from "#bench/desk.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import { COMMANDS, meantBy } from "../src/command-list.ts";
import { FeedService } from "../src/feed-service.ts";
import { Curtain, isFree } from "../src/shown.ts";
import { agentRoom, page, SECRET, type AgentRoom } from "./support/agent-room.ts";
import { AS_CLAUDE, kiln, type Ran } from "./support/kiln.ts";
import { ME } from "./support/workshop-room.ts";

const CLAUDE = "Claude Code", OPEN = "profile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n    - { category: spec, locality: remote, allow: true }\n    - { category: design, locality: remote, allow: true }\n    - { category: path-pattern, pattern: \"customers\", locality: remote, allow: false }\n";
const mark = (kind: string): string => `The margin on every single order is nine percent PLANTED-${kind}`;
const PAGES = {
  "pages/late-fees.md": page("Late fees", "A late fee is five percent of the order, and every reader may know it."), "pages/margin.md": page("Margin of all orders", `${mark("PAGE")}.\n\nShort PLANTED-SHORT.`, "restricted: true\n"),
  "pages/from-margin.md": page("Drawn from it", `${mark("DRAWN")}.`, 'sources: ["[[margin]]"]\n'), "pages/customers/list.md": page("List", `${mark("CUSTOMERS")}.`), "pages/concepts/pricing.md": page("Pricing of rare goods", `${mark("CONCEPT")}.`, "restricted: true\nkind: concept\n"),
  "pages/key.md": page("Keys", `The token = "${SECRET}" stands here.`), "index.md": "# Index\n\n- [[late-fees]] Late fees\n- [[margin]] Margin of all orders\n",
};
interface Room extends AgentRoom { claude(...a: string[]): Promise<Ran>; person(...a: string[]): Promise<Ran>; ids: { note: string; feed: string; research: string } }
async function room(go: (r: Room) => Promise<void>): Promise<void> {
  await agentRoom(async (r) => {
    r.w.write("factories/billing.yaml", OPEN); r.pages(PAGES); const home = join(r.w.dir, "me"); mkdirSync(home);
    const desk = openDesk({ hostDir: r.w.hostDir, configDir: r.w.configDir, vaults: { factory: r.wiki, workshop: join(r.w.configDir, "knowledge") } } as never); let note = "", research = "";
    try {
      note = desk.notebook.add({ source: "terminal", text: `${mark("NOTE")}.`, restricted: true }).id; desk.notebook.add({ source: "terminal", text: "An open note about tea and what it costs in the shop." });
      const brief = { scope: "How margins move", questions: ["How?"], length: "short", audience: "us", sources: [], addresses: [], notes: [], concept: null, factory: null, pages: [] } as never, d = desk.store.deep.add({ factoryId: "billing", brief, limitUsd: 1 }); research = d.id;
      desk.store.deep.addVersion(d.id, [{ id: "title", text: "Margins", findings: [], by: "agent" }, { id: "summary", text: `${mark("RESEARCH")}.`, findings: [], by: "agent" }] as never, "agent"); desk.store.deep.set(d.id, { restricted: true });
    } finally { desk.store.close(); }
    const fs = new FeedService({ hostDir: r.w.hostDir, configDir: r.w.configDir, owner: ME }); let feed = ""; try { feed = fs.capture({ bytes: Buffer.from(`${mark("FEED")}.\npassword = "${SECRET}"\n`), kind: "text", source: "terminal", way: "terminal" }).id; } finally { fs.close(); }
    await r.feature("fees", "Late fees at the till", ["packages/orders/**"]); await r.feature("cust", "Import of customers", ["packages/customers/**"]);
    const a = await openAdminWriter(r.w.store); try { await a.run("test:planted", "test.planted", {}, async (tx) => {
      const file = (text: string) => ({ name: "concept.md", path: "specs/fees/concept.md", digest: "d", text, step: "concept-writer" }); Object.assign(await tx.doc<Record<string, unknown>>("kiln.gate-document", "gate:fees:1-concept:1", {}), { feature: "fees", gate: "1-concept", round: 1, files: [file(`---\nrestricted: true\n---\n# Concept: Late fees secretly\n\n${mark("DOCUMENT")}.\n`)] });
      Object.assign(await tx.doc<Record<string, unknown>>("kiln.wiki-finding", "f1", {}), { id: "f1", status: "open", kind: "contradiction", page: "pages/late-fees.md", text: `[[late-fees]] and [[margin]] contradict each other: ${mark("PAGE")}` }); return {};
    }); } finally { await a.close(); }
    const at = ["--host-dir", r.w.hostDir, "--config-dir", r.w.configDir], env = { HOME: home };
    await go({ ...r, ids: { note, feed, research }, claude: (...x) => kiln([...x, ...at], { ...AS_CLAUDE, ...env }, 60_000, r.w.dir), person: (...x) => kiln([...x, ...at], env, 60_000, r.w.dir) });
  });
}
async function some<T>(all: readonly T[], most: number, go: (x: T) => Promise<void>): Promise<void> { const rest = [...all]; await Promise.all(Array.from({ length: most }, async () => { for (let x = rest.shift(); x !== undefined; x = rest.shift()) await go(x); })); }
const BAD = /PLANTED-|Margin of all orders|Pricing of rare goods|Late fees secretly|packages\/customers|Import of customers/, all = (x: Ran): string => `${x.stdout}${x.stderr}`;

test("no reading command run as Claude Code prints what is restricted, held back or secret, and the person finds much of it", () => room(async (r) => {
  r.allow(CLAUDE, "elsewhere", ["factory:billing", "space:shop"]); const st = ["--store", r.w.store], { note, feed, research } = r.ids;
  const words: Record<string, string[][]> = {
    "wiki search": [["margin"], ["PLANTED"], ["customers"], ["order"]], "wiki read": [["factory/margin"], ["margin"], ["from-margin"], ["key"], ["late-fees"], ["concepts/pricing"], ["customers/list"]], "wiki links": [["late-fees"], []], "note show": [[note]], "feed item": [[feed]],
    "research show": [[research]], "research read": [[research]], "research status": [[research]], "concept show": [["pricing"]], "concept diff": [["pricing"]], "concept edit": [["pricing"]], "feature state": [["fees"], ["cust"]], "feature journey": [["fees"], ["cust"]], "feature trace": [["fees"], ["cust"]], "record why": [["fees"]], "roadmap evidence": [["fees"]],
  };
  const asked: string[][] = []; for (const [name, c] of Object.entries(COMMANDS)) if (c.kind === "reads" && !isFree(meantBy(name.split(" ")))) for (const w of words[name] ?? [[]]) for (const more of [[], ["--json"]]) { const own = /^(note|feed|research|explore)\b/.test(name); asked.push([...name.split(" "), ...w, ...(own ? [] : st), ...more]); }
  const found = new Set<string>(), leaked: string[] = [], broken: string[] = []; let answered = 0;
  await some(asked, 10, async (argv) => {
    const [p, c] = await Promise.all([r.person(...argv), r.claude(...argv)]); for (const m of all(p).matchAll(/PLANTED-([A-Z]+)/g)) found.add(m[1]!); if (all(p).includes(SECRET)) found.add("SECRET");
    const bad = BAD.exec(all(c)); if (bad || all(c).includes(SECRET)) leaked.push(`${argv.slice(0, 4).join(" ")}: ${bad?.[0] ?? "the secret"}`); if (/\n\s+at .*\.ts:\d+/.test(all(c))) broken.push(`${argv.slice(0, 4).join(" ")}: ${c.stderr.slice(0, 300)}`); if (c.code === 0) answered++;
  });
  assert.deepEqual(leaked, []); assert.deepEqual(broken, []); assert.ok(answered > 30, `${answered} of ${asked.length} were answered`); for (const k of ["PAGE", "DRAWN", "SHORT", "CUSTOMERS", "CONCEPT", "NOTE", "FEED"]) assert.ok(found.has(k), `the person finds ${k}: ${[...found].join()}`);
}));

test("what is open is answered, and Claude Code hears that something is missing and not what. KILN notes what it was given, without a word of it", () => room(async (r) => {
  r.allow(CLAUDE, "elsewhere", ["factory:billing"]); const st = ["--store", r.w.store];
  const s = await r.claude("wiki", "search", "order", ...st); assert.equal(s.code, 0, s.stderr); assert.match(s.stdout, /Late fees/); assert.match(s.stderr, /more pages? (is|are) not shown to Claude Code\./);
  const j = await r.claude("wiki", "search", "order", ...st, "--json"); assert.doesNotThrow(() => JSON.parse(j.stdout), j.stdout.slice(0, 200)); const open = await r.claude("wiki", "read", "late-fees", ...st); assert.match(open.stdout, /five percent of the order/);
  const e = r.events().filter((x) => x.type === "client.answered"); assert.deepEqual([e[0].data.name, e[0].data.tool, e[0].data.command, e[0].data.about, e[0].data.held], [CLAUDE, "kiln", "wiki search", "factory:billing", true]); assert.doesNotMatch(JSON.stringify(e), /PLANTED|percent|margin/i); assert.ok(e[0].data.left >= 1); const got = e[0].data.served.pages as string[]; assert.ok(got.includes("late-fees")); assert.equal(new Set(got).size, got.length);
  await r.claude("notify", "set", "everything"); const one = await r.service.one(CLAUDE); assert.match(one.given.at(-1)!.got, /\. \d+ (was|were) left out$/); assert.deepEqual([one.given[0]!.state, one.given[0]!.asked, one.given[0]!.got], ["prepared", "prepared: changes which notices you get", "it waits for you"]);
}));

test("without the person's permission there is no answer, and it is noted that Claude Code asked", () => room(async (r) => {
  const st = ["--store", r.w.store], a = await r.claude("wiki", "search", "order", ...st); assert.equal(a.code, 3); assert.equal(a.stdout, ""); assert.match(a.stderr, /^Claude Code may not ask about billing\. The person can allow it in KILN under Models & policy, Other agents/);
  const e = r.events().at(-1); assert.deepEqual([e.type, e.data.name, e.data.command, e.data.why], ["client.refused", CLAUDE, "wiki search", "not allowed"]);
  const k = await r.claude("note", "promote", r.ids.note, ...st); assert.notEqual(k.code, 0); assert.match(k.stderr, /Nothing was done/); assert.equal((await r.claude("confirm", "--list")).code, 0, "what KILN prepared is no content of a factory");
  r.allow(CLAUDE, "elsewhere", ["space:shop"]); const other = await r.claude("wiki", "search", "order", ...st); assert.equal(other.code, 3); assert.equal(other.stdout, "");
  r.allow(CLAUDE, "elsewhere", ["factory:billing"]); const list = await r.claude("explore", "list"); assert.doesNotMatch(list.stdout, /shop/); assert.match(list.stderr, /1 factory or space is not shown to Claude Code/); const one = await r.claude("explore", "status", "shop"); assert.notEqual(one.code, 0); assert.equal(one.stdout, "");
  r.w.edit("factories/billing.yaml", "profile: hybrid", "profile: local-only"); const none = await r.claude("wiki", "search", "order", ...st); assert.equal(none.code, 3); assert.match(none.stderr, /works only on this machine/);
  const away = join(r.w.dir, "elsewhere"); mkdirSync(away); writeFileSync(join(away, "x"), ""); assert.notEqual((await r.claude("wiki", "search", "order", "--vault-path", away)).code, 0);
}));

test("the second net finds a sentence however it is laid out, leaves what is open, and says how much it took", () => {
  const c = new Curtain([]); c.close("# Margin\n\nThe margin on every order is nine percent, and nobody outside may know.\n\nAn order is paid within thirty days of its date.\n"); c.known("An order is paid within thirty days of its date."); c.name("Margin of all orders");
  const out = c.over("Seen:\n  | the MARGIN on every\n  | order is nine percent, **and nobody**\nAn order is paid within thirty days of its date.\nSee Margin of all orders, page 2\n"); assert.doesNotMatch(out, /nine|MARGIN|Margin of/); assert.match(out, /paid within thirty days/); assert.match(out, /^Seen:/); assert.ok(c.took >= 2);
  const j = new Curtain([]); j.close("The margin on every order is nine percent, and nobody outside may know."); assert.deepEqual(JSON.parse(j.over(JSON.stringify({ a: 1, b: ["The margin on every order is nine percent, and nobody outside may know."], c: "open" }))), { a: 1, b: ["(left out)"], c: "open" });
  const long = new Curtain([]); long.over("a line\n".repeat(400_000)); assert.equal(long.cut, true);
});

test("the guard of the plugin asks which files stay closed: a marked page, one drawn from it, one that a rule names, and a marked note", () => room(async (r) => {
  const at = (p: string): string => join(r.wiki, p), ask = (...f: string[]): Promise<Ran> => r.claude("agent", "may-open", ...f), [margin, drawn, customers, late, none] = await Promise.all([ask(at("pages/margin.md")), ask(at("pages/from-margin.md")), ask(at("pages/customers/list.md")), ask(at("pages/late-fees.md")), ask(join(r.w.dir, "nothing.md"))]);
  assert.deepEqual([margin!.code, drawn!.code, customers!.code, late!.code, none!.code], [3, 3, 3, 0, 0], all(margin!) + all(drawn!) + all(customers!) + all(late!));
}));
