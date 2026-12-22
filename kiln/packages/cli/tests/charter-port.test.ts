// r29 (T032, research.md R4): the real CharterApi reads THIS factory's repository, and only that.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeRealCharterPort } from "#cli/charter-port.ts";
import { charterTextAt } from "#director/roadmap/versions.ts";

test("reads the repository's own charter and design system, versions from front matter", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k29-charter-cli-"));
  try {
    const mem = join(dir, ".specify", "memory");
    mkdirSync(join(mem, "design-system"), { recursive: true });
    writeFileSync(join(mem, "experience-charter.md"), "---\nversion: 1.4.0\n---\n# Charter\n");
    writeFileSync(join(mem, "design-system", "design-system.md"), "---\nversion: 2.0.0 # bumped\n---\n# DS\n");
    const p = makeRealCharterPort(dir);
    assert.deepEqual(await p.charter(), { id: "experience-charter", version: "1.4.0", text: "---\nversion: 1.4.0\n---\n# Charter\n" });
    assert.deepEqual(await p.designSystem(), { id: "design-system", version: "2.0.0" });
    assert.match(charterTextAt(dir) ?? "", /# Charter/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a repository with no charter, or an unversioned one, reads null — never another repository's files", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k29-charter-cli-empty-"));
  try {
    const p = makeRealCharterPort(dir);
    assert.equal(await p.charter(), null);
    assert.equal(await p.designSystem(), null);
    mkdirSync(join(dir, ".specify", "memory"), { recursive: true });
    writeFileSync(join(dir, ".specify", "memory", "experience-charter.md"), "# no front matter\n");
    assert.equal(await p.charter(), null);
    assert.equal(charterTextAt(undefined), null);
    assert.equal(charterTextAt(join(dir, "nowhere")), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
