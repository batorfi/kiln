// r32 T020 (FR-013, research R7): the factory that is meant. A command that needs one and names none gets the only one there is; with several, KILN names them. `--in` names one by its name everywhere, where only `--store` with a folder worked before.
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { meantBy } from "./command-list.ts";
import { factoriesOf } from "./factory-service.ts";
import { named } from "./team-words.ts";

/** The commands that cannot begin without `--store`. A test holds this to their usage texts. The others look for the factory themselves (`which-record.ts`) or need none. */
export const NEEDS_STORE: ReadonlySet<string> = new Set([
  "owner", "status", "notify set", "gate brief", "gate state", "gate move", "gate open", "gate evidence", "gate opinion", "gate delegate", "unit steer", "unit decide-risky", "feature state", "feature admit", "feature next", "feature limit", "feature move",
  "roadmap rows", "roadmap proposals", "roadmap evidence", "roadmap version", "roadmap row", "roadmap shape", "roadmap alternative", "roadmap ask", "roadmap proposal", "roadmap correction", "director ask", "director ask-draft", "director accept", "director reject",
  ...["list", "map", "show", "edit", "check", "diff", "coverage", "pinned", "differences", "links", "start", "import", "correct", "accept", "take", "talk", "say", "write-up", "research", "opinion", "as-is", "setup", "share", "approve", "owner", "drop", "defer", "adopt", "resolve", "compare", "team", "decline", "forget"].map((w) => `concept ${w}`),
  "brief draft", "brief show", "brief approve", "decision propose", "decision approve-list", "decision list", "decision show", "decision decide", "skeleton init", "skeleton verify", "scan status", "scan report", "scan profile", "scan correct", "scan start",
  "wiki links", "wiki findings", "wiki ingest", "wiki query", "wiki file", "wiki stop", "wiki lint", "wiki revert", "wiki propose", "wiki maturity", "note link", "note ask",
  ...["list", "read", "diff", "plan", "comment", "edit", "source", "back-to", "new", "brief", "answer", "approve", "confirm", "follow-up", "revise", "again", "go-on", "stop", "cancel", "complete", "take-back", "drop"].map((w) => `research ${w}`), "research", "spike start", "spike ask", "spike conclude", "spike take",
  ...["list", "show", "propose", "evidence", "edit", "merge", "close", "reopen", "to-roadmap", "to-team"].map((w) => `candidate ${w}`), "team adopt", "team hand-over", "record show", "record status", "record verify", "record archive-show", "record rebuild-log", "check model", "factory set-profile",
]);
/** These take a factory only with some of their words, and then they need it. */
const SOMETIMES: Readonly<Record<string, (a: readonly string[]) => boolean>> = { "feed route": (a) => ["gate-evidence", "step-question", "candidate"].includes(valueOf(a, "destination") ?? ""), "check config": (a) => a.includes("--apply"), "note promote": (a) => valueOf(a, "to") !== undefined };
/** r70: these read a knowledge base and can do without a factory: for another base than a factory's, or where there is none yet. With one they look in its pages, and would otherwise say that nothing is there. */
const IF_ANY: ReadonlySet<string> = new Set(["wiki search", "wiki read", "wiki for-zed"]), ofFactory = (a: readonly string[]): boolean => (valueOf(a, "vault") ?? "factory") === "factory" && valueOf(a, "vault-path") === undefined;
/** A concept that is drawn from an explore space needs no factory. */
const ELSEWHERE = (name: string, a: readonly string[]): boolean => name.startsWith("concept ") && valueOf(a, "from-space") !== undefined;
/** The value of an option, as `--in x` or `--in=x`. */
function valueOf(a: readonly string[], name: string): string | undefined { const i = a.findIndex((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return i < 0 ? undefined : a[i]!.includes("=") ? a[i]!.slice(name.length + 3) : a[i + 1]; }
const without = (a: readonly string[], name: string): string[] => { const i = a.findIndex((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return i < 0 ? [...a] : [...a.slice(0, i), ...a.slice(i + (a[i]!.includes("=") ? 1 : 2))]; };

/** The same words with the factory in them. A text: which one is not known. `quiet`: another agent asks, and gets no names that it may not have. */
export function withFactoryNamed(argv: readonly string[], quiet = false): string[] | string {
  const end = argv.indexOf("--"), mine = end < 0 ? argv : argv.slice(0, end), tail = end < 0 ? [] : argv.slice(end), name = meantBy(argv).name, same = [...argv];
  const perhaps = name !== null && IF_ANY.has(name) && ofFactory(mine);
  if (name === null || !(perhaps || NEEDS_STORE.has(name) || SOMETIMES[name]?.(mine)) || valueOf(mine, "store") !== undefined || ELSEWHERE(name, mine) || mine.includes("--help")) return same;
  const all = factoriesOf(resolve(valueOf(mine, "host-dir") ?? DEFAULT_HOST_STORE_PATH), resolve(valueOf(mine, "config-dir") ?? DEFAULT_CONFIG_DIR)), asked = valueOf(mine, "in"), some = asked === undefined ? all : all.filter((x) => x.id === asked || x.name.toLowerCase() === asked.toLowerCase());
  if (some.length === 1) return [...without(mine, "in"), "--store", some[0]!.store, ...tail]; if (quiet || (perhaps && all.length === 0 && asked === undefined)) return same;
  const list = all.map((x) => named(x.name)).join(", ");
  return all.length === 0 ? "This workshop has no factory yet. kiln init makes one. A factory elsewhere is named with --store and its folder" : asked === undefined ? `This workshop has ${all.length} factories. Say which one with --in: ${list}` : some.length === 0 ? `This workshop has no factory "${named(asked)}". It has: ${list}` : `More than one factory is called "${named(asked)}". Give its id: ${some.map((x) => x.id).join(", ")}`;
}
