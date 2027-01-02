// r32 T021 (FR-015, design p7): what the account has left where the models of this factory run, in words, for the page of the Roadmap gate, for setup and for the terminal.
import { v2 } from "#contracts/flow/v2.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { openRouterCredit, type Credit } from "#workers/credit.ts";
import type { ChannelClient } from "#durable/channel/client.ts";
import { ask } from "#server/door/pass-on.ts";
import { plain } from "./team-words.ts";
import { hostsOf } from "./feature-start.ts";

export interface HostCredit extends Credit { host: string; /** Does this host tell it at all? */ tells: boolean }
export interface CreditView { hosts: HostCredit[]; at: number }
export type AskCredit = (keyName?: string) => Promise<Credit>;
const real: AskCredit = (key) => openRouterCredit(key === undefined ? {} : { key });
/** Only hosts that this factory pays: none, when all its models run on this machine or in the person's own network. */
export async function creditOf(c: ParsedConfig, factory: string, ask: AskCredit = real): Promise<CreditView> {
  const hosts = await Promise.all(hostsOf(c, factory, v2).map(async (h): Promise<HostCredit> => (h.type === "openrouter" ? { host: h.name, tells: true, ...(await ask(h.key)) } : { host: h.name, tells: false, account: null, key: null, left: null }))); return { hosts, at: Date.now() };
}
const usd = (n: number): string => `$${n.toFixed(2)}`;
/** One line for each fact. `limitUsd`: what the feature may cost, where that is known. */
export function creditText(v: CreditView, limitUsd?: number): string[] {
  return v.hosts.flatMap((h) => {
    if (h.left === null) return [h.tells ? `${h.host} did not tell what is left${h.why === "no key" ? ", because its key is not set here" : h.why === "refused" ? ": this key may not ask for it" : ""}. So KILN does not know whether it is enough.` : `${h.host} does not tell what is left, so KILN does not know whether it is enough.`];
    const byKey = h.key !== null && h.left === h.key.left && h.account !== h.key.left;
    return [`Left at ${h.host}: ${h.account === null ? `${usd(h.key!.left)} for this key${h.key!.per ? ` ${h.key!.per}` : ""}` : usd(h.account)}`, ...(byKey && h.account !== null ? [`Left for this key: ${usd(h.key!.left)}${h.key!.per ? ` ${h.key!.per}` : ""}. The limit of the key ends first.`] : []),
      ...(limitUsd !== undefined && h.left < limitUsd ? [`That does not cover the limit of ${usd(limitUsd)}. KILN would stop in the middle, most likely at the first judge. Nothing would be lost.`] : [])];
  });
}
/** For the terminal: the factory that runs is asked, because its key is the one that pays. Nothing, where it cannot say. */
export async function creditOver(client: Pick<ChannelClient, "webDoor">, limitUsd: number): Promise<string> {
  const door = await client.webDoor().catch(() => null), v = door && (await ask<CreditView>(door, "/credit", 6000)); return Array.isArray(v?.hosts) && v.hosts.length > 0 ? plain(["", "Money", ...creditText(v, limitUsd).map((l) => `  ${l}`), ""].join("\n")) : "";
}
