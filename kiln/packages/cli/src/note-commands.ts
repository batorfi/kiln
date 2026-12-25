// `kiln note` (r34 T025, contracts/bench.md): a person's private notebook, from the command line. Capturing needs no running factory and asks nothing. Drafting takeaways needs one
// (`--store`), and what goes to it is a session's identifier — the notes stay in the private store both read.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { captureCode, captureFile, capturePiped, captureText, captureVoice, captureWeb } from "#bench/capture.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { noteCaptured, webContacted, notePromotedToTeam } from "#bench/events.ts";
import { bodyOf } from "#bench/notebook.ts";
import { beginPromotion, cancelPromotion, confirmPromotion, promotionFile, promotionsOf, promotionText, type Tier } from "#bench/promote.ts";
import { askedAnswer, whatToDo } from "#bench/tend.ts";
import { whyStopped } from "#bench/research.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { readConfig } from "#record/config/read.ts";
import { webPolicyFor } from "#record/config/research-policy.ts";
import { Usage, withFactory } from "./bench-client.ts";
import { changeSettings, keepItem } from "./bench-service.ts";
import { inPlain } from "#bench/spike/command.ts";
import { withBench } from "./bench-views.ts";
import { linkTo } from "./candidate-service.ts";
import { focusOn, focusView, setFocus } from "./focus-service.ts";
import { linkToGate } from "./gate-links.ts";
import { factoryTiers, teamTier } from "./promotion-tiers.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln note "text"
       kiln note add (--text <text> | --file <path> | --code <file>:<first>-<last> | --voice <path> | --web <address> [--factory <name>] | --item <page|brief|finding|verdict|feed>:<id> [--store <dir>])
       kiln note add                                  keeps what is piped in
       kiln note list | show <note> | clear <note>    clear: a flagged text is not a secret
       kiln note promote <note>... --to <workshop|factory|team> --store <dir>
       kiln note promote (--show | --confirm | --cancel) <promotion> [--store <dir>]
       kiln note suggestions [--accept <id> | --dismiss <id>]
       kiln note ask "question" --store <dir>
       kiln note link <note, research or spike> --candidate <candidate> --store <dir>    its time and cost count there, without your name
       kiln note link <note, research or spike> --gate <feature>:<gate> [--off] --store <dir>    once it is knowledge, the brief of that gate shows it
       kiln note settings [--folder <path>] [--remote-keeper on|off] [--suggestions on|off] [--transcriber <command>]
       kiln note settings --focus on|off [--store <dir>]    on: only judged gates and policy stops reach you. off: says what was held back
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const VALUES = ["text", "file", "code", "voice", "item", "web", "factory", "store", "to", "show", "confirm", "cancel", "folder", "remote-keeper", "suggestions", "transcriber", "accept", "dismiss", "candidate", "gate", "focus", "by", "host-dir", "config-dir"];
const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };

export async function noteCommand(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: VALUES, switches: ["json", "off"] });
  if ("error" in a) return usage(a.error);
  const [sub, ...rest] = a.words;
  if (sub === undefined) return usage("what should be kept?");
  const say = (text: string, data: unknown): void => console.log(a.has("json") ? JSON.stringify(data) : text);
  let desk: Desk | undefined;
  try {
    desk = openDesk({
      hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? DEFAULT_CONFIG_DIR, by: a.one("by"),
      vaults: { factory: DEFAULT_FACTORY_VAULT_PATH, workshop: DEFAULT_WORKSHOP_VAULT_PATH },
    });
    switch (sub) {
      case "list": return list(desk, say);
      case "show": return show(desk, id(rest), say);
      case "clear": return clear(desk, id(rest), say);
      case "settings": return a.has("focus") ? await focus(desk, a, say) : settings(desk, a, say);
      case "suggestions": return suggestions(desk, a, rest, say);
      case "ask": return await ask(desk, a, rest.join(" "), say);
      case "link": return await link(desk, a, id(rest), say);
      case "promote": return await promote(desk, a, rest, say);
      default: return await capture(desk, a, sub === "add" ? null : a.words.join(" "), rest, say);
    }
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message }));
    else console.error((e as Error).message);
    return 1;
  } finally {
    desk?.store.close();
  }
}
type Say = (text: string, data: unknown) => void;
const id = (words: string[]): string => { if (words.length !== 1) throw new Usage("name one note (to keep a text that begins with this word, put it in quotes after: kiln note add --text)"); return words[0]; };

async function capture(desk: Desk, a: BenchArgs, text: string | null, rest: string[], say: Say): Promise<number> {
  const kinds = ["text", "file", "code", "voice", "item", "web"].filter((k) => a.has(k));
  if (kinds.length > (text === null ? 1 : 0)) throw new Usage(text === null ? "keep one thing at a time" : `use "kiln note add --${kinds[0]} …"`);
  if (text === null && rest.length > 0) throw new Usage(`"${rest[0]}" was not expected`);
  const { notebook } = desk;
  const value = kinds[0] && a.one(kinds[0])!;
  let warning: string | undefined;
  let note;
  if (text !== null) note = captureText(notebook, text);
  else if (kinds[0] === "text") note = captureText(notebook, value!);
  else if (kinds[0] === "file") note = captureFile(notebook, value!);
  else if (kinds[0] === "code") note = captureCode(notebook, value!);
  else if (kinds[0] === "item") note = await keepItem(desk, value!, { vaults: { factory: DEFAULT_FACTORY_VAULT_PATH, workshop: DEFAULT_WORKSHOP_VAULT_PATH, team: join(desk.teamSpace, "knowledge") }, storeDir: a.one("store") });
  else if (kinds[0] === "web") {
    // whose policy? the researcher's, in the factory named, or the only one there is
    const configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR;
    const parsed = readConfig(configDir);
    const factory = a.one("factory") ?? (parsed.factories.size === 1 ? [...parsed.factories.keys()][0] : undefined);
    if (factory === undefined && parsed.factories.size > 1) throw new Usage(`whose policy applies? name one with --factory: ${[...parsed.factories.keys()].join(", ")}`);
    const policy = webPolicyFor(parsed, factory ?? "default", "researcher");
    note = await captureWeb(notebook, value!, policy, (noteId, host) => webContacted(desk.workshopLog, { noteId }, host, policy.policy));
  } else if (kinds[0] === "voice") {
    const v = captureVoice(notebook, desk.store, value!);
    note = v.note;
    if (v.notTranscribed) warning = `the recording is kept, but not as text: ${v.notTranscribed}`;
  } else {
    if (process.stdin.isTTY) throw new Usage("pipe something in, or say what to keep");
    note = capturePiped(notebook, readFileSync(0));
  }
  if (note.source !== "fed") noteCaptured(desk.workshopLog, note, desk.owner); // the Feed said it itself
  if (note.secretFlag) warning = `it may contain a secret (${note.secretFlag}): it stays here, and is not promoted or shown to a model until you run "kiln note clear ${note.id}"`;
  if (notebook.historyProblem) warning ??= `kept, but not in the notebook's history: ${notebook.historyProblem}`;
  say(`kept ${note.id}${warning ? `\n${warning}` : ""}`, { id: note.id, path: join(notebook.folder(), note.path), ...(warning ? { warning } : {}) });
  return 0;
}

const state = (n: { secretFlag: string | null; clearedAt: number | null; restricted: boolean }): string => [n.secretFlag && n.clearedAt === null ? "may contain a secret" : "", n.restricted ? "restricted" : ""].filter(Boolean).join(", ");
function list(desk: Desk, say: Say): number {
  const notes = desk.notebook.list();
  const first = (nid: string): string => bodyOf(desk.notebook.read(nid).text).trim().split("\n")[0]!.slice(0, 70);
  const rows = notes.map((n) => ({ id: n.id, captured: new Date(n.capturedAt).toISOString(), source: n.source, path: n.path, state: state(n), firstLine: first(n.id) }));
  say(rows.length === 0 ? "no notes yet" : rows.map((r) => `${r.id}  ${r.captured.slice(0, 16).replace("T", " ")}  ${r.source.padEnd(10)}  ${r.firstLine}${r.state ? `  [${r.state}]` : ""}`).join("\n"), rows);
  return 0;
}
function show(desk: Desk, noteId: string, say: Say): number {
  const { note, text } = desk.notebook.read(noteId);
  const pages = promotionsOf(desk.store, note.id).flatMap((p) => p.pages.map((page) => `${p.tier}: ${page}`));
  say(`${join(desk.notebook.folder(), note.path)}${state(note) ? `\n[${state(note)}]` : ""}${pages.length > 0 ? `\npromoted to ${pages.join(", ")}` : ""}\n\n${text}`, { ...note, text, promotedTo: pages });
  return 0;
}
function clear(desk: Desk, noteId: string, say: Say): number {
  const { note } = desk.notebook.read(noteId);
  if (note.secretFlag) desk.store.clearNote(note.id);
  say(note.secretFlag ? `${note.id} is cleared. If its text changes, it is checked again.` : `${note.id} was not flagged`, { id: note.id, cleared: note.secretFlag !== null });
  return 0;
}
/** r35 (FR-066). Without a running factory it says what was held back at the bench, and that there may be more. */
async function focus(desk: Desk, a: BenchArgs, say: Say): Promise<number> {
  const v = a.one("focus"); if (v !== "on" && v !== "off") throw new Usage("--focus is on or off");
  if (v === "on") { setFocus(desk, true); say("Focus is on. Judged gates and policy stops still reach you. Every gate keeps waiting, and Needs you lists everything.", { on: true, since: focusOn(desk)!.since }); return 0; }
  if (!focusOn(desk)) { say("Focus is off.", { on: false, held: [] }); return 0; }
  const items = a.has("store") ? await withFactory(a, desk, (c) => c.needs()) : []; // read first: when the factory does not answer, focus is still on
  setFocus(desk, false);
  const f = focusView(desk, withBench(items, desk));
  say([f.held.length === 0 ? "Focus is off. Nothing was held back." : `Focus is off. While you were working:\n${f.held.map((h) => `  ${inPlain(h.text).text}`).join("\n")}`, ...(a.has("store") ? [] : ["What a factory held back is named with --store <dir>, or in: kiln needs --store <dir>"])].join("\n"), f);
  return 0;
}
function settings(desk: Desk, a: BenchArgs, say: Say): number {
  const { store, notebook } = desk;
  const onOff = (flag: string): "on" | "off" | undefined => { const v = a.one(flag); if (v !== undefined && v !== "on" && v !== "off") throw new Usage(`--${flag} is on or off`); return v; }, transcriber = a.one("transcriber");
  changeSettings(desk, { remoteKeeper: onOff("remote-keeper"), suggestions: onOff("suggestions"), folder: a.one("folder"), transcriber });
  const now = { owner: desk.owner, notebook: notebook.folder(), ownVault: notebook.isOwnVault, remoteKeeper: store.setting("remoteKeeper") ?? "off", suggestions: store.setting("suggestions") ?? "on", transcriber: store.setting("transcriber") || null };
  say([
    `notebook        ${now.notebook}${now.ownVault ? "  (your own vault: KILN writes only in its KILN folder)" : ""}`,
    `remote keeper   ${now.remoteKeeper}${now.remoteKeeper === "on" ? "  (your notes may be sent to a model that is not on this machine)" : ""}`,
    `suggestions     ${now.suggestions}`,
    `transcriber     ${now.transcriber ?? "not set"}${transcriber ? "\nKILN runs this program with your recordings. It cannot check that the program itself stays offline." : ""}`,
  ].join("\n"), now);
  return 0;
}

function suggestions(desk: Desk, a: BenchArgs, rest: string[], say: Say): number {
  const { store } = desk;
  if (rest.length > 0 || (a.has("accept") && a.has("dismiss"))) throw new Usage("accept or dismiss one suggestion");
  const chosen = a.one("accept") ?? a.one("dismiss");
  if (chosen !== undefined) {
    const s = store.suggestion(chosen);
    if (!s) throw new Error(`no suggestion ${chosen}`);
    const answer = a.has("accept") ? "accepted" : "dismissed";
    if (!store.answerSuggestion(chosen, answer) && s.state !== answer) throw new Error(`${chosen} was already ${s.state}`);
    say(answer === "accepted" ? whatToDo(s) : `${chosen} is dismissed. It does not come back unless the note changes.`, { id: chosen, state: answer, ...(answer === "accepted" ? { todo: whatToDo(s) } : {}) });
    return 0;
  }
  const open = store.suggestions("open");
  const off = store.setting("suggestions") === "off";
  say(`${open.length === 0 ? "no suggestions" : open.map((s) => `${s.id}  ${s.type.padEnd(13)}  ${[...s.noteIds, ...(s.target ? [s.target] : [])].join(", ")}\n              ${s.text}`).join("\n")}${off ? "\n(suggestions are off: kiln note settings --suggestions on)" : ""}`, open);
  return 0;
}

/** Waits for a session a running factory is working on. */
async function ended(desk: Desk, sessionId: string) {
  for (;;) {
    const s = desk.store.session(sessionId)!;
    if (["complete", "stopped", "cancelled"].includes(s.state)) return s;
    await new Promise((r) => setTimeout(r, 250));
  }
}
async function ask(desk: Desk, a: BenchArgs, question: string, say: Say): Promise<number> {
  if (question.trim() === "") throw new Usage("ask a question");
  return withFactory(a, desk, async (c, { factoryId }) => {
    const session = desk.store.createSession({ kind: "ask", factoryId, question });
    const started = await c.bench.start(session.id);
    if ("refused" in started) throw new Error(started.detail);
    if (!a.has("json")) console.log("the keeper is looking…");
    const s = await ended(desk, session.id);
    if (s.state !== "complete") throw new Error(`no answer: ${whyStopped(s.stopCode ?? "cancelled")}${s.errorDetail ? ` (${s.errorDetail.split("\n")[0]})` : ""}`);
    const text = askedAnswer(desk.store, s);
    say(`\n${text}`, { id: s.id, answer: text });
    return 0;
  });
}

/** r35 (FR-045): the link itself stays at the person's own bench. */
async function link(desk: Desk, a: BenchArgs, what: string, say: Say): Promise<number> {
  const candidate = a.one("candidate"), gate = a.one("gate");
  if (gate !== undefined) {
    if (candidate !== undefined) throw new Usage("link it to a candidate or to a gate, one at a time");
    return withFactory(a, desk, async (_c, { factoryId }) => {
      const l = await linkToGate(desk, a.one("store")!, factoryId, what, gate, a.has("off"));
      say(a.has("off") ? `${what} is not linked to that gate any more.` : `${what} is linked to the gate ${l.gate} of "${l.feature}". ${l.pages.length > 0 ? `Its brief shows ${l.pages.join(", ")}.` : "Its brief shows nothing of it until you make it knowledge."}`, l);
      return 0;
    });
  }
  if (a.has("off")) throw new Usage("only a link to a gate can be taken off");
  if (!candidate) throw new Usage("say to what: --candidate <candidate> or --gate <feature>:<gate>");
  return withFactory(a, desk, async (c, { factoryId }) => {
    const l = await linkTo(desk, a.one("store")!, factoryId, (command, by) => c.candidate(command, by), what, candidate);
    say(`${what} is linked to ${candidate}. Only you see that.${l.what === "note" ? " A note has no time or cost to count." : l.counted ? " Its time and cost count into the totals, without your name." : " Its time and cost count once it has ended, without your name."}`, l);
    return 0;
  });
}

const TIERS = ["workshop", "factory", "team"];
async function promote(desk: Desk, a: BenchArgs, noteIds: string[], say: Say): Promise<number> {
  const { store } = desk;
  const chosen = ["show", "confirm", "cancel"].filter((k) => a.has(k));
  if (chosen.length > 1 || (chosen.length === 1 && noteIds.length > 0)) throw new Usage("show, confirm or cancel one promotion");
  const named = (pid: string) => { const p = store.promotion(pid); if (!p) throw new Error(`no promotion ${pid}`); return p; };
  if (chosen[0] === "show") {
    const p = named(a.one("show")!);
    say(`${p.id} to ${p.tier} knowledge: ${p.state}\n\n${promotionText(store, p)}`, { ...p, takeaways: promotionText(store, p) });
    return 0;
  }
  if (chosen[0] === "cancel") {
    const p = cancelPromotion(store, a.one("cancel")!);
    say(`${p.id} is cancelled; nothing was shared`, { id: p.id, state: p.state });
    return 0;
  }
  if (chosen[0] === "confirm") {
    const p = named(a.one("confirm")!);
    const out = p.tier === "team" ? await confirmPromotion(desk, p.id, teamTier(desk)) : await withFactory(a, desk, (c) => confirmPromotion(desk, p.id, factoryTiers((...a) => c.wikiIngest(...a) as never, desk.owner)));
    if ("refused" in out) {
      say(`not shared: ${out.detail ?? out.refused}\nyour draft is kept: ${promotionFile(store, out.promotion)}`, { id: p.id, refused: out.refused, detail: out.detail });
      return 1;
    }
    if (p.tier === "team" && p.state !== "done") notePromotedToTeam(desk.workshopLog, out.promotion, out.promotion.pages, desk.owner);
    say(`shared in ${p.tier} knowledge: ${out.promotion.pages.join(", ")}`, { id: p.id, state: out.promotion.state, pages: out.promotion.pages, commit: out.promotion.commit });
    return 0;
  }
  const tier = a.one("to");
  if (!tier || !TIERS.includes(tier)) throw new Usage("say where to: --to workshop, factory or team");
  if (tier === "team" && !existsSync(desk.teamSpace)) throw new Error("this workshop is in no team space (kiln team join)");
  return withFactory(a, desk, async (c, { factoryId }) => {
    const { promotion, session } = beginPromotion(desk, noteIds, tier as Tier, factoryId);
    if (!session) return drafted(desk, a, promotion.id, tier, say); // r35: the report of a spike
    const started = await c.bench.start(session.id);
    if ("refused" in started) {
      cancelPromotion(store, promotion.id);
      throw new Error(started.detail);
    }
    if (!a.has("json")) console.log(`${promotion.id}: the keeper is drafting takeaways…`);
    const s = await ended(desk, session.id);
    if (s.state !== "complete") {
      cancelPromotion(store, promotion.id);
      throw new Error(`no takeaways were drafted (${s.stopCode ?? s.state})${s.errorDetail ? `: ${s.errorDetail.split("\n")[0]}` : ""}`);
    }
    return drafted(desk, a, promotion.id, tier, say);
  });
}
function drafted({ store }: Desk, a: BenchArgs, id: string, tier: string, say: Say): number {
  const p = store.promotion(id)!;
  say(`\n${promotionText(store, p)}\nEdit it here:  ${promotionFile(store, p)}\nThen share it: kiln note promote --confirm ${p.id}${tier === "team" ? "" : ` --store ${a.one("store")}`}\nOr drop it:    kiln note promote --cancel ${p.id}`, { id: p.id, state: p.state, file: promotionFile(store, p), text: promotionText(store, p) });
  return 0;
}
