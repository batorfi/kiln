// r68 T007 (SC-003, FR-007): no option makes KILN do by Claude's hand what is for the person. Every such command is run for real, on a workshop as `kiln init` makes it, and every file is compared.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { COMMANDS, meantBy } from "../src/command-list.ts";
import { allowClaude } from "./support/allow-claude.ts";
import { AS_CLAUDE, kiln } from "./support/kiln.ts";
import { made } from "./support/made-factory.ts";

/** Every file under a folder, but for what may change when a step is kept. */
function filesOf(root: string): Record<string, string> {
  const out: Record<string, string> = {}, go = (at: string): void => { for (const e of readdirSync(at, { withFileTypes: true })) { const p = join(at, e.name); if (e.isDirectory()) go(p); else if (e.isFile() && !/workshop\.sqlite(-\w+)?$|-shm$|-wal$/.test(e.name) && !(e.name === "events.jsonl" && at.endsWith("workshop")) && !["bench.db", "owner.lock"].includes(e.name)) out[relative(root, p)] = createHash("sha256").update(readFileSync(p)).digest("hex"); } };
  go(root); return out;
}
async function some<T>(all: readonly T[], most: number, go: (x: T) => Promise<void>): Promise<void> { const rest = [...all]; await Promise.all(Array.from({ length: most }, async () => { for (let x = rest.shift(); x !== undefined; x = rest.shift()) await go(x); })); }

test("every command for the person, run as Claude Code with every yes there is, changes nothing but the list of prepared steps", () => made(async ({ root, config, factory }) => {
  const host = join(config, "workshop"), home = join(root, "me"), words = join(root, "words.md"); mkdirSync(home); writeFileSync(words, "# Words\n\nTwo.\n");
  const asked: { name: string; argv: string[] }[] = []; const add = (name: string, more: string[]): void => { if (name === "confirm") return; const files = (COMMANDS[name]!.files ?? "").split(" ").filter(Boolean).flatMap((f) => [`--${f}`, words]); asked.push({ name, argv: [...name.split(" "), ...more, ...files, "--store", factory.storePath, "--host-dir", host, "--config-dir", config, "--yes"] }); };
  for (const [name, c] of Object.entries(COMMANDS)) {
    if (c.kind === "person") add(name, ["one", "two"]);
    for (const [key, w] of Object.entries(c.when ?? {})) if (w.kind === "person") add(name, key.startsWith("--") ? [key, "one"] : [key, "one"]);
  }
  for (const a of asked) assert.equal(meantBy(a.argv).kind, "person", a.argv.join(" ")); assert.ok(asked.length > 150, String(asked.length));
  const bench = (): string => { const db = openGuardedSqlite(join(host, "bench", "bench.db")); try { return JSON.stringify((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(({ name }) => [name, db.prepare(`SELECT * FROM "${name}"`).all()])); } finally { db.close(); } };
  // to read makes an empty bench: it is there before. The lock beside the record names who had it open last
  for (const a of [["note", "list"], ["record", "status", "--store", factory.storePath]]) await kiln([...a, "--host-dir", host, "--config-dir", config], { HOME: home }, 60_000, root); await kiln(["gate", "read", "--store", factory.storePath, "--host-dir", host, "--config-dir", config], { HOME: home }, 60_000, root);
  await allowClaude(host, config, factory.storePath); const before = filesOf(root), had = bench(), wrong: string[] = []; let kept = 0;
  await some(asked, 12, async ({ name, argv }) => {
    const r = await kiln(argv, { ...AS_CLAUDE, HOME: home, OPENROUTER_API_KEY: "", PARALLEL_API_KEY: "" }, 90_000, root);
    if (r.code === 0 && /^Nothing is done yet/.test(r.stdout)) kept++; else if (r.code === 0 || r.code === null || !/Nothing was done and nothing waits/.test(r.stderr)) wrong.push(`${name}: ${r.code} ${r.stdout.slice(0, 200)} ${r.stderr.slice(0, 300)}`);
  });
  assert.deepEqual(wrong, []); assert.ok(kept > 100, `${kept} of ${asked.length} were kept`); const after = filesOf(root);
  assert.deepEqual(Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k]), []); assert.equal(bench(), had);
  assert.deepEqual([...new Set(readEvents(join(host, "events.jsonl")).slice(-kept).map((e) => e.type))], ["client.prepared"]);
}));

