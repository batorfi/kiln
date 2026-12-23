// r34: how `kiln note` and `kiln research` reach a running factory. It is asked first where it works — so that both sides use one bench, one configuration and one repository.
import { resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { BenchAbout } from "#durable/types.ts";
import type { Desk } from "#bench/desk.ts";
import type { BenchArgs } from "./bench-args.ts";

/** Wrong use of a command, as opposed to something that went wrong. */
export class Usage extends Error {}
export type Client = Awaited<ReturnType<typeof connect>>;

export async function withFactory<T>(a: BenchArgs, desk: Desk, run: (c: Client, about: BenchAbout) => Promise<T>): Promise<T> {
  const store = a.one("store");
  if (!store) throw new Usage("name the running factory with --store <dir>");
  let client: Client;
  try { client = await connect(channelSocketPath(store)); } catch (e) { throw new Error(`the factory at ${store} is not running (start it with: kiln owner --store ${store}): ${(e as Error).message}`); }
  try {
    const about = await client.bench.about();
    if ("refused" in about) throw new Error(about.detail);
    if (resolve(about.hostDir) !== resolve(desk.hostDir)) throw new Error(`that factory uses another bench: add --host-dir ${about.hostDir}`);
    return await run(client, about);
  } finally {
    client.close();
  }
}
