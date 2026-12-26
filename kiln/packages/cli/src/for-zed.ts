// r44 T033 (FR-020 to FR-023, design 6): a knowledge base as a project for Zed. KILN adds one file with settings, after it was shown, and only where there is none. It changes no page, commits nothing and installs nothing.
import { createHash } from "node:crypto";
import { constants, existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, open, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Base, Scope } from "#knowledge/find.ts";

export const SETTINGS = ".zed/settings.json", SERVER = "markdown-oxide";
export const SETTINGS_TEXT = `{\n  "languages": { "Markdown": { "language_servers": ["${SERVER}", "..."] } }\n}\n`;
/** What a person installs in Zed themselves, so that links lead somewhere. */
export const EXTENSION = { name: "Markdown Oxide", by: "other people, not by KILN or Zed", where: "zed: extensions", /** Until T038 is done. */ known: "Its makers say that it completes such links and marks broken ones. KILN has not tried it in Zed yet." };
export type ForZedState = "new" | "there" | "without it" | "shared" | "in the way";
export interface ForZed { scope: Scope; folder: string; file: string; text: string; state: ForZedState; /** What was shown, so that a yes is to exactly this. */ digest: string }

const kind = (p: string): "none" | "folder" | "file" | "other" => { try { const s = lstatSync(p); return s.isDirectory() ? "folder" : s.isFile() ? "file" : "other"; } catch { return "none"; } };
export function forZed(b: Base): ForZed {
  const folder = realpathSync(b.path), at = join(folder, ".zed"), file = join(folder, SETTINGS), dir = kind(at), is = dir === "folder" ? kind(file) : "none"; let state: ForZedState;
  if (is === "file") { let said = ""; try { said = readFileSync(file, "utf8"); } catch { /* it cannot be read: what is missing is shown */ } state = said.includes(`"${SERVER}"`) ? "there" : "without it"; }
  else if (b.scope === "team") state = "shared"; // it is the copy of what the team shares: a file of one's own there would keep KILN from taking and giving changes
  else state = (dir === "none" || dir === "folder") && is === "none" ? "new" : "in the way";
  return { scope: b.scope, folder, file: SETTINGS, text: SETTINGS_TEXT, state, digest: createHash("sha256").update(JSON.stringify([folder, state, SETTINGS_TEXT])).digest("hex").slice(0, 32) };
}
/** Adds the file. False: something is there now, and it stays as it is. */
export async function addForZed(b: Base, digest: string): Promise<boolean> {
  const now = forZed(b); if (now.state !== "new" || now.digest !== digest) return false; const dir = join(now.folder, ".zed"); await mkdir(dir).catch((e: NodeJS.ErrnoException) => { if (e.code !== "EEXIST") throw e; }); if (kind(dir) !== "folder") return false;
  let f; try { f = await open(join(dir, "settings.json"), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644); } catch (e) { if ((e as NodeJS.ErrnoException).code === "EEXIST") return false; throw e; }
  try { await f.writeFile(SETTINGS_TEXT); } catch (e) { await rm(join(dir, "settings.json"), { force: true }); throw e; } finally { await f.close(); }
  return true;
}
/** The newest specification of a repository, as Spec Kit keeps them. Null: it has none. */
export function newestSpec(repo: string): string | null {
  const at = join(repo, "specs"); let all: string[]; try { all = readdirSync(at, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return null; }
  const last = all.sort((a, b) => b.localeCompare(a, "en", { numeric: true })).find((n) => existsSync(join(at, n, "spec.md"))); return last === undefined ? null : `specs/${last}/spec.md`;
}
