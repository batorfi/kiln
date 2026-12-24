// r60 T050 (SC-011): what was private stays private through a comparison, a resolution, an approval and an adoption.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { FOUND, merged, withFactory } from "./support/concept.ts";
import { json, type Ran } from "./support/kiln.ts";

test("planted private phrases are found nowhere shared; a reason stands on its page and not in the record", () => withFactory(async (c) => {
  const [REPLY, NOTE, DRAFTED, REASON] = ["okapi thoughts beside the answer", "narwhal message to the concept-maker", "pangolin sentence in the draft", "capybara reason for everyone"];
  const ok = (r: Ran): Ran => { assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
  c.reply.now = `${REPLY}\n${FOUND}`;
  await merged(c);
  const [d] = await c.settled();
  ok(await c.concept("resolve", d.id, "revise", "--reason", REASON));
  c.reply.now = JSON.stringify({ say: "Yes.", proposals: [] });
  const path = json(ok(await c.concept("show", "capture", "--json"))).path;
  writeFileSync(path, readFileSync(path, "utf8").replace("\n**In one sentence:**", `\n${DRAFTED}.\n\n**In one sentence:**`));
  ok(await c.concept("say", "capture", NOTE));
  mkdirSync(join(c.w.root, "log")); copyFileSync(join(c.w.host, "events.jsonl"), join(c.w.root, "log", "events.jsonl"));
  const shared = [c.w.storeDir, c.w.repo, join(c.w.root, "wiki"), join(c.w.root, "log")];
  for (const phrase of [REPLY, NOTE, DRAFTED]) {
    assert.deepEqual(filesContaining(phrase, shared), [], phrase);
    assert.notDeepEqual(filesContaining(phrase, [c.w.host]), [], `the search finds "${phrase}" where it does belong`);
  }
  assert.notDeepEqual(filesContaining(REASON, [join(c.w.root, "wiki")]), []);
  assert.deepEqual(filesContaining(REASON, [c.w.storeDir, join(c.w.root, "log")]), [], "the record has who and how, not why");
  // the sentence, the code and the model's reason are on the page alone: not in the record, and not in the workshop's log
  for (const text of ["brought back for 30 days", "export const KEEP_DAYS = 10", "but the code keeps 10"]) assert.deepEqual(filesContaining(text, [c.w.storeDir, join(c.w.root, "log")]), [], text);
}));
