// r60 T024–T026, T035 (FR-020 to FR-026, FR-081, SC-003, SC-004): the code as it is, through the real command line: in a factory with a scripted model, and in an explore space without one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import type { TurnInput } from "#durable/types.ts";
import { scan } from "../../explore/src/serve.ts";
import { gitIn, SHOP, withWorld } from "../../explore/tests/support/world.ts";
import { commitAll, put } from "../../scan/tests/support/repo.ts";
import { makeRealLabelsPort } from "../src/labels-port.ts";
import { json, kiln, type Ran } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

const ok = (r: Ran): Ran => { assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
const digestIn = (r: Ran): string => /--digest ([0-9a-f]+)/.exec(r.stdout)![1];
const n = (brief: string, part: string): number => Number(/^\[S(\d+)\]/.exec(brief.split(/(?=^\[S\d+\] )/m).find((t) => t.startsWith("[S") && t.includes(part)) ?? "")?.[1] ?? 0);
const answers = (b: string): object => /For each module in the list/.test(b)
  ? { answer: "", claims: [{ module: "orders", text: "Adds up what an order costs.", label: "measured", source: n(b, "function total"), quote: "export function total(lines) {" }] }
  : /Say which words/.test(b) ? { answer: "", claims: [{ term: "Line", text: "One thing in an order, with how many of it.", source: n(b, "l.count > 0"), quote: "if (l.count > 0) {" }, { term: "Ghost", text: "Nothing.", source: 1, quote: "no such words here" }] }
  : { answer: "", claims: [{ about: "purpose", text: "It adds up an order.", source: n(b, "function total"), quote: "export function total(lines) {" }] };

interface F { w: World; seen: TurnInput[]; c(...args: string[]): Promise<Ran>; scanIt(): Promise<void>; opened<T>(run: () => Promise<T>): Promise<T>; wiki: string }
async function factory(run: (f: F) => Promise<void>): Promise<void> {
  const w = makeWorld(), seen: TurnInput[] = [], wiki = join(w.root, "wiki");
  put(w.repo, SHOP); commitAll(w.repo, "shop");
  const c = (...args: string[]): Promise<Ran> => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config, "--factory", "alpha", "--vault-path", wiki]);
  try {
    await run({
      w, seen, wiki, c,
      scanIt: async () => { ok(await kiln(["scan", "start", "--store", w.storeDir, "--repo-path", w.repo, "--vault-path", wiki, "--config-dir", join(w.root, "no-config"), "--factory-id", "alpha", "--model", "none"], {}, 60_000)); },
      opened: async (use) => { const o = await openResearch(w, (i) => { seen.push(i); return reply(i, [JSON.stringify(answers(i.brief!))]); }); try { return await use(); } finally { await o.close(); } },
    });
  } finally { w.remove(); }
}

test("a factory's code: measured without a model; with one, areas and words; corrected, approved, and read again after a change, with the person's words kept", () => factory(async (f) => {
  assert.match((await f.c("as-is", "--measured-only")).stderr, /has not scanned its code yet/);
  await f.scanIt();
  const status = gitIn(f.w.repo, "status", "--porcelain"), head = gitIn(f.w.repo, "rev-parse", "HEAD");
  assert.match((await f.c("as-is")).stderr, /not running[\s\S]*--measured-only/);
  assert.match((await f.c("start", "as-is-map")).stderr, /which KILN reads for you/);
  await f.opened(async () => {
    const first = ok(await f.c("as-is"));
    assert.match(first.stdout, /Reading parts of \d+ files of commit[\s\S]*concept-maker, which runs on gemma-test, on this machine/);
    assert.match(first.stdout, /as-is-map: a draft of \d+ measured sentences and 1 that a model inferred[\s\S]*as-is-vocabulary: a draft of 0 measured sentences and 1[\s\S]*1 statement had no place/);
    assert.ok(f.seen.every((i) => i.role === "concept-maker"));
    assert.match((await f.c("as-is")).stderr, /you have a draft of "as-is-map" already/);
    const shown = json(await f.c("show", "as-is-map", "--json")), prices = shown.ideas.find((i: { text: string }) => i.text.startsWith("`prices` is the folder"));
    assert.ok(shown.ideas.every((i: { origins: { kind: string; label: string }[]; citations: object[] }) => i.origins[0].kind === "code" && i.citations.length > 0));
    assert.match(ok(await f.c("correct", "as-is-map", prices.id, "--with", "Prices belong to the finance team.")).stdout, /will not offer that one again/);
    ok(await f.c("approve", "as-is-map", "--digest", digestIn(ok(await f.c("check", "as-is-map")))));
    const page = readFileSync(join(f.wiki, "pages/concept/as-is/as-is-map.md"), "utf8");
    assert.match(page, /view: as-is\ncommit: [0-9a-f]{12}\n/);
    assert.match(page, /from you \(zsolt\), in place of "`prices` is the folder/);
    assert.match(page, /read from the code, inferred, accepted by zsolt \| concept-maker, accepted by zsolt \| packages\/orders\/index\.js:2, at/);

    const area = ok(await f.c("as-is", "--area", "orders"));
    assert.match(area.stdout, /as-is-orders: a draft/);
    ok(await f.c("start", "ordering", "--departs-from", "as-is-map", "--experience"));
    assert.match((await f.c("start", "other", "--departs-from", "vision")).stderr, /not an approved page of how the product is/);
    assert.match(ok(await f.c("list")).stdout, /as-is-map +approved, version 1 +as it is[\s\S]*ordering +draft, yours alone +as it should be/);
  });
  ok(await f.c("drop", "as-is-vocabulary", "--draft"));
  assert.match(ok(await f.c("as-is", "--measured-only")).stdout, /as-is-map: version 1 still says what the code shows/);
  assert.deepEqual([gitIn(f.w.repo, "status", "--porcelain"), gitIn(f.w.repo, "rev-parse", "HEAD")], [status, head], "the repository is as it was");

  put(f.w.repo, { "packages/shipping/package.json": '{ "name": "shipping", "main": "index.js" }\n', "packages/shipping/index.js": 'import { price } from "prices";\nexport const ship = () => price("box");\n' });
  commitAll(f.w.repo, "shipping");
  await f.scanIt();
  put(f.w.repo, { "packages/orders/index.js": SHOP["packages/orders/index.js"].toString().replace("total(lines)", "total(lines, tax)") }); commitAll(f.w.repo, "tax");
  await f.scanIt();
  const inferred = json(await f.c("show", "as-is-map", "--approved", "--json"));
  assert.deepEqual([inferred.view, inferred.changed, inferred.cannotTell], ["as-is", ["i1"], []], "the page is as it was, and says whose code has gone on");
  assert.match(ok(await f.c("list")).stdout, /as-is-map .*as it is .*the code behind i1 has changed since/);
  assert.equal((await makeRealLabelsPort(f.wiki, f.w.repo).describe(["pages/concept/as-is/as-is-map.md"]))["pages/concept/as-is/as-is-map.md"], "factory-produced, human research · decided · as it is; the code behind i1 has changed since");
  assert.match(ok(await f.c("as-is", "--measured-only")).stdout, /as-is-map: \d suggestions for version 2\. The page is as it was/);
  const next = ok(await f.c("show", "as-is-map")).stdout;
  assert.match(next, /Prices belong to the finance team\./);
  assert.match(next, /add under "Building blocks":\n  \+ - `shipping` is the folder[^\n]*\n  read from the code, measured: packages\/shipping\/package\.json:1\n  why: New since/);
  assert.doesNotMatch(next.split("── suggestions")[1], /`prices` is the folder/);
  ok(await f.c("accept", "as-is-map", "--all"));
  ok(await f.c("approve", "as-is-map", "--digest", digestIn(ok(await f.c("check", "as-is-map")))));
  assert.match(readFileSync(join(f.wiki, "pages/concept/as-is/as-is-map.md"), "utf8"), /version: 2\n[\s\S]*Prices belong to the finance team\.[\s\S]*`shipping` is the folder/);
  const approvals = (await showRecord(f.w.storeDir)).filter((e) => e.type === "concept.approved");
  assert.ok((approvals[0].data as { ideas: { readFromCode: number } }).ideas.readFromCode > 0);
}));

test("a model in the cloud gets nothing before a yes, and a secret never", () => factory(async (f) => {
  put(f.w.repo, { "packages/orders/key.js": 'export const API_TOKEN = "zebra-9f8e7d6c5b4a39281706f5e4d3c2b1a0";\n' }); commitAll(f.w.repo, "key");
  await f.scanIt();
  writeFileSync(join(f.w.config, "providers/local.yaml"), "id: local\nlocality: remote\nkind: openai\nendpoint: https://models.example\n");
  writeFileSync(join(f.w.config, "factories/alpha.yaml"), "name: alpha\nprofile: hybrid\negress:\n  categories: [source, spec, design]\n  web: { allow: false }\n");
  const hybrid = readFileSync(join(f.w.config, "factories/alpha.yaml"), "utf8");
  await f.opened(async () => {
    writeFileSync(join(f.w.config, "factories/alpha.yaml"), "name: alpha\nprofile: local-only\n");
    const never = await f.c("as-is", "--yes");
    assert.match(never.stderr, /"alpha" is local-only: nothing leaves this machine[\s\S]*--measured-only/);
    assert.doesNotMatch(never.stdout + never.stderr, /To do it, run it again/);
    writeFileSync(join(f.w.config, "factories/alpha.yaml"), hybrid);
    const asked = await f.c("as-is");
    assert.equal(asked.code, 1, asked.stdout + asked.stderr);
    assert.match(asked.stdout, /This would send parts of \d+ files[\s\S]*in the cloud[\s\S]*Nothing was sent[\s\S]*packages\/orders\/index\.js[\s\S]*--yes/);
    assert.equal(f.seen.length, 0);
    ok(await f.c("as-is", "--yes"));
    assert.ok(f.seen.length > 0 && !f.seen.some((i) => i.brief!.includes("zebra-9f8e")));
  });
}));

test("in an explore space: drafted, corrected, not approved; and the drafts are private", () => withWorld(SHOP, async (w) => {
  await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const c = (...args: string[]): Promise<Ran> => kiln(["concept", ...args, "--from-space", "shop", "--host-dir", w.home.hostDir, "--config-dir", join(w.root, "no-config"), "--by", "ana"]);
  assert.match(ok(await c("as-is", "--measured-only")).stdout, /as-is-map: a draft[\s\S]*Approving needs a factory; your drafts go with the space: kiln init --from-space shop/);
  assert.match(ok(await c("correct", "as-is-map", "i1", "--with", "Orders is what we sell with.")).stdout, /i1 {2}Orders is what we sell with\./);
  const review = ok(await c("check", "as-is-map"));
  assert.match((await c("approve", "as-is-map", "--digest", digestIn(review))).stderr, /is an explore space: a page is shared and approved in a factory/);
  assert.match((await c("say", "as-is-map", "hello")).stderr, /needs a factory/);
  assert.equal(gitIn(w.repo, "status", "--porcelain"), "");
}));
