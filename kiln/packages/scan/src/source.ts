// r43 T003 (FR-004, research.md R1/R2): what the scan reads. A commit, not the folder: work that is not committed is counted, never read, so every citation is true of the commit it names.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { blobReader, currentCommit, git } from "./git.ts";
import { excludes, parseIgnoreFile } from "./kilnignore.ts";
import type { SkippedEntry, WalkEntry } from "./walk.ts";

export interface Reader {
  root: string;
  /** Null when there is no such file. */
  bytes(path: string): Promise<Buffer | null>;
  text(path: string): Promise<string | null>;
  /** The names directly in a folder. */
  list(folder: string): Promise<string[]>;
}
export interface SourceFile extends WalkEntry {
  isDir: false;
  size: number;
  oid: string;
}
export interface Source extends Reader {
  commit: string;
  files: SourceFile[];
  /** Files and the folders they are in. */
  entries: WalkEntry[];
  skipped: SkippedEntry[];
  /** Work in the folder that is not in any commit. It was not read. */
  uncommitted: { changed: number; untracked: number };
}
/** Larger files are listed, not read. No source file is this large. */
const MAX_BYTES = 64 * 1024 * 1024;

/** The folder as it is now: for commands that run in it, not for citing. */
export function onDisk(root: string): Reader {
  const bytes = (path: string): Promise<Buffer | null> => readFile(join(root, path)).catch(() => null);
  return { root, bytes, text: async (path) => (await bytes(path))?.toString("utf8") ?? null, list: (folder) => readdir(join(root, folder)).catch(() => [] as string[]) };
}

export interface SourceOptions {
  /** Default: the commit checked out now. */
  commit?: string;
  /** Folders or files a person left out. */
  exclude?: string[];
  /** What was not committed, when somebody has counted it. A copy without a folder of files (an explore space) cannot say it itself. */
  uncommitted?: Source["uncommitted"];
}
/** r43 T053: git itself never puts such a file into a folder, but a commit made by hand can hold one. Joined to a folder it would lead out of it, or into git's own. */
const leadsOut = (path: string): boolean => path.startsWith("/") || path.split("/").some((p) => p === "" || p === "." || p === ".." || p.toLowerCase() === ".git");
async function listAt(repoPath: string, commit: string): Promise<{ files: SourceFile[]; skipped: SkippedEntry[] }> {
  const files: SourceFile[] = [];
  const skipped: SkippedEntry[] = [];
  for (const record of (await git(repoPath, ["ls-tree", "-r", "-l", "-z", commit])).split("\0")) {
    const m = /^(\d+) (\w+) (\S+) +(\S+)\t([\s\S]+)$/.exec(record);
    if (!m) continue;
    const [, mode, type, oid, size, relPath] = m;
    if (leadsOut(relPath)) skipped.push({ relPath, reason: "unsafe-path" });
    else if (type === "commit") skipped.push({ relPath, reason: "submodule" });
    else if (mode === "120000") skipped.push({ relPath, reason: "link" });
    else if (Number(size) > MAX_BYTES) skipped.push({ relPath, reason: "too-large" });
    else files.push({ relPath, isDir: false, size: Number(size) || 0, oid });
  }
  return { files, skipped };
}
export async function uncommittedIn(repoPath: string): Promise<Source["uncommitted"]> {
  const records = (await git(repoPath, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", "."])).split("\0").filter((r) => r !== "");
  const untracked = records.filter((r) => r.startsWith("??")).length;
  return { changed: records.length - untracked, untracked };
}
/** The folders of `files`, each once, in the order of their files. */
function withFolders(files: SourceFile[]): WalkEntry[] {
  const seen = new Set<string>();
  const out: WalkEntry[] = [];
  for (const f of files) {
    for (let i = f.relPath.indexOf("/"); i > 0; i = f.relPath.indexOf("/", i + 1)) {
      const folder = f.relPath.slice(0, i);
      if (!seen.has(folder)) { seen.add(folder); out.push({ relPath: folder, isDir: true }); }
    }
    out.push({ relPath: f.relPath, isDir: false });
  }
  return out;
}

export async function withSource<T>(repoPath: string, o: SourceOptions, use: (s: Source) => Promise<T>): Promise<T> {
  const commit = o.commit ?? (await currentCommit(repoPath));
  const [listed, uncommitted] = await Promise.all([listAt(repoPath, commit), o.uncommitted ?? uncommittedIn(repoPath)]);
  const blobs = blobReader(repoPath);
  try {
    const oids = new Map(listed.files.map((f) => [f.relPath, f.oid]));
    const bytes = async (path: string): Promise<Buffer | null> => { const oid = oids.get(path); return oid ? blobs.read(oid) : null; };
    const text = async (path: string): Promise<string | null> => (await bytes(path))?.toString("utf8") ?? null;
    // Both the committed rules and those a person has just written: leaving something out must not wait for a commit.
    const rules = [...parseIgnoreFile((await text(".kilnignore")) ?? ""), ...parseIgnoreFile((await onDisk(repoPath).text(".kilnignore")) ?? "")];
    const leftOut = new Map<string, SkippedEntry>();
    const files = listed.files.filter((f) => {
      const by = excludes(f.relPath, rules);
      const chosen = (o.exclude ?? []).map((x) => x.replace(/^\.\/|\/+$/g, "")).find((x) => x !== "" && (f.relPath === x || f.relPath.startsWith(`${x}/`)));
      if (chosen !== undefined) leftOut.set(chosen, { relPath: chosen, reason: "excluded" });
      else if (by !== null) leftOut.set(by, { relPath: by, reason: "kilnignore" });
      return chosen === undefined && by === null;
    });
    const list = async (folder: string): Promise<string[]> => [...new Set(files.filter((f) => folder === "" || f.relPath.startsWith(`${folder}/`)).map((f) => f.relPath.slice(folder === "" ? 0 : folder.length + 1).split("/")[0]))];
    const skipped = [...leftOut.values(), ...listed.skipped].sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
    return await use({ root: repoPath, commit, files, entries: withFolders(files), skipped, uncommitted, bytes, text, list });
  } finally {
    blobs.close();
  }
}
