// r43 T031 (FR-008, FR-018): screens, colours and components found in the code are shown as a draft for an experience charter and a design system. Nothing in a space approves them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { scan } from "../src/serve.ts";
import { SHOP, withWorld } from "./support/world.ts";

const PAGE = "pages/codebase/Screens and design.md";
const SCREENS = { "web/package.json": '{ "name": "web" }\n', "web/src/routes/orders/index.tsx": "export default function Orders() { return null; }\n", "web/src/screens/Checkout.tsx": "export const Checkout = () => null;\n", "web/src/components/Button.tsx": "export const Button = () => null;\n", "web/tailwind.config.js": "module.exports = {};\n" };

test("what was found is a draft in the knowledge base, each line labelled, and no approval of it exists", () => withWorld({ ...SHOP, ...SCREENS }, async (w) => {
  const s = await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const page = readFileSync(join(s.knowledge, PAGE), "utf8");
  assert.match(page, /\*\*Draft\.\*\* Found in the code, and approved by nobody/);
  for (const what of ["/orders", "Checkout", "Button", "tailwind"]) assert.match(page, new RegExp(what));
  const found = page.split("\n").filter((l) => /^- (screen|route|flow|token|component) /.test(l));
  assert.ok(found.length >= 4 && found.every((l) => /\[(measured|inferred)\]$/.test(l)));
  assert.deepEqual((await showRecord(s.store)).filter((e) => /^(gate|charter|design|approval|feature)/.test(e.type)), []);
  assert.deepEqual(await withReader(s.store, (r) => r.docs("kiln.gate")), []);
}));

test("code without screens has no such page", () => withWorld(SHOP, async (w) => {
  const s = await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  assert.equal(existsSync(join(s.knowledge, PAGE)), false);
}));
