// r34 T019 (FR-003…FR-008): capture — one deliberate act, one note, exactly as given. No questions, no model, no running factory. A web page needs a policy that allows it.
//
// The source of a note is an open text value: a later row adds its own (the Feed's "keep as a note", a browser) by calling `Notebook.add` with another name.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { plainKind } from "#durable/plain-path.ts";
import { withReader } from "#durable/record/tools.ts";
import type { BriefDocData, UnitResult, WikiFindingDocData } from "#durable/types.ts";
import { pageIsRestricted } from "#knowledge/lint.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { gitOrNull, runLocal, splitCommand } from "./local-commands.ts";
import type { Notebook } from "./notebook.ts";
import { hostAllowed, type WebPolicy } from "#record/config/research-policy.ts";
import { newId, type BenchStore, type Note } from "./store.ts";
import { readPage, type WebOptions } from "./web.ts";

export class CaptureError extends Error { override name = "CaptureError"; }

const MAX_BYTES = 25 * 1024 * 1024; // the Feed's own limit
const MAX_RECORDING = 500 * 1024 * 1024;
const MAX_NOTE_TEXT = 1024 * 1024; // longer text is kept beside the note, whole
const TRANSCRIBE_MS = 30 * 60_000;

/** The text of `bytes`, or null when they are not text: then the bytes themselves are what is kept. */
function textOf(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}
function sized(path: string, max: number): void {
  if (!existsSync(path) || !statSync(path).isFile()) throw new CaptureError(`${path} is not a file`);
  const { size } = statSync(path);
  if (size > max) throw new CaptureError(`${path} is ${Math.ceil(size / 1024 / 1024)} MB; the limit is ${max / 1024 / 1024} MB`);
}

export function captureText(notebook: Notebook, text: string): Note {
  if (text.trim() === "") throw new CaptureError("there is nothing to keep");
  return notebook.add({ source: "cli-text", text });
}

/** Piped input and files share one rule: text is the note; anything else, or very long text, is kept beside it. */
function captureBytes(notebook: Notebook, source: string, bytes: Uint8Array, name: string, fields: Record<string, string>): Note {
  if (bytes.length === 0) throw new CaptureError("there is nothing to keep");
  const text = textOf(bytes);
  if (text !== null && bytes.length <= MAX_NOTE_TEXT) return notebook.add({ source, text, fields });
  return notebook.add({ source, text: "", fields, attachment: { name, bytes }, ...(text !== null ? { alsoCheck: text } : {}) });
}
export function capturePiped(notebook: Notebook, bytes: Uint8Array): Note {
  if (bytes.length > MAX_BYTES) throw new CaptureError(`the input is over the limit of ${MAX_BYTES / 1024 / 1024} MB`);
  return captureBytes(notebook, "cli-stdin", bytes, "input.txt", {});
}
export function captureFile(notebook: Notebook, path: string): Note {
  sized(path, MAX_BYTES);
  return captureBytes(notebook, "cli-file", readFileSync(path), basename(path), { file: basename(path) });
}

/** r35: a file that somebody chose in a browser. The same as naming it at the terminal. */
export function captureUpload(notebook: Notebook, name: string, bytes: Uint8Array): Note {
  if (bytes.length > MAX_BYTES) throw new CaptureError(`${basename(name)} is over the limit of ${MAX_BYTES / 1024 / 1024} MB`);
  return captureBytes(notebook, "cli-file", bytes, basename(name), { file: basename(name) });
}

/** r54 (FR-020): something from the Feed: its text as it is, or the file itself beside the note. `read`: what KILN took out of a file that is no text. */
export function captureFed(notebook: Notebook, f: { id: string; item: string; bytes: Uint8Array; name: string; read: string | null; fields: Record<string, string> }): Note {
  const text = textOf(f.bytes), fields = { item: `feed:${f.item}`, ...f.fields }, words = text === null && f.read !== null && f.read.length <= MAX_NOTE_TEXT ? f.read : "";
  if (text !== null && f.bytes.length <= MAX_NOTE_TEXT) return notebook.add({ id: f.id, source: "fed", text, fields });
  return notebook.add({ id: f.id, source: "fed", text: words, fields, attachment: { name: f.name, bytes: f.bytes }, ...(text !== null ? { alsoCheck: text } : {}) });
}

export interface CodeLines { text: string; file: string; lines: string; commit?: string; uncommitted: boolean; /** The folder of its repository, if it is in one. */ root?: string }
/** `<file>:<first>-<last>` or `<file>:<line>`: those lines as they are in the file now, with the commit they belong to.
 * r54: `selected` is what an editor says is selected, for one that names only the line of the cursor. Its lines are looked up in the file. */
export function codeLines(where: string, selected?: string): CodeLines {
  const m = /^(.+):(\d+)(?:-(\d+))?$/.exec(where);
  if (!m) throw new CaptureError(`"${where}" is not <file>:<first line>-<last line>`);
  const path = m[1]; let [first, last] = [Number(m[2]), Number(m[3] ?? m[2])];
  sized(path, MAX_BYTES);
  const text = textOf(readFileSync(path));
  if (text === null) throw new CaptureError(`${path} is not text`);
  const pick = (all: string): string => (all.match(/[^\n]*(?:\n|$)/g) ?? []).slice(first - 1, last).join("");
  if (selected !== undefined && selected.trim() !== "") {
    const at = selectedAt(text, selected.replace(/\r\n/g, "\n"), first);
    if (!at) throw new CaptureError(`the selected text is not in ${path} as it is saved: save the file first`);
    [first, last] = at;
  }
  const count = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  if (first < 1 || last < first || last > count) throw new CaptureError(`${path} has ${count} lines; ${first}-${last} is not a part of it`);
  const real = realpathSync.native(path);
  const root = gitOrNull(dirname(real), "rev-parse", "--show-toplevel")?.trim();
  const commit = root ? gitOrNull(root, "rev-parse", "--verify", "-q", "HEAD")?.trim() : undefined;
  const file = root ? relative(realpathSync.native(root), real) : real;
  const committed = commit ? gitOrNull(root!, "show", `${commit}:${file}`) : null;
  return { text: pick(text), file, lines: `${first}-${last}`, ...(commit ? { commit } : {}), uncommitted: !(commit && committed !== null && pick(committed) === pick(text)), ...(root ? { root } : {}) };
}
/** The lines of the selection that is nearest to the cursor: the same words can stand in a file more than once. */
function selectedAt(whole: string, selected: string, row: number): [number, number] | null {
  const text = whole.replace(/\r\n/g, "\n"), words = selected.replace(/^\n+|\n+$/g, ""), far = ([a, b]: [number, number]): number => (row < a ? a - row : row > b ? row - b : 0);
  let best: [number, number] | null = null, line = 1, from = 0;
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) {
    for (; from < i; from++) if (text[from] === "\n") line++;
    const here: [number, number] = [line, line + words.split("\n").length - 1];
    if (!best || far(here) < far(best)) best = here;
  }
  return best;
}
export function captureCode(notebook: Notebook, where: string): Note {
  const c = codeLines(where);
  return notebook.add({ source: "code", text: c.text, fields: { file: c.file, lines: c.lines, ...(c.commit ? { commit: c.commit } : {}), ...(c.uncommitted ? { uncommitted: "true" } : {}) } });
}

/** One page, under the same policy as research. `contact` is told the note's identifier and each host before it is asked. */
export async function captureWeb(notebook: Notebook, address: string, policy: WebPolicy, contact: (noteId: string, host: string) => void, net: Pick<WebOptions, "resolve" | "dial"> = {}): Promise<Note> {
  if (!policy.allow) throw new CaptureError(`reading the web is not allowed (${policy.policy}); nothing was requested`);
  const id = newId("n");
  const page = await readPage(address, { ...net, allowed: (h) => hostAllowed(policy.hosts, h), contact: (host) => contact(id, host) });
  if (page.text.trim() === "") throw new CaptureError("the page has no text");
  return notebook.add({ id, source: "web", text: `${page.title ? `# ${page.title}\n\n` : ""}${page.text}\n`, fields: { address: page.address, read: new Date().toISOString() } });
}

export interface VoiceResult { note: Note; notTranscribed?: string }
/** The recording is always kept. It is turned into text only by the program its owner named, on this machine. */
export function captureVoice(notebook: Notebook, store: BenchStore, path: string): VoiceResult {
  sized(path, MAX_RECORDING);
  const command = store.setting("transcriber");
  let text = "";
  let why = command ? undefined : "no transcriber is set (kiln note settings --transcriber <command>)";
  if (command) {
    try {
      const [program, ...args] = splitCommand(command);
      const file = realpathSync.native(path);
      text = runLocal(program, args.includes("{file}") ? args.map((a) => (a === "{file}" ? file : a)) : [...args, file], { timeoutMs: TRANSCRIBE_MS });
      if (text.trim() === "") why = "the transcriber returned no text";
    } catch (e) {
      why = (e as Error).message;
    }
  }
  const note = notebook.add({ source: "voice", text, fields: { file: basename(path) }, attachment: { name: `recording${extname(path)}`, from: path } });
  return { note, ...(why ? { notTranscribed: why } : {}) };
}

export interface ItemPlaces {
  /** The knowledge vaults an item may name. */
  vaults: Partial<Record<"factory" | "workshop" | "team", string>>;
  /** The factory's store, for what the factory recorded. Read without its owner. */
  storeDir?: string;
}
/** `page:<vault>/<name>`, `brief:<gate>`, `finding:<id>` or `verdict:<step>`: a copy of it as it is now. */
export async function captureItem(notebook: Notebook, item: string, places: ItemPlaces): Promise<Note> {
  const at = item.indexOf(":");
  const [kind, id] = [item.slice(0, at), item.slice(at + 1)];
  if (at < 1 || id === "") throw new CaptureError(`"${item}" is not <kind>:<id>`);
  if (kind === "page") {
    const m = /^(factory|workshop|team)\/(?:pages\/)?([^/\\]+?)(?:\.md)?$/.exec(id);
    if (!m || m[2].startsWith(".")) throw new CaptureError(`"${id}" is not <factory|workshop|team>/<page>`);
    const [vault, page] = [m[1] as "factory" | "workshop" | "team", m[2]];
    const dir = places.vaults[vault];
    const path = vault === "team" ? `${page}.md` : `pages/${page}.md`;
    // the team's folder can be written by others, so nothing in it is followed out of it
    const text = dir && (vault !== "team" || plainKind(dirname(dir), join(basename(dir), path)) === "file") ? await readVaultFile(dir, path) : undefined;
    if (dir === undefined || text === undefined) throw new CaptureError(`there is no page "${page}" in the ${vault} knowledge`);
    return notebook.add({ source: "kiln-item", text, fields: { item: `page:${vault}/${page}` }, sourceVault: vault, restricted: await pageIsRestricted(dir, path) });
  }
  if (!["brief", "finding", "verdict"].includes(kind)) throw new CaptureError(`"${kind}" is not one of: page, brief, finding, verdict`);
  if (!places.storeDir) throw new CaptureError(`a ${kind} is kept by a factory: name it with --store`);
  const text = await withReader(places.storeDir, async (r): Promise<string | null> => {
    if (kind === "brief") {
      const brief = await r.snapshot<BriefDocData>("kiln.brief", id);
      return brief && Object.keys(brief).length > 0 ? `\`\`\`json\n${JSON.stringify(brief, null, 2)}\n\`\`\`\n` : null;
    }
    if (kind === "finding") {
      const f = (await r.docs<WikiFindingDocData>("kiln.wiki-finding")).find((d) => d.key === id || d.value.id === id)?.value;
      return f ? `${f.page ? `On ${f.page}: ` : ""}${f.text ?? ""}\n` : null;
    }
    const step = (await r.tasks({ kind: "kiln.unit" })).find((t) => String(t.id) === id);
    const result = step?.outcome?.status === "completed" ? (step.outcome.result as unknown as UnitResult) : null;
    return result?.verdict ? `Verdict: ${result.verdict}\n${result.note ?? ""}\n` : null;
  });
  if (text === null) throw new CaptureError(`the factory has no ${kind} "${id}"`);
  // what a factory recorded belongs to that factory; it is not marked restricted, but it is known where it came from
  return notebook.add({ source: "kiln-item", text, fields: { item: `${kind}:${id}` }, sourceVault: "factory" });
}
