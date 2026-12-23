// r43: an owner that is killed while it makes its socket must not leave one that every later owner refuses as unsafe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, lstatSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";

test("the socket has mode 600 from the moment it is there, and the process keeps its own mask", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k43s-")), path = join(dir, "a.sock"), mask = process.umask();
  try {
    chmodSync(dir, 0o700);
    const starting = startChannel(path, {} as ChannelHandlers);
    assert.equal(lstatSync(path).mode & 0o777, 0o600); // nothing has been waited for: this is what a kill would leave
    assert.equal(process.umask(), mask);
    await (await starting).close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
