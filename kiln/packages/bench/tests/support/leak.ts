// r34 T014 (SC-003): where does a phrase appear? Reads the RAW bytes of every file below the given folders — database pages, journals and write-ahead logs included — so text that
// was deleted but not erased is found too. Looks for the plain text, its JSON-escaped form, UTF-16, and base64 at each of its three alignments.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function forms(phrase: string): Buffer[] {
  const raw = Buffer.from(phrase, "utf8");
  const base64 = [0, 1, 2].map((shift) => {
    const text = Buffer.concat([Buffer.alloc(shift), raw]).toString("base64").replace(/=+$/, "");
    return Buffer.from(text.slice(shift === 0 ? 0 : shift + 1, -1)); // without the characters that depend on the neighbours
  });
  return [raw, Buffer.from(JSON.stringify(phrase).slice(1, -1)), Buffer.from(phrase, "utf16le"), ...base64];
}

/** Every file (path) under `folders` that contains `phrase` in any of those forms. Fails if a folder is missing or empty: a search of nothing proves nothing. */
export function filesContaining(phrase: string, folders: string[]): string[] {
  if (phrase.length < 12) throw new Error("use a longer phrase: a short one is found by accident");
  const wanted = forms(phrase);
  const found: string[] = [];
  for (const folder of folders) {
    if (!existsSync(folder)) throw new Error(`nothing to search: ${folder} does not exist`);
    let files = 0;
    for (const entry of readdirSync(folder, { recursive: true }) as string[]) {
      const path = join(folder, entry);
      if (forms(phrase).some((f) => Buffer.from(entry).includes(f))) found.push(path); // a name can leak as well
      if (!lstatSync(path).isFile()) continue;
      files++;
      const bytes = readFileSync(path);
      if (wanted.some((f) => bytes.includes(f))) found.push(path);
    }
    if (files === 0) throw new Error(`nothing to search: ${folder} has no files`);
  }
  return [...new Set(found)];
}
