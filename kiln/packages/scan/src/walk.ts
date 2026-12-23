// The scan's shared list of files (r30). r43 T003: the list comes from a commit (`source.ts`), not from the folder.
export interface WalkEntry {
  relPath: string;
  isDir: boolean;
}
export interface SkippedEntry {
  relPath: string;
  /** `gitignore` is found only in facts of earlier scans: a committed file is part of the code, whatever `.gitignore` says. */
  reason: "gitignore" | "kilnignore" | "excluded" | "link" | "submodule" | "large-file" | "too-large" | "unreadable" | "unsafe-path";
}
