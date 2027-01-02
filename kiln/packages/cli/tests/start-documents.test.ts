// r32 T028 (FR-014, SC-006): the first parts of the documentation. Every line in them is run as it stands there, by an installed KILN in an empty account, on the played tea shop. What they name exists, and their links lead somewhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { playReleases } from "../../../release/tests/support/played-releases.ts";
import { programAt, removed, REPO } from "../../../release/tests/support/installed.ts";
import { room, setUp, walk } from "../../../release/walk.ts";
import { COMMANDS } from "../src/command-list.ts";
import { notKnown } from "../src/help.ts";
import { usageOf } from "../src/usage-lines.ts";

const DOCS = join(REPO, "docs/start"), FILES = ["getting-started.md", "first-feature.md", "costs-and-data.md", "when-something-goes-wrong.md", "words.md"], text = (f: string): string => readFileSync(join(DOCS, f), "utf8");
/** The words of a line, as a shell takes them: the documents use double quotes only. */
const words = (line: string): string[] => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]!);
/** r70: the first pages of the documentation, whose lines are run too. */
const PAGES = ["get-started", "the-key-concepts", "how-the-pipeline-works", "build-a-product", "knowledge-bases"].flatMap((d) => readdirSync(join(REPO, "docs/site", d)).map((f) => readFileSync(join(REPO, "docs/site", d, f), "utf8")));
const lines = [...new Set([...FILES.map(text), ...PAGES].flatMap((x) => [...x.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap((m) => m[1]!.trim().split("\n"))))];
const LINE = "curl -fsSL https://github.com/batorfi/kiln/releases/latest/download/install.sh | sh";
/** These are begun by the story itself, or go on until somebody ends them. Each has tests of its own. */
const ELSEWHERE: Record<string, string> = { [LINE]: "release/tests/install.test.ts", "kiln init": "cli/tests/setup-walk.test.ts", "kiln owner": "the walk below starts it with this line" };
/** What is said, where the end is no plain success: a question that nobody can answer here, or nothing to do. */
const SAYS: Record<string, RegExp> = {
  "kiln gate revise": /--yes|nobody can be asked/i, "kiln gate approve": /--yes|nobody can be asked/i, "kiln feature go-on": /no feature stands still/, "kiln update": /newest|already/i, "kiln update --back": /no (?:earlier|other|version)|before/i, "kiln uninstall": /nothing was removed/i,
};
const AT_A_GATE = (l: string): boolean => /^kiln (gate|needs|now|watch)/.test(l);

test("there are the five documents, and every link in them leads to a file, and every part that is named is there", () => {
  assert.deepEqual(readdirSync(DOCS).sort(), [...FILES].sort());
  for (const f of FILES) for (const [, to] of text(f).matchAll(/\]\((?!https:)([^)]+)\)/g)) { const [file, part] = to!.split("#"), at = join(DOCS, file!); assert.ok(existsSync(at), `${f}: ${to}`); if (part) assert.ok([...readFileSync(at, "utf8").matchAll(/^#+ (.+)$/gm)].some((h) => h[1]!.toLowerCase().replace(/[^\w\- ]/g, "").replaceAll(" ", "-") === part), `${f}: ${to}`); }
  const first = readFileSync(join(REPO, "README.md"), "utf8"), heads = [...first.matchAll(/^#+ (.+)$/gm)].map((h) => h[1]!.toLowerCase().replace(/[^\w\- ]/g, "").replaceAll(" ", "-")); assert.ok(first.includes(LINE), "the first page has the same line");
  for (const [, to] of first.matchAll(/(?:\]\(|(?:src|href)=")((?:\.\/|#)[^)"]+)/g)) assert.ok(to!.startsWith("#") ? heads.includes(to!.slice(1)) : existsSync(join(REPO, to!)), `README.md: ${to}`); assert.ok(heads.includes("from-source"), "the installer names this part");
});
test("every command that they name exists, with its options", () => {
  const named = [...FILES.map(text), readFileSync(join(REPO, "README.md"), "utf8")].flatMap((t) => [...t.matchAll(/(?:`|<code>)(kiln [^`<\n]+)(?:`|<\/code>)/g)].map((m) => m[1]!)).concat(lines.filter((l) => l.startsWith("kiln "))); assert.ok(named.length > 25);
  for (const l of named) { const [, ...a] = words(l); if (a[0]!.startsWith("--")) { assert.equal(l, "kiln --version"); continue; } assert.equal(notKnown(a), null, l); const usage = usageOf(a.filter((x) => !x.startsWith("-"))); assert.ok(usage, l); for (const o of a.filter((x) => x.startsWith("--"))) assert.ok(usage.includes(o), `${l}: ${o}`); }
  assert.ok(Object.keys(COMMANDS).length > 200);
});
test("every line runs as it is written, in an account where nothing was before", { timeout: 300_000 }, async () => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32docs-")), program = join(dir, "program"), shop = join(dir, "shop"), V = "1.0.0"; mkdirSync(join(shop, V), { recursive: true });
  const one = { bytes: 1, sha256: "0".repeat(64) }; writeFileSync(join(shop, V, "release.json"), JSON.stringify({ schema: 1, version: V, commit: "a".repeat(40), at: "2026-12-30T10:00:00Z", form: 1, needs: { node: ">=22.19.0", system: "darwin", chip: "arm64" }, package: { name: `kiln-${V}.tgz`, ...one }, demo: null, news: [], wrong: [], withdrawn: {}, agents: {} }));
  const web = await playReleases(shop, V), ran = new Set<string>(Object.keys(ELSEWHERE)), wrong: string[] = [];
  try {
    await programAt(program, V); const main = [process.execPath, "--disable-warning=ExperimentalWarning", join(program, "kiln/packages/cli/src/main.ts")], r = await room(join(dir, "room"), main, join(REPO, "kiln.config/agents"), { env: { KILN_RELEASES: web.base, KILN_CREDIT_AT: "http://127.0.0.1:9" } });
    const run = async (l: string): Promise<void> => {
      ran.add(l); const [, ...a] = words(l); let out = "", code: number | null = 0;
      if (l === "kiln watch") { const c = spawn(main[0]!, [...main.slice(1), ...a], { cwd: r.repo, env: r.env, stdio: ["ignore", "pipe", "pipe"] }); for (const s of [c.stdout, c.stderr]) s.on("data", (d) => { out += d; }); const gone = new Promise<void>((y) => c.once("close", (k) => { code = k; y(); })), end = Date.now() + 40_000, late = setInterval(() => { if (out.trim() || Date.now() > end) c.kill("SIGINT"); }, 250); await gone; clearInterval(late); if (!out.trim()) wrong.push(`${l}: it said nothing`); return; }
      const x = await r.kiln(...a); out = x.out + x.err; code = x.code; const says = SAYS[l]; if (says ? !says.test(out) : code !== 0) wrong.push(`${l}: ${code} ${out.trim().slice(0, 300)}`);
    };
    try {
      for (const l of ["kiln --version", "kiln doctor"]) await run(l); await setUp(r); await r.owner(); let did = false;
      await walk(r, async (gate) => { if (gate !== "3-spec" || did) return; did = true; for (const l of lines.filter(AT_A_GATE)) await run(l); await r.must("gate", "comment", "FR-002", ""); });
      for (const l of lines.filter((x) => !ran.has(x))) await run(l);
    } finally { await r.close(); }
    assert.deepEqual(wrong, []); assert.deepEqual(lines.filter((l) => !ran.has(l)), []); assert.ok(existsSync(join(r.repo, "kiln-health-bundle.json")));
  } finally { await web.close(); removed(dir); }
});
