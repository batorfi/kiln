// r68 T003, T007 (FR-007, FR-010, SC-003): KILN knows what Claude Code runs, and carries out nothing for it that is for the person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { asPerson, askedBy, CLAUDE_CODE, OWN_MARK } from "../src/acting.ts";

test("any one mark of Claude Code is enough, and that of the plugin; without one it is the person", () => {
  for (const env of [{ CLAUDECODE: "1" }, { CLAUDE_CODE_SESSION_ID: "x" }, { CLAUDE_CODE_ENTRYPOINT: "cli" }, { AI_AGENT: "claude-code_2-1" }, { [OWN_MARK]: "claude-code" }]) assert.equal(askedBy(env), CLAUDE_CODE, JSON.stringify(env));
  for (const env of [{}, { CLAUDECODE: "" }, { AI_AGENT: "another" }, { CLAUDE_CONFIG_DIR: "/x" }, { CLAUDE_EFFORT: "low" }, { PATH: "/bin" }]) assert.equal(askedBy(env), null, JSON.stringify(env));
});
test("what a person confirmed runs without the marks, and with everything else", () => {
  const env = asPerson({ CLAUDECODE: "1", CLAUDE_CODE_ENTRYPOINT: "cli", AI_AGENT: "claude-code", [OWN_MARK]: "x", PATH: "/bin", HOME: "/h" });
  assert.deepEqual(env, { PATH: "/bin", HOME: "/h" }); assert.equal(askedBy(env), null);
});
