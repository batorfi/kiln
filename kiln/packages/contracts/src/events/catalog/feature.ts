// A finished feature's archive (CORE-7, research R12) and the Operator's age-out of it (r17 sets the policy; only the type is catalogued here).
import { arrayOf, bool, entry, hexDigest, int, nonEmpty, obj, oneOfStr, str, strOrNull, type CatalogEntry } from "./builder.ts";

const usd = { type: "number", minimum: 0 } as const;
export const featureEntries: CatalogEntry[] = [
  entry("feature.archived", obj({ archive: nonEmpty, sha256: hexDigest, bytes: int, counts: obj({ docs: int, tasks: int, events: int, texts: int }) })),
  // r63: a feature that KILN builds. No title, no path and no address: `documents` is said by the file's name alone
  entry("feature.begun", obj({ feature: nonEmpty, gate: nonEmpty, base: nonEmpty, limitUsd: usd }, ["feature", "gate", "base"])),
  entry("feature.not-begun", obj({ feature: nonEmpty, reason: str })),
  entry("spend.stopped", obj({ feature: nonEmpty, unit: int, spentUsd: usd, limitUsd: usd, needsUsd: usd })),
  entry("spend.raised", obj({ feature: nonEmpty, fromUsd: usd, toUsd: usd })),
  entry("step.not-made", obj({ feature: nonEmpty, gate: nonEmpty, reason: str })),
  entry("document.checked", obj({ feature: nonEmpty, gate: nonEmpty, round: int, files: arrayOf(nonEmpty), faults: int, kinds: arrayOf(nonEmpty), again: { type: "boolean" } })),
  entry("comments.replied", obj({ feature: nonEmpty, gate: nonEmpty, asked: int, changed: int, kept: int, silent: int, wordsChanged: int })),
  entry("judge.answered", obj({ feature: nonEmpty, gate: nonEmpty, round: int, role: nonEmpty, verdict: oneOfStr("approve", "objection", "none"), raised: int, settled: int, stays: int, again: { type: "boolean" } })),
  entry("objections.answered", obj({ feature: nonEmpty, gate: nonEmpty, asked: int, changed: int, disagrees: int, silent: int })),
  entry("judge.asked-again", obj({ feature: nonEmpty, gate: nonEmpty, round: int, role: nonEmpty })),
  entry("judge.not-seen", obj({ feature: nonEmpty, gate: nonEmpty, round: int, parts: int })),
  entry("objection.accepted", obj({ feature: nonEmpty, gate: nonEmpty, round: int, objections: arrayOf(int) })),
  entry("task.committed", obj({ feature: nonEmpty, gate: nonEmpty, task: nonEmpty, of: int, files: int, repairs: int, commit: nonEmpty, with: arrayOf(nonEmpty), putBack: int }, ["feature", "gate", "task", "files", "repairs"])),
  entry("task.stopped", obj({ feature: nonEmpty, gate: nonEmpty, kind: oneOfStr("tests", "nothing", "packages", "document", "step", "private", "push", "request"), what: str, tries: int }, ["feature", "gate", "kind", "what"])),
  entry("task.resumed", obj({ feature: nonEmpty, gate: nonEmpty, how: oneOfStr("again", "model", "self", "end"), model: nonEmpty, hint: { type: "boolean" } }, ["feature", "gate", "how"])),
  // the way into main. The address of the pull request stands in a document, and never here
  entry("branch.pushed", obj({ feature: nonEmpty, commit: nonEmpty, commits: int })),
  entry("request.opened", obj({ feature: nonEmpty, commit: nonEmpty, number: int, made: { type: "boolean" } })),
  entry("main.brought", obj({ feature: nonEmpty, main: nonEmpty, conflicts: int })),
  entry("merge.asked", obj({ feature: nonEmpty, what: oneOfStr("merge", "close", "rerun", "take", "main"), commit: nonEmpty, way: oneOfStr("merge", "squash", "rebase") }, ["feature", "what", "commit"])),
  entry("private.cleared", obj({ feature: nonEmpty, places: arrayOf(nonEmpty) })),
  entry("remark.decided", obj({ feature: nonEmpty, remark: nonEmpty, how: oneOfStr("worker", "roadmap", "left") })),
  entry("feature.merged", obj({ feature: nonEmpty, commit: nonEmpty, where: oneOfStr("here", "host"), by: nonEmpty })),
  entry("feature.closed", obj({ feature: nonEmpty })),
  entry("commands.allowed", obj({ feature: nonEmpty, commands: arrayOf(nonEmpty), packages: nonEmpty, local: nonEmpty, variables: arrayOf(nonEmpty) }, ["feature", "commands"])),
  entry("commands.ran", obj({ feature: nonEmpty, kind: oneOfStr("packages", "check"), command: nonEmpty, commit: nonEmpty, ms: int, exit: int, ended: oneOfStr("time", "stopped", "not-started") }, ["feature", "kind", "command", "commit", "ms"])),
  entry("requirements.judged", obj({ feature: nonEmpty, gate: nonEmpty, round: int, commit: nonEmpty, proven: int, failed: int, notProven: int, criteria: int, forPerson: int }, ["feature", "gate", "round", "commit", "proven", "failed", "notProven"])),
  // how many success criteria a person looked at, and never what they said
  entry("criteria.looked", obj({ feature: nonEmpty, gate: nonEmpty, round: int, met: int, notMet: int })),
  entry("document.committed", obj({ feature: nonEmpty, gate: nonEmpty, round: int, commit: nonEmpty, files: arrayOf(nonEmpty) })),
  entry("step.told", obj({ unit: int, feature: nonEmpty, gate: nonEmpty, role: nonEmpty, given: arrayOf(obj({ kind: oneOfStr("feature", "document", "note", "findings", "command", "page"), name: nonEmpty, version: int, digest: hexDigest }, ["kind", "name", "digest"])), hooksLeftOut: arrayOf(nonEmpty), hooksUnread: { type: "boolean" } }, ["unit", "feature", "gate", "role", "given"])),
  // r66 (WORK-7): another feature of the same project changes files that this one changes too. `other` is null for one that is restricted
  entry("features.met", obj({ feature: nonEmpty, gate: strOrNull, other: strOrNull, factory: nonEmpty, files: arrayOf(nonEmpty) }, ["feature", "gate", "other", "factory", "files"])),
  entry("features.parted", obj({ feature: nonEmpty, other: strOrNull, factory: nonEmpty }, ["feature", "other", "factory"])),
  // two finished features tried together. The three commits say of what; no output and no code is here
  entry("pair.tried", obj({ feature: nonEmpty, others: arrayOf(nonEmpty), heads: arrayOf(nonEmpty), main: nonEmpty, state: oneOfStr("fits", "lines", "fails", "unsteady", "not-tried"), ms: int, by: strOrNull }, ["feature", "others", "heads", "main", "state", "ms", "by"])),
  entry("warning.set", obj({ path: nonEmpty, on: bool, by: nonEmpty }, ["path", "on", "by"])),
  entry("transcript.aged-out", obj({ archive: nonEmpty }), false),
];
