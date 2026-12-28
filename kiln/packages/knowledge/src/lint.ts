// `packages/knowledge/src/lint.ts` (r23, contracts/vault-and-package.md): the deterministic, model-free half
// of the vault contract (FR-030-035) — no model call, pure over the vault's own files. r24 T037 extends this
// file with ONE exception, `checkCodeGroundedClaims` — the task's own text names `lint.ts` as where it lives,
// despite needing a model call, so it stays alongside every other lint check rather than splitting the vault
// contract's checks across two files.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import type { FindingLink, WikiFindingDocData } from "#durable/types.ts";
import { contentAt, currentCommit, DEFAULT_CODE_ROOT, hasCommit } from "./code.ts";
import { awaitKeeperOutput, scheduleKeeperUnit, type LintOutput } from "./keeper.ts";
import { readPageLabels } from "#record/config/page-labels.ts";
import { restrictedIn, speaksOf } from "#record/config/restricted.ts";
import { runsElsewhere } from "#workers/conversation.ts";
import { linksIn, pageParts } from "./page-parts.ts";
import { listPages } from "./find.ts";
import { renamedPages, whereTo } from "./link-fix.ts";
import { committedVaultFile, commitsTouching, lastPageCommits, listUncuratedCommits, listVaultFiles, readVaultFile } from "./vault.ts";

export interface MechanicalFinding {
  page?: string;
  text: string;
  link?: FindingLink;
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

/** FR-032: every file name globally unique across `raw/` AND `pages/` together. The bare name is the LEAF
 * filename (`name.split("/").pop()`), not `split("/")[1]` — `raw/` may itself nest a file under `record/`
 * (r24 research.md R7), where `[1]` would name the subdirectory instead of the file. */
function checkUniqueNames(raw: string[], pages: string[]): MechanicalFinding[] {
  const seen = new Map<string, string>();
  const findings: MechanicalFinding[] = [];
  for (const name of [...raw.map((n) => `raw/${n}`), ...pages.map((n) => `pages/${n}`)]) {
    const bare = name.split("/").pop()!;
    if (seen.has(bare)) findings.push({ text: `"${bare}" names more than one file (${seen.get(bare)}, ${name}) — vault file names must be globally unique` });
    else seen.set(bare, name);
  }
  return findings;
}

/** r24 T025 (contracts/workshop-wiki.md, FR-045): a factory vault's own `workshop/` subdirectory is a
 * READ-ONLY copy, pinned by `workshop-pin.ts` — every commit that ever lands it carries a `kiln-unit:
 * workshop-pin:<gateId>` trailer. A direct edit to that copy (by hand, or by anything other than the pin
 * step) lands as an ordinary commit with no such trailer — `listUncuratedCommits` already finds exactly
 * these (the SAME check `detectCuratorEdits` runs for the factory wiki's own `raw/`/`pages/`), filtered here
 * to `workshop/` paths. The file itself is left untouched — only reported (Principle V). Returned separately
 * from `lintMechanical`'s own findings because it is committed as `wiki.conformance-failed`, never the
 * generic `wiki.lint-finding`. */
export async function checkWorkshopCopyEdited(vaultPath: string): Promise<MechanicalFinding[]> {
  const findings: MechanicalFinding[] = [];
  const seen = new Set<string>();
  for (const c of await listUncuratedCommits(vaultPath)) {
    for (const file of c.files) {
      if (!file.startsWith("workshop/") || seen.has(file)) continue;
      seen.add(file);
      findings.push({ page: file, text: `${file} was edited directly inside this factory vault's own workshop/ copy — workshop pages are edited only in the workshop wiki itself (FR-045)` });
    }
  }
  return findings;
}

/** Of one page, `age` in days since its last commit. */
export const dueText = (page: string, maturity: string | undefined, age: number, days: { exploratory: number; validated: number }): string | null => (maturity !== "exploratory" && maturity !== "validated") || age < days[maturity] ? null : `${page} is ${maturity} and was last updated ${Math.floor(age)} days ago (limit: ${days[maturity]}) — due for a fresh look`;

/** r34 (FR-064, research.md R11): pages that have had no commit for longer than their maturity allows. *Decided* pages are never due for age alone; a page that is not labelled has no age limit to exceed. */
export async function checkReviewAges(vaultPath: string, days: { exploratory: number; validated: number }, now: number = Date.now()): Promise<{ page: string; commit: string; text: string }[]> {
  const due: { page: string; commit: string; text: string }[] = [];
  const shortest = Math.min(days.exploratory, days.validated);
  for (const { page, commit, at } of await lastPageCommits(vaultPath)) {
    const age = (now - at) / 86_400_000;
    if (age < shortest) continue;
    const text = dueText(page, readPageLabels((await committedVaultFile(vaultPath, page)) ?? "")?.maturity, age, days);
    if (text) due.push({ page, commit, text });
  }
  return due;
}

export interface DriftFinding {
  page: string;
  path: string;
  citedCommit: string;
  currentCommit: string;
  /** r56: the cited commit cannot be read here, so nobody can say whether the code has changed. Until then this was reported as a change. */
  unknown?: true;
}
/** Of one page's text: what it cites as `code: ["path@commit"]` and can no longer be relied on. `head` null: the repository cannot be read. */
export async function driftOf(page: string, text: string, codeRoot: string, head: string | null): Promise<DriftFinding[]> {
  const out: DriftFinding[] = [];
  for (const { path, commit } of parseCodeCitations(text)) {
    if (head !== null && commit === head) continue;
    const found = { page, path, citedCommit: commit, currentCommit: head ?? "" };
    if (head === null || !(await hasCommit(codeRoot, commit))) { out.push({ ...found, unknown: true }); continue; }
    const [cited, current] = await Promise.all([contentAt(codeRoot, commit, path), contentAt(codeRoot, head, path)]);
    if (cited !== current) out.push(found);
  }
  return out;
}

/** Parses the simple, single-line `code: ["path@commit", ...]` front-matter array `reference.ts`'s own
 * `renderPage` (and a keeper-written explainer/how-to page citing code, per keeper.md) produces — never a
 * full YAML parse, the SAME minimalism `checkFrontMatter` above already follows. */
function parseCodeCitations(text: string): { path: string; commit: string }[] {
  if (!text.startsWith("---\n")) return [];
  const end = text.indexOf("\n---", 4);
  if (end === -1) return [];
  const m = /^code:\s*\[(.*)\]\s*$/m.exec(text.slice(4, end));
  if (!m) return [];
  const out: { path: string; commit: string }[] = [];
  for (const raw of m[1].split(",")) {
    const entry = raw.trim().replace(/^"|"$/g, "");
    const at = entry.lastIndexOf("@");
    if (at === -1 || entry.length === 0) continue;
    out.push({ path: entry.slice(0, at), commit: entry.slice(at + 1) });
  }
  return out;
}

/** r24 T044-T045 (contracts/drift-and-learnings.md, FR-032, Clarification 1): true when `page` (a path
 * relative to the vault root, e.g. `pages/learning-1.md`) or any page it cites via its own `sources:` front-
 * matter (transitively, by bare slug — a vault-internal reference, unlike `code: [...]`'s self-contained
 * path+commit) is marked `restricted: true` (r56: judged by `restrictedIn`, as for what may leave this machine). `code: [...]` citations are never walked: they name paths in the REPOSITORY, which carries no
 * `restricted` marking of its own — only a vault PAGE can be. */
export async function pageIsRestricted(vaultPath: string, page: string): Promise<boolean> {
  return (await restrictedIn(vaultPath)).paths.has(page);
}

/** r24 T035 (contracts/drift-and-learnings.md, research.md R9): for every page citing `code: ["path@commit"]`
 * in its own front-matter, compares what that path held AT the cited commit against what it holds now
 * (`code.ts`'s `contentAt`/`currentCommit`) — a mismatch means the code moved on since the page was written.
 * Comparing CONTENT, not just commit hashes, so an unrelated commit elsewhere in the repository never flags
 * a page that cites a path which genuinely never changed. The page itself is never edited — only reported
 * (Principle V), exactly like every other lint check in this file. */
export async function checkDrift(vaultPath: string, codeRoot: string = DEFAULT_CODE_ROOT): Promise<DriftFinding[]> {
  const findings: DriftFinding[] = [];
  const head = await currentCommit(codeRoot).catch(() => null);
  if (!head) return findings;
  const { pages } = await listVaultFiles(vaultPath);
  for (const name of pages) {
    const rel = `pages/${name}`;
    const text = await readFile(join(vaultPath, rel), "utf8").catch(() => null);
    if (text === null) continue;
    findings.push(...(await driftOf(rel, text, codeRoot, head)));
  }
  return findings;
}

/** r24 T037 (contracts/drift-and-learnings.md; reuses r23's own Clarification 3 cross-model precedent,
 * unchanged): for each explainer/how-to page (keeper.md's own naming convention: `<feature>-explainer-
 * <topic>.md`, `<feature>-howto.md`), schedules ONE `wiki-lint`-role keeper unit asking whether that page's
 * own prose holds up against the code excerpts it ALREADY cites inline — the SAME `scheduleKeeperUnit`/
 * `LintOutput` shape `runLint`'s own whole-wiki pass already uses, just pointed at one page instead of the
 * whole index. `model` is resolved by the caller from `services.policy.resolveModelFor("wiki-lint")` — a
 * role already configured, by convention, to a different model family than `"keeper"` (unchanged from r23;
 * this file never checks model family itself). */
export async function checkCodeGroundedClaims(f: Factory, vaultPath: string, model: string | null): Promise<MechanicalFinding[]> {
  if (!model) return [];
  const { pages } = await listVaultFiles(vaultPath);
  const findings: MechanicalFinding[] = [];
  const closed = runsElsewhere(model) ? (await restrictedIn(vaultPath)).paths : undefined; // r56: a page the model may not see is not checked by it
  for (const name of pages) {
    if (closed?.has(`pages/${name}`)) continue;
    if (!/-(explainer-[^/]+|howto)\.md$/.test(name)) continue;
    const page = `pages/${name}`;
    const text = (await readVaultFile(vaultPath, page)) ?? "";
    if (parseCodeCitations(text).length === 0 && !pageParts(text).some((p) => p.kind === "code")) continue; // it neither cites nor quotes code, so there is nothing to hold it against
    const created = await scheduleKeeperUnit(f, `wiki-claims:${name}:${Date.now()}`, "lint", model, vaultPath, "wiki-lint", ["Job: one page against its code", `The page: ${page}`]);
    if (created.status === "refused") continue;
    const output = await awaitKeeperOutput<LintOutput>(f, created).catch(() => null);
    if (!output) continue;
    for (const finding of output.findings ?? []) if (finding?.text) findings.push({ page: finding.page ?? page, text: finding.text });
  }
  return findings;
}

const leaf = (link: string): string => link.split("/").at(-1)!.replace(/\.md$/i, "").toLowerCase();
/** Links that lead nowhere, and pages that the index does not name: a comparison of names, so no model is asked. What a scan wrote is in no index: it has a list of its own. */
export async function lintLinks(vaultPath: string): Promise<MechanicalFinding[]> {
  const { raw, pages } = await listVaultFiles(vaultPath), findings: MechanicalFinding[] = [];
  const copied = await readdir(join(vaultPath, "workshop"), { recursive: true }).catch(() => [] as string[]);
  const there = new Set([...raw, ...pages, ...copied, "index.md", "log.md", "AGENTS.md"].flatMap((p) => [leaf(p), p.split("/").at(-1)!.toLowerCase()]));
  const entries = await listPages([{ scope: "factory", path: vaultPath }]);
  let renamed: Awaited<ReturnType<typeof renamedPages>> | undefined;
  const read = (p: string): Promise<string> => readFile(join(vaultPath, p), "utf8").catch(() => "");
  for (const page of ["index.md", ...pages.filter((p) => /\.md$/i.test(p)).map((p) => `pages/${p}`)]) {
    for (const link of linksIn(pageParts(await read(page)))) if (!there.has(leaf(link))) {
      const to = whereTo(link, entries, (renamed ??= await renamedPages(vaultPath)));
      findings.push({ page, text: `${page} links to [[${link}]], and there is no such page${to ? `: ${to.why}` : ""}`, link: { kind: "dead", link, ...(to ? { to: to.path } : {}) } });
    }
  }
  const index = await read("index.md"), named = new Set([...linksIn(pageParts(index)), ...[...index.matchAll(/\]\(([^)\s]+\.md)\)/g)].map((m) => m[1])].map(leaf));
  for (const p of pages) if (/\.md$/i.test(p) && !p.startsWith("codebase/") && !named.has(leaf(p))) findings.push({ page: `pages/${p}`, text: `pages/${p} is not named in index.md, so nobody finds it from there`, link: { kind: "index" } });
  return findings;
}

const MOST_PATHS = 300, MOST_OPEN = 40;
/** What the model that checks the whole knowledge base is told: its job, where every file lies, and what stands open already. To a model elsewhere, nothing restricted is named. */
export async function lintInputs(vaultPath: string, model: string, open: readonly WikiFindingDocData[]): Promise<string[]> {
  const { raw, pages } = await listVaultFiles(vaultPath), closed = runsElsewhere(model) ? await restrictedIn(vaultPath) : undefined, secret = closed ? speaksOf(closed) : () => false;
  const list = (dir: string, names: string[]): string => {
    const all = names.filter((n) => /\.md$/i.test(n)).map((n) => `${dir}/${n}`).filter((p) => !closed?.paths.has(p)).sort();
    return all.length === 0 ? "none" : `${all.slice(0, MOST_PATHS).join(", ")}${all.length > MOST_PATHS ? `, and ${all.length - MOST_PATHS} more that are not listed here` : ""}`;
  };
  const known = open.filter((f) => f.text && (f.kind === "claim" || MODEL_KINDS.has(f.kind ?? "other")) && !(f.page && closed?.paths.has(f.page)) && !secret(`${f.page ?? ""} ${f.text}`)).slice(-MOST_OPEN);
  return ["Job: the whole knowledge base", `The pages: ${list("pages", pages)}`, `The sources: ${list("raw", raw)}`,
    `Findings that stand open already: ${known.length === 0 ? "none" : known.map((f) => `${f.page ? `${f.page}: ` : ""}${f.text!.replace(/\s+/g, " ").slice(0, 300)}`).join(" | ")}`];
}
/** What a model may find in the whole knowledge base; all other kinds are KILN's own. */
export const MODEL_KINDS = new Set<string>(["contradiction", "outdated", "unsourced", "duplicate", "unlinked", "other"]);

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
