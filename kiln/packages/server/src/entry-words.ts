// r36 T025: what an entry of a record says, in a sentence. Only of the kinds that a person asks about. The others keep their own name, readable.
import { roleSaid } from "#contracts/flow/work.ts";
import type { Event } from "#contracts/events/types.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { gateName, inWords, MOVED, whoIs } from "./in-words.ts";

/** Kinds of entries that tell how the work went on. What belongs to the inside of KILN, as the lane, is not among them. */
export const TELLS = /^(?:gate\.(?:opened|settled|withdrawn|not-applicable|skipped|became-applicable|hand-over|clarify-started|clarified|clarify-taken-back)|unit\.(?:started|settled|failed|aborted|steered|word-read|stop-asked)|walk\.(?!move-ignored)|delegation\.|tool-approval\.|server\.started|feature\.(?:archived|begun|not-begun|merged|closed)|branch\.pushed|request\.opened|main\.brought|merge\.asked|private\.cleared|remark\.decided|step\.not-made|document\.(?:checked|committed)|comments\.replied|commands\.(?:allowed|ran)|task\.(?:committed|stopped|resumed)|requirements\.judged|criteria\.looked|judge\.(?:answered|asked-again|not-seen)|objections?\.(?:answered|accepted)|gate\.answered|spend\.|roadmap\.(?:row-edited|version-produced))/;
const list = (x: unknown): string => (Array.isArray(x) ? x.map(String) : []).join(" and ") || "a document";
const usd = (n: unknown): string => `$${Number(n).toFixed(2)}`;
const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const entrySays: typeof says = (e, o) => up(says(e, o));
function says(e: Event, o: { me?: string; flow?: FlowDefinition; /** The step had begun before. */ again?: boolean; /** When KILN gave its last sign before this start. */ before?: number; /** A time, as the reader sees it. */ clock?: (at: number) => string } = {}): string {
  const d = e.data as Record<string, any>, who = (a: unknown): string => up(whoIs(String(a), o.me)), gate = (k: unknown): string => gateName(String(k), o.flow), at = /^gate:[^:]+:([^:]+):(\d+)/.exec(e.subject), here = at ? `${gate(at[1])}${Number(at[2]) > 1 && Number(at[2]) < 1000 ? `, round ${at[2]}` : ""}` : "a gate", step = `The step “${inWords(String(d.label ?? ""), o.flow)}”`;
  switch (e.type) {
    case "gate.opened": return `${here} opened.`;
    case "gate.settled": { const m = MOVED[String(d.move)] ?? String(d.move); return `${who(d.decidedBy)} ${m === "approved" ? `approved ${here}` : `${m} at ${here}`}${d.preparedWith ? `, prepared with ${String(d.preparedWith)}` : ""}.`; }
    case "gate.withdrawn": return `${here} was closed, because the whole feature was sent to ${gate(d.target)}.`;
    case "gate.not-applicable": return `${gate(d.gate)} does not apply.`;
    case "gate.became-applicable": return `${gate(d.gate)} applies now.`;
    case "gate.skipped": return `${gate(d.gate)} was left out.`;
    case "gate.hand-over": return `${here} was handed to ${whoIs(String(d.to), o.me)}.`;
    case "unit.queued": return `${step} was planned.`;
    case "unit.started": return `${step} ${o.again ? "was taken up again" : "began"}.`;
    case "unit.settled": return `${step} is done${d.verdict === "objection" ? ", with an objection" : ""}.`;
    case "unit.failed": return `${step} failed.`;
    case "unit.aborted": return `${step} was ended.`;
    case "unit.word-read": return "A step read what a person had told it.";
    case "unit.stop-asked": return `${who(d.by)} stopped a step.`;
    case "unit.steered": return `${who(d.by)} told a step what to look at.`;
    case "walk.admitted": return "The feature was admitted.";
    case "walk.returned": return `The work went back to ${gate(d.target)}.`;
    case "walk.fix-round": return `KILN repairs by itself, ${d.n} of ${d.cap}.`;
    case "walk.split": return "The work was split.";
    case "walk.completed": return "The feature was merged.";
    case "walk.left-lane": return "The feature went back to the roadmap.";
    case "walk.not-admitted": return "The feature was not admitted.";
    case "delegation.armed": return `${who(d.by)} handed over the rest of the feature.`;
    case "delegation.held-back": return `KILN could not approve ${gate(d.gate)} under the hand-over: ${String(d.why)}. It waits for a person.`;
    case "delegation.ended": return d.reason === "objection" ? `The hand-over ended, because of an objection at ${gate(d.by)}.` : `${who(d.by)} ended the hand-over.`;
    case "tool-approval.requested": return "A command of a step waits for a yes.";
    case "tool-approval.decided": return `${who(d.decidedBy)} ${d.decision === "allow" ? "allowed" : "refused"} a command of a step.`;
    case "lane.acquired": return "A step got the lane.";
    case "lane.released": return "A step gave the lane back.";
    case "server.started": return `KILN started.${o.before !== undefined && o.clock ? ` Its last sign before was at ${o.clock(o.before)}.` : ""}`;
    case "feature.begun": return "KILN made the branch and the copy of the project for this feature.";
    case "feature.not-begun": return "The feature could not begin.";
    case "document.checked": return d.faults === 0 ? `KILN checked ${list(d.files)} and found no fault.` : `KILN checked ${list(d.files)} and found ${d.faults} fault${d.faults === 1 ? "" : "s"}. ${d.again ? "The writer tries again." : "The feature stopped."}`;
    case "gate.answered": return `${up(whoIs(String(e.actor), o.me))} sent ${list([[d.comments, "comment"], [d.words, "change of the words"], [d.questions, "answer"]].filter(([n]) => Number(n) > 0).map(([n, w]) => `${n} ${n === 1 ? w : w === "change of the words" ? "changes of the words" : `${w}s`}`))} with the decision.`;
    case "gate.clarify-started": return `${up(whoIs(String(e.actor), o.me))} let KILN look for what is unclear in the specification.`;
    case "gate.clarified": return d.asked === 0 ? (d.how === "nothing" ? "KILN found nothing important that is unclear." : "The clarification ended without a question.") : `KILN asked ${d.asked} question${d.asked === 1 ? "" : "s"} about the specification, and ${d.answered === 0 ? "none was" : d.answered === 1 ? "one was" : `${d.answered} were`} answered.`;
    case "gate.clarify-taken-back": return `${up(whoIs(String(e.actor), o.me))} took back an answer about the specification.`;
    case "requirements.judged": { const all = Number(d.proven) + Number(d.failed) + Number(d.notProven) + Number(d.forPerson ?? 0), of = Number(d.criteria ?? 0), n = (x: number, one: string, more: string): string => `${x} ${x === 1 ? one : more}`; return Number.isFinite(all) ? `The verifier looked at ${n(all - of, "requirement", "requirements")}${of > 0 ? ` and ${n(of, "success criterion", "success criteria")}` : ""}: ${d.proven} proven, ${d.failed} failed, ${d.notProven} not proven${d.forPerson ? `, ${d.forPerson} left to a person` : ""}.` : "The verifier looked at the requirements."; }
    case "criteria.looked": { const all = Number(d.met) + Number(d.notMet); return `${up(whoIs(String(e.actor), o.me))} looked at ${all === 1 ? "one success criterion" : `${all} success criteria`} that no command can show: ${d.met} met, ${d.notMet} not met.`; }
    case "judge.answered": { const who = `The ${roleSaid(String(d.role))}`, open = Number(d.raised) + Number(d.stays), n = (x: unknown): string => `${x} objection${Number(x) === 1 ? "" : "s"}`; return d.verdict === "none" ? `${who} gave no judgment.` : open === 0 ? `${who} has no objection${Number(d.settled) > 0 ? " any more" : ""}.` : `${who} raised ${n(d.raised)}${Number(d.settled) > 0 ? `, and settled ${d.settled}` : ""}${Number(d.stays) > 0 ? `; ${n(d.stays)} from before ${Number(d.stays) === 1 ? "stays" : "stay"}` : ""}.`; }
    case "task.committed": return `${/^R/.test(String(d.task)) ? "A repair" : `Task ${String(d.task ?? "")}${d.of ? ` of ${d.of}` : ""}`} is finished${d.commit ? " and committed" : ". It needed no change"}${d.repairs ? `, after ${d.repairs === 1 ? "one repair" : `${d.repairs} repairs`}` : ""}.`;
    case "task.stopped": return `KILN stopped at “${String(d.what ?? "")}”: ${({ tests: "it does not pass its tests", nothing: "the worker changed nothing", packages: "the packages need a yes or could not be fetched", document: "the document still has faults", private: "something in it must not leave this machine", push: "the branch could not be pushed", request: "the pull request could not be opened" } as Record<string, string>)[String(d.kind)] ?? "a step could not be made or ended"}.`;
    case "task.resumed": return d.how === "end" ? "The feature was ended where it stood. Its branch stays." : `It goes on: ${d.how === "model" ? `with the model ${String(d.model)}` : d.how === "self" ? "a person has repaired it" : `it is tried again${d.hint ? " with a hint" : ""}`}.`;
    case "branch.pushed": return `KILN pushed ${d.commits === 1 ? "one commit" : `${d.commits} commits`} to the feature's branch on the code host.`;
    case "request.opened": return `${d.made === false ? "The new commits are in" : "KILN opened"} pull request ${d.number}. Nothing is merged by that.`;
    case "main.brought": return `The newest main was brought into the branch${Number(d.conflicts) > 0 ? `, with ${d.conflicts === 1 ? "one conflict" : `${d.conflicts} conflicts`} for the worker` : ""}.`;
    case "merge.asked": return `${up(whoIs(String(e.actor), o.me))} asked KILN to ${({ merge: "merge it", close: "close the pull request", rerun: "run the failed checks again", take: "take what is new on the branch", main: "bring in main" } as Record<string, string>)[String(d.what)] ?? "go on"}.`;
    case "private.cleared": return `${up(whoIs(String(e.actor), o.me))} looked at ${Array.isArray(d.places) && d.places.length !== 1 ? `${d.places.length} places` : "one place"} that looked private, and said that nothing secret stands there.`;
    case "remark.decided": return `A colleague's remark ${({ worker: "goes to the worker", roadmap: "goes on the roadmap", left: "was left" } as Record<string, string>)[String(d.how)] ?? "was read"}.`;
    case "feature.merged": return `${up(whoIs(String(d.by), o.me))} merged it ${d.where === "host" ? "on the code host" : "into main on this machine"}.`;
    case "feature.closed": return "It was closed without merging. Its branch stays.";
    case "commands.allowed": { const n = (Array.isArray(d.commands) ? d.commands.length : 0) + (d.packages ? 1 : 0); return n === 0 ? "KILN may run no command for this factory." : `KILN may run ${n === 1 ? "one command" : `${n} commands`} for this factory.`; }
    case "commands.ran": return `KILN ran ${d.kind === "packages" ? "the command for packages" : `“${String(d.command)}”`}: ${d.exit === 0 ? "it passed" : d.ended === "time" ? "it took too long" : d.ended ? "it did not end by itself" : "it failed"}.`;
    case "judge.asked-again": return `The ${roleSaid(String(d.role))} was asked to look again.`;
    case "judge.not-seen": return `Approved with ${d.parts === 1 ? "one part" : `${d.parts} parts`} that no judge had read.`;
    case "objections.answered": return `The writer answered ${Number(d.changed) + Number(d.disagrees)} of ${d.asked} objection${d.asked === 1 ? "" : "s"}: ${d.changed} with a change, ${d.disagrees} with a reason against it.`;
    case "objection.accepted": { const n = Array.isArray(d.objections) ? d.objections.length : 1; return `Approved with ${n === 1 ? "one objection" : `${n} objections`} open, with a reason.`; }
    case "comments.replied": return `The writer answered ${Number(d.changed) + Number(d.kept)} of ${d.asked} comment${d.asked === 1 ? "" : "s"}${Number(d.wordsChanged) > 0 ? `, and changed ${d.wordsChanged === 1 ? "one of a person's own words" : `${d.wordsChanged} of a person's own words`}` : ""}.`;
    case "document.committed": return `${up(list(d.files))} as approved ${Array.isArray(d.files) && d.files.length > 1 ? "are" : "is"} in a commit on the feature's branch.`;
    case "step.told": return "A step was told what it needs.";
    case "step.not-made": return "A step could not begin.";
    case "spend.stopped": return `The feature reached its limit: it has cost ${usd(d.spentUsd)} of at most ${usd(d.limitUsd)}, and the next request can cost up to ${usd(d.needsUsd)}.`;
    case "spend.raised": return `${who(d.by ?? e.actor)} raised the limit from ${usd(d.fromUsd)} to ${usd(d.toUsd)}.`;
    case "feature.archived": return "The feature was put into the archive.";
    default: return `${up(e.type.replace(/[.-]/g, " "))}.`;
  }
}
