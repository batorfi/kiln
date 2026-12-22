// r31 (BROWN-3, data-model.md §1): a path matching a territory glob is inside; one that doesn't is outside;
// `undefined` territory means nothing is outside (FR-015).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPathOutsideTerritory } from "#durable/tasks/territory.ts";

test("undefined territory means unrestricted", () => {
  assert.equal(isPathOutsideTerritory(undefined, "anything/at/all.ts"), false);
});

test("a path matching a territory glob is inside", () => {
  assert.equal(isPathOutsideTerritory(["services/billing/**"], "services/billing/invoice.ts"), false);
});

test("a path not matching any territory glob is outside", () => {
  assert.equal(isPathOutsideTerritory(["services/billing/**"], "services/auth/login.ts"), true);
});

test("an empty territory means everything is outside", () => {
  assert.equal(isPathOutsideTerritory([], "services/billing/invoice.ts"), true);
});

test("a leading slash on the checked path is tolerated", () => {
  assert.equal(isPathOutsideTerritory(["services/billing/**"], "/services/billing/invoice.ts"), false);
});
