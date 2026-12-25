// r35 T047, T048 (FR-070 to FR-072, research.md R14): what a member tells the team from their bench. Who looks into what, a shared result with its text, and a spike that is handed on. Each is that member's own act, signed by them and
// held to the rule of `acts.ts`; none of it needs a quorum and none of it keeps anybody from anything. The member's name is part of the file's name, so nobody can put something of their own in its place.
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { readPlainFile, writePlainFile } from "#durable/plain-path.ts";
import type { JSON as Json } from "#durable/types.ts";
import { sign, verify } from "./keys.ts";
import { isName, isObject, isText, MOST_PAGE, namesIn, readJson } from "./repository.ts";

export const BENCH_DIRS = { claim: "bench/claims", shared: "bench/shared", spike: "bench/spikes" } as const;
export type BenchKind = keyof typeof BENCH_DIRS;
/** After this it is no longer shown: whoever is still at it says so again. */
export const LOOKING_ENDS_MS = 14 * 24 * 60 * 60 * 1000;
export const MOST_WORDS = 300;

interface Act { id: string; member: string; at: string; signature: string }
/** Who looks into what, in the words they confirmed. */
export interface Looking extends Act { words: string; ended?: string }
export interface SharedResult extends Act { /** `item` (r54): what somebody fed, letter for letter. It carries no labels and is no evidence. A KILN before r54 does not know the kind and shows nothing of it. */ kind: "note" | "research" | "report" | "item"; title: string; version: number; /** Of its text, which stands beside it. */ digest: string }
export interface HandedRun { text: string; state: string; exit: number | null; ms: number | null; /** Only when its owner said so. */ output?: string; outputCut?: boolean }
export interface HandedSpike extends Act {
  to: string; question: string; judgedBy: string; base: string; baseName: string; branch: string; commit: string; usedMinutes: number;
  runs: HandedRun[]; measured: { name: string; value: string; unit: string | null }[]; /** Runs that were left out. */ leftOut: number;
}
interface Of { claim: Looking; shared: SharedResult; spike: HandedSpike }

const isNumber = (v: unknown): boolean => v === null || (typeof v === "number" && Number.isFinite(v)), isCount = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;
const isCommit = (v: unknown): boolean => isText(v) && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(v);
/** Goes into git's command line on a colleague's machine. */
const isRef = (v: unknown): v is string => isText(v) && v.length <= 200 && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(v) && !/\.\.|\/\/|\/\.|\/$|\.$|\.lock(?:\/|$)/.test(v);
/** As KILN writes it. `Date.parse` alone takes any words in brackets, and a terminal would obey what stands in them. */
const isMoment = (v: unknown): v is string => isText(v) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v));
const isLine = (v: unknown, most: number): boolean => isText(v) && v.trim() !== "" && v.length <= most && !/[\r\n]/.test(v);
const isRun = (r: unknown): boolean => isObject(r) && isText(r.text) && ["done", "failed", "stopped", "interrupted"].includes(r.state as string) && isNumber(r.exit) && isNumber(r.ms) && (r.output === undefined || isText(r.output)) && (r.outputCut === undefined || typeof r.outputCut === "boolean");
const SHAPE: Record<BenchKind, (x: Record<string, unknown>) => boolean> = {
  claim: (x) => isLine(x.words, MOST_WORDS) && (x.ended === undefined || isMoment(x.ended)),
  shared: (x) => ["note", "research", "report", "item"].includes(x.kind as string) && isLine(x.title, 200) && isCount(x.version) && (x.version as number) > 0 && isText(x.digest),
  spike: (x) => isName(x.to) && isText(x.question) && isText(x.judgedBy) && isCommit(x.base) && isCommit(x.commit) && isRef(x.baseName) && isRef(x.branch) && x.branch.startsWith("spike/") && isCount(x.usedMinutes) && isCount(x.leftOut)
    && Array.isArray(x.runs) && x.runs.every(isRun) && Array.isArray(x.measured) && x.measured.every((m) => isObject(m) && isText(m.name) && isText(m.value) && (m.unit === null || isText(m.unit))),
};

export const benchName = (x: Pick<Act, "member" | "id">): string => `${x.member}--${x.id}`;
const fileOf = (kind: BenchKind, name: string): string => `${BENCH_DIRS[kind]}/${name}.json`, textFile = (name: string): string => `${BENCH_DIRS.shared}/${name}.md`;
/** The kind is signed too: one act cannot be passed off as another. */
const signed = (kind: BenchKind, { signature: _s, ...x }: Act): string => canonicalJson({ bench: kind, ...x } as unknown as Json);

export function readBench<K extends BenchKind>(repoPath: string, kind: K, name: string): Of[K] | undefined {
  const x = isName(name) ? readJson(repoPath, fileOf(kind, name)) : undefined;
  return x && isName(x.id) && isName(x.member) && isMoment(x.at) && isText(x.signature) && name === `${x.member}--${x.id}` && SHAPE[kind](x) ? (x as unknown as Of[K]) : undefined;
}
/** As filed. What a workshop may go by is in `acts.ts`. */
export const listBench = <K extends BenchKind>(repoPath: string, kind: K): Of[K][] => namesIn(repoPath, BENCH_DIRS[kind], ".json").flatMap((n) => readBench(repoPath, kind, n) ?? []);
export const verifyBench = (kind: BenchKind, x: Act, publicKeyPem: string): boolean => verify(publicKeyPem, signed(kind, x), x.signature);
/** The text of a shared result, letter for letter as it was signed; `undefined` when it is gone or somebody changed it. */
export function sharedText(repoPath: string, x: SharedResult): string | undefined {
  const text = readPlainFile(repoPath, textFile(benchName(x)));
  return text !== undefined && text.length <= MOST_PAGE && sha256Hex(text) === x.digest ? text : undefined;
}

function write<K extends BenchKind>(repoPath: string, kind: K, x: Omit<Of[K], "signature">, privateKeyPem: string): string {
  const act = { ...x, signature: "" } as unknown as Of[K] & Act, full = { ...act, signature: sign(privateKeyPem, signed(kind, act)) }, name = benchName(full), rel = fileOf(kind, name);
  if (!isName(name) || !SHAPE[kind](full as unknown as Record<string, unknown>)) throw new Error(`this cannot be told to the team: it has not the form of a ${kind === "claim" ? "research claim" : kind === "shared" ? "shared result" : "handed-on spike"}`);
  writePlainFile(repoPath, rel, JSON.stringify(full, null, 2) + "\n");
  return rel;
}
const stamp = (now: () => number): string => new Date(now()).toISOString();
/** Each returns the files it wrote. */
export const sayLooking = (repoPath: string, x: { id: string; member: string; words: string }, privateKeyPem: string, now: () => number = Date.now): string[] => [write(repoPath, "claim", { ...x, at: stamp(now) }, privateKeyPem)];
export function endLooking(repoPath: string, name: string, privateKeyPem: string, now: () => number = Date.now): string[] {
  const x = readBench(repoPath, "claim", name);
  if (!x) throw new Error(`the team was told nothing under "${name}"`);
  const { signature: _s, ...rest } = x;
  return x.ended ? [] : [write(repoPath, "claim", { ...rest, ended: stamp(now) }, privateKeyPem)];
}
export function shareResult(repoPath: string, x: { id: string; member: string; kind: SharedResult["kind"]; title: string; version: number; text: string }, privateKeyPem: string, now: () => number = Date.now): string[] {
  if (x.text.length > MOST_PAGE) throw new Error("it is longer than a shared page may be");
  const { text, ...rest } = x, rel = write(repoPath, "shared", { ...rest, digest: sha256Hex(text), at: stamp(now) }, privateKeyPem), page = textFile(benchName(x));
  writePlainFile(repoPath, page, text);
  return [rel, page];
}
export const handOver = (repoPath: string, x: Omit<HandedSpike, "at" | "signature">, privateKeyPem: string, now: () => number = Date.now): string[] => [write(repoPath, "spike", { ...x, at: stamp(now) }, privateKeyPem)];

/** Those that still say so. */
export const lookingNow = (all: readonly Looking[], nowMs: number): Looking[] => all.filter((x) => { const age = nowMs - Date.parse(x.at); return !x.ended && age < LOOKING_ENDS_MS && age > -60 * 60 * 1000; });
