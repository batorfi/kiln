// `kiln concept` (r59 T024, contracts/concept.md): work out what the product should be, in conversation. The talk and the draft are the person's alone; the shared set hears of them only when
// they share or approve. Whatever a model suggests waits for their accept.
import { createInterface } from "node:readline";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { ConceptError } from "#knowledge/concepts/approve.ts";
import { openQuestions, parseBlocks } from "#knowledge/concepts/blocks.ts";
import { bare } from "#knowledge/concepts/page.ts";
import { readDraft } from "#bench/concept/draft.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { benchArgs } from "./bench-args.ts";
import { Usage } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { searchMissing } from "./concept-setup.ts";
import { printable } from "#scan/secrets.ts";
import { drop } from "#bench/concept/suggestions.ts";
import { withPlace } from "./concept-port.ts";
import { catchUp } from "./concept-team.ts";
import { aimOf, mine, numbered, show, check, take, numbers, write, spoken, turn, modelLine, reviewOf, chosen, type Ctx, type Say } from "./concept-service.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln concept setup --store <dir> [--model <id> | --local] [--research off|named|search] [--this-factory-only] [--yes]     what may leave this machine
       kiln concept as-is --store <dir> | --from-space <space> [--area <name>] [--measured-only] [--yes]     what the code is today, as a draft (the factory must run, unless --measured-only)
       kiln concept correct <name> <idea> --with <text> --store <dir>     your words in place of one sentence; it is not offered again
       kiln concept start <name> --store <dir> [--from <file> | --note <id> | --concept <name>] [--with-brief] [--departs-from <as-is page>] [--experience]     vision, brief, prd, map, vocabulary, decisions, or a name of your own
       kiln concept talk <name> --store <dir>                     a conversation (the factory must run)
       kiln concept say <name> "text" --store <dir>               one message (the factory must run)
       kiln concept show <name> --store <dir> [--approved | --version <n>]
       kiln concept edit <name> --store <dir>                     where your draft is: open it in any editor
       kiln concept accept <name> (<suggestion>... | --all) --store <dir>
       kiln concept drop <name> (<suggestion>... | --draft) --store <dir>
       kiln concept write-up <name> --store <dir> [--section <heading>]   your ideas as finished text, to accept or not
       kiln concept research <name> "question" --store <dir> [--web <address>]... [--path <pattern>]...   shows a plan (the factory must run)
       kiln concept take <name> <research> [<finding>...] --store <dir> [--section <heading>]   shows its findings, or brings some in
       kiln concept opinion <name> --store <dir> [--model <id>] [--yes] | --last | --take <n>   what another model says of your draft: shown first which and where, then asked (the factory must run)
       kiln concept check <name> --store <dir>
       kiln concept diff <name> --store <dir> [--with <version>] [--confirm]
       kiln concept share <name> --store <dir>                    puts the draft in the shared set, as a draft
       kiln concept approve <name> --digest <digest> --store <dir> [--interface true|false]
       kiln concept owner <name> --to <person> --store <dir>
       kiln concept import <file> --as <name> --store <dir>       a PRD or concept you already have, as a draft
       kiln concept coverage --store <dir>                        which requirements have a roadmap row, and how settled the concepts behind the rows are
       kiln concept defer <requirement> (--reason <text> | --undo) --store <dir>
       kiln concept pinned <feature> --store <dir>                which versions a feature is built from, and which are newer
       kiln concept adopt <feature> [<concept>...] --reason <text> --store <dir>   the feature takes newer versions, from its next step on
       kiln concept differences [<difference>] [--all] --store <dir>   where merged code and the concept say different things
       kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>] --store <dir>   you decide; KILN changes neither
       kiln concept compare <feature> --store <dir>               compares a merged feature again (the factory must run)
       kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>   one set for a team (kiln team init | join)
       kiln concept links [<name>] [--all] [--approve <n> [--digest <digest>] | --turn-down <n> | --bring-back <n>] --store <dir>   lines that would lead from a concept to a research
       kiln concept decline --store <dir>                         do not offer a concept set for this codebase again
       kiln concept list | map [<name>] --store <dir>
       kiln concept forget <name> --store <dir> [--yes]           deletes the conversation
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]; a factory that does not run: [--factory <name>] [--vault-path <dir>]; a draft in an explore space: --from-space <space> [--home <folder>] in place of --store`;
const VALUES = ["store", "from", "as", "note", "concept", "version", "section", "with", "digest", "interface", "to", "by", "host-dir", "config-dir", "factory", "vault-path", "model", "research", "web", "path", "reason", "from-space", "home", "area", "departs-from", "take", "approve", "turn-down", "bring-back"];
const SWITCHES = ["json", "approved", "all", "draft", "confirm", "yes", "with-brief", "local", "this-factory-only", "undo", "measured-only", "experience", "last"];
export async function conceptCommand(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const [sub, ...rest] = a.words;
  const aim = aimOf(sub, rest, a, { talk: { run: talk, model: true } });
  if ("error" in aim) return usage(aim.error);
  const { command, name, words } = aim;
  const configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR;
  let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir, by: a.one("by"), vaults: benchVaults() });
    const d = desk;
    const say: Say = (text, data) => console.log(a.has("json") ? JSON.stringify(data) : printable(text)); // a page can quote somebody's code: nothing in it steers the terminal
    return await withPlace(a, d, configDir, async (place) => {
      const c: Ctx = { a, desk: d, author: { store: d.store, owner: bare(d.owner) }, place, say, json: a.has("json") };
      if (!(sub === "team" && rest[0] === "leave")) for (const line of await catchUp(c)) console.error(printable(line)); // beside what was asked, which may be read by a program
      return command.run(c, name, words);
    }, command.model);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    const findings = e instanceof ConceptError ? e.findings : [];
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message, ...(findings.length > 0 ? { findings } : {}) }));
    else console.error(printable([(e as Error).message, ...findings.filter((f) => f.stops).map((f) => `  ✗ ${f.text}`)].join("\n")));
    return 1;
  } finally {
    desk?.store.close();
  }
}

// ── a conversation, line by line ──
const HELP = "Write what you think, and an empty line sends nothing. /show  /accept <numbers>  /drop <numbers>  /write-up [section]  /check  /end";
async function talk(c: Ctx, name: string): Promise<number> {
  chosen(c);
  const id = (await mine(c, name)).draft.id;
  const first = Math.max(0, ...c.desk.store.conceptSuggestions(id).map((s) => s.n));
  let takenIn = 0;
  const missing = searchMissing(c.place.configDir, c.place.factoryId);
  console.log(`${modelLine(c)}\n${missing ? `${missing}\n` : ""}This conversation is yours alone. Nothing enters your draft until you accept it.\n${HELP}`);
  const last = c.desk.store.conceptMessages(id).at(-1);
  if (last) console.log(`\nYou were here:\n${last.text}${last.detail.question ? `\n\n${last.detail.question.text}` : ""}`);
  const rl = createInterface({ input: process.stdin, output: process.stdin.isTTY ? process.stdout : undefined, prompt: "\n> " });
  let ended = false; // piped input ends while a line is still being answered
  rl.once("close", () => { ended = true; });
  const ask = (): void => { if (!ended) rl.prompt(); };
  ask();
  for await (const raw of rl) {
    const line = raw.trim();
    try {
      const [cmd, ...rest] = line.split(/\s+/);
      const o = await numbered(c, id); // what was written in the editor meanwhile counts
      if (line === "") { /* nothing said */ }
      else if (cmd === "/end") break;
      else if (cmd === "/show") await show(c, name);
      else if (cmd === "/check") await check(c, name);
      else if (cmd === "/accept") { const r = await take(c, o, numbers(rest)); takenIn += r.accepted.length; console.log(r.text); }
      else if (cmd === "/drop") { drop(c.author, id, numbers(rest)); console.log(`Dropped: ${rest.join(", ")}`); }
      else if (cmd === "/write-up") await write(c, o, rest.length > 0 ? rest.join(" ") : undefined);
      else if (cmd.startsWith("/")) console.log(HELP);
      else console.log(`\n${spoken(c, id, await turn(c, o, { task: "talk" }, line))}`);
    } catch (e) {
      console.log((e as Error).message);
    }
    ask();
  }
  rl.close();
  // FR-014: what was settled, what is open, what could come next. From what KILN knows, not from what a model says of it.
  const o = readDraft(c.author, id);
  const open = openQuestions(parseBlocks(o.text));
  const review = await reviewOf(c, o);
  const stops = review.findings.filter((f) => f.stops);
  const unwritten = o.ideas.some((i) => !i.removed && !i.wording.writtenUp);
  const waiting = o.suggestions.length;
  console.log([
    "", "── where it stands ──", `Settled: ${o.ideas.filter((i) => !i.removed).length} ideas in your draft${takenIn > 0 ? `, ${takenIn} of the suggestions among them taken in now` : ""}.`,
    `Open: ${open.length > 0 ? open.map((q) => `\n  - ${q}`).join("") : "no question stands in the draft."}`,
    ...(waiting > 0 ? [`Not answered: ${waiting} suggestion${waiting === 1 ? "" : "s"}${first > 0 ? "" : " from this conversation"} (${o.suggestions.map((s) => s.n).join(", ")}).`] : []),
    `Next: ${waiting > 0 ? `answer the suggestions (kiln concept show ${name})` : unwritten ? `have it written up as finished text (kiln concept write-up ${name})` : stops.length > 0 ? `${stops[0].text}` : `check it and approve it (kiln concept check ${name})`}.`,
  ].join("\n"));
  return 0;
}

