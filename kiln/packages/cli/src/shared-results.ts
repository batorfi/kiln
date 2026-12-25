// r35 T047 (FR-042, FR-071): what the members of a team told each other from their benches, as this workshop accepted it at its last fetch. Read from the team space on this machine; no network.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { bodyOf } from "#bench/notebook.ts";
import { readPageLabels, type PageLabels } from "#record/config/page-labels.ts";
import { acceptedActs, type Acts } from "#team/acts.ts";
import { benchName, type SharedResult } from "#team/bench.ts";
import { readTrust } from "#team/trust.ts";

export type Shared = SharedResult & { text: string };
/** Nothing, before a person has confirmed who decides in the team. */
export function toldIn(hostDir: string): Acts["bench"] {
  const at = join(hostDir, "team-space"), trust = existsSync(at) ? readTrust(at) : undefined;
  return trust ? acceptedActs(at, trust).bench : { looking: [], shared: [], spikes: [] };
}
/** One version of it: a result that its author shares again says something else. */
/** The labels of an item are only words that somebody fed. */
export const labelsIn = (x: Shared): PageLabels | null => (x.kind === "item" ? null : readPageLabels(x.text));
/** What there is to read of it. */
export const wordsIn = (x: Pick<Shared, "kind" | "text">): string => (x.kind === "item" ? x.text : bodyOf(x.text));
export const refOfShared = (x: SharedResult): string => `shared/${benchName(x)}@${x.version}`;
/** r54: it can say anything, so it makes nobody's candidate ready, as in the Feed itself. */
export const NO_EVIDENCE = "it is something that was fed, and that is no evidence";
export function sharedAt(all: readonly Shared[], ref: string): { result: Shared } | { gone: string } {
  const m = /^shared\/(.+)@(\d+)$/.exec(ref), x = m && all.find((s) => benchName(s) === m[1]);
  if (!x) return { gone: "it is not in the team space any more" };
  if (x.kind === "item") return { gone: NO_EVIDENCE };
  return x.version === Number(m[2]) ? { result: x } : { gone: `${x.member} has shared another version of it since` };
}
