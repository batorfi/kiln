// r34 T040 (research.md R6): the allowlist's second form. A file may reach other machines only by naming the setting that allows it and an existing test that proves it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkNetwork } from "#checks/network-lint.ts";

const WEB = "packages/bench/src/web.ts";
const OTHER = "packages/bench/src/other.ts";
const TEST = "packages/bench/tests/web.test.ts";
const CALL = 'import https from "node:https";\nexport const go = (h: string) => https.request({ host: h });\n';
const good = { path: WEB, reason: "r", egress: "policy", policy: "factories/<name>.yaml: egress.web", test: TEST };
function codes(entries: object[], extra: Record<string, string> = {}): string[] {
  const root = mkdtempSync(join(tmpdir(), "kiln-egress-"));
  try {
    for (const [p, text] of Object.entries({ [WEB]: CALL, [TEST]: "", ...extra })) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), text); }
    return [...new Set(checkNetwork({ kilnDir: root, allowlist: { schema: 1, entries } as never }).failures.map((f) => `${f.code} ${f.file}`))];
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
test("a complete entry passes", () => assert.deepEqual(codes([good]), []));
test("without a setting, or an existing test file, or with both forms, it is refused and opens nothing", () => {
  const refused = [`network-allowlist-invalid ${WEB}`, `network-import ${WEB}`, `network-call ${WEB}`];
  for (const bad of [{ policy: undefined }, { policy: "yes" }, { test: undefined }, { test: "packages/bench/tests/none.test.ts" }, { test: WEB }, { test: "packages/../packages/bench/tests/web.test.ts" }, { egress: "always" }, { loopbackOnly: true }]) {
    assert.deepEqual(codes([{ ...good, ...bad }]), refused, JSON.stringify(bad));
  }
});
test("it opens one file only: the same call in another file still fails, and so does a written-in address in this one", () => {
  assert.deepEqual(codes([good], { [OTHER]: CALL }), [`network-import ${OTHER}`, `network-call ${OTHER}`]);
  assert.deepEqual(codes([good], { [WEB]: `${CALL}export const home = "https://example.com/x";\n` }), [`network-nonloopback-url ${WEB}`]);
});
test("node:dns/promises is a network module too", () => assert.deepEqual(codes([good], { [OTHER]: 'import { lookup } from "node:dns/promises";\nexport default lookup;\n' }), [`network-import ${OTHER}`]));
