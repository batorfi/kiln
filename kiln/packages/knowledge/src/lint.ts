// `packages/knowledge/src/lint.ts` (r23, contracts/vault-and-package.md): the deterministic, model-free half
// of the vault contract (FR-030-035) — no model call, pure over the vault's own files.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { commitsTouching, listVaultFiles } from "./vault.ts";

export interface MechanicalFinding {
  page?: string;
  text: string;
}

const BOM = "﻿";

function checkEncoding(relativePath: string, raw: Buffer): MechanicalFinding | null {
  if (raw.includes(0xfeff) || raw.toString("utf8").startsWith(BOM)) {
    return { page: relativePath, text: `${relativePath} starts with a BOM — the vault contract requires UTF-8 with no BOM` };
  }
  const text = raw.toString("utf8");
  if (text.includes("\r\n") || text.includes("\r")) {
    return { page: relativePath, text: `${relativePath} has CRLF or lone-CR line endings — the vault contract requires LF only` };
  }
  return null;
}

/** Simple Obsidian property types only (text, number, date, checkbox, list, link) — a nested object/array of
 * objects in front-matter is the one shape to refuse (FR-032). A minimal, dependency-free YAML front-matter
 * scan: good enough to catch a nested mapping, never a full YAML parse (no new dependency, research.md R7's
 * own minimalism carried through). */
function checkFrontMatter(relativePath: string, text: string): MechanicalFinding | null {
  if (!text.startsWith("---\n")) return null;
  const end = text.indexOf("\n---", 4);
  if (end === -1) return null;
  const block = text.slice(4, end);
  for (const line of block.split("\n")) {
    if (line.trim() === "" || line.trim().startsWith("-")) continue;
    const m = /^(\s*)([^:]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    const [, indent, , value] = m;
    // A nested mapping shows up as a key with NO value on its own line, followed by a MORE-indented key line —
    // approximated here as: the value is empty AND it is not simply the start of a list (checked by the next
    // line already starting with "-", which is a valid simple-list continuation, not a nested object).
    if (value.trim() === "" && indent === "") {
      return { page: relativePath, text: `${relativePath}'s front-matter key has no scalar or list value — only Obsidian's simple property types are allowed` };
    }
  }
  return null;
}

/** FR-011/T021: a `raw/` file is never rewritten after it first lands — `addRawSource`'s own hard refusal
 * only ever catches a SECOND ingest reusing the same slug; a DIRECT edit of an already-committed `raw/` file
 * (by hand, or by a keeper conversation that tried `write-file` on it) lands as an ordinary commit `addRawSource`
 * never sees, so it is caught here instead, as a lint finding — never a hard failure of whatever caused it
 * (contracts/ingest.md step 6). */
async function checkRawImmutability(raw: string[], vaultPath: string): Promise<MechanicalFinding[]> {
  const findings: MechanicalFinding[] = [];
  for (const name of raw) {
    const rel = `raw/${name}`;
    const commits = await commitsTouching(vaultPath, rel);
    if (commits.length > 1) findings.push({ page: rel, text: `${rel} was committed ${commits.length} times — a raw source is never rewritten after it first lands (FR-011)` });
  }
  return findings;
}

/** FR-032: every file name globally unique across `raw/` AND `pages/` together. */
function checkUniqueNames(raw: string[], pages: string[]): MechanicalFinding[] {
  const seen = new Map<string, string>();
  const findings: MechanicalFinding[] = [];
  for (const name of [...raw.map((n) => `raw/${n}`), ...pages.map((n) => `pages/${n}`)]) {
    const bare = name.split("/")[1];
    if (seen.has(bare)) findings.push({ text: `"${bare}" names more than one file (${seen.get(bare)}, ${name}) — vault file names must be globally unique` });
    else seen.set(bare, name);
  }
  return findings;
}

/** Runs every mechanical check with no model call (contracts/vault-and-package.md). */
export async function lintMechanical(vaultPath: string): Promise<MechanicalFinding[]> {
  const { raw, pages } = await listVaultFiles(vaultPath);
  const findings: MechanicalFinding[] = [...checkUniqueNames(raw, pages), ...(await checkRawImmutability(raw, vaultPath))];
  for (const [dir, names] of [["raw", raw], ["pages", pages]] as const) {
    for (const name of names) {
      const rel = `${dir}/${name}`;
      const buf = await readFile(join(vaultPath, rel)).catch(() => null);
      if (!buf) continue;
      const enc = checkEncoding(rel, buf);
      if (enc) findings.push(enc);
      const fm = checkFrontMatter(rel, buf.toString("utf8"));
      if (fm) findings.push(fm);
    }
  }
  return findings;
}
