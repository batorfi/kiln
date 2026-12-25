// r35 T047 (contracts/bench.md): `kiln team research`, `kiln team share` and `kiln team shared`. What leaves is printed exactly as the others will have it, and goes only after a yes.
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { inPlain } from "#bench/spike/command.ts";
import { benchName, lookingNow } from "#team/bench.ts";
import { needTrust } from "#team/trust.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { endTold, lookAtTeam, prepareShare, share, sharedNamed, tell, wordsForTeam, type Sent } from "./bench-team.ts";
import { refOfShared, toldIn } from "./shared-results.ts";
import { terminal, type Asker } from "./spike-commands.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln team research say "<words>" [--yes]        tells the team what you look into. It keeps nobody from anything
       kiln team research end <id> | list
       kiln team share <note, research or spike> [--yes]    its text goes to the team, signed by you
       kiln team shared [<id>] [--look]                     what members shared; --look: fetch first
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
export interface Shows { a: BenchArgs; asker: Asker; say(text: string, data: unknown): void }
/** Shown first, then sent. The answer is a person's at the terminal, or --yes. */
export async function agreed({ a, asker, say }: Shows, shown: string, question: string, data: object): Promise<boolean> {
  if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); return true; }
  const answer = a.has("json") ? null : await asker.ask(`${shown}\n\n${question} [y/N] `);
  if (answer !== null && /^y(es)?$/i.test(answer)) return true;
  say(answer === null ? `${shown}\n\nNothing was sent. To agree: --yes` : "Nothing was sent.", { needs: "yes", ...data });
  return false;
}
export const arrival = (s: Sent): string => (s.arrived ? "" : `\nIt did not reach the team yet (${s.why}). It goes out with the next publication: kiln team publish`);
const plain = (t: string): string => inPlain(t.replaceAll("\t", "    ")).text, line = (t: string): string => plain(t).replaceAll("\n", " ");

export async function benchTeamCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: ["by", "host-dir", "config-dir"], switches: ["yes", "look", "json"] });
  if ("error" in a) return usage(a.error);
  const configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR, hostDir = a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH; let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir, configDir, by: a.one("by")?.replace(/^human@/, ""), vaults: benchVaults() });
    return await act({ a, asker, say: (text, data) => console.log(a.has("json") ? JSON.stringify(data) : text) }, desk, configDir, a.words);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message })); else console.error((e as Error).message);
    return 1;
  } finally { desk?.store.close(); }
}
async function act(x: Shows, desk: Desk, configDir: string, [sub, ...rest]: string[]): Promise<number> {
  const one = (what: string): string => { if (rest.length !== 1) throw new Usage(`name one ${what}`); return rest[0]!; };
  if (sub === "share") {
    const s = prepareShare(desk, configDir, one("note, research or spike"));
    const shown = `This is what leaves, for everybody who can read the team space:\n\n${plain(s.text)}\nNo secret was found in it, and nothing restricted.${s.version > 1 ? ` It takes the place of version ${s.version - 1}; the history of the team space keeps that.` : ""}${s.beside ? " The file kept beside the note stays with you." : ""}\nYour notes and the outputs of runs stay with you. It is signed by you, and cannot be taken back.`;
    if (!(await agreed(x, shown, "Share it?", { share: s }))) return 1;
    const sent = await share(desk, configDir, s);
    x.say(`Shared as ${sent.id}.${arrival(sent)}`, sent);
    return 0;
  }
  if (sub === "shared") {
    if (x.a.has("look")) { const r = await lookAtTeam(desk, configDir); if (r.unreachable && !x.a.has("json")) console.log(`The team space cannot be reached (${r.unreachable}). This is what was known before.\n`); }
    if (rest.length > 0) { const s = sharedNamed(desk, one("shared result")); x.say(`${line(s.title)}\nShared by ${s.member} on ${s.at.slice(0, 10)}, version ${s.version}\n\n${plain(s.text)}`, { ...s, ref: refOfShared(s) }); return 0; }
    needTrust(desk.teamSpace);
    const all = toldIn(desk.hostDir).shared.sort((p, q) => q.at.localeCompare(p.at));
    x.say(all.length === 0 ? "Nobody shared a result yet." : all.map((s) => `${benchName(s)}  ${line(s.title)}\n    ${s.kind === "note" ? "a note" : s.kind === "report" ? "a spike's report" : s.kind === "item" ? "from their Feed" : "a research result"}, ${s.at.slice(0, 10)}`).join("\n"), all.map(({ text: _t, signature: _s, ...s }) => ({ ...s, ref: refOfShared(s) })));
    return 0;
  }
  const [what, ...more] = rest;
  if (what === "say") {
    const words = wordsForTeam(more.join(" "));
    if (!(await agreed(x, `The team will read:\n\n  ${words}\n\nwith your name and today's date. It keeps nobody from doing the same.`, "Tell them?", { words }))) return 1;
    const sent = await tell(desk, configDir, words);
    x.say(`The team sees it as ${sent.id}. When you are done: kiln team research end ${sent.id}${arrival(sent)}`, sent);
    return 0;
  }
  if (what === "end" && more.length === 1) { const sent = await endTold(desk, configDir, more[0]!); x.say(`The team no longer sees it.${arrival(sent)}`, sent); return 0; }
  if (what === "list" && more.length === 0) {
    needTrust(desk.teamSpace);
    const all = lookingNow(toldIn(desk.hostDir).looking, Date.now());
    x.say(all.length === 0 ? "Nobody said what they look into." : all.map((l) => `${line(l.words)}\n    ${l.member}, since ${l.at.slice(0, 10)}  (${benchName(l)})`).join("\n"), all.map((l) => ({ id: benchName(l), words: l.words, by: l.member, since: l.at })));
    return 0;
  }
  throw new Usage("say, end or list");
}
