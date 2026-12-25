// r34 T018 (FR-001, FR-002, FR-004, research.md R9): the notebook — plain markdown files their owner can read, edit and move without KILN.
//
//   · By default it is a folder in the KILN home with its own git history. Every time KILN adds to it, whatever its owner changed since is kept in the history too.
//   · Or it is a folder in a vault the person already keeps. There KILN writes only below `KILN/`, never runs git, and changes no file it did not create.
//
// What KILN remembers ABOUT a note — is it flagged, may it leave its vault — is in the private store, never only in a file anyone may edit.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { findSecretLike } from "#record/config/secrets.ts";
import { git } from "./local-commands.ts";
import { newId, sha256, type BenchStore, type Note } from "./store.ts";

export class NotebookError extends Error { override name = "NotebookError"; }
/** r35: the file is not the one that was shown. */
export class NoteChanged extends NotebookError { override name = "NoteChanged"; }

/** A place private notes must never be: everything in it is shared, or committed for others. */
export interface SharedPlace { path: string; what: string }
export interface NotebookOptions {
  /** Where the notebook may be when its owner chose nothing: the first of these that others cannot read. */
  defaultFolders: string[];
  shared: SharedPlace[];
  now?: () => number;
}

/** A file its owner wrote in the notebook: KILN reads it, and never changes it. */
export const OWN_FILE = "own-file";
const KILN_FOLDER = "KILN";
const NOTE_FILE = /(?:^|\/)\d{4}-\d{2}-\d{2}-(n-[0-9a-f]{10})\.md$/;
const FRONT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;
/** Front matter KILN writes itself: a commit identifier or a long path is not a secret. */
const KILN_LINE = /^(?:captured|from|file|lines|commit|uncommitted|address|item|attachment|vault|restricted|promoted-to|origins|maturity|spike|answer|role|model|complete):.*$/gm;

export const secretIn = (text: string): string | null => {
  const front = FRONT.exec(text);
  return findSecretLike(front ? front[1].replace(KILN_LINE, "") + "\n" + text.slice(front[0].length) : text)?.pattern ?? null;
};
/** A note's text without KILN's lines above it. */
export const bodyOf = (text: string): string => text.replace(FRONT, "");
const field = (text: string, key: string): string | null => {
  const m = new RegExp(`^${key}: (.*)$`, "m").exec(FRONT.exec(text)?.[1] ?? "");
  if (!m) return null;
  try { return m[1].startsWith('"') ? String(JSON.parse(m[1])) : m[1]; } catch { return m[1]; }
};

const inside = (path: string, folder: string): boolean => path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);
/** The real location, following links, of a path whose last parts may not exist yet. */
function realPath(path: string): string {
  const full = resolve(path);
  return existsSync(full) ? realpathSync.native(full) : join(realPath(dirname(full)), basename(full));
}
/** Does a git repository hold this folder, itself or further up? */
function inGit(folder: string): boolean {
  for (let at = folder; ; at = dirname(at)) { if (existsSync(join(at, ".git"))) return true; if (dirname(at) === at) return false; }
}
/** What marks a folder as shared by what it contains, whether or not this workshop knows it. */
function sharedByContent(folder: string): string | null {
  const has = (name: string): boolean => existsSync(join(folder, name));
  if (has("kiln.config") || (has(".git") && has(".specify"))) return "a factory's repository";
  if (has("AGENTS.md") && has("raw") && has("pages") && has("index.md")) return "a knowledge vault";
  if (has(".git") && has("roadmap.md") && has("rules.md")) return "a team space";
  return null;
}

export interface NewNote {
  source: string;
  /** Exactly what was captured. */
  text: string;
  fields?: Record<string, string>;
  /** KILN's own lines, written as they are. */
  lines?: string[];
  /** For a note that must be made once, however often it is asked for. */
  id?: string;
  /** Kept beside the note as it is: bytes, or a file to copy. */
  attachment?: { name: string } & ({ bytes: Uint8Array } | { from: string });
  /** More to look for secrets in than the note's own text. */
  alsoCheck?: string;
  sourceVault?: string;
  restricted?: boolean;
}

export class Notebook {
  readonly #store: BenchStore;
  readonly #opts: NotebookOptions;
  readonly #now: () => number;

  constructor(store: BenchStore, opts: NotebookOptions) {
    this.#store = store;
    this.#opts = opts;
    this.#now = opts.now ?? Date.now;
  }

  /** True when the notebook is in a vault its owner already keeps. */
  get isOwnVault(): boolean { return this.#store.setting("notebookKind") === "vault"; }

  /** The notebook's folder; the default one is made on first use. Checked again each time: a link may point somewhere else today. */
  folder(): string {
    const chosen = this.#store.setting("notebookPath");
    if (chosen) {
      if (!existsSync(chosen)) throw new NotebookError(`your notebook folder is not there: ${chosen}`);
      this.#refuseShared(chosen, !this.isOwnVault);
      return realPath(chosen);
    }
    const { defaultFolders } = this.#opts;
    const folder = realPath(defaultFolders.find((f) => this.allows(f)) ?? defaultFolders.at(-1)!);
    this.#refuseShared(folder, true);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    if (!existsSync(join(folder, ".git"))) git(folder, "init", "-q");
    this.#store.setSetting("notebookKind", "own");
    this.#store.setSetting("notebookPath", folder);
    return folder;
  }

  /** Uses a folder in a vault the person already keeps. Nothing there is changed by choosing it. */
  useFolder(path: string): string {
    if (!existsSync(path) || !statSync(path).isDirectory()) throw new NotebookError(`${path} is not an existing folder`);
    this.#refuseShared(path, false);
    const folder = realPath(path);
    this.#store.setSetting("notebookKind", "vault");
    this.#store.setSetting("notebookPath", folder);
    return folder;
  }

  /** May KILN's own notebook be at `path`? */
  allows(path: string): boolean {
    try { this.#refuseShared(path, true); return true; } catch { return false; }
  }
  #refuseShared(path: string, isDefault: boolean): void {
    const real = realPath(path);
    for (const s of this.#opts.shared) if (inside(real, realPath(s.path)) || inside(realPath(s.path), real)) throw new NotebookError(`${path} cannot be your notebook: it is, or contains, ${s.what} (${s.path}), which others can read`);
    for (let at = real; ; at = dirname(at)) {
      const what = sharedByContent(at);
      // KILN's own folder may sit inside a repository only where that repository's git already ignores it, and beside `kiln.config` in a folder that belongs to no repository: a home of KILN that `kiln init` made
      if (what && !(isDefault && what === "a factory's repository" && (!inGit(at) || this.#ignored(at, real)))) throw new NotebookError(`${path} cannot be your notebook: it is inside ${what} (${at}), which others can read`);
      if (dirname(at) === at) return;
    }
  }
  #ignored(repository: string, path: string): boolean {
    try { git(repository, "check-ignore", "-q", "--", path + sep); return true; } catch { return false; }
  }

  /** Where KILN writes: never above it, whatever links are inside. */
  #writeFolder(): { root: string; folder: string } {
    const root = this.folder();
    const folder = this.isOwnVault ? join(root, KILN_FOLDER) : root;
    mkdirSync(folder, { recursive: true });
    if (!inside(realPath(folder), root)) throw new NotebookError(`${folder} leads outside your notebook`);
    return { root, folder };
  }

  add(n: NewNote): Note {
    const { root, folder } = this.#writeFolder();
    const at = this.#now();
    const id = n.id ?? newId("n");
    const there = n.id !== undefined ? (this.#store.note(id) ?? this.list().find((x) => x.id === id)) : undefined;
    if (there) return there;
    let attachment: string | null = null;
    if (n.attachment) {
      const dir = join(folder, "attachments");
      mkdirSync(dir, { recursive: true });
      if (!inside(realPath(dir), root)) throw new NotebookError(`${dir} leads outside your notebook`);
      const file = join(dir, `${id}${extname(n.attachment.name).replace(/[^.\w]/g, "").slice(0, 12)}`);
      if (n.id !== undefined) rmSync(file, { force: true }); // KILN was ended while it wrote this one: there is no note with it yet
      if ("bytes" in n.attachment) writeFileSync(file, n.attachment.bytes, { flag: "wx" });
      else copyFileSync(n.attachment.from, file, 1 /* COPYFILE_EXCL */);
      attachment = relative(root, file);
    }
    const lines = [`captured: ${new Date(at).toISOString()}`, `from: ${n.source}`];
    for (const [k, v] of Object.entries(n.fields ?? {})) lines.push(`${k}: ${/^[\w./@+-]+( [\w./@+-]+)*$/.test(v) ? v : JSON.stringify(v)}`);
    if (n.sourceVault) lines.push(`vault: ${n.sourceVault}`);
    if (n.restricted) lines.push("restricted: true");
    lines.push(...(n.lines ?? []));
    if (attachment) lines.push(`attachment: ${attachment}`);
    const text = `---\n${lines.join("\n")}\n---\n${n.text}`;
    const file = join(folder, `${new Date(at).toISOString().slice(0, 10)}-${id}.md`);
    if (n.id === undefined) writeFileSync(file, text, { flag: "wx" });
    else { // whole or not at all: after a break the file that is there is taken as the note
      const temporary = join(folder, `.${basename(file)}.kiln-new`);
      writeFileSync(temporary, text);
      renameSync(temporary, file);
    }
    const note = this.#store.addNote({
      id, path: relative(root, file), digest: sha256(text), source: n.source, capturedAt: at, attachment,
      secretFlag: secretIn(text) ?? (n.alsoCheck ? (findSecretLike(n.alsoCheck)?.pattern ?? null) : null), sourceVault: n.sourceVault ?? null, restricted: n.restricted === true,
    });
    this.#remember(`note ${id}`);
    return note;
  }

  /** Keeps the notebook's history: what KILN added and what its owner changed since. A note is never lost because git could not run. */
  #remember(message: string): void {
    if (this.isOwnVault) return;
    const root = this.folder();
    try {
      git(root, "add", "-A");
      git(root, "-c", "user.name=KILN notebook", "-c", "user.email=notebook@kiln.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-q", "--allow-empty", "-m", message);
    } catch (e) {
      this.historyProblem = (e as Error).message;
    }
  }
  historyProblem: string | null = null;

  /** Brings what KILN knows in line with the files: new ones, changed ones, renamed ones. Changes no file. Returns the notes whose file is there. */
  list(): Note[] {
    const root = this.folder();
    const files = this.#files(root);
    const missing = this.#store.notes().filter((n) => !files.includes(n.path));
    for (const path of files) {
      const text = readFileSync(join(root, path), "utf8");
      const digest = sha256(text);
      const known = this.#store.noteAt(path);
      if (known) {
        if (known.digest !== digest) this.#store.setNoteContent(known.id, digest, secretIn(text) ?? this.#secretBeside(root, known.attachment));
        continue;
      }
      const moved = missing.findIndex((n) => n.digest === digest);
      if (moved >= 0) {
        this.#store.moveNote(missing.splice(moved, 1)[0].id, path);
        continue;
      }
      const id = NOTE_FILE.exec(path)?.[1];
      const ours = id !== undefined && this.#store.note(id) === undefined; // written by KILN, which was ended before it could remember it
      this.#store.addNote({
        ...(ours ? { id } : {}), path, digest, source: (ours && field(text, "from")) || OWN_FILE, capturedAt: Math.round(statSync(join(root, path)).mtimeMs), attachment: ours ? field(text, "attachment") : null,
        secretFlag: secretIn(text) ?? (ours ? this.#secretBeside(root, field(text, "attachment")) : null), sourceVault: field(text, "vault"), restricted: field(text, "restricted") === "true",
      });
    }
    return this.#store.notes().filter((n) => files.includes(n.path));
  }
  #secretBeside(root: string, attachment: string | null): string | null {
    const file = attachment && join(root, attachment);
    if (!file || !existsSync(file) || !inside(realPath(file), root) || statSync(file).size > 25 * 1024 * 1024) return null;
    const bytes = readFileSync(file);
    return bytes.includes(0) ? null : (findSecretLike(bytes.toString("utf8"))?.pattern ?? null);
  }
  #files(root: string, below = ""): string[] {
    const out: string[] = [];
    for (const e of readdirSync(join(root, below), { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const path = below ? join(below, e.name) : e.name;
      if (e.isDirectory()) out.push(...this.#files(root, path));
      else if (e.isFile() && extname(e.name).toLowerCase() === ".md") out.push(path); // a link is not followed: it may lead out of the notebook
    }
    return out;
  }

  /** The note as it is now. */
  read(id: string): { note: Note; text: string } {
    const note = this.list().find((n) => n.id === id);
    if (!note) throw new NotebookError(this.#store.note(id) ? `the file of note ${id} is no longer in your notebook` : `no note ${id}`);
    const file = join(this.folder(), note.path);
    if (!lstatSync(file).isFile()) throw new NotebookError(`${file} is not a plain file`);
    return { note, text: readFileSync(file, "utf8") };
  }

  /** The text kept beside a note. The name of it stands in a file anyone may edit, so it is followed only within the notebook; and it may have changed since the note was checked. */
  attachmentText(note: Note): string {
    const root = this.folder();
    const file = join(root, note.attachment ?? "");
    if (!note.attachment || !existsSync(file) || !statSync(file).isFile() || !inside(realPath(file), root)) throw new NotebookError(`the attachment of note ${note.id} is not in your notebook`);
    if (statSync(file).size > 25 * 1024 * 1024) throw new NotebookError(`the attachment of note ${note.id} is too large`);
    const bytes = readFileSync(file);
    if (bytes.includes(0)) throw new NotebookError(`the attachment of note ${note.id} is not text`);
    const text = bytes.toString("utf8");
    if (note.clearedAt === null && findSecretLike(text)) throw new NotebookError(`the attachment of note ${note.id} may contain a secret`);
    return text;
  }

  /** Adds `promoted-to` to a note KILN wrote — only while the file is still exactly as it was when it was promoted. Otherwise the link is only in KILN's own records. */
  linkPromoted(id: string, digest: string, pages: string[]): boolean {
    const note = this.#store.note(id);
    if (!note || note.source === OWN_FILE || pages.length === 0) return false;
    const file = join(this.folder(), note.path);
    if (!existsSync(file) || !lstatSync(file).isFile()) return false;
    const text = readFileSync(file, "utf8");
    const front = FRONT.exec(text);
    if (!front || sha256(text) !== digest) return false;
    let before: string[] = [];
    const line = /^promoted-to: (.*)$/m.exec(front[1]);
    if (line) {
      try { before = JSON.parse(line[1]); } catch { return false; }
      if (!Array.isArray(before)) return false;
    }
    const added = `promoted-to: ${JSON.stringify([...new Set([...before, ...pages])])}`;
    const head = line ? front[1].replace(line[0], () => added) : `${front[1]}\n${added}`;
    const next = `---\n${head}\n---\n${text.slice(front[0].length)}`;
    if (!this.#replace(file, digest, next)) return false;
    this.#store.setNoteDigest(id, sha256(next));
    this.#remember(`link ${id}`);
    return true;
  }
  /** Only while the file is still what it was. */
  #replace(file: string, digest: string, next: string): boolean {
    const temporary = join(dirname(file), `.${basename(file)}.kiln-new`);
    try {
      writeFileSync(temporary, next, { flag: "wx" });
      if (sha256(readFileSync(file, "utf8")) !== digest) return false;
      renameSync(temporary, file);
      return true;
    } finally {
      rmSync(temporary, { force: true });
    }
  }
  /** The note as its owner was shown it, and one that KILN may write: a file of their own is changed only where they wrote it. */
  #shown(id: string, digest: string): { note: Note; text: string } {
    const { note, text } = this.read(id);
    if (note.source === OWN_FILE) throw new NotebookError("this is a file of your own: KILN reads it and never changes it");
    if (sha256(text) !== digest) throw new NoteChanged("the note was changed in another place: nothing was saved");
    return { note, text };
  }
  /** r35 (FR-060): its owner writes it anew. What KILN says at its top stays, and the new words are looked through for secrets again. */
  edit(id: string, digest: string, body: string): Note {
    const { note, text } = this.#shown(id, digest), front = FRONT.exec(text)?.[0] ?? "", next = front + body.replace(/\r\n/g, "\n");
    if (body.trim() === "" && !note.attachment) throw new NotebookError("a note without a word is no note: delete it instead");
    if (next === text) return note;
    if (!this.#replace(join(this.folder(), note.path), digest, next)) throw new NoteChanged("the note was changed in another place: nothing was saved");
    this.#store.setNoteContent(id, sha256(next), secretIn(next) ?? this.#secretBeside(this.folder(), note.attachment));
    this.#remember(`edit ${id}`);
    return this.#store.note(id)!;
  }
  /** Its file goes, and what is kept beside it. KILN's own notebook has a history that keeps both; a vault of its owner has none that KILN knows of. */
  remove(id: string, digest: string): { inHistory: boolean } {
    const { note } = this.#shown(id, digest), root = this.folder(), beside = note.attachment && join(root, note.attachment);
    rmSync(join(root, note.path));
    if (beside && existsSync(beside) && lstatSync(beside).isFile() && inside(realPath(beside), root)) rmSync(beside);
    this.#remember(`remove ${id}`);
    return { inHistory: !this.isOwnVault && this.historyProblem === null };
  }
}
