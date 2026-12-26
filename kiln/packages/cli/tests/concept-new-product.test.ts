// r59 T035, T037, T038 (FR-044, FR-060, FR-062, FR-063, FR-065): what a new product goes through before its first roadmap, by the command line and without a model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { writeSetupState } from "#record/config/read.ts";
import { createFirstFactory, createKilnHome } from "#server/setup/registry.ts";
import { json, kiln, type Ran } from "./support/kiln.ts";

const VISION = `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one sentence:** Inspections go on anywhere.\n`;
const BRIEF = BRIEF_HEADINGS.map((h) => `## ${h}\n\n${h} text.\n`).join("\n");
const PRD = "# Product requirements\n\n## Goals\n\n- No inspection waits, as the [[vision]] says.\n\n## Requirements\n\n- **CAP** (Must) Records without a signal.\n- **CAP** (Should) Keeps photos.\n\n**In one sentence:** What it must do.\n";

interface Shop { dir: string; store: string; wiki: string; c(...args: string[]): Promise<Ran>; brief(...args: string[]): Promise<Ran>; init(): Promise<Ran>; file(name: string, text: string): string; types(): Promise<string[]> }
async function withShop(kind: "new-empty" | "local-clone", run: (s: Shop) => Promise<void>): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k59new-")));
  const config = join(root, "kiln.config");
  const file = (name: string, text: string): string => { const p = join(root, name); writeFileSync(p, text); return p; };
  try {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(config);
    const home = createKilnHome({ configDir: config, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "human@zsolt" });
    let source = "";
    if (kind === "local-clone") {
      source = join(root, "old");
      mkdirSync(source);
      const { repository } = await import("../../bench/tests/support/notes.ts");
      repository(source, { "a.txt": "a\n" });
    }
    const factory = await createFirstFactory({ home, repoSource: { kind, pathOrUrl: source }, profile: "local-only", name: "Alpha", actor: "human@zsolt", checkedModels: [] });
    writeSetupState(config, { version: 1, steps: { first_factory: { status: "done", choices: { factory, constitution: { approved: false } } } } } as never);
    const place = ["--store", factory.storePath, "--config-dir", config, "--host-dir", join(root, "host"), "--factory", factory.factoryId, "--vault-path", factory.wikiPath];
    await run({
      dir: root, store: factory.storePath, wiki: factory.wikiPath, file, c: (...a) => kiln(["concept", ...a, ...place]), init: () => kiln(["init", "--config-dir", config, "--host-dir", join(root, "host"), "--step", "first_roadmap"]),
      brief: (...a) => kiln(["brief", ...a, "--store", factory.storePath, "--vault-path", factory.wikiPath, "--config-dir", config, "--by", "zsolt"]), types: async () => (await showRecord(factory.storePath)).map((e) => e.type).filter((t) => /^(brief|prd|concept\.approved)/.test(t)),
    });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const ok = (r: Ran): Ran => { assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
const approve = async (s: Shop, name: string, ...more: string[]): Promise<void> => { const r = ok(await s.c("check", name, ...more)); ok(await s.c("approve", name, "--digest", /--digest ([0-9a-f]+)/.exec(r.stdout)![1], ...more)); };

test("setup stops before the first roadmap and names what is missing, until the PRD is approved; the PRD's numbers come from KILN", () => withShop("new-empty", async (s) => {
  const first = await s.init();
  assert.equal(first.code, 1);
  assert.match(first.stderr, /^next: say what the product is[\s\S]*the vision, the product brief, the PRD[\s\S]*kiln concept start vision --store/);
  assert.match(ok(await s.c("list")).stdout, /Still needed before the first feature: vision, brief, prd/);
  assert.match((await s.c("decline")).stderr, /cannot be declined/);

  ok(await s.c("start", "vision", "--from", s.file("v.md", VISION)));
  await approve(s, "vision");
  // the brief by r29's command counts, and nobody is asked for it again
  ok(await s.brief("approve", "--file", s.file("b.md", BRIEF), "--interface", "false"));
  assert.match(ok(await s.c("list")).stdout, /brief +approved, version 1[\s\S]*Still needed before the first feature: prd/);
  // and the next version by the other one
  const next = json(await s.c("start", "brief", "--json"));
  writeFileSync(next.path, readFileSync(next.path, "utf8").replace("Users text", "Inspectors"));
  await approve(s, "brief", "--interface", "false");
  ok(await s.brief("approve", "--file", s.file("b3.md", BRIEF.replace("Users text", "Inspectors and their office")), "--interface", "false"));

  ok(await s.c("start", "prd", "--from", s.file("p.md", PRD)));
  const checked = ok(await s.c("check", "prd"));
  assert.match(checked.stdout, /\*\*CAP-1\*\* \(Must\) Records[\s\S]*\*\*CAP-2\*\* \(Should\)[\s\S]*Requirements: added: CAP-1, CAP-2/);
  assert.match(checked.stdout, /CAP-1 is linked to no concept/);
  await approve(s, "prd");
  assert.doesNotMatch(ok(await s.c("list")).stdout, /Still needed/);
  assert.deepEqual(await s.types(), ["concept.approved", "concept.approved", "brief.approved", "concept.approved", "brief.approved", "concept.approved", "brief.approved", "concept.approved", "prd.approved"]);
  assert.match((await s.init()).stderr, /the constitution must be approved/);
}));

test("vision and brief on one page: one approval for both, and later changes are made there", () => withShop("new-empty", async (s) => {
  const both = VISION.replace("\n**In one", `\n${BRIEF}\n**In one`);
  const started = json(await s.c("start", "vision", "--with-brief", "--json"));
  writeFileSync(started.path, VISION);
  assert.match((await s.c("check", "vision", "--interface", "true")).stdout, /the product brief needs a section "Problem"/);
  writeFileSync(started.path, both);
  await approve(s, "vision", "--interface", "true");
  assert.match(ok(await s.c("list")).stdout, /brief +approved, version 1.*\(on the vision's page\)[\s\S]*Still needed before the first feature: prd/);
  assert.match(ok(await s.brief("show")).stdout, /Problem text/);
  assert.match((await s.c("start", "brief")).stderr, /the brief stands on the vision's page/);
  assert.match((await s.brief("approve", "--file", s.file("b.md", BRIEF), "--interface", "true")).stderr, /stands on the vision's page/);
  // the next version still holds both, without being told
  const next = json(await s.c("start", "vision", "--json"));
  writeFileSync(next.path, readFileSync(next.path, "utf8").replace("Users text", "Inspectors"));
  await approve(s, "vision", "--interface", "true");
  assert.match(ok(await s.c("list")).stdout, /brief +approved, version 2/);
}));

test("an import is a draft with its ids; an existing codebase is not held up, and can decline the offer", () => withShop("local-clone", async (s) => {
  assert.doesNotMatch((await s.init()).stderr, /^next:/);
  assert.doesNotMatch(ok(await s.c("list")).stdout, /Still needed/);
  const r = ok(await s.c("import", s.file("old.md", "# Old PRD\n\n- **PAY-3** Pays (Must)\n- **PAY-3** Pays back (Should)\n"), "--as", "prd"));
  assert.match(r.stdout, /Nothing is approved[\s\S]*keep their id: PAY-3\n.*new number: PAY-3 → PAY-4/);
  assert.match(ok(await s.c("show", "prd")).stdout, /imported from old\.md, reviewed by zsolt/);
  assert.match((await s.c("import", join(s.dir, "old.md"), "--as", "prd")).stderr, /you have a draft of "prd" already/);
  assert.equal((await s.c("import", join(s.dir, "old.md"))).code, 2);
  assert.deepEqual(await s.types(), []);
  ok(await s.c("decline"));
}));
