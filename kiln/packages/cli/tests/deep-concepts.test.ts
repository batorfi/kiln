// r67 T029, T030 (FR-025 to FR-028, SC-007): a completed research, and the concepts that rest on it. Suggested by KILN, approved by a person, and unknown to the workshop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { linkDocs, suggestLinks } from "#knowledge/concepts/suggest.ts";
import { pageView, type KnowledgeCtx } from "../src/knowledge-service.ts";
import { MODEL } from "./support/research.ts";
import { until } from "./support/concept.ts";
import { withDeep, type D } from "./support/deep.ts";

const RESEARCH = "research/how-apps-work-without-a-connection", LINE = "- Rests on [[how-apps-work-without-a-connection]]: The research compares the ways to do it.";
const said = (o: { kind?: string; here?: string; there?: string } = {}) => (told: string): string => (told.startsWith("Step 1") ? '{"pages": ["concept/docs/capture"]}' : JSON.stringify({ related: [{ page: "concept/docs/capture", kind: o.kind ?? "is the ground for", reason: "The research compares the ways to do it.", here: o.here ?? "The designs differ in what they keep", there: o.there ?? "can be brought back for 30 days" }] }));
const complete = async (x: D, name?: string): Promise<string> => { const id = await x.reviewed(), c = await x.s.completing(id, name); await x.s.complete(id, c.digest, name); return id; };
const looked = (x: D) => until(async () => { const { withReader } = await import("#durable/record/tools.ts"); return (await withReader(x.c.w.storeDir, (r) => r.docs<{ looked?: object }>("kiln.concept-link"))).some((d) => d.value.looked); });
const json = (r: { code: number | null; stdout: string; stderr: string }) => { assert.equal(r.code, 0, r.stdout + r.stderr); return JSON.parse(r.stdout); };

test("suggested once, shown with its one line, approved, and then each side leads to the other; the workshop knows nothing of it", { timeout: 90_000 }, () => withDeep(async (x) => {
  await complete(x); await looked(x);
  const [l] = await linkDocs(x.c.w.storeDir); assert.deepEqual([l!.conceptId, l!.page, l!.phrase, l!.state], ["capture", RESEARCH, "rests on", "open"]);
  const shown = json(await x.c.concept("links", "--json")).links[0]; assert.deepEqual([shown.line, shown.from, shown.version, shown.pageTitle], [LINE, 1, 2, "How apps work without a connection"]);
  assert.equal((await x.c.concept("links", "--approve", "1", "--digest", "0123456789ab")).code, 1);
  json(await x.c.concept("links", "--approve", "1", "--digest", shown.digest, "--json"));
  assert.ok(readFileSync(join(x.vault, "pages/concept/docs/capture.md"), "utf8").includes(LINE)); assert.deepEqual(json(await x.c.concept("links", "--json")).links, []);
  const ctx = { bases: [{ scope: "factory", path: x.vault }, { scope: "workshop", path: x.shop }], findings: async () => null } as unknown as KnowledgeCtx, page = (await pageView(ctx, "workshop", RESEARCH))!;
  assert.deepEqual(page.concepts, [{ name: "capture", title: "Capture", version: 2 }]); assert.match(page.meaning!.title, /what it means for alpha/); assert.match(JSON.stringify(page.meaning!.parts), /names no size/); assert.doesNotMatch(JSON.stringify(page.parts), /names no size/);
  const shop = readdirSync(x.shop, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.includes(".git")).map((e) => readFileSync(join(e.parentPath, e.name), "utf8")).join("\n"); assert.doesNotMatch(shop, /capture/i);
}, { linker: said() }));

test("turned down it stays away, also when KILN looks again; a person brings it back", { timeout: 90_000 }, () => withDeep(async (x) => {
  await complete(x); await looked(x); json(await x.c.concept("links", "--turn-down", "1", "--json"));
  const d = { f: x.c.live.f, vaults: { factory: x.vault, workshop: x.shop }, storeDir: x.c.w.storeDir, model: () => MODEL }; assert.equal(await suggestLinks(d, RESEARCH, "again-1"), 0);
  assert.equal((await linkDocs(x.c.w.storeDir))[0]!.state, "turned-down"); assert.equal((await x.c.concept("links", "--approve", "1")).code, 1);
  json(await x.c.concept("links", "--bring-back", "1", "--json")); assert.equal(json(await x.c.concept("links", "--json")).links.length, 1);
  json(await x.c.concept("start", "capture", "--json")); const [w] = json(await x.c.concept("links", "--json")).links; assert.match(w.waits, /you are writing version 2/); assert.equal(w.line, undefined); assert.equal((await x.c.concept("links", "--approve", "1", "--digest", "0123456789ab")).code, 1);
  await x.s.takeBack(x.s.list()[0]!.id); assert.deepEqual(json(await x.c.concept("links", "--json")).links, [], "a research that was taken back");
}, { linker: said() }));

test("a quote that is in neither page counts for nothing, and a restricted concept is not told to a model elsewhere", { timeout: 90_000 }, () => withDeep(async (x) => {
  await complete(x); await looked(x); assert.deepEqual(await linkDocs(x.c.w.storeDir), []);
  const page = join(x.vault, "pages/concept/docs/capture.md"); writeFileSync(page, readFileSync(page, "utf8").replace("---\n", "---\nrestricted: true\n")); const before = x.asked.length;
  const d = { f: x.c.live.f, vaults: { factory: x.vault, workshop: x.shop }, storeDir: x.c.w.storeDir, model: () => MODEL }, sent = () => x.asked.slice(before).map((a) => a.i.brief ?? "").filter((b) => !/<page-\w+ name="[^"]*-for-this-factory">/.test(b)).join("\n"); // the look at the factory's own page may still run, with a model on this machine
  await suggestLinks(d, RESEARCH, "again-2", undefined, () => "remote"); assert.match(sent(), /Inspections stop/, "the open ones are asked about"); assert.doesNotMatch(sent(), /30 days|docs\/capture/);
  await suggestLinks(d, RESEARCH, "again-3"); assert.match(sent(), /30 days/, "a model on this machine may read it");
}, { linker: said({ there: "words that stand nowhere here" }) }));
