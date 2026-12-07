// `kiln unit steer|decide-risky` (r21, HITL-1/HITL-2): the thin command line over the owner's private local
// channel — same discipline as gate-commands.ts's own `gateCommand` (never opens the store directly).
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

function usage(why: string): number {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
}

export async function unitCommand(sub: string | undefined, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const wants = sub === "steer" ? ["store", "unit", "text", "by"] : sub === "decide-risky" ? ["store", "unit", "call", "tool", "decision", "by"] : null;
  if (!wants) return usage(`unknown unit command "${String(sub)}"`);
  const bad = need(f, wants);
  if (bad) return usage(bad);
  if (sub === "decide-risky" && f.decision !== "allow" && f.decision !== "refuse") return usage(`--decision must be "allow" or "refuse"`);
  let client;
  try {
    client = await connect(channelSocketPath(f.store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    const result = sub === "steer"
      ? await client.steer(Number(f.unit), f.text, f.by)
      : await client.decideRisky(Number(f.unit), f.call, f.tool, f.decision as "allow" | "refuse", f.by);
    console.log(JSON.stringify(result));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}
