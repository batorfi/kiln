// r61 T040 (FR-010, FR-031): what an entry of Health says to a person who never read KILN's code: what is wrong, what it holds up, what to try, and when the entry goes away. The terminal shows the entry as it was written. An entry that nobody gave words is shown as it was written here too.
import type { HealthSignal } from "#server/health/store.ts";

export interface Said { title: string; /** What waits because of it, or why it matters. */ means: string; /** What a person can do. */ try: string | null; /** When it goes away. */ closes: string }
type Words = (e: Record<string, unknown>, s: HealthSignal) => Said;
const t = (x: unknown): string => (typeof x === "string" ? x : typeof x === "number" ? String(x) : ""), usd = (x: unknown): string => `$${Number(x).toFixed(2)}`, role = (e: Record<string, unknown>): string => t(e.role).replaceAll("-", " ") || "a role", STAYS = "It stays in the record for ever: a promise of KILN was broken. You can say that you know of it.", PROMISE = "This must not happen. Look at what was done since, and tell whoever looks after KILN here.", OPEN = "It stays until you say that you know of it.";
const broken = (title: string, means: string, more = PROMISE): Words => () => ({ title, means, try: more, closes: STAYS });
const LIMIT = "Raise the limit on Models & policy, or leave it: the work waits and nothing is lost.", RAISED = "It closes by itself when the limit is above what was spent.";

export const WORDS: Record<string, Words> = {
  "orphaned-worktree": (e) => ({ title: `The working folder of ${t(e.factoryId)} is still there`, means: "The factory was taken off the list. Its working folder still uses disk space.", try: `Look whether you need something in ${t(e.path) || "it"}. If not, remove it with git worktree remove.`, closes: "It closes by itself when the folder is gone." }),
  "slow-model-load": (e) => ({ title: `${t(e.model)} took far longer to load than it usually does`, means: `Steps that need this model waited ${Math.round(Number(e.waitedMs) / 1000)} seconds for it. Usual are ${Math.round(Number(e.baselineMeanMs) / 1000)}.`, try: "See what else uses the memory of this machine.", closes: "It closes by itself when the model loads in its usual time again." }),
  "crash-recovery": (e) => ({ title: "KILN stopped without being ended", means: `Nobody looked after this workshop for ${Math.max(1, Math.round(Number(e.gapMs) / 60_000))} min. The work went on from its last saved points. Nothing was approved by that.`, try: null, closes: OPEN }),
  "remote-judge-budget-reached": (e) => ({ title: "The limit for judges elsewhere is reached", means: `${usd(e.cumulativeCost)} of ${usd(e.budgetUsd)} are spent. No other judge takes over: what needs one waits.`, try: LIMIT, closes: RAISED }),
  "factory-budget-reached": (e) => ({ title: `The budget of ${t(e.factory)} is used up`, means: `${usd(e.spentUsd)} of ${usd(e.factoryBudgetUsd)} are spent. Steps that would cost something wait.`, try: LIMIT, closes: RAISED }),
  "row-budget-reached": (e) => ({ title: `The budget of the feature ${t(e.row)} is used up`, means: `${usd(e.spentUsd)} of ${usd(e.rowBudgetUsd)} are spent. Its steps that would cost something wait.`, try: LIMIT, closes: RAISED }),
  "egress-blocked": (e) => ({ title: `A request of the ${role(e)} was stopped`, means: "It would have left this machine, and the settings of the factory do not allow it. Nothing was sent.", try: "See on Models & policy what this role may send, and which model it uses.", closes: OPEN }),
  "model-unreachable-no-fallback": (e) => ({ title: `${t(e.model) || "A model"} does not answer`, means: `The ${role(e)} could not work, and no other model is set for it. The step failed.`, try: "Try the model on Models & policy. When it answers, let the step run again.", closes: OPEN }),
  "gate-settled-without-move": broken("A gate was decided, and the record does not say by whom", "KILN promises that nothing passes a gate without a decision that stands in the record."),
  "judge-off-strongest": broken("A judge did not use the strongest model", "KILN promises that work is judged by the strongest model there is. What this judge said counts for less."),
  "judge-served-model-mismatch": broken("Another model answered than the judge asked for", "KILN promises that a judge is the model that is named. What this judge said counts for less."),
  "disallowed-egress": broken("Something left this machine that was not allowed to", "KILN promises that only what the settings allow leaves this machine."),
  "non-identical-rebuild": broken("A record does not give the same result when it is read again", "KILN promises that everything shown can be built again from the record alone. Look at the record of the factory."),
  "two-store-owners": broken("Two programs worked on one factory at the same time", "KILN promises that one program alone writes a record. The second one was refused.", "End the second one. In the terminal: kiln status."),
  "model-outside-residency": broken("A model was loaded past KILN", "KILN counts the memory for models on this machine. Another program has loaded one, so the count is wrong.", "End what else uses the model server, or give it a time of its own."),
};
/** Told once and not waiting for anything. */
export const REPORT = "crash-recovery";
export function saidOf(s: HealthSignal): Said {
  const words = Object.hasOwn(WORDS, s.conditionKey) ? WORDS[s.conditionKey]! : null, e = (typeof s.evidence === "object" && s.evidence !== null ? s.evidence : {}) as Record<string, unknown>;
  return words ? words(e, s) : { title: s.headline, means: s.whyItMatters, try: s.suggestedAction, closes: s.brokenGuarantee ? STAYS : `It closes: ${s.clearsWhen}.` };
}
