// r53 (data-model.md §5): a fed item's own raw content lives on disk, under the SAME hostDir workshop.sqlite/
// events.jsonl already live in — never inside a SQLite column, never inside the event log, which (the-feed.md
// §12, matched exactly) carries only a content hash and metadata.
import { closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const FEED_DIR_NAME = "feed";

function itemDir(hostDir: string, itemId: string): string {
  return join(hostDir, FEED_DIR_NAME, itemId);
}

export function writeRawContent(hostDir: string, itemId: string, content: Buffer | string): void {
  const dir = itemDir(hostDir, itemId);
  mkdirSync(dir, { recursive: true, mode: 0o700 }); // a Feed is one person's own
  writeFileSync(join(dir, "original"), content, { mode: 0o600 });
}

export function readRawContent(hostDir: string, itemId: string): Buffer | null {
  const path = join(itemDir(hostDir, itemId), "original");
  return existsSync(path) ? readFileSync(path) : null;
}

/** Its first bytes, for a line about it: a list of large items reads none of them whole. */
export function readBeginning(hostDir: string, itemId: string, most: number): Buffer | null {
  let fd: number | undefined;
  try { fd = openSync(join(itemDir(hostDir, itemId), "original"), "r"); const b = Buffer.alloc(most); return b.subarray(0, readSync(fd, b, 0, most, 0)); } catch { return null; } finally { if (fd !== undefined) closeSync(fd); }
}

/** Only ever a best-effort text-layer sidecar (research.md R6) — absent when extraction was not attempted or
 * found nothing, never fabricated. */
export function writeExtractedText(hostDir: string, itemId: string, text: string): void {
  const dir = itemDir(hostDir, itemId);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, "extracted.txt"), text, { encoding: "utf8", mode: 0o600 });
}

export function readExtractedText(hostDir: string, itemId: string): string | null {
  const path = join(itemDir(hostDir, itemId), "extracted.txt");
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}
