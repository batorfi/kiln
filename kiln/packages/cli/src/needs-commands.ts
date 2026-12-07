// `kiln needs` / `kiln status` (DIR-6/WEB-6, specs/018-gates-on-the-web/research.md R10): thin channel reads —
// the SAME Needs you / workshop-status projections the browser shows, over the owner's channel for a
// separate CLI process (WEB-6: the kiln CLI as an equal terminal surface). A completer never opens the
// store: one request to the owner, one JSON line out — the same discipline gateCommand already follows.
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { NEEDS_ORDERS, type NeedsOrder } from "#durable/types.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

function usage(why: string): number {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
}

async function connectOrReport(store: string): Promise<Awaited<ReturnType<typeof connect>> | number> {
  try {
    return await connect(channelSocketPath(store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
}

export async function needsCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f || need(f, ["store"])) return usage("error" in f ? f.error : need(f, ["store"])!);
  if (f.order !== undefined && !(NEEDS_ORDERS as readonly string[]).includes(f.order)) return usage(`--order must be one of ${NEEDS_ORDERS.join("|")}`);
  const client = await connectOrReport(f.store);
  if (typeof client === "number") return client;
  try {
    console.log(JSON.stringify(await client.needs(f.order as NeedsOrder | undefined)));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

export async function statusCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f || need(f, ["store"])) return usage("error" in f ? f.error : need(f, ["store"])!);
  const client = await connectOrReport(f.store);
  if (typeof client === "number") return client;
  try {
    console.log(JSON.stringify(await client.workshopStatus()));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}
