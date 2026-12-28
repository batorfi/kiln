// r56 T057 (FR-077, KNOW-4): Curators write in the factory's knowledge and everybody in the workshop's. One rule, in the terminal and through the service, and it says who may.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { commitLearningRecorded, commitLintFinding } from "#knowledge/store.ts";
import { ActError } from "../src/knowledge-acts.ts";
import { git, withActs, type ActRig } from "./support/acts.ts";

const WHO = /only a Curator writes in this factory.s knowledge: ana/, ben = "human@ben", ana = "human@ana";
const refused = async (what: string, run: () => Promise<unknown>): Promise<void> => { try { await run(); } catch (e) { assert.ok(e instanceof ActError, `${what}: ${(e as Error).stack}`); assert.equal(e.status, 403, `${what}: ${e.message}`); assert.match(e.message, WHO, what); assert.deepEqual(e.more.who, ["ana"], what); return; } assert.fail(`${what} was not refused`); };
const text = "# X\n\nwords\n", doc = (scope: "factory" | "workshop", name = "x") => ({ in: scope, name, text });
async function prepared(r: ActRig): Promise<string> { const o = doc("factory", "a"); await r.acts.ingest(o, (await r.acts.plan(o, ana)).digest, ana); const d = await r.done("factory:a"); await commitLintFinding(r.o.f.commands, "f-1", null, "odd", ana, { kind: "other" }); await commitLearningRecorded(r.o.f.commands, "l-1", "pages/about-a.md", "e1"); return d.unit!; }

test("in the factory's, every act of a person without the role is refused, on both ways, and changes nothing", () => withActs(async (r) => {
  const unit = await prepared(r), file = join(r.w.root, "x.md"); writeFileSync(file, text); const head = git(r.wiki, "rev-parse", "HEAD"), before = (await r.events()).length, sent = r.sent.length;
  await refused("plan", () => r.acts.plan(doc("factory"), ben)); await refused("ingest", () => r.acts.ingest(doc("factory"), "x", ben)); await refused("keep", () => r.acts.keep(doc("factory"), ben)); await refused("lint", () => r.acts.lint("factory", ben)); await refused("settle", () => r.acts.settle("f-1", ben)); await refused("link", () => r.acts.link({ finding: "f-1", digest: "x" }, ben)); await refused("links", () => r.acts.links(["f-1 x"], ben)); await refused("unlink", () => r.acts.unlink("f-1", ben));
  await refused("maturity", () => r.acts.maturity({ in: "factory", name: "about-a", to: "validated", against: "measurement:x" }, ben)); await refused("revert", async () => r.acts.revert("factory:a", (await r.acts.whatGoes("factory:a")).digest, ben)); await refused("source", () => r.acts.source("factory", "about-a", ben)); await refused("save", () => r.acts.save({ in: "factory", name: "y", text }, ben));
  const s = ["--store", r.w.storeDir, "--by", ben]; for (const a of [["ingest", "--source", file], ["lint"], ["revert", "--ingest", unit], ["maturity", "about-a", "--to", "validated", "--checked-against", "measurement:x"], ["findings", "--resolve", "f-1"], ["findings", "--link", "f-1"], ["findings", "--unlink", "f-1"]]) { const t = await r.run("wiki", ...a, ...s); assert.equal(t.code, 1, `${a[0]}: ${t.stdout}${t.stderr}`); assert.match(t.stdout, WHO, a[0]); }
  assert.equal(git(r.wiki, "rev-parse", "HEAD"), head); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.equal((await r.events()).length, before); assert.equal(r.sent.length, sent);
}));

test("in the workshop's, everybody writes, and their name is recorded", () => withActs(async (r) => {
  await prepared(r); const o = doc("workshop"); await r.acts.ingest(o, (await r.acts.plan(o, ben)).digest, ben); const d = await r.done("workshop:x"); assert.equal(d.state, "done", d.reason); assert.equal(d.by, ben);
  const s = await r.acts.save({ in: "workshop", name: "y", text }, ben); assert.match(git(r.shop, "log", "-1", "--format=%ae", s.commit), /human@ben/); await r.acts.maturity({ in: "workshop", name: "y", to: "validated", against: "measurement:x" }, ben); assert.equal((await r.done((await r.acts.lint("workshop", ben)).id)).state, "done");
  await r.acts.revert("workshop:x", (await r.acts.whatGoes("workshop:x")).digest, ben); assert.equal((await r.done((await r.acts.propose("l-1", ben)).id)).state, "done"); const q = ["--store", r.w.storeDir, "--by", ben, "--vault", "workshop"], t = await r.run("wiki", "lint", ...q); assert.equal(t.code, 0, t.stdout);
}));

test("who has the role in this factory is asked anew each time", () => withActs(async (r) => {
  await refused("before", () => r.acts.save({ in: "factory", name: "y", text }, ben)); writeFileSync(join(r.w.config, "workshop.yaml"), "name: w\nowner: human@ana\nroster:\n  - person: human@ben\n    roles: [Curator]\n"); assert.equal((await r.acts.save({ in: "factory", name: "y", text }, ben)).page, "pages/y.md");
}));
