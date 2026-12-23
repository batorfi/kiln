// r59 T025 (FR-015, SC-005, research.md R14): what was said to the concept-maker is found nowhere others can read — and, once forgotten, nowhere at all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

test("a phrase in a message, a reply, a dropped suggestion or an unshared draft stays private; forgetting deletes the conversation", async () => {
  const [SAID, ANSWERED, DROPPED, DRAFTED, SHARED] = ["okapi worries me at night", "giraffe thoughts in reply", "pangolin idea nobody took", "narwhal sentence in the draft", "capybara sentence for everyone"];
  const w = makeWorld();
  const o = await openResearch(w, (i) => reply(i, [JSON.stringify({ say: ANSWERED, proposals: [{ op: "add", section: "Principles", text: DROPPED }] })]));
  const c = async (...args: string[]) => { const r = await kiln(["concept", ...args, "--json", "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]); assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
  try {
    const { path } = json(await c("start", "private-idea"));
    writeFileSync(path, `# Private idea\n\n${DRAFTED}.\n`);
    await c("say", "private-idea", SAID);
    await c("drop", "private-idea", "1");
    const shared = json(await c("start", "shared-idea")).path;
    writeFileSync(shared, `# Shared idea\n\n${SHARED}.\n`);
    await c("say", "shared-idea", SAID);
    await c("share", "shared-idea");
    mkdirSync(join(w.root, "log"));
    writeFileSync(join(w.root, "log", "events.jsonl"), readFileSync(join(w.host, "events.jsonl")));
    const seen = [w.storeDir, w.repo, join(w.root, "wiki"), join(w.root, "log")];
    for (const phrase of [SAID, ANSWERED, DROPPED, DRAFTED]) {
      assert.deepEqual(filesContaining(phrase, seen), [], phrase);
      assert.notDeepEqual(filesContaining(phrase, [w.host]), [], "the search finds it where it does belong");
    }
    assert.notDeepEqual(filesContaining(SHARED, [join(w.root, "wiki")]), []);

    const asked = await kiln(["concept", "forget", "private-idea", "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
    assert.equal(asked.code, 1);
    assert.match(asked.stdout, /This would delete 2 messages and 1 suggestion/);
    await c("forget", "private-idea", "--yes");
    await c("forget", "shared-idea", "--yes");
  } finally {
    await o.close();
  }
  try {
    for (const phrase of [SAID, ANSWERED, DROPPED]) assert.deepEqual(filesContaining(phrase, [w.host, w.storeDir]), [], `${phrase} is still there`);
    assert.notDeepEqual(filesContaining(DRAFTED, [w.host]), [], "the draft stays");
  } finally { w.remove(); }
});
