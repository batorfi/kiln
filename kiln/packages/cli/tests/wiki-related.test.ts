// r64 T010: the one operation of the factory for relations, in this process and through its socket: only a person with the right to write, and only what it knows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openFactory, type Factory } from "#durable/factory.ts";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { isRelatedCommand } from "#durable/channel/server.ts";
import type { LaneApi, RelatedCommand } from "#durable/types.ts";
import { relationKey } from "#knowledge/related/view.ts";
import { git, page, put } from "../../knowledge/tests/support/vaults.ts";
import { makeWikiPort } from "../src/wiki-port.ts";
import { withKnowledge, type Laid } from "./support/knowledge.ts";

const lane = (): LaneApi => ({ async acquire(s) { return { holder: s, since: Date.now() }; }, async release() {}, holds: () => false });
const withClient = async <T>(store: string, run: (c: ChannelClient) => Promise<T>): Promise<T> => { const c = await connect(channelSocketPath(store)); try { return await run(c); } finally { c.close(); } };
const withF = (run: (f: Factory, v: Laid) => Promise<void>): Promise<void> => withKnowledge(async (v) => {
  const f = await openFactory({ store: v.store, configDir: v.settings, vaultPath: v.factory, workshopVaultPath: v.workshop, lane: lane(), wiki: makeWikiPort(v.code), workers: { runTurn: async () => { throw new Error("no model"); } } } as never);
  try { await f.ready; await f.serve(); await run(f, v); } finally { await f.close(); }
});
test("through the socket as in the process: the same key gives the same answer, and who may not write is refused", () => withF(async (f, v) => {
  const text = `${page("Rel A", "Words of A.")}\n## Related\n\n- See also [[retention]]: mine\n`; put(v.factory, { "pages/rel-a.md": text }); git(v.factory, ["add", "-A"]); git(v.factory, ["commit", "-qm", "x"]);
  const command: RelatedCommand = { do: "remove", relations: [{ key: relationKey("factory", "rel-a", "retention") }] }, ask = (by: string, key: string) => withClient(v.store, (c) => c.wikiRelated(key, command, by, "factory")) as Promise<{ refused?: string; done?: string[]; commit?: string }>;
  assert.equal((await ask("human@ben", "a")).refused, "not-authorized"); const one = await ask("human@ana", "b"), two = (await f.wikiRelated("b", command, "human@ana", "factory")) as unknown as typeof one;
  assert.equal(one.done!.length, 1); assert.deepEqual([two.done, two.commit], [one.done, one.commit]);
  await assert.rejects(withClient(v.store, (c) => c.wikiRelated("c", { do: "burn" } as never, "human@ana", "factory")), /bad-request/);
}));
test("every command is known by its fields, and one field more or of another kind is refused", () => {
  for (const c of [{ do: "accept", relations: [{ key: "a", digest: "b" }] }, { do: "undo", decision: "d" }, { do: "look", model: "m", mostUsd: 0.3, all: true }, { do: "stop", look: "l" }, { do: "leave", look: "l" }, { do: "go-on", look: "l", mostUsd: 1 }, { do: "again", unit: "9" }]) { assert.ok(isRelatedCommand(c), JSON.stringify(c)); assert.ok(!isRelatedCommand({ ...c, more: 1 }), JSON.stringify(c)); }
  for (const c of [null, {}, "accept", { do: "accept" }, { do: "accept", relations: ["a"] }, { do: "accept", relations: [{ key: 1 }] }, { do: "look", model: "m", mostUsd: -1 }, { do: "look", model: "m", mostUsd: Infinity }, { do: "undo" }, { do: "go-on", look: "l", mostUsd: "1" }]) assert.ok(!isRelatedCommand(c), JSON.stringify(c));
});
