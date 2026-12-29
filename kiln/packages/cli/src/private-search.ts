// r63 T038 (FR-036, US7.9): what must not leave this machine with a pull request: keys, passwords, and paths of somebody's computer. Every commit that would be sent is searched, with its message, and the text as it was approved.
// It says where something stands and never what. A file that was cleaned later still stands in the older commit, so each commit is read by itself.
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { gitIn } from "#server/copies-port.ts";
import { withholdSecrets } from "#scan/secrets.ts";

export interface Found { /** The same place has the same id, so that a person's word about it holds. */ id: string; kind: "key" | "path"; /** Where: the text, or a commit with its file. */ where: "text" | "message" | "file"; commit?: string; subject?: string; file?: string; line: number }
/** Folders of people. Those that everybody has in examples and containers are none. */
const HOMES = /(?:\/(?:Users|home)\/|\b[A-Za-z]:\\{1,2}Users\\{1,2})([\p{L}\p{N}._-]+)/gu, NOBODY = new Set(["shared", "public", "default", "node", "runner", "user", "username", "you", "me", "name", "someone", "app", "ubuntu", "vscode", "root", "...", "example", "anna", "ben"]);
const pathIn = (line: string): boolean => { const own = homedir(); if (own.length > 1 && line.includes(own)) return true; for (const m of line.matchAll(HOMES)) if (!NOBODY.has(m[1]!.toLowerCase())) return true; return false; };
/** The lines of a text that hold something, counted from 1. */
function look(text: string, file: string): { kind: Found["kind"]; line: number }[] {
  const keys = withholdSecrets(text, file).lines, out: { kind: Found["kind"]; line: number }[] = keys.map((line) => ({ kind: "key", line })), have = new Set(keys); text.split("\n").forEach((l, i) => { if (!have.has(i + 1) && pathIn(l)) out.push({ kind: "path", line: i + 1 }); }); return out.sort((a, b) => a.line - b.line);
}
const MOST = 200, idOf = (...x: (string | number)[]): string => createHash("sha256").update(x.join("\0")).digest("hex").slice(0, 16);
const SUM = /\b[0-9a-f]{64}\b/g;
/** r32: Spec Kit keeps the checksum of each file that it brings, and such a line looks like a key. It is none when it is, letter by letter, the checksum of a file that goes out in the same commit. Every other one is still named. */
async function sumsOf(place: string, commit: string, files: { file: string; added: { text: string }[] }[]): Promise<(line: string) => string> {
  if (!files.some((f) => f.added.some((a) => a.text.search(SUM) >= 0))) return (l) => l;
  const sums = new Set<string>(); for (const { file } of files) { const text = await gitIn(place, ["show", `${commit}:${file}`]).catch(() => null); if (text !== null) sums.add(createHash("sha256").update(text).digest("hex")); }
  return (l) => l.replace(SUM, (x) => (sums.has(x) ? "" : x));
}
/** Everything that `git push` would send now, and the text of the pull request. `more`: there are more places than are named. */
export async function privateIn(place: string, o: { title: string; text: string }): Promise<{ found: Found[]; more: boolean; commits: number }> {
  const found: Found[] = [], lines = `${o.title}\n${o.text}`.split("\n"); for (const f of look(lines.join("\n"), "pr.md")) found.push({ id: idOf("text", f.kind, lines[f.line - 1]!), kind: f.kind, where: "text", line: f.line });
  const commits = (await gitIn(place, ["rev-list", "--reverse", "HEAD", "--not", "--remotes=origin"])).split("\n").filter(Boolean);
  for (const commit of commits) {
    if (found.length > MOST) break; const message = await gitIn(place, ["show", "-s", "--format=%B", commit]), subject = message.split("\n")[0]!.slice(0, 200);
    for (const f of look(message, "")) found.push({ id: idOf(commit, "message", f.kind, f.line), kind: f.kind, where: "message", commit, subject, line: f.line });
    // against the first parent: a commit that brings in main shows what it changed, and main's own commits are read by themselves
    const root = !(await gitIn(place, ["rev-parse", "--verify", "--quiet", `${commit}^1`]).catch(() => "")).trim(), args = ["--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", "--src-prefix=a/", "--dst-prefix=b/", "--ignore-submodules=all"], diff = root ? await gitIn(place, ["show", "--format=", ...args, commit]) : await gitIn(place, ["diff", ...args, `${commit}^1`, commit]);
    const files = addedIn(diff), plain = await sumsOf(place, commit, files);
    for (const { file, added } of files) {
      if (pathIn(file) || withholdSecrets(file).lines.length > 0) found.push({ id: idOf(commit, "name", file), kind: "path", where: "file", commit, subject, file, line: 0 });
      const text = added.map((a) => plain(a.text)).join("\n"); for (const f of look(text, file)) found.push({ id: idOf(commit, file, f.kind, added[f.line - 1]!.line), kind: f.kind, where: "file", commit, subject, file, line: added[f.line - 1]!.line });
    }
  }
  return { found: found.slice(0, MOST), more: found.length > MOST, commits: commits.length };
}
/** The added lines of a diff without context, by file. The counts in each head say how many lines follow, so that a line of a file cannot pass for a head. */
function addedIn(diff: string): { file: string; added: { line: number; text: string }[] }[] {
  const out: { file: string; added: { line: number; text: string }[] }[] = [], all = diff.split("\n"); let now: (typeof out)[number] | null = null;
  for (let i = 0; i < all.length; i++) {
    const l = all[i]!; if (l.startsWith("diff --git ")) { now = { file: "", added: [] }; out.push(now); continue; } if (now === null) continue;
    if (l.startsWith("+++ ")) { now.file = l === "+++ /dev/null" ? "" : l.slice(4).replace(/\t$/, "").replace(/^"?b\//, "").replace(/"$/, ""); continue; }
    const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l); if (!m) continue; let gone = Number(m[1] ?? 1), come = Number(m[3] ?? 1), n = Number(m[2]);
    while ((gone > 0 || come > 0) && i + 1 < all.length) { const x = all[++i]!; if (x.startsWith("-")) gone--; else if (x.startsWith("+")) { now.added.push({ line: n++, text: x.slice(1).replace(/\r$/, "") }); come--; } }
  }
  return out.filter((x) => x.file !== "");
}
