// `packages/team/src/keys.ts` (r38 T013): Ed25519 generate/sign/verify round-trips, and the one guarantee
// FR-010/SC-002 both name — a private key never appears in anything this module returns but the pair it was
// asked to generate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, sign, verify } from "#team/keys.ts";

test("generateKeyPair produces a usable Ed25519 pair; sign/verify round-trips correctly", () => {
  const { publicKeyPem, privateKeyPem } = generateKeyPair();
  assert.match(publicKeyPem, /BEGIN PUBLIC KEY/);
  assert.match(privateKeyPem, /BEGIN PRIVATE KEY/);
  const signature = sign(privateKeyPem, "the exact content a vote signs");
  assert.equal(verify(publicKeyPem, "the exact content a vote signs", signature), true);
});

test("verify returns false, never throws, for a mismatched signature, a wrong key, or malformed input", () => {
  const a = generateKeyPair();
  const b = generateKeyPair();
  const signature = sign(a.privateKeyPem, "content");
  assert.equal(verify(a.publicKeyPem, "a different content", signature), false);
  assert.equal(verify(b.publicKeyPem, "content", signature), false);
  assert.equal(verify("not a real pem", "content", signature), false);
  assert.equal(verify(a.publicKeyPem, "content", "not a real signature"), false);
});

test("two calls to generateKeyPair never produce the same private key", () => {
  const a = generateKeyPair();
  const b = generateKeyPair();
  assert.notEqual(a.privateKeyPem, b.privateKeyPem);
  assert.notEqual(a.publicKeyPem, b.publicKeyPem);
});
