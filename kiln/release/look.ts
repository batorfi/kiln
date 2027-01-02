// r32 T005 (FR-027, FR-028, research R2): what may be in a package of KILN, and what may not be in any file of it.
import { withholdSecrets } from "#scan/secrets.ts";

/** What a package holds, by place. A new folder is not in it until somebody writes it here. */
const IN: readonly RegExp[] = [
  /^(LICENSE|NOTICE|THIRD-PARTY-NOTICES\.md)$/,
  /^kiln\/package\.json$/, /^kiln\/checks\/[\w-]+\.(ts|json)$/,
  /^kiln\/packages\/[\w-]+\/src\/(?:[\w.-]+\/)*[\w.-]+\.(ts|json)$/, /^kiln\/packages\/contracts\/schemas\/[\w.-]+\.json$/, /^kiln\/packages\/web\/public\/(?:[\w.-]+\/)*[\w.-]+\.(html|js|css|svg|woff2|txt)$/,
  /^kiln\.config\/(agents\/[\w-]+\.md|tiers\.yaml)$/,
];
/** What is known, and stays out: it is for whoever works on KILN. */
const OUT: readonly RegExp[] = [
  /^kiln\/(tests|fixtures|schemas|plugin|release|factory-log)\//, /^kiln\/(DEPENDENCIES\.md|package-lock\.json|tsconfig\.json)$/, /^kiln\/checks\/(tests\/|legacy-[\w-]+\.json$)/,
  /^kiln\/packages\/[\w-]+\/(tests\/|kiln\.json$)/, /^kiln\/packages\/contracts\/gate-rail\.md$/, /^kiln\/packages\/durable\/README\.md$/, /^kiln\/packages\/web\/samples\//,
  /^kiln\.config\/(models\.yaml|providers\/|factories\/)/, // the settings that KILN's own project uses
];
/** The places that are looked at. What else is in the repository (specifications, the first program) is never part of KILN. */
const LOOKED_AT = /^(LICENSE|NOTICE|THIRD-PARTY-NOTICES\.md|kiln\/|kiln\.config\/)/;
/** Of the files of others, what KILN does not need while it runs: Node takes no TypeScript from there. */
export const partStays = (path: string): boolean => !/\.(map|[cm]?ts|tsx|tsbuildinfo)$/.test(path) && !/(^|\/)(\.bin|\.package-lock\.json)(\/|$)/.test(path);

export interface Sorted { take: string[]; unknown: string[] }
export function sorted(tracked: readonly string[]): Sorted {
  const here = tracked.filter((f) => LOOKED_AT.test(f)), take = here.filter((f) => IN.some((r) => r.test(f)) && !OUT.some((r) => r.test(f)));
  return { take: take.sort(), unknown: here.filter((f) => !IN.some((r) => r.test(f)) && !OUT.some((r) => r.test(f))).sort() };
}

const EMAIL = /[A-Za-z0-9][\w.+-]*@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g, FINE_EMAIL = /(@|\.)(example|invalid|test|localhost)(\.\w+)?$|^git@github\.com$|^noreply@anthropic\.com$/i;
/** A folder of a machine: with a name that is somebody's, and not one that stands for anybody. */
const FOLDER = /(?:\/Users|\/home)\/([A-Za-z0-9][\w.-]*)|\/private\/(?:tmp|var\/folders)\/\w+/g, ANYBODY = /^(you|me|name|user|someone|anna|ben|mara|shared)$/i;
/** A checksum or a commit is no key, though it looks like one. */
const HASH = /(["'])(?:[0-9a-f]{40}|[0-9a-f]{64})\1/g;
/** Lines that were read by a person and hold no key: the file, and the words that make it look like one. Anything else in the same file is still said. */
const READ: readonly (readonly [file: string, words: string])[] = [
  ["kiln-docs/connect-other-services/openrouter.md", 'export OPENROUTER_API_KEY="…"'], ["kiln-docs/get-started/install-kiln.md", 'export OPENROUTER_API_KEY="…"'], ["kiln-docs/connect-other-services/parallel.md", 'export PARALLEL_API_KEY="…"'],
  ["kiln/packages/cli/src/bench-fields.ts", 'notSecret: "list?"'], ["kiln/packages/cli/src/concept-setup.ts", 'credentialEnv: "PARALLEL_API_KEY"'], ["kiln/packages/scan/src/secrets.ts", 'and `password = "…"`'], ["kiln/packages/server/src/http.ts", 'SECRET_HEADER = "x-kiln-secret"'],
  ["kiln/packages/web/public/agent-pages.js", "and no secret."], ["kiln/packages/web/public/feed-dialog.js", "may hold a secret"], ["kiln/packages/web/public/s17-bench.js", 'r.secret ? "Kept. It may hold'], ["kiln/packages/web/public/s17-bench.js", 'r.secret ? "Saved. It may hold'], ["kiln/packages/web/public/s19-feed.js", "It may hold a secret."], ["kiln/packages/web/public/s19-feed.js", 'secret: "Not sorted"'], ["kiln/packages/workers/src/provider.ts", 'apiKey: "kiln-ollama-local"'],
];
export interface Finding { file: string; line: number; what: string }
/** Never says what it found, only where: the text may be the key. */
export function wrongIn(file: string, text: string, own: readonly string[] = []): Finding[] {
  const lines = text.split("\n"), found: Finding[] = withholdSecrets(text.replace(HASH, "$1$1"), file).lines.filter((n) => !READ.some(([f, words]) => f === file && lines[n - 1]!.includes(words))).map((line) => ({ file, line, what: "what looks like a key" }));
  for (const [i, l] of lines.entries()) {
    if ([...l.matchAll(EMAIL)].some((m) => !FINE_EMAIL.test(m[0]))) found.push({ file, line: i + 1, what: "an email address" });
    if ([...l.matchAll(FOLDER)].some((m) => m[1] === undefined || !ANYBODY.test(m[1]))) found.push({ file, line: i + 1, what: "a folder of a machine" });
    if (own.some((w) => w.length > 3 && l.includes(w))) found.push({ file, line: i + 1, what: "the name of this machine or account" });
  }
  return found;
}
