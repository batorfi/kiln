// r56 T009 (FR-017, SC-009): `kiln wiki search`, as a person runs it: no running factory, no model, no file changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openKnowledge, search } from "../src/knowledge-service.ts";
import { put } from "../../knowledge/tests/support/vaults.ts";
import { kiln, json } from "./support/kiln.ts";
import { withKnowledge } from "./support/knowledge.ts";

const print = (dir: string): string => createHash("sha256").update(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map((p) => `${p}\0${readFileSync(p, "latin1")}`).join("\0")).digest("hex");

test("the same hits as the service, in the same order, with flags; and nothing is written", () => withKnowledge(async (v) => {
  const at = ["--store", v.store, "--host-dir", v.host], before = print(v.dir);
  const all = await kiln(["wiki", "search", "retry", "--json", ...at]); assert.equal(all.code, 0, all.stderr);
  const mine = await search(openKnowledge({ store: v.store, hostDir: v.host }), "retry");
  assert.deepEqual(json(all), JSON.parse(JSON.stringify(mine))); assert.ok(mine.total >= 5);
  const [text, one, none] = await Promise.all([kiln(["wiki", "search", "Supplier", "contract", ...at]), kiln(["wiki", "search", "retry", "--vault", "team", "--json", ...at]), kiln(["wiki", "search", "chargeback", ...at])]);
  assert.match(text.stdout, /^Supplier contract {2}\(this factory, contract\)\n {2}Restricted \(it is marked so\)/); assert.deepEqual(json(one).hits.map((h: { scope: string }) => h.scope), ["team"]);
  assert.equal(none.code, 0); assert.match(none.stdout, /^No page has "chargeback"\./);
  assert.equal(print(v.dir), before);
}));

test("wrong use is 2, a knowledge base that is not here is 1", () => withKnowledge(async (v) => {
  const run = (...a: string[]) => kiln(["wiki", "search", ...a, "--store", v.store, "--host-dir", v.host]).then((r) => r.code);
  assert.deepEqual(await Promise.all([run(), run("a", "--vault", "moon"), run("a", "--colour", "red"), run("a", "--vault", "team")]), [2, 2, 2, 1]);
}, { team: false }));

test("a page cannot send signs to the terminal", () => withKnowledge(async (v) => {
  put(v.workshop, { "pages/esc.md": "# Walrus \u001b[31mred\u001b]0;owned\u0007\n\nwalrus \u202egnp\n" });
  const r = await kiln(["wiki", "search", "walrus", "--store", v.store, "--host-dir", v.host]); assert.equal(r.code, 0); assert.doesNotMatch(r.stdout, /[\u001b\u0007\u202e]/); assert.match(r.stdout, /Walrus/);
}));
