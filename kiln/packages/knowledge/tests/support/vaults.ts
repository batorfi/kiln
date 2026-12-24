// r56 T002: prepared knowledge bases on disk, with a repository they cite. Real git, nothing of this repository's own `knowledge/`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const git = (cwd: string, args: string[], env: Record<string, string> = {}): string => execFileSync("git", ["-c", "user.name=KILN fixture", "-c", "user.email=fixture@kiln.test", ...args], { cwd, encoding: "utf8", env: { ...process.env, ...env } }).trim();
export const put = (root: string, files: Record<string, string>): void => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), t); } };
/** Everything as one commit; `daysAgo` sets its date. */
export function commit(root: string, message = "x", daysAgo = 0): string { const at = new Date(Date.now() - daysAgo * 86_400_000).toISOString(); git(root, ["add", "-A"]); git(root, ["commit", "-q", "--allow-empty", "-m", message], { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }); return git(root, ["rev-parse", "HEAD"]); }
export const page = (title: string, body: string, front: string[] = []): string => `---\n${["origins: [external]", "maturity: exploratory", ...front].join("\n")}\n---\n# ${title}\n\n${body}\n`;

export interface Vaults { dir: string; code: string; first: string; second: string; factory: string; workshop: string; team: string }
export const GONE = "0123456789abcdef0123456789abcdef01234567";
/** Fifty pages in the factory's, one for each flag, and what a careless reader trips over. */
export async function withVaults(run: (v: Vaults) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k56-vaults-"));
  try {
    const [code, factory, workshop, team] = ["code", "factory", "workshop", "team"].map((n) => join(dir, n));
    for (const d of [code, factory, workshop, team]) { mkdirSync(d); git(d, ["init", "-q"]); }
    put(code, { "src/retry.ts": "export const limit = 2;\n", "src/calm.ts": "export const calm = 1;\n" }); const first = commit(code);
    put(code, { "src/retry.ts": "export const limit = 3;\n" }); const second = commit(code);
    put(factory, { "pages/old-and-exploratory.md": page("Old", "Nobody looked at this.") }); commit(factory, "old", 41);
    const plain = Object.fromEntries(Array.from({ length: 37 }, (_, i) => [`pages/note-${i + 1}.md`, page(`Note ${i + 1}`, `Plain text number ${i + 1}. See [[note-${((i + 1) % 37) + 1}]].`)]));
    put(factory, {
      ...plain,
      "pages/billing-retries.md": page("Billing retries", "Payments retry up to three times.", [`code: ["src/retry.ts@${first}"]`]),
      "pages/calm.md": page("Calm", "This file did not change.", [`code: ["src/calm.ts@${first}"]`]),
      "pages/lost-commit.md": page("Lost commit", "It cites a commit that is not here.", [`code: ["src/retry.ts@${GONE}"]`]),
      "pages/contract.md": page("Supplier contract", "One retry an hour.", ["restricted: true"]),
      "pages/rests-on-contract.md": page("Supplier rules", "What follows from it.", ["sources: [contract]"]),
      "pages/retention.md": page("Data retention", "36 months."),
      "pages/lonely.md": page("Lonely", "I link to myself only: [[lonely]]."),
      "pages/retry-policy.md": page("Retry policy", "The factory's own."),
      "pages/broken.md": "---\norigins: [external\nmaturity: ???\n---\n# Broken front\n\nStill readable.\n",
      "pages/no-title.md": "just words, no heading\n",
      "pages/hostile.md": page("<img src=x onerror=alert(1)>", "<script>alert(1)</script> [go](javascript:alert(1)) ![p](http://example.invalid/x.png)"),
      "raw/source-1.md": "The source.\n",
      "index.md": "# Index\n\n" + ["old-and-exploratory", "billing-retries", "calm", "lost-commit", "contract", "rests-on-contract", "retention", "retry-policy", "broken", "no-title", "hostile", "odd-bytes"].map((n) => `- [[${n}]]`).join("\n") + "\n",
      "log.md": "# Log\n", "workshop/pages/retry-policy.md": page("Retry policy", "A pinned copy."),
    });
    writeFileSync(join(factory, "pages/odd-bytes.md"), Buffer.concat([Buffer.from("# Odd bytes\n\n"), Buffer.from([0xff, 0xfe, 0x80]), Buffer.from(" retry\n")]));
    put(dir, { "outside.md": "# Outside\n\nretry secret outside\n" }); symlinkSync(join(dir, "outside.md"), join(factory, "pages/link.md"));
    commit(factory);
    put(workshop, { "index.md": "# Index\n\n- [[retry-policy]]\n", "log.md": "# Log\n", "pages/retry-policy.md": page("Retry policy", "Never retry a call that is not idempotent.") }); commit(workshop);
    put(team, { "index.md": "# Index\n\n- [[idempotency-keys]]\n", "log.md": "# Log\n", "pages/idempotency-keys.md": page("Idempotency keys", "One key for each call that may retry.") }); commit(team);
    await run({ dir, code, first, second, factory, workshop, team });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
/** 5,000 pages of about 5 kB (quickstart 2). */
export function manyPages(root: string, count = 5000): void { mkdirSync(join(root, "pages"), { recursive: true }); const filler = "The quick brown fox pays an invoice and writes it down in the ledger of the month. ".repeat(58); for (let i = 0; i < count; i++) writeFileSync(join(root, `pages/p-${i}.md`), page(`Page ${i}`, `${filler}\n${i % 100 === 0 ? "needle" : ""}`)); writeFileSync(join(root, "index.md"), "# Index\n"); }
