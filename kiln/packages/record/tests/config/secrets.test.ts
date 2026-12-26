// `record/src/config/secrets.ts` (r17, T012): the heuristic secret scan — each shape caught, legitimate
// references never flagged, and the matched value itself never appears in the result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { findSecretLike } from "#record/config/secrets.ts";

test("a credentials/password/token/api_key/secret key with a raw value is caught", () => {
  assert.equal(findSecretLike("api_key: sk-abcdefghijklmnopqrstuvwxyz1234567890")?.pattern, "secret-key");
  assert.equal(findSecretLike("password: hunter2-but-longer-than-it-looks")?.pattern, "secret-key");
  assert.equal(findSecretLike("token: abcdefghij")?.pattern, "secret-key");
});

test("the legitimate reference forms are never flagged", () => {
  assert.equal(findSecretLike("credentials: keychain:my-ollama-token"), null);
  assert.equal(findSecretLike("api_key: ${OLLAMA_API_KEY}"), null);
  assert.equal(findSecretLike("type: ollama\nendpoint: http://127.0.0.1:11434\ncredentials: keychain:local"), null);
});

test("an environment variable's name is a reference; a key written in its place, bare or after env:, is not (r59)", () => {
  assert.equal(findSecretLike("search:\n  credentials: env:PARALLEL_API_KEY"), null);
  for (const v of ["PARALLEL_API_KEY", "env:sk-abcdefghijklmnopqrstuvwxyz", "env:", "env:two words", "env:NAME abc123"]) assert.equal(findSecretLike(`credentials: ${v}`)?.pattern, "secret-key", v);
});

test("a vendor key prefix is caught even with no suggestive key name", () => {
  assert.equal(findSecretLike("note: sk-abcdefghij1234567890")?.pattern, "vendor-key-prefix");
  assert.equal(findSecretLike("x: ghp_abcdefghijklmnopqrstuvwx")?.pattern, "vendor-key-prefix");
});

test("a long base64/hex-looking token assigned to any key is caught", () => {
  assert.equal(findSecretLike("fingerprint: " + "a".repeat(40))?.pattern, "long-token-value");
});

test("the match names only the line, never the secret's own value", () => {
  const text = "role: worker\napi_key: sk-abcdefghijklmnopqrstuvwxyz1234567890\nversion: 1";
  const m = findSecretLike(text);
  assert.deepEqual(m, { pattern: "secret-key", line: 2 });
  assert.ok(!JSON.stringify(m).includes("sk-abcdefghijklmnopqrstuvwxyz1234567890"));
});

test("the secret-material fixture (T007) is caught; the valid fixture's provider file is not", () => {
  const bad = fileURLToPath(new URL("../../../../fixtures/kiln.config-invalid/secret-material/providers/ollama-local.yaml", import.meta.url));
  assert.ok(findSecretLike(readFileSync(bad, "utf8")) !== null);
  const good = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid/providers/ollama-local.yaml", import.meta.url));
  assert.equal(findSecretLike(readFileSync(good, "utf8")), null);
});

test("the keys of today, with a family between hyphens, are found in running text, and ordinary words with hyphens are not (r63 T048)", () => {
  for (const family of ["sk-ant-api03", "sk-or-v1", "sk-proj", "sk-svcacct", "sk-admin"]) assert.equal(findSecretLike(`first\nuse ${family}-${"FAKE1234_".repeat(4)} here`)?.line, 2, family);
  assert.ok(findSecretLike(`use github_pat_${"FAKE1234".repeat(4)} here`));
  for (const text of ["the task-or-the-longest-of-all-steps goes on", "sk-or not", "an sk-learn-like-library-for-the-shop", "risk-proj-abcdefghijklmnopqrst"]) assert.equal(findSecretLike(text), null, text);
});
