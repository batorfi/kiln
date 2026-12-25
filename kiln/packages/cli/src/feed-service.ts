// r54 (research.md R4, R5): each act of the Feed, once, for the terminal and for the screen. A choice is saved as *sending*, carried out under its own identifier, and then stands. Whoever finds it half done
// later carries it on with the same identifier, and every place knows an identifier it has seen. So nothing is lost and nothing is there twice.
import { actorFor } from "#contracts/events/grammar.ts";
import { FEED_STEPS, isFeedStep, MOST_FED } from "#contracts/feed.ts";
import type { FeedCommand, FeedPlaces } from "#durable/feed.ts";
import type { JSON as Json } from "#durable/types.ts";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, extname, isAbsolute, join } from "node:path";
import { MOST_ASKED } from "#durable/walk/feed-question.ts";
import { readRoadmapBrief, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import {
  beginRouting, captureItem, checkFolder, clearSecret, FeedRoutingAlreadyActive, finishRouting, leftOutNow, lookInFolder, mayHoldSecret, putAside, readBeginning, readRawContent, recordShared, setFolder, setSorting, sortingSetting, STANDS, unrouteItem, watchedFolder, withdrawRouting, WorkshopStore, writeRawContent,
  type FeedDestination, type FeedDetail, type FeedItem, type FeedKind, type FeedOrigin, type FeedProposal, type FeedRouting, type LeftOut, type OwnPlace, type SortingSetting,
} from "#server/feed-store.ts";
import { captureFed } from "#bench/capture.ts";
import type { Desk } from "#bench/desk.ts";
import { noteCaptured } from "#bench/events.ts";
import { bodyOf, NoteChanged } from "#bench/notebook.ts";
import { sha256, type Note } from "#bench/store.ts";
import { CandidateError, candidatesOf, change, prepare, propose, type Act, type Proposal } from "./candidate-service.ts";
import { candidateDigest } from "#director/roadmap/candidates.ts";
import { feedDocument, textOf } from "./feed-document.ts";
import { prepareItem, secretLines, share as shareWith, teamAt, type ToShare } from "./bench-team.ts";
import { toldIn } from "./shared-results.ts";
import { wordsOfRestricted } from "./restricted-words.ts";
import { maySort } from "./feed-sorting.ts";
import { codeOf, factoryHome } from "./factory-home.ts";

/** A running factory, as the Feed needs it: over its channel, or in its own process. */
export interface Reach {
  /** Its store directory, as an absolute path. */
  store: string;
  act(key: string, command: FeedCommand, by: string): Promise<Json>;
  /** Which factory it is, and an act on its candidates. */
  factoryId?: string;
  candidate?: Act;
  ingest?(name: string, text: string, focus: string | undefined, by: string): Promise<Json>;
}
/** What was refused, and why, in words for the person. `absent`: there is no such thing. `taken`: somebody was faster. */
export class FeedRefused extends Error { override name = "FeedRefused"; readonly kind: "absent" | "taken" | null; constructor(message: string, kind: "absent" | "taken" | null = null) { super(message); this.kind = kind; } }
/** It may hold a secret, in this line. The person can look, and say that it holds none. */
export class FeedSecret extends FeedRefused { readonly line: number | null; constructor(line: number | null) { super(`this was not shared. ${line === null ? "It" : `Line ${line}`} looks like a secret. If you looked and it holds none, say so first (kiln feed clear)`); this.line = line; } }
/** No factory answers, so nothing was done. */
export class FeedUnreachable extends Error { override name = "FeedUnreachable"; }

/** FR-006: what each place does, in one line, and whether it can be taken back. */
export const PLACES: Record<FeedDestination, { name: string; does: string; back: string; factory: boolean }> = {
  note: { name: "Note", does: "A copy of it goes into your notebook. Only you see it.", back: "Can be taken back: the note goes, unless you changed or used it since.", factory: false },
  candidate: { name: "Feature candidate", does: "A name and one sentence, which you confirm, stand on the factory's list of possible features. Others see that it came from the Feed, not the item.", back: "Can be taken back, which closes it, until somebody else works on it or it is on the roadmap.", factory: true },
  "roadmap-input": { name: "Input for the roadmap", does: "The planner reads one line about it when it drafts the next roadmap.", back: "Can be taken back.", factory: false },
  "gate-evidence": { name: "Evidence at a gate", does: "Its text stands at one open gate. Everybody at that gate reads it, and it stays in the factory's record. No judge sees it.", back: "Can be taken back until the gate is decided.", factory: true },
  "step-question": { name: "Question for a step", does: "The next such step reads its text once and answers it. It stays in the factory's record.", back: "Can be taken back until a step has read it.", factory: true },
  "knowledge-page": { name: "Knowledge page", does: "Its text becomes a source, and the keeper writes pages about it.", back: "Not taken back here: the ingest can be undone in the knowledge base.", factory: true },
  suggestion: { name: "Reminder", does: "It stands under Needs you, as something worth knowing.", back: "Can be taken back.", factory: false },
  "not-now": { name: "Not now", does: "Nothing is created. It only stops waiting.", back: "Any other choice ends it.", factory: false },
};
export type Place = keyof typeof PLACES;
export const isPlace = (v: string): v is Place => Object.hasOwn(PLACES, v);
/** Others read these, so the person sees first what they will read (FR-012). */
export const READ_BY_OTHERS: readonly Place[] = ["gate-evidence", "step-question", "candidate"];

const WHY: Record<string, string> = {
  "no-text": "it has no text that KILN can read", "unreadable-answer": "the model's answer could not be read", "place-not-on-list": "the model named a place that does not exist", "place-twice": "the model named one place twice",
  "no-place": "the model named no place", "no-such-gate": "the model named a gate that is not open", "no-such-step": "the model named a step that does not exist", "too-long": "the model's draft was too long",
  timeout: "the model took too long", "model-unavailable": "the model did not answer: KILN tries again later", "egress-blocked": "a rule kept it on this machine", stopped: "it was stopped", internal: "something went wrong in KILN",
};
export type Standing = "waiting" | "unsorted" | "dealt-with";
/** Why an item has no draft, for a surface that says it in its own words. `failed`: `reason` says what happened. */
export type NoDraft = "failed" | "sorting" | "off" | "no-model" | "elsewhere" | "secret" | "later";
export interface FeedView { item: FeedItem; proposal: FeedProposal | null; trail: FeedRouting[]; standing: Standing; title: string; /** Why it has no draft, if it has none: in words, and as a name with what happened. */ note: string | null; without: { is: NoDraft; reason: string | null } | null; fedAgain: number }

/** What one item may weigh. */
export const FEED_CAP_BYTES = 25 * 1024 * 1024;
const PICTURES = [".png", ".jpg", ".jpeg", ".gif", ".webp"], SOUNDS = [".mp3", ".wav", ".m4a", ".ogg"];
export const kindOfFile = (name: string): FeedKind => { const ext = extname(name).toLowerCase(); return PICTURES.includes(ext) ? "screenshot" : SOUNDS.includes(ext) ? "voice" : "file"; };
/** The name of the file it was, when it was one. */
export const fileOf = (i: Pick<FeedItem, "source">): string | null => { const m = /^(?:(?:cli|web)-file|folder):([\s\S]+)$/.exec(i.source); return m ? basename(m[1]!) : null; };

const label = (title: string, id: string): string => `from your feed: ${title} (item ${id})`;
/** What a choice makes is named after the choice, so that it is made once. */
const named = (prefix: string, choice: string): string => `${prefix}-${sha256(choice).slice(0, 10)}`;
const running = new Set<string>(); // the choices that this process is carrying out now
const alive = (pid: number | null): boolean => { if (pid === null) return false; try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };
const refusal = (r: Json): { reason: string; detail: string } | null => {
  const o = (r ?? {}) as Record<string, unknown>;
  const reason = o.status === "refused" ? o.reason : o.refused;
  return typeof reason === "string" ? { reason, detail: typeof o.detail === "string" && o.detail !== "" ? o.detail : reason } : null;
};

/** What the team part of KILN refuses, as the Feed says it. */
const said = <T>(run: () => T): T => { const no = (e: unknown): never => { throw e instanceof Error && ["TeamError", "NotConfirmed", "TeamGitError"].includes(e.name) ? new FeedRefused(e.message) : e; }; try { const r = run(); return r instanceof Promise ? (r.catch(no) as T) : r; } catch (e) { return no(e); } };
export interface FeedServiceOptions { hostDir: string; configDir: string; owner: string; now?: () => number; /** The model that would sort, when it is known. */ sorter?: () => { locality: string } | null; /** The person's bench, for notes and candidates. Whoever opened it closes it. */ desk?: Desk; /** The knowledge bases of the running factory: no folder of theirs is watched, and what is restricted in them is not shared. */ vaults?: { factory: string; workshop: string } }
const megabytes = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(n < 100 * 1024 * 1024 ? 1 : 0)} MB`);
const LEFT: Record<LeftOut, (size: number) => string> = {
  link: () => "It is a link to another place.", folder: () => "It is a folder.", empty: () => "It is empty.", unreadable: () => "KILN may not read it.", "no-file": () => "It is no plain file.",
  "too-large": (size) => `It is ${megabytes(size)}. The limit is 25 MB.`,
};
export interface FolderView { state: "off" | "on" | "gone" | "refused"; path: string | null; by: string | null; at: number | null; /** Why it is not read now. */ why: string | null; /** Files that were there when it was turned on. */ before: number; left: { name: string; why: string }[] }
export interface Words { name?: string; sentence?: string; assumptions?: string[] }
export class FeedService {
  readonly store: WorkshopStore;
  readonly #o: FeedServiceOptions;
  readonly #by: string;
  readonly #now: () => number;
  constructor(o: FeedServiceOptions) { this.#o = o; this.store = new WorkshopStore(o.hostDir); this.#by = actorFor(o.owner); this.#now = o.now ?? Date.now; }
  close(): void { this.store.close(); }

  must(id: string): FeedItem { const i = this.store.getItem(id); if (!i) throw new FeedRefused(`there is no Feed item "${id.slice(0, 80)}"`, "absent"); return i; }
  /** One item, from wherever a person feeds. Whether it holds what looks like a secret is looked at before it is kept. */
  capture(o: { bytes: Buffer; kind: FeedKind; source: string; way: "terminal" | "editor" | "screen" | "folder"; origin?: FeedOrigin }): FeedItem {
    if (o.bytes.length === 0) throw new FeedRefused("there is nothing in it");
    if (o.bytes.length > FEED_CAP_BYTES) throw new FeedRefused(`it is ${o.bytes.length} bytes: at most ${FEED_CAP_BYTES} (25 MB) can be fed`);
    const readable = o.kind === "text" || o.kind === "link" || (o.kind === "file" && !o.bytes.subarray(0, 8000).includes(0));
    const item = captureItem(this.#o.hostDir, this.store, { kind: o.kind, contentHash: sha256(o.bytes), source: o.source, secretFlagged: readable && secretLines(o.bytes.toString("utf8")).length > 0, way: o.way, ...(o.origin ? { origin: o.origin } : {}), by: this.#by }, this.#now());
    writeRawContent(this.#o.hostDir, item.id, o.bytes);
    return item;
  }
  /** One line about it: the draft's, else how it begins. */
  title(i: FeedItem): string {
    const gist = this.store.getProposal(i.id)?.gist;
    if (gist) return gist;
    const first = this.#beginning(i)?.split("\n").map((l) => l.replace(/[\p{Cc}\p{Cf}]/gu, "").trim()).find((l) => l !== "");
    return first ? (first.length > 80 ? `${first.slice(0, 79)}…` : first) : `a ${i.kind === "screenshot" ? "picture" : i.kind === "voice" ? "recording" : i.kind}`;
  }
  #beginning(i: FeedItem): string | null {
    if (i.kind === "voice" || i.kind === "screenshot") return textOf(this.#o.hostDir, i);
    const b = readBeginning(this.#o.hostDir, i.id, 4096), t = b?.toString("utf8").replace(/\uFFFD{1,3}$/, ""); // a letter that was cut in two
    return t !== undefined && !/[\0\uFFFD]/.test(t) ? t : textOf(this.#o.hostDir, i);
  }
  view(i: FeedItem): FeedView {
    const trail = this.store.listRoutings(i.id), proposal = this.store.getProposal(i.id), dealt = i.aside !== null || trail.some((r) => STANDS.includes(r.state));
    return { item: i, proposal, trail, standing: dealt ? "dealt-with" : proposal && i.state === "waiting" ? "waiting" : "unsorted", title: this.title(i), ...this.#without(i), fedAgain: this.store.fedAgain(i.id).length };
  }
  list(standing?: Standing): FeedView[] { return this.store.listItems().map((i) => this.view(i)).filter((v) => !standing || v.standing === standing); }
  /** How many wait for the person, without reading what they are. */
  waiting(): number { return this.store.countWaiting(); }
  #without(i: FeedItem): Pick<FeedView, "note" | "without"> {
    const no = (is: NoDraft, note: string, reason: string | null = null): Pick<FeedView, "note" | "without"> => ({ note, without: { is, reason } }), why = i.sortFailReason ? WHY[i.sortFailReason] ?? i.sortFailReason : null;
    if (i.state === "waiting") return { note: null, without: null };
    if (i.state === "could-not-be-sorted") return no("failed", `Could not be sorted: ${why ?? "no reason was kept"}.`, why);
    if (i.sortingBy) return no("sorting", "It is being sorted.");
    const setting = sortingSetting(this.store), locality = this.#o.sorter?.()?.locality;
    if (setting === "off") return no("off", "Not sorted: sorting is turned off.");
    if (this.#o.sorter && locality === undefined) return no("no-model", `Not sorted: no model is set up for the role "feed-sorter".`);
    if (locality !== undefined && !maySort(setting, locality)) return no("elsewhere", "Not sorted: the model for it runs elsewhere, and you have not allowed that (kiln feed settings --sorting elsewhere).");
    if (locality !== undefined && locality !== "local" && mayHoldSecret(i)) return no("secret", "Not sorted: it may hold a secret, and the model runs elsewhere. If you looked and it holds none: kiln feed clear.");
    if (why) return no("later", `Not sorted yet: ${why}.`, why);
    return no("later", "Not sorted yet: a running factory does it when no feature work waits.");
  }

  sort(id: string): FeedView {
    const i = this.must(id);
    if (this.store.listRoutings(id).some((r) => STANDS.includes(r.state))) throw new FeedRefused("it is dealt with: take that back first");
    if (sortingSetting(this.store) === "off") throw new FeedRefused("sorting is turned off (kiln feed settings --sorting local)");
    this.store.putAside(id, null);
    if (!i.sortingBy) this.store.askToSort(id);
    return this.view(this.must(id));
  }
  clear(id: string): FeedView {
    if (!this.must(id).secretFlagged) throw new FeedRefused("KILN saw nothing in it that looks like a secret");
    clearSecret(this.#o.hostDir, this.store, id, this.#by, this.#now());
    return this.view(this.must(id));
  }
  sorting(to?: SortingSetting): { sorting: SortingSetting; by: string | null; at: number | null } {
    if (to) setSorting(this.#o.hostDir, this.store, to, this.#by, this.#now());
    const s = this.store.feedSetting("sorting");
    return { sorting: sortingSetting(this.store), by: s?.by ?? null, at: s?.at ?? null };
  }

  // ── the watched folder ──
  /** What KILN keeps, and what it works on: none of it is a folder for feeding. */
  #places(): OwnPlace[] {
    const { hostDir, configDir, desk } = this.#o, notebook = "your notebook, so your private notes would be fed", chosen = desk?.store.setting("notebookPath"), at: OwnPlace[] = [];
    if (chosen) at.push({ path: chosen, what: notebook });
    at.push({ path: join(configDir, "notebook"), what: notebook }, { path: join(hostDir, "notebook"), what: notebook });
    for (const path of this.#vaults()) at.push({ path, what: "a knowledge base" });
    at.push({ path: hostDir, what: "KILN's own folder" }, { path: configDir, what: "KILN's settings" });
    for (const f of this.store.listFactories()) {
      at.push({ path: f.store, what: "the record of a factory" });
      try { const code = codeOf(f.store, configDir); if (existsSync(join(code, ".git"))) at.push({ path: code, what: "a repository that KILN works on" }); } catch { /* its folder is gone */ }
    }
    return at;
  }
  #vaults(of = this.#o.vaults): string[] {
    const own = of ? [of.factory, of.workshop] : [];
    return [...new Set([...own, ...this.store.listFactories().flatMap((f) => { try { const h = factoryHome(f.store); return h ? [h.vault, h.workshopVault] : []; } catch { return []; } })])];
  }
  folder(): FolderView {
    const s = this.store.feedSetting("folder"), path = watchedFolder(this.store), said = { by: s?.by ?? null, at: s?.at ?? null };
    if (path === null) return { state: "off", path: null, ...said, why: null, before: 0, left: [] };
    const c = checkFolder(path, this.#places(), homedir()), moved = "path" in c && c.path !== path;
    return {
      state: "why" in c ? (c.gone ? "gone" : "refused") : moved ? "refused" : "on", path, ...said, why: "why" in c ? c.why : moved ? "It leads to another place now." : null,
      before: this.store.folderFiles().filter((f) => f.state === "there").length, left: leftOutNow(this.store, path).map((l) => ({ name: l.name, why: LEFT[l.why](l.size) })),
    };
  }
  /** FR-054: the folder that would be watched, and how many files in it would not be fed, because they are there now. */
  planFolder(given: string): { path: string; files: number } {
    const whole = given.trim().replace(/^~(?=\/|$)/, homedir());
    if (!isAbsolute(whole)) throw new FeedRefused("write the whole path of the folder, from / or ~");
    const c = checkFolder(whole, this.#places(), homedir());
    if ("why" in c) throw new FeedRefused(`KILN does not watch this folder. ${c.why}${c.gone ? " KILN creates none." : " Choose a folder that you use for nothing else."}`);
    return c;
  }
  setFolder(given: string | null): FolderView { setFolder(this.#o.hostDir, this.store, given === null ? null : this.planFolder(given).path, this.#by, this.#now()); return this.folder(); }
  /** The running factory's look, every few seconds. Says how many files were fed. */
  lookInFolder(claim: string, stopped: () => boolean): Promise<number> {
    if (watchedFolder(this.store) === null) return Promise.resolve(0);
    const places = this.#places();
    return lookInFolder({ store: this.store, claim, now: this.#now, places: () => places, home: homedir(), most: FEED_CAP_BYTES, stopped, feed: (bytes, name, again) => {
      const source = `folder:${name}`, had = again ? this.store.findItemByHash(sha256(bytes)) : null;
      if (had && (had.source === source || this.store.fedAgain(had.id).some((f) => f.source === source))) { writeRawContent(this.#o.hostDir, had.id, bytes); return had; } // KILN ended just after it was kept
      return this.capture({ bytes, kind: kindOfFile(name), source, way: "folder" });
    } });
  }

  /** What other people, or a step, will read. Said before the choice is made. */
  toOthers(id: string, to: "gate-evidence" | "step-question"): { title: string | null; text: string; secret: boolean } { const i = this.must(id); if (to === "step-question" && mayHoldSecret(i)) throw new FeedRefused("it may hold a secret, and the model of a step can be elsewhere. If you looked and it holds none, say so first (kiln feed clear)"); return { title: to === "gate-evidence" ? this.title(i) : null, text: this.#text(i, to), secret: mayHoldSecret(i) }; }
  shown(id: string, to: "gate-evidence" | "step-question", target: string | null, feature: string | null): string {
    const s = this.toOthers(id, to);
    const where = to === "gate-evidence" ? `Everybody at the gate ${target} will read this, with your name` : `The next step that ${target === "specify" ? "writes the specification" : target === "plan" ? "writes the plan" : "checks the work"}${feature ? ` of ${feature}` : ""} will read this, with your name`;
    return `${where}. It stays in the factory's record.${s.secret ? "\nIt may hold a secret: look closely." : ""}\n\n${s.title !== null ? `${s.title}\n\n` : ""}${s.text}`;
  }
  #text(i: FeedItem, to: Place): string {
    const text = textOf(this.#o.hostDir, i);
    if (text === null || text.trim() === "") throw new FeedRefused(`this ${i.kind} has no text that KILN can read: write down what it says, and feed that`);
    const most = to === "step-question" ? MOST_ASKED : MOST_FED;
    if (text.length > most) throw new FeedRefused(`its text is ${text.length} characters long, and ${to === "step-question" ? "a step" : "a gate"} takes at most ${most}`);
    return text;
  }

  // ── the team ──
  /** Whether there is a team to share with, and what the team has of this item. */
  sharing(id: string): { team: boolean; shared: { version: number; at: number } | null; /** Why it cannot be shared at all. */ no: string | null } {
    const { desk, configDir } = this.#o, i = this.must(id), s = this.store.shareOf(id);
    return { team: desk !== undefined && teamAt(desk, configDir) !== null, shared: s && s.at !== null ? { version: s.version, at: s.at } : null, no: this.#notText(i) };
  }
  #notText(i: FeedItem): string | null { return i.kind === "text" || i.kind === "link" || i.kind === "ticket" ? null : `only text can be shared with the team, and this is ${i.kind === "screenshot" ? "a picture" : i.kind === "voice" ? "a recording" : "a file"}. Feed the words that they need, and share those`; }
  /** FR-031: exactly what would leave. Nothing is written, except that the item may hold a secret when a closer look finds one. */
  async prepareShare(id: string, /** Of the running factory, when it was asked. */ vaults = this.#o.vaults): Promise<ToShare> {
    const i = this.must(id), desk = this.#desk(), { hostDir, configDir } = this.#o, no = this.#notText(i);
    if (no) throw new FeedRefused(no);
    if (!teamAt(desk, configDir)) throw new FeedRefused("this workshop is in no team space (kiln team join)");
    const text = textOf(hostDir, i), title = this.title(i);
    if (text === null) throw new FeedRefused("what was fed is not there any more");
    if (i.clearedAt === null) {
      const [line] = secretLines(text), other = line === undefined && (i.secretFlagged || secretLines(title).length > 0);
      if (line !== undefined || other) { this.store.flagSecret(id); throw new FeedSecret(line ?? null); }
    }
    const page = i.origin && "page" in i.origin ? i.origin.page : null, from = await wordsOfRestricted(this.#vaults(vaults), `${title}\n${text}`, page);
    if (from !== null) throw new FeedRefused(`it holds words of "${from}", which is restricted, so it cannot go to the team`);
    const own = this.store.shareOf(id), had = own && toldIn(hostDir).shared.find((x) => x.id === own.sharedId);
    return said(() => prepareItem(desk, configDir, { id: own?.sharedId ?? null, title: own && had ? had.title : title, text })); // a title that KILN drafts anew is no new version
  }
  /** FR-032: signed by this person and filed in the team space. It changes nothing else there. `arrived`: the team has it; else it leaves with the next exchange. */
  async share(id: string, x: ToShare): Promise<{ id: string; version: number; arrived: boolean; why: string | null }> {
    const desk = this.#desk(), named_ = this.store.nameShare(id, `f-${randomBytes(5).toString("hex")}`);
    const sent = await said(() => shareWith(desk, this.#o.configDir, { ...x, id: named_.sharedId }));
    recordShared(this.#o.hostDir, this.store, id, x.version, this.#by, this.#now());
    return { id: sent.id, version: x.version, arrived: sent.arrived, why: sent.why ?? null };
  }

  #desk(): Desk { if (!this.#o.desk) throw new FeedRefused("your bench is needed for that, and it is not open here"); return this.#o.desk; }
  /** FR-021: exactly what others would see of the candidate. What is not said is taken from KILN's draft. Nothing is written. */
  async candidate(id: string, at: Reach, words: Words): Promise<Proposal> {
    const i = this.must(id), draft = this.store.getProposal(id)?.destinations.find((d) => d.destination === "candidate");
    if (mayHoldSecret(i)) throw new FeedRefused("it may hold a secret. If you looked and it holds none, say so first (kiln feed clear)");
    if (!at.factoryId || !at.candidate) throw new FeedRefused("this factory keeps no candidates");
    try { return await prepare(this.#desk(), at.store, at.factoryId, named("cd", id), { name: words.name ?? draft?.name ?? undefined, sentence: words.sentence ?? draft?.sentence ?? undefined, assumptions: words.assumptions ?? [], fed: id }); } catch (e) { throw e instanceof CandidateError ? new FeedRefused(e.message) : e; }
  }

  /** One choice. `reach` is only asked when the place is in a factory, and before anything is saved: without a running factory nothing stands as sent. */
  async route(id: string, to: Place, o: { target?: string | null; feature?: string | null; words?: Words; reach?: () => Promise<Reach> } = {}): Promise<{ routing: FeedRouting | null; item: FeedItem; effect?: Json }> {
    const i = this.must(id), target = o.target ?? null, feature = o.feature ?? null;
    if (to === "not-now") {
      if (this.store.listRoutings(id).some((r) => STANDS.includes(r.state))) throw new FeedRefused("it is dealt with already", "taken");
      putAside(this.#o.hostDir, this.store, id, this.#by, this.#now());
      return { routing: null, item: this.must(id) };
    }
    if (to === "gate-evidence" && !target) throw new FeedRefused("name the gate");
    if (to === "step-question" && !isFeedStep(target)) throw new FeedRefused(`name the step: ${Object.keys(FEED_STEPS).join(", ")}`);
    if ((to === "step-question" || to === "roadmap-input") && mayHoldSecret(i)) throw new FeedRefused("it may hold a secret, and the model that reads it can be elsewhere. If you looked and it holds none, say so first (kiln feed clear)"); // SC-008
    if (to === "gate-evidence" || to === "step-question") this.#text(i, to);
    if (to === "note" && readRawContent(this.#o.hostDir, id) === null) throw new FeedRefused("what was fed is not there any more");
    if (to === "note") this.#desk().notebook.folder(); // there is one, and others cannot read it
    if (to === "knowledge-page") { const doc = feedDocument(this.#o.hostDir, id); if ("why" in doc) throw new FeedRefused(doc.why); }
    let at: Reach | undefined;
    if (PLACES[to].factory) {
      if (!o.reach) throw new FeedRefused("name the running factory");
      at = await o.reach(); // throws FeedUnreachable
    }
    const made = to === "candidate" ? (await this.candidate(id, at!, o.words ?? {})).command : null;
    const detail: FeedDetail = { title: this.title(i), feature, ...(at ? { store: at.store } : {}), ...(to === "roadmap-input" ? { configDir: this.#o.configDir } : {}), ...(made ? { name: made.name, sentence: made.sentence, assumptions: made.assumptions } : {}) };
    let r: FeedRouting;
    try { r = beginRouting(this.store, id, to, target, this.#by, this.#now(), { detail, sender: process.pid }); } catch (e) {
      if (e instanceof FeedRoutingAlreadyActive) throw new FeedRefused(e.message, "taken");
      throw e;
    }
    const effect = await this.#carry(r, at, false);
    const done = this.store.getRouting(r.id)!;
    if (done.state === "failed") throw new FeedRefused(done.detail.why ?? "it was refused");
    return { routing: done, item: this.must(id), ...(effect !== undefined ? { effect } : {}) };
  }

  /** Does it, or does it again. When the answer of the factory was lost, the choice stays as *sending* and is carried on later. */
  async #carry(r: FeedRouting, at: Reach | undefined, again: boolean): Promise<Json | undefined> {
    const { hostDir } = this.#o, by = r.routedBy;
    running.add(r.id);
    try {
      let made: string | null = r.target, effect: Json | undefined;
      if (r.destination === "note") {
        if (!this.#o.desk) return;
        const note = this.#keep(this.#o.desk, r);
        if (note) finishRouting(hostDir, this.store, r.id, note.id, note.digest);
        else this.store.failRouting(r.id, "what was fed is not there any more", this.#now());
        return;
      }
      if (r.destination === "roadmap-input") {
        const dir = r.detail.configDir ?? this.#o.configDir;
        const bad = this.store.alone(() => {
          const brief = readRoadmapBrief(dir);
          if (brief.pointers.some((p) => p.includes(`(item ${r.itemId})`))) return null;
          const w = writeRoadmapBrief(dir, { ...brief, pointers: [...brief.pointers, label(r.detail.title ?? "an item", r.itemId)] });
          return w.ok ? null : w.faults.map((f) => f.detail).join("; ");
        });
        if (bad) { this.store.failRouting(r.id, bad, this.#now()); return; }
      } else if (r.destination !== "suggestion") {
        if (!at) return;
        const item = this.must(r.itemId);
        if (r.destination === "gate-evidence") effect = await at.act(r.id, { do: "attach", gateId: r.target!, itemId: r.itemId, title: (r.detail.title ?? "").slice(0, 400), text: this.#text(item, "gate-evidence") }, by);
        else if (r.destination === "step-question") effect = await at.act(r.id, { do: "ask", step: r.target!, feature: r.detail.feature ?? null, text: this.#text(item, "step-question") }, by);
        else if (r.destination === "candidate") {
          if (!at.candidate || !at.factoryId || !this.#o.desk) return;
          const { name = "", sentence = "", assumptions = [] } = r.detail;
          made = named("cd", r.id);
          try { effect = (await propose(this.#o.desk, at.factoryId, at.candidate, { command: { kind: "propose", id: made, name, sentence, assumptions, from: "feed" }, link: { what: "feed", id: r.itemId } })) as unknown as Json; } catch (e) {
            if (!(e instanceof CandidateError)) throw e;
            this.store.failRouting(r.id, e.message, this.#now());
            return;
          }
        } else {
          const doc = feedDocument(hostDir, r.itemId);
          if ("why" in doc) { this.store.failRouting(r.id, doc.why, this.#now()); return; }
          if (!at.ingest) return;
          effect = await at.ingest(doc.name, doc.text, undefined, by);
          made = doc.name;
        }
        const no = refusal(effect);
        // carried on after a break: the factory took it before, and does not take a source twice
        if (no && !(again && r.destination === "knowledge-page" && /already ingested/.test(no.detail))) { this.store.failRouting(r.id, no.detail, this.#now()); return effect; }
      }
      finishRouting(hostDir, this.store, r.id, made);
      return effect;
    } finally { running.delete(r.id); }
  }

  /** FR-020: the note, made once. Its digest is empty when it was made before a break and changed since: then it is not KILN's to delete. */
  #keep(desk: Desk, r: FeedRouting): { id: string; digest: string } | null {
    const { hostDir } = this.#o, i = this.must(r.itemId), bytes = readRawContent(hostDir, i.id), id = named("n", r.id), from = i.origin, before = desk.notebook.list().some((n) => n.id === id);
    if (bytes === null) return null;
    const file = fileOf(i);
    const note = captureFed(desk.notebook, {
      id, item: i.id, bytes, name: file ?? "original", read: textOf(hostDir, i),
      fields: from && "file" in from ? { file: from.file, ...(from.lines ? { lines: from.lines } : {}), ...(from.commit ? { commit: from.commit } : {}), ...(from.uncommitted ? { uncommitted: "true" } : {}) } : file ? { file } : {},
    });
    if (!before) noteCaptured(desk.workshopLog, note, desk.owner);
    const asFed = !before || note.attachment !== null || bodyOf(desk.notebook.read(id).text) === bytes.toString("utf8");
    return { id, digest: asFed ? note.digest : "" };
  }
  /** Why the note stays, or null: then it is as KILN made it, and nothing leads to it. */
  #stays(desk: Desk, note: Note, r: FeedRouting): string | null {
    const root = desk.notebook.folder(), words = (n: Note): string => readFileSync(join(root, n.path), "utf8"), text = words(note), { store } = desk, others = desk.notebook.list().filter((n) => n.id !== note.id);
    if (r.digest === null || sha256(text) !== r.digest) return "you changed it";
    if (note.attachment !== null) { const now = readFileSync(join(root, note.attachment)), was = readRawContent(this.#o.hostDir, r.itemId); if (!was || !now.equals(was)) return "you changed the file beside it"; }
    if (store.links.all().some((l) => l.id === note.id)) return "it is linked to a candidate or a gate";
    if (store.promotions().some((p) => p.noteIds.includes(note.id) && !["cancelled", "refused"].includes(p.state))) return "it was made knowledge, or is about to be";
    if (toldIn(desk.hostDir).shared.some((x) => x.id === note.id)) return "it was shared with the team";
    if (others.some((n) => words(n).includes(note.id))) return "another note names it";
    return null;
  }

  /** After a break, and for what a factory has used since: every choice that can be looked after from here. */
  async carryOn(at?: Reach): Promise<void> {
    for (const r of this.store.openRoutings()) {
      const here = r.detail.store === undefined || r.detail.store === at?.store;
      if (!here || (PLACES[r.destination as Place]?.factory && !at)) continue;
      try {
        if (r.state === "sending") {
          const free = r.sender === process.pid ? !running.has(r.id) : !alive(r.sender);
          if (free && this.store.takeOver(r.id, r.sender, process.pid)) await this.#carry(r, at, true);
        } else if (at && r.detail.store !== undefined && (r.destination === "gate-evidence" || r.destination === "step-question")) {
          const s = (await at.act(r.id, { do: "state", place: r.destination, target: r.target! }, r.routedBy)) as { is?: string };
          if (s.is === "used") this.store.markUsed(r.id, this.#now());
          else if (s.is === "gone") withdrawRouting(this.#o.hostDir, this.store, r.id, this.#now());
        }
      } catch { /* it stays as it is, and the next look finds it */ }
    }
  }

  /** What the choice created goes first, and only then the item waits again. */
  async unroute(choice: string, reach?: (store: string) => Promise<Reach>): Promise<FeedRouting> {
    let stays: string | undefined, r = this.store.getRouting(choice);
    if (!r) throw new FeedRefused("there is no such choice", "absent");
    if (r.destination === "knowledge-page") throw new FeedRefused(`"knowledge-page" cannot be taken back here: undo the ingest in the knowledge base`);
    const there = r.detail.store !== undefined ? await (reach ?? (() => { throw new FeedUnreachable("the factory it was sent to is needed for that"); }))(r.detail.store) : undefined;
    if (r.state === "sending") { await this.carryOn(there); r = this.store.getRouting(choice)!; }
    if (r.state === "sending") throw new FeedRefused("it is still being sent: try again in a moment");
    if (r.state !== "active") throw new FeedRefused(r.state === "used" ? "it was used already, and stays" : "it does not stand any more", "taken");
    if (r.destination === "note") {
      const desk = this.#desk(), note = desk.notebook.list().find((n) => n.id === r!.made);
      if (!note) stays = "the note was not in your notebook any more";
      else {
        let why = this.#stays(desk, note, r);
        if (why === null) try { if (!desk.notebook.remove(note.id, r.digest!).inHistory) stays = "the note is deleted, and no history keeps it"; } catch (e) { if (!(e instanceof NoteChanged)) throw e; why = "you changed it"; }
        if (why !== null) stays = `the note ${note.id} stays, because ${why}`;
      }
    } else if (r.destination === "candidate") await this.#close(there!, r.made!);
    else if (r.destination === "roadmap-input") {
      const dir = r.detail.configDir ?? this.#o.configDir;
      this.store.alone(() => {
        const brief = readRoadmapBrief(dir), pointers = brief.pointers.filter((p) => !p.includes(`(item ${r!.itemId})`)); // by its identifier: the line's words change when it is sorted again
        if (pointers.length !== brief.pointers.length) writeRoadmapBrief(dir, { ...brief, pointers });
      });
    } else if (there) {
      const no = refusal(await there.act(r.id, r.destination === "gate-evidence" ? { do: "detach", gateId: r.target!, itemId: r.itemId } : { do: "unask", step: r.target! }, this.#by));
      if (no?.reason === "stale") {
        await this.carryOn(there); // so that the item says what became of it
        throw new FeedRefused(no.detail);
      }
      if (no && no.reason !== "unknown-target") throw new FeedRefused(no.detail); // it is gone there already: then it only has to be said here
    }
    return unrouteItem(this.#o.hostDir, this.store, choice, this.#by, this.#now(), stays) ?? this.store.getRouting(choice)!;
  }
  /** FR-024: closed with its history, and only while it is still this person's alone. The factory checks it again. */
  async #close(at: Reach, id: string): Promise<void> {
    const c = (await candidatesOf(at.store)).find((x) => x.id === id);
    if (!c || c.state === "closed") return;
    if (c.state === "merged") throw new FeedRefused(`it stays: it became part of ${c.into}`);
    if (c.state !== "open") throw new FeedRefused(c.state === "proposed" ? "it stays: it is proposed for the roadmap" : "it stays: it is on the roadmap");
    if (c.others) throw new FeedRefused("it stays: somebody else has worked on it. A Decider or a Curator can close it");
    if (!at.candidate) throw new FeedRefused("this factory keeps no candidates");
    try { await change(at.candidate, { kind: "close", id, seen: candidateDigest(c), because: "Taken back to the Feed" }, this.#desk().owner); } catch (e) { throw e instanceof CandidateError ? new FeedRefused(e.message) : e; }
  }
}
export const placesOf = async (at: Reach, by: string): Promise<FeedPlaces> => (await at.act("look", { do: "places" }, by)) as unknown as FeedPlaces;
