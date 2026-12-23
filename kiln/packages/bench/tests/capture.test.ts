// r34 T015 (FR-003…FR-008): every way of capturing — kept exactly, with where it came from; nothing asked, no factory running.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { captureCode, captureFile, captureItem, capturePiped, captureText, captureVoice } from "#bench/capture.ts";
import { bodyOf } from "#bench/notebook.ts";
import { repository, withDesk, write, type Desk } from "./support/notes.ts";

const saved = (d: Desk, path: string): string => readFileSync(join(d.home, "notebook", path), "utf8");
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 255]);

test("text, piped input and a file are kept byte for byte", () => withDesk((d) => {
  const text = "  spaces, \ttabs\r\n---\nfrom: nobody\n---\nünïcode, no last newline";
  for (const note of [captureText(d.notebook, text), capturePiped(d.notebook, Buffer.from(text))]) {
    const s = saved(d, note.path);
    assert.equal(s.slice(s.indexOf("\n---\n") + 5), text);
    assert.equal(bodyOf(s), text);
  }
  write(d.root, { "err.log": "﻿line\n" });
  const file = captureFile(d.notebook, join(d.root, "err.log"));
  assert.equal(bodyOf(saved(d, file.path)), "﻿line\n");
  assert.match(saved(d, file.path), /\nfrom: cli-file\nfile: err\.log\n/);
  assert.throws(() => captureText(d.notebook, " \n"), /nothing to keep/);
}));

test("what is not text, and very long text, is kept whole beside the note", () => withDesk((d) => {
  const long = "x".repeat(1024 * 1024 + 1) + "\ntoken: abcdefgh12345678\n";
  write(d.root, { "shot.png": PNG, "big.log": long });
  const image = captureFile(d.notebook, join(d.root, "shot.png"));
  assert.match(image.attachment!, /^attachments\/n-[0-9a-f]+\.png$/);
  assert.deepEqual(new Uint8Array(readFileSync(join(d.home, "notebook", image.attachment!))), PNG);
  const log = captureFile(d.notebook, join(d.root, "big.log"));
  assert.equal(readFileSync(join(d.home, "notebook", log.attachment!), "utf8"), long);
  assert.equal(log.secretFlag, "secret-key", "a secret in the attachment flags the note");
  assert.equal(d.notebook.list().find((n) => n.id === log.id)!.secretFlag, "secret-key", "and listing does not forget it");
  assert.throws(() => captureFile(d.notebook, d.root), /is not a file/);
}));

test("a code excerpt has its file, lines and commit, and says when the commit does not contain it", () => withDesk((d) => {
  const repo = join(d.root, "repo");
  const commit = repository(repo, { "src/lease.ts": "one\ntwo\nthree\nfour\n" });
  const note = captureCode(d.notebook, `${join(repo, "src/lease.ts")}:2-3`);
  assert.equal(bodyOf(saved(d, note.path)), "two\nthree\n");
  assert.match(saved(d, note.path), new RegExp(`file: src/lease\\.ts\nlines: 2-3\ncommit: ${commit}\n---`));
  assert.equal(note.secretFlag, null, "a commit identifier is not a secret");
  writeFileSync(join(repo, "src/lease.ts"), "one\nTWO\nthree\nfour\n");
  assert.match(saved(d, captureCode(d.notebook, `${join(repo, "src/lease.ts")}:2`).path), /uncommitted: true/);
  assert.doesNotMatch(saved(d, captureCode(d.notebook, `${join(repo, "src/lease.ts")}:3`).path), /uncommitted/);
  for (const bad of [":0-2", ":3-9", ":3-2", ""]) assert.throws(() => captureCode(d.notebook, join(repo, "src/lease.ts") + bad));
}));

test("a recording is kept whether or not it could be turned into text; the program is run without a shell", () => withDesk((d) => {
  const recording = join(d.root, "memo; touch hacked.m4a");
  write(d.root, { "memo; touch hacked.m4a": PNG, "say.sh": '#!/bin/sh\necho "heard $# $2"\n', "fail.sh": "#!/bin/sh\necho no model >&2\nexit 3\n" });
  for (const f of ["say.sh", "fail.sh"]) chmodSync(join(d.root, f), 0o700);
  const none = captureVoice(d.notebook, d.store, recording);
  assert.match(none.notTranscribed!, /no transcriber is set/);
  assert.deepEqual(new Uint8Array(readFileSync(join(d.home, "notebook", none.note.attachment!))), PNG);
  d.store.setSetting("transcriber", `"${join(d.root, "say.sh")}" --language 'en gb'`);
  const heard = captureVoice(d.notebook, d.store, recording);
  assert.equal(heard.notTranscribed, undefined);
  assert.equal(bodyOf(saved(d, heard.note.path)), "heard 3 en gb\n");
  for (const command of [join(d.root, "fail.sh"), "no-such-program-here"]) {
    d.store.setSetting("transcriber", command);
    const failed = captureVoice(d.notebook, d.store, recording);
    assert.ok(failed.notTranscribed && failed.note.attachment, command);
  }
}));

test("a knowledge page is captured with where it came from and whether it is restricted", () => withDesk(async (d) => {
  const vault = join(d.root, "wiki");
  write(vault, { "pages/open.md": "# Open\n", "pages/secret.md": "---\nrestricted: true\n---\nx", "pages/cites.md": '---\nsources: ["secret"]\n---\ny' });
  const places = { vaults: { factory: vault } };
  const open = await captureItem(d.notebook, "page:factory/open", places);
  assert.deepEqual([open.source, open.sourceVault, open.restricted], ["kiln-item", "factory", false]);
  assert.equal(bodyOf(saved(d, open.path)), "# Open\n");
  assert.equal((await captureItem(d.notebook, "page:factory/cites", places)).restricted, true, "a page that cites a restricted one is restricted");
  for (const bad of ["page:factory/none", "page:workshop/open", "page:factory/../secret", "page:open", "thing:1", "brief", "brief:g1"]) await assert.rejects(captureItem(d.notebook, bad, places), bad);
}));

test("a likely secret flags the note until its owner clears it; new text is checked again", () => withDesk((d) => {
  const note = captureText(d.notebook, "use sk-abcdefghijklmnop to log in");
  assert.equal(note.secretFlag, "vendor-key-prefix");
  d.store.clearNote(note.id);
  assert.notEqual(d.notebook.read(note.id).note.clearedAt, null);
  const file = join(d.home, "notebook", note.path);
  writeFileSync(file, readFileSync(file, "utf8") + "\nand sk-zzzzzzzzzzzzzzzz\n");
  assert.equal(d.notebook.read(note.id).note.clearedAt, null);
}));

test("T058: an attachment is read only inside the notebook, and checked for a secret when it is read", () => withDesk((d) => {
  write(d.root, { "big.log": "x".repeat(1024 * 1024 + 1), "outside.txt": "PRIVATE" });
  const log = captureFile(d.notebook, join(d.root, "big.log"));
  assert.match(d.notebook.attachmentText(log), /^x+$/);
  writeFileSync(join(d.home, "notebook", log.attachment!), "token: abcdefgh12345678\n");
  assert.throws(() => d.notebook.attachmentText(log), /may contain a secret/);
  writeFileSync(join(d.home, "notebook", "2026-12-22-n-0123456789.md"), `---\nfrom: cli-file\nattachment: ${JSON.stringify(relative(join(d.home, "notebook"), join(d.root, "outside.txt")))}\n---\n`);
  const planted = d.notebook.list().find((n) => n.id === "n-0123456789")!;
  assert.match(planted.attachment!, /outside\.txt$/);
  assert.throws(() => d.notebook.attachmentText(planted), /not in your notebook/);
}));
