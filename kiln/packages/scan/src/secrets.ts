// r43 T005 (FR-041, research.md R12): takes secret values out of text before a model or a page gets it. The place stays: no line is added or lost, so a citation still points where it did.
// It knows common shapes and `password = "…"`. It cannot know every secret.
import { findSecretLike } from "#record/config/secrets.ts";

export const WITHHELD = "[secret withheld]";
export interface Withheld {
  text: string;
  /** The lines a value was taken from, counted from 1. */
  lines: number[];
}
/** Files in which a value stands without quotes. In code, a word after `token:` is a type or a variable. */
const DATA_FILE = /(^|\/)(\.env[^/]*|[^/]*\.(env|ya?ml|ini|cfg|conf|toml|properties|tfvars|sh|bash))$/i;
const SECRET_WORD = /(password|passwd|pwd|passphrase|secret|token|credential|api[-_]?key|private[-_]?key|access[-_]?key)s?(?=$|[^a-z])/;
/** `clientSecretKey` → `client_secret_key`, so that `tokenizer` is not a token. */
const isSecretName = (name: string): boolean => SECRET_WORD.test(name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase());
/** Names where a secret is, and is none itself. */
const REFERENCE = /^(keychain:\S+|env:\w+|\$\{?\{?[^}]*\}?\}?|\$\w+|%\w+%|<[^>]*>|\{\{[^}]*\}\}|)$/;
const PLAIN = /^(true|false|null|none|yes|no|~|-?\d{1,6}|[|>][+-]?|[[{].*)$/i;

// Each of these is bounded, or begins only where a word begins: a text of many megabytes in one line is looked through in seconds, and not in hours.
const VENDOR = /\b(sk-[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|A[KS]IA[A-Z0-9]{12,}|AIza[\w-]{30,}|xox[abeprs]-[A-Za-z0-9-]{10,}|eyJ[\w-]{10,1000}\.[\w-]{10,}\.[\w-]{5,})/g;
const IN_ADDRESS = /(\b[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:/@"'`]*:)([^\s@/"'`]+)(@)/gi;
/** name, an optional type, `=`, `:` or `:=`, and a text in quotes. */
const QUOTED = /(?<![\w.-])([\w.-]+)(["']?\]?\s{0,200}(?::\s{0,20}[\w<>[\]|?. ]{1,200}?\s{0,20})?(?::=|=>|=|:)\s{0,200}[@$bfru]{0,2})(["'`])((?:\\.|(?!\3)[^\\])*)\3/g;
const BARE = /^(\s*(?:export\s+|-\s+)?)([\w.-]+)(\s*[=:]\s*)([^"'\s#][^#]*?)(\s*(?:#.*)?)$/;
const LONG = /^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9+/_-]{32,}={0,2}$/;
const looksLikePath = (v: string): boolean => /^(\/|\.\.?\/|~\/)/.test(v);

export function withholdSecrets(text: string, path = ""): Withheld {
  const data = DATA_FILE.test(path);
  const lines: number[] = [];
  let inKey = false;
  const out = text.split("\n").map((line, i) => {
    if (inKey || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) {
      inKey = !/-----END [A-Z ]*PRIVATE KEY-----/.test(line);
      lines.push(i + 1);
      return WITHHELD;
    }
    let next = line.replace(VENDOR, WITHHELD).replace(IN_ADDRESS, (all, before: string, value: string, at: string) => (REFERENCE.test(value) || value === WITHHELD ? all : `${before}${WITHHELD}${at}`));
    next = next.replace(QUOTED, (all, name: string, between: string, quote: string, value: string) => {
      if (value.includes(WITHHELD) || REFERENCE.test(value)) return all;
      return isSecretName(name) || (LONG.test(value) && !looksLikePath(value)) ? `${name}${between}${quote}${WITHHELD}${quote}` : all;
    });
    if (data) {
      const m = BARE.exec(next);
      if (m && !m[4].includes(WITHHELD) && !REFERENCE.test(m[4]) && !PLAIN.test(m[4]) && !looksLikePath(m[4]) && (isSecretName(m[2]) || findSecretLike(`${m[2]}: ${m[4]}`))) next = `${m[1]}${m[2]}${m[3]}${WITHHELD}${m[5]}`;
    }
    if (next !== line) lines.push(i + 1);
    return next;
  });
  return { text: out.join("\n"), lines };
}

/** r43 T053: without the characters that a terminal or an editor obeys instead of showing. A file name, a route or a commit message may hold them. */
export const printable = (text: string): string => text.replace(/\r\n/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
