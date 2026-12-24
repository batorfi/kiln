// `kiln init` with a cloud model as judge, planner and keeper (2026-12-24): the whole setup, once, with a model that is good enough to show whether KILN's own steps work. Runs when this machine has the key, else skips by
// name. What a plain `kiln init` does, all local, is in init-commands.test.ts and knowledge-ingest.test.ts. The worker is still a local model, so Ollama is needed too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { readConfig, readSetupState } from "#record/config/read.ts";
import { cloudModel, probeLiveModel } from "../../../tests/live-gate.ts";
import { kiln } from "./support/kiln.ts";

const CLOUD = ["--remote-provider-name", "openrouter", "--remote-provider-type", "openrouter", "--remote-credentials", "env:OPENROUTER_API_KEY", "--remote-model-id", "deepseek/deepseek-v4.1-flash-1214", "--remote-hosts", "fireworks,together,baseten", "--remote-zdr", "true", "--remote-data-retention-days", "0", "--remote-data-region", "global"];
function world() {
  const dir = mkdtempSync(join(tmpdir(), "kcloud-")), home = mkdtempSync(join(tmpdir(), "kcloud-home-")), repo = mkdtempSync(join(tmpdir(), "kcloud-repo-"));
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n");
  mkdirSync(join(repo, "src", "components"), { recursive: true });
  writeFileSync(join(repo, "src", "components", "App.tsx"), "// TODO: show the opening hours\nexport default function App() { return null; }\n");
  writeFileSync(join(repo, "README.md"), "# Harbour cafe\n\nA small site for a cafe. It shows the menu of the day. The kitchen closes at 21:00.\n");
  const git = (...a: string[]): void => { execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...a], { cwd: repo, stdio: "ignore" }); };
  git("init"); git("add", "-A"); git("commit", "-m", "initial");
  return { dir, home, repo, end: () => { for (const d of [dir, home, repo]) rmSync(d, { recursive: true, force: true }); } };
}
async function unable(): Promise<string | false> { // asked in the test, not at import
  if (!cloudModel()) return "live-model tier: no OPENROUTER_API_KEY, or KILN_LIVE_MODEL asks for a local model";
  const local = await probeLiveModel();
  return local.available ? false : `live-model tier: the worker is local: ${local.reason}`;
}

test("setup with a cloud judge ends with a first roadmap and a knowledge base, and with a configuration KILN itself accepts", { timeout: 600_000 }, async (t) => {
  const why = await unable();
  if (why) { t.skip(why); return; }
  const w = world();
  try {
    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo, "--constitution-approve", "true", "--charter-approve", "true", "--design-system-approve", "true", "--profile", "remote-capable", ...CLOUD], { HOME: w.home }, 400_000);
    assert.equal(r.code, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /may send its code, specifications and designs to deepseek/);
    assert.match(r.stdout, /^done: first_roadmap$/m);
    const check = await kiln(["check", "config", "--dir", w.dir], { HOME: w.home });
    assert.equal(check.code, 0, check.stdout);
    assert.equal([...readConfig(w.dir).factories.values()][0]?.profile, "hybrid");
    const made = (readSetupState(w.dir)?.steps.first_factory as { choices: { factory: { storePath: string; wikiPath: string } } }).choices.factory;
    for (const until = Date.now() + 180_000; ; await new Promise((res) => setTimeout(res, 1000))) {
      const events = await withReader(made.storePath, (reader) => collect(readRecord(fromReader(reader))));
      if (events.some((e) => e.type === "wiki.ingest-completed")) break;
      assert.ok(Date.now() < until, `the README never reached the knowledge base: ${events.filter((e) => /wiki|unit\.failed/.test(e.type)).map((e) => JSON.stringify(e.data)).join("\n")}\n${readFileSync(join(made.storePath, "..", "knowledge-ingest.log"), "utf8")}`);
    }
    assert.match(readFileSync(join(made.wikiPath, "index.md"), "utf8"), /\S/);
  } finally { w.end(); }
});

test("a cloud judge without --profile remote-capable stops before there is a factory, and says what would leave the machine", { timeout: 200_000 }, async (t) => {
  const why = await unable();
  if (why) { t.skip(why); return; }
  const w = world();
  try {
    const r = await kiln(["init", "--no-browser", "--config-dir", w.dir, "--repo-source-kind", "local-clone", "--repo-source-path", w.repo, ...CLOUD], { HOME: w.home }, 150_000);
    assert.notEqual(r.code, 0);
    assert.match(`${r.stdout}${r.stderr}`, /--profile remote-capable/);
    assert.equal(readConfig(w.dir).factories.size, 0);
  } finally { w.end(); }
});
