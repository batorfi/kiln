// r66 T020 (FR-009 to FR-013, research R5 to R7): two features in one place, with the project's own commands as at a gate. Neither of them changes by it. One trial at a time on this machine, and with low priority: it is never in the way of work.
import { access, readFile, realpath } from "node:fs/promises";
import { join, sep } from "node:path";
import { runContained, type Proof } from "#bench/spike/contained.ts";
import { takeTurn } from "#durable/turns.ts";
import type { FeatureCopy, TogetherApi, TogetherSide, TrialEnd } from "#durable/types.ts";
import { touches, type Touched } from "#scan/touches.ts";
import * as copiesPort from "#server/copies-port.ts";
import { listsOf, readAllowed } from "./allowed-commands.ts";

export interface TogetherOptions {
  hostDir: string; factory: string; allowed: string;
  project(place: string): Promise<{ paths: string[]; read(path: string): Promise<Buffer | null> }>;
  proof(): Promise<Proof>; keys(): Set<string>;
}
/** The end of what a failing command said: what a person reads, and what a worker gets. */
const MOST_SAID = 6000;
class NotTried extends Error { override name = "NotTried"; }
/** Gives up waiting with the signal, also where the thing itself goes on. */
function orEnd<T>(signal: AbortSignal, p: Promise<T>): Promise<T> { return new Promise<T>((yes, no) => { const end = (): void => no(signal.reason as Error); if (signal.aborted) { p.catch(() => {}); return end(); } signal.addEventListener("abort", end, { once: true }); p.then(yes, no).finally(() => signal.removeEventListener("abort", end)); }); }
const named = (s: TogetherSide): string => (s.title === null ? "the other feature" : `“${s.title}”`);

export function togetherIn(o: TogetherOptions): TogetherApi {
  const one = async (copy: FeatureCopy, x: Parameters<TogetherApi["try"]>[1]): Promise<Omit<TrialEnd, "ms">> => {
    const allowed = await readAllowed(o.allowed, o.factory), commands = allowed?.commands ?? [], runs = commands.filter((c) => !x.red.includes(c)); if (!allowed || commands.length === 0) throw new NotTried("this project names no commands, so only lines and files were compared"); if (runs.length === 0) throw new NotTried("the commands fail for this feature alone already");
    const proof = await o.proof(); if (!proof.contained) throw new NotTried("KILN cannot shut in commands on this machine");
    const at = `${copy.place}.pair`, place = await copiesPort.placeForPair(at, [copy.place, ...x.others.map((s) => s.repo)]).catch((e: Error) => { throw new NotTried(e.message); }), single = x.others.length === 1 ? x.others[0]! : null, /** A path of the place means nothing to a reader, and is nobody else's business: the other feature reads this too. */ here = [...new Set([await realpath(at).catch(() => at), at])].sort((p, q) => q.length - p.length), git = (...a: string[]): Promise<string> => copiesPort.gitIn(at, a);
    const joined = (c: string[]): Promise<Awaited<ReturnType<typeof place.join>>> => place.join(c).catch((e: Error) => { throw new NotTried(e instanceof copiesPort.CopyError ? e.message : "the commits of both cannot be read"); });
    // without a command that fetches packages nobody said which list is right: then it is the one of this feature
    const lists = allowed.packages !== null ? allowed.lists : await o.project(copy.place).then((f) => listsOf(f.paths, f.read)), own = o.keys(), variables = allowed.variables.filter((v) => !own.has(v));
    const run = async (text: string, network = false): Promise<{ failed: boolean; output: string }> => {
      const r = await runContained(text, { copy: at, own: copiesPort.ownFolderOf(at), ms: allowed.minutes * 60_000, variables, low: true, ...(network ? { network: true } : allowed.local !== undefined ? { local: allowed.local } : {}), signal: x.signal }); x.signal.throwIfAborted();
      if (r.ended === "time") throw new NotTried(`\`${text}\` took longer than ${allowed.minutes} minute${allowed.minutes === 1 ? "" : "s"}`); if (r.exit === null) throw new NotTried(`\`${text}\` could not be run`); return { failed: r.exit !== 0, output: here.reduce((t, x) => t.replaceAll(`file://${x}/`, "").replaceAll(`${x}/`, ""), r.output.trimEnd()).slice(-MOST_SAID) };
    };
    /** Stands there, with its packages. False: it needs others than those that a person allowed. */
    const stand = async (commit: string): Promise<boolean> => {
      x.signal.throwIfAborted(); await place.stand(commit); const f = await o.project(at); if ((await listsOf(f.paths, f.read)) !== lists) return false;
      if (allowed.packages !== null && (await run(allowed.packages, true)).failed) throw new NotTried("the packages could not be fetched"); return true;
    };
    const both = await joined([x.main, x.head, ...x.others.map((s) => s.head)]); if (both.at === 1) throw new NotTried("this feature conflicts with main, and that comes first"); if (both.commit === null) return { state: "lines", files: both.conflicts.slice(0, 50) };
    if (!(await stand(both.commit))) throw new NotTried("both together need another list of packages than the one that is allowed");

    const places = async (said: string): Promise<Pick<TrialEnd, "places">> => {
      if (!single) return {}; const inside = (await realpath(at)) + sep, show = (c: string) => (p: string): Promise<string | null> => git("show", `${c}:${p}`).catch(() => null);
      const side = async (head: string): Promise<Touched> => { const from = (await git("merge-base", x.main, head)).trim(); return { files: (await git("diff", "--name-only", "--no-renames", "--diff-filter=AMD", "-z", from, head)).split("\0").filter(Boolean), before: show(from), after: show(head) }; };
      try { // what it finds is an extra: without it the trial is worth as much
        const found = await touches([await side(x.head), await side(single.head)], { files: (await git("ls-tree", "-r", "--name-only", "-z", both.commit!)).split("\0").filter(Boolean), text: async (p) => { const f = await realpath(join(at, p)).catch(() => null); return f?.startsWith(inside) ? readFile(f, "utf8").catch(() => null) : null; } }, said);
        return found.length === 0 ? {} : { places: found.map((t) => ({ name: t.name, by: t.by === 0 ? "this" as const : "other" as const, at: t.at, gone: t.gone, used: t.used })) };
      } catch { return {}; }
    };
    let unsteady: { command: string; says: string } | null = null;
    for (const c of runs) {
      const first = await run(c); if (!first.failed) continue; const second = await run(c); if (!second.failed) { unsteady ??= { command: c, says: first.output }; continue; }
      const found = await places(second.output); // read while both stand there
      if (single) for (const [head, who] of [[single.head, named(single)], ...((await copiesPort.gitIn(at, ["merge-base", "--is-ancestor", x.main, x.head]).then(() => true, () => false)) ? [] : [[x.head, "this feature with the newest main"]])] as [string, string][]) {
        const alone = await joined([x.main, head]); if (alone.commit === null) throw new NotTried(`${who} conflicts with main, so nothing can be said about both`); if (!(await stand(alone.commit))) throw new NotTried(`\`${c}\` fails with both, and ${who} needs another list of packages than the one that is allowed, so KILN cannot tell why`);
        if ((await run(c)).failed) throw new NotTried(`\`${c}\` fails for ${who} without the other one too, so nothing can be said about both`);
      }
      return { state: "fails", command: c, says: second.output, ...found };
    }
    return unsteady ? { state: "unsteady", ...unsteady, ...(await places("")) } : { state: "fits", ...(await places("")) };
  };
  return {
    main: async (copy) => (await copiesPort.mainOf(copy.place, { ask: false })).commit,
    try: (copy, x) => orEnd(x.signal, access(o.hostDir).then(() => takeTurn(join(o.hostDir, "pair-turn"), async (): Promise<TrialEnd> => {
      x.signal.throwIfAborted(); x.began(); const from = Date.now(), at = `${copy.place}.pair`;
      try { return { ...(await one(copy, x)), ms: Date.now() - from }; } catch (e) { if (x.signal.aborted) throw x.signal.reason; if (e instanceof NotTried) return { state: "not-tried", why: e.message.slice(0, 500), ms: Date.now() - from }; throw e; } finally { await copiesPort.endPlace(at).catch(() => {}); }
    }, { who: o.factory }))),
  };
}
