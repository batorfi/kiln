// FR-024 (r17 T025): the `:cloud`/-cloud locality rule is a pure string check (R9) — it never gives Ollama's
// own cloud endpoint a path onto the network allowlist, and nothing in record/src/config/ ever opens or writes
// checks/network-allowlist.json. A source-level scan (checks/lex.ts's shared tokenizer, the same technique
// r16's T021 used for the no-subagent-tool proof), not a convention taken on faith.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripComments } from "#checks/lex.ts";

const configSrcDir = fileURLToPath(new URL("../../src/config", import.meta.url));
const allowlistPath = fileURLToPath(new URL("../../../../checks/network-allowlist.json", import.meta.url));
const configFiles = readdirSync(configSrcDir).filter((f) => f.endsWith(".ts"));

test("the scan examines at least one real source file — a scan over nothing proves nothing", () => {
  assert.ok(configFiles.length > 0);
});

test("checks/network-allowlist.json has zero entries naming ollama.com", () => {
  const allowlist = readFileSync(allowlistPath, "utf8");
  assert.doesNotMatch(allowlist, /ollama\.com/);
});

test("no record/src/config/*.ts file ever references network-allowlist.json or ollama.com, in code, not just in a comment", () => {
  for (const file of configFiles) {
    const src = readFileSync(`${configSrcDir}/${file}`, "utf8");
    const code = stripComments(src); // comments removed; a design note naming the file/host in prose doesn't count
    assert.doesNotMatch(code, /network-allowlist\.json/, `${file} must never reference network-allowlist.json`);
    assert.doesNotMatch(code, /ollama\.com/, `${file} must never reference ollama.com`);
  }
});
