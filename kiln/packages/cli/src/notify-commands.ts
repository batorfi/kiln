// `kiln notify set` (r21, WEB-5): the thin command line over the owner's private local channel.
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

function usage(why: string): number {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
}

export async function notifyCommand(sub: string | undefined, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  if (sub !== "set") return usage(`unknown notify command "${String(sub)}"`);
  const bad = need(f, ["store", "person", "gates"]);
  if (bad) return usage(bad);
  const notifyOn = f.gates.split(",").filter((x) => x !== "");
  let client;
  try {
    client = await connect(channelSocketPath(f.store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    const result = await client.setNotifyPrefs(f.person, notifyOn);
    console.log(JSON.stringify(result));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}
