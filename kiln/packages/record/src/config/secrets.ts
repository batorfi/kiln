// `record/src/config/secrets.ts` (r17, T012, research R8, FR-005): a heuristic, named-list scan — "appears to
// contain secret material," not a cryptographic guarantee. Governs every file under kiln.config/, including a
// role file's body text, not only the YAML files. Never returns the matched value, only its line, so a failure
// message cannot itself leak the secret it refuses.
export interface SecretMatch {
  pattern: string;
  line: number;
}

/** A key whose value must be a reference, never the secret itself (concept doc §5.1: `credentials: keychain:<name>`). */
const SECRET_KEY = /^\s*(credentials|password|api_key|secret|token)\s*:\s*(\S.*)$/i;
/** The allowed reference forms: a named OS secret-store entry, or an environment variable's name, as `env:NAME` (r59: r34 and r33 document it, and this scan refused it) or `${NAME}`. A bare word is still
 * refused: it may be the secret. */
const ALLOWED_REFERENCE = /^(keychain:\S+|env:[A-Za-z_][A-Za-z0-9_]*|\$\{[A-Za-z_][A-Za-z0-9_]*\})$/;
/** Recognizable vendor key prefixes. r63 T048: the keys of today have a family between hyphens (`sk-ant-…`, `sk-or-…`, `sk-proj-…`), and passed as ordinary text. */
const VENDOR_PREFIX = /\b(sk-[A-Za-z0-9]{10,}|sk-(?:ant|or|proj|svcacct|admin)-[A-Za-z0-9_-]{16,}|github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{12,}|xox[bp]-[A-Za-z0-9-]{10,})\b/;
/** A long, contiguous base64/hex-looking token assigned to any key — `key: <token>` or `key: "<token>"`. */
const LONG_TOKEN_VALUE = /^\s*[\w-]+\s*:\s*["']?([A-Za-z0-9+/_-]{32,}={0,2})["']?\s*$/;
/** Found during implementation (r28): base64's own alphabet includes `/`, so a long filesystem path (a
 * worktree/store/wiki path, routinely over 32 characters once it's a few directories deep) satisfies
 * `LONG_TOKEN_VALUE` purely by looking like one — confirmed against a real `kiln init`-written `setup.yaml`,
 * whose `worktreePath`/`storePath`/`wikiPath` fields tripped this as a false "secret." A real secret is never
 * written as an absolute/relative filesystem path; excluding that shape costs this scan nothing it was
 * actually built to catch (VENDOR_PREFIX/SECRET_KEY still catch anything path-shaped that is also credential-
 * named). */
const LOOKS_LIKE_PATH = /^(\/|\.\.?\/|~\/)/;

function stripQuotes(s: string): string {
  const m = /^["'](.*)["']$/.exec(s.trim());
  return m ? m[1] : s.trim();
}

/** Scans `text` line by line for anything that appears to be secret material. Returns the FIRST match (its
 * pattern name and 1-based line number) or null — never the matched value itself. */
export function findSecretLike(text: string): SecretMatch | null {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const keyMatch = SECRET_KEY.exec(line);
    if (keyMatch) {
      const value = stripQuotes(keyMatch[2]);
      if (!ALLOWED_REFERENCE.test(value) && value.length > 0) {
        return { pattern: "secret-key", line: i + 1 };
      }
      continue; // a legitimate reference on this line; don't also test it against the other patterns below
    }
    if (VENDOR_PREFIX.test(line)) return { pattern: "vendor-key-prefix", line: i + 1 };
    const longToken = LONG_TOKEN_VALUE.exec(line);
    if (longToken && !LOOKS_LIKE_PATH.test(longToken[1])) return { pattern: "long-token-value", line: i + 1 };
  }
  return null;
}
