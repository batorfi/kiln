// `packages/knowledge/src/code.ts` (r24 T028): against T008's REAL, throwaway git fixture — never mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contentAt, currentCommit, currentContentAt, excerptAt, touchedFilesBetween } from "#knowledge/code.ts";
import { withGitFixture } from "./support/git-fixture.ts";

test("contentAt at an older commit differs from currentContentAt after a later commit touches the same path", () =>
  withGitFixture(async (fx) => {
    const older = await contentAt(fx.root, fx.firstCommit, fx.path);
    const current = await currentContentAt(fx.root, fx.path);
    assert.ok(older);
    assert.ok(current);
    assert.notEqual(older, current);
    assert.match(older!, /return 1;/);
    assert.match(current!, /return 2; \/\/ changed/);
  }));

test("contentAt returns null for a path that did not exist at the given commit", () =>
  withGitFixture(async (fx) => {
    assert.equal(await contentAt(fx.root, fx.firstCommit, "src/does-not-exist.ts"), null);
  }));

test("currentCommit matches the fixture's own second (HEAD) commit", () =>
  withGitFixture(async (fx) => {
    assert.equal(await currentCommit(fx.root), fx.secondCommit);
  }));

test("touchedFilesBetween finds a path touched inside the window, and nothing outside it", () =>
  withGitFixture(async (fx) => {
    const now = Date.now();
    assert.deepEqual(await touchedFilesBetween(fx.root, now - 60_000, now + 60_000), [fx.path]);
    assert.deepEqual(await touchedFilesBetween(fx.root, now - 90_000_000, now - 60_000_001), []);
  }));

test("excerptAt labels the exact line range it returns, never more than maxLines", () =>
  withGitFixture(async (fx) => {
    const excerpt = await excerptAt(fx.root, fx.secondCommit, fx.path, 1, 2);
    assert.ok(excerpt);
    assert.equal(excerpt!.firstLine, 1);
    assert.equal(excerpt!.lastLine, 2);
    assert.equal(excerpt!.text, "export function lane() {\n  return 2; // changed");
  }));
