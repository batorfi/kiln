// r31 (BROWN-5, data-model.md §4): `CODEOWNERS`' own precedence — the LAST matching rule in file order wins;
// a path matching no rule returns no owners. Moved here from workshop/tests (the source moved to contracts,
// since the parse/match logic is pure and belongs beside glob.ts, not behind a boundary durable cannot cross).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ownersFor, parseCodeowners } from "#contracts/codeowners.ts";

const TEXT = `
# comment, skipped
*.ts @default-team
services/billing/** @billing-team @billing-lead
services/billing/legacy/** @legacy-owner
`;

test("the last matching rule wins, not the first", () => {
  const rules = parseCodeowners(TEXT);
  assert.deepEqual(ownersFor(rules, "services/billing/invoice.ts"), ["@billing-team", "@billing-lead"]);
  assert.deepEqual(ownersFor(rules, "services/billing/legacy/old.ts"), ["@legacy-owner"]);
});

test("a path matching no rule at all returns no owners", () => {
  const rules = parseCodeowners("services/billing/** @billing-team\n");
  assert.deepEqual(ownersFor(rules, "services/auth/login.go"), []);
});

test("comments and blank lines are skipped", () => {
  const rules = parseCodeowners("\n# nothing here\n\n*.md @docs-team\n");
  assert.equal(rules.length, 1);
  assert.deepEqual(ownersFor(rules, "README.md"), ["@docs-team"]);
});
