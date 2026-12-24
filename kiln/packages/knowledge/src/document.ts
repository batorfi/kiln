// r56 (FR-060, FR-063): what a document must be before anything of it is stored or sent.
import { secretAt } from "./concepts/approve.ts";

export const MOST_BYTES = 1024 * 1024;
export interface DocumentFault { code: "name" | "empty" | "too-large" | "not-text" | "secret"; detail: string; line?: number }
/** A source's name may have folders: KILN's own sources and the files of a repository do. */
const NAME = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/i;
/** The first thing wrong with it, or null. A secret is named by its line, and never shown. */
export function documentFault(name: string, text: string): DocumentFault | null {
  if (!NAME.test(name) || name.length > 200) return { code: "name", detail: `"${name.slice(0, 80)}" cannot be the name of a source: use letters, digits and hyphens` };
  if (text.trim() === "") return { code: "empty", detail: "there is no text in it" };
  if (Buffer.byteLength(text) > MOST_BYTES) return { code: "too-large", detail: "it is larger than 1 MB: add it in parts" };
  if (/[\u0000-\u0008\u000e-\u001a\u001c-\u001f\ufffd]/.test(text)) return { code: "not-text", detail: "it is not plain text: Markdown and plain text files work, a PDF or a picture does not" };
  const secret = secretAt(text);
  return secret && { code: "secret", line: secret.line, detail: `line ${secret.line} holds what looks like a password or a key (${secret.pattern}): take it out. Nothing was stored or sent` };
}
