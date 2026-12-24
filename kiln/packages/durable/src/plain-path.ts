// A folder that other people can write to (the team space) may hold a link, or a name with "..", that leads out of it. Everything KILN reads from or writes to such a folder goes through here:
// only ordinary files in ordinary folders count. `root` is the caller's own and is not checked; every part below it is.
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

function partsOf(rel: string): string[] | null {
  const parts = rel.split(/[\\/]/);
  return isAbsolute(rel) || rel.includes("\0") || parts.some((p) => p === "" || p === "." || p === ".." || p.toLowerCase() === ".git") ? null : parts;
}
/** What stands at `rel`: a file, a folder, nothing, or something that is not to be touched (a link, a device, a way out of `root`). */
export function plainKind(root: string, rel: string): "file" | "folder" | "nothing" | "refused" {
  const parts = partsOf(rel);
  if (!parts) return "refused";
  let at = root;
  for (const [i, part] of parts.entries()) {
    at = join(at, part);
    const s = lstatSync(at, { throwIfNoEntry: false });
    if (!s) return "nothing";
    if (i === parts.length - 1) return s.isFile() ? "file" : s.isDirectory() ? "folder" : "refused";
    if (!s.isDirectory()) return "refused";
  }
  return "refused";
}
export function readPlainFile(root: string, rel: string): string | undefined {
  return plainKind(root, rel) === "file" ? readFileSync(join(root, rel), "utf8") : undefined;
}
export function writePlainFile(root: string, rel: string, text: string): void {
  const kind = plainKind(root, rel);
  if (kind === "refused" || kind === "folder") throw new Error(`${JSON.stringify(rel)} is not written: it is a link, or it leads out of ${root}`);
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text, "utf8");
}
