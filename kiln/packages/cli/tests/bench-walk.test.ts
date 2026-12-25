// r35 T037 (SC-001, quickstart 1): from a question to a gate in one walk, with a played model and commands of ours: a spike, its report, a page, a candidate, a planned feature, the Roadmap gate, and the first gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { MoveDocData } from "#durable/gate/documents.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { mkMove, PLAIN, walkTo } from "../../durable/tests/walk/support.ts";
import { until } from "../../bench/tests/support/factory.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { renderBrief } from "../src/brief-text.ts";
import { candidateCommand } from "../src/candidate-commands.ts";
import { noteCommand } from "../src/note-commands.ts";
import { roadmapCommand } from "../src/roadmap-commands.ts";
import { file, room, run, waiting } from "./support/spike-room.ts";

const ME = "human@zsolt";
test("the whole walk: question, spike, report, page, candidate, feature, Roadmap gate, first gate", () => room(async (r) => {
  const said = async (command: (a: string[]) => Promise<number>, ...args: string[]) => {
    const lines: string[] = [], { log, error } = console; console.log = (...a: unknown[]) => void lines.push(a.join(" ")); console.error = console.log;
    try { assert.equal(await command(args), 0, lines.join("\n")); } finally { console.log = log; console.error = error; }
    return lines.join("\n");
  };
  const roadmap = ([sub, ...args]: string[]) => roadmapCommand(sub, args);
  const at = ["--host-dir", r.w.host, "--config-dir", r.w.config, ...r.S], here = [...r.S, "--host-dir", r.w.host, "--config-dir", r.w.config, "--vault-path", join(r.w.root, "wiki")];
  const before = [runGit(r.w.repo, "rev-parse", "HEAD"), runGit(r.w.repo, "status", "--porcelain")];

  const id = await r.begin(); // 1: a question
  const asked = r.spike("ask", id, "write a small export and time it", ...r.S, "--wait"), c = await waiting(r, id); await asked; // 2: the agent writes, and its command waits
  assert.ok(existsSync(join(r.store.spikes.must(id).folder!, "export.mjs")));
  assert.equal((await r.answering(["yes", "y"], "allow", c)).code, 0);
  await until("the agent is done", () => r.store.sessions().length > 0 && r.store.sessions().every((s) => s.state === "complete"));
  for (const ms of ["41", "39", "44", "40", "43"]) { const one = (await r.json("run", id, "--", `echo took ${ms} ms`)).id; await r.json("measure", id, "Export", ms, "--unit", "ms", "--from", one); } // 3: five runs
  await r.json("conclude", id, "--answer", "partly", "--no-model");
  const note = r.store.spikes.must(id).reportNote!;
  assert.match((await r.spike("report", id)).text, /Export[\s\S]*41 ms/, "4: the median, from the runs");
  const p = JSON.parse((await said(noteCommand, "promote", note, "--to", "factory", "--json", ...at)).split("\n").at(-1)!).id; await said(noteCommand, "promote", "--confirm", p, ...at);

  const cd = JSON.parse((await said(candidateCommand, "propose", "--name", "Fast exports", "--sentence", "Customers export their orders in seconds.", "--yes", "--json", ...at)).split("\n").at(-1)!).id; // 5
  assert.match(await said(candidateCommand, "evidence", cd, "--page", id, "--yes", ...at), /spike-measured · exploratory[\s\S]*Ready, because/);
  const row = /It waits as (row-[0-9a-f]+)/.exec(await said(candidateCommand, "to-roadmap", cd, "--yes", ...at))![1]!; // 6
  await said(roadmap, "proposal", "accept", row, ...r.S, "--by", ME);
  const feature = JSON.parse((await said(candidateCommand, "show", cd, "--json", ...at)).split("\n").at(-1)!).row as string;
  assert.match(await said(roadmap, "evidence", ...here), /1\. Fast exports[\s\S]*Ready, because[\s\S]*spike-measured · exploratory/);

  await r.f.walks.admit("walk", feature, PLAIN);
  const g = (await walkTo(r.f, feature, "gate0" as never)).openGate!, shown = renderBrief((await r.f.brief(g.gateId)) as never);
  assert.match(shown, new RegExp(`1\\. Fast exports[\\s\\S]*factory/spike-report-${p}[\\s\\S]*The spike's code is not taken over`));
  const m = await r.f.gates.submit(g.gateId, "approve", await mkMove(r.f, g, { decidedBy: ME, admit: {} } as never)); assert.equal(m.status, "committed", JSON.stringify(m)); // 7
  assert.match(JSON.stringify((await withReader(r.w.storeDir, (x) => x.snapshot<MoveDocData>("kiln.move", g.gateId)))!.known), new RegExp(`spike-report-${p}`));
  const first = (await r.f.walks.next(feature, g.gateId)).openGate!, brief = renderBrief((await r.f.brief(first.gateId)) as never);
  assert.match(brief.slice(0, brief.indexOf("1. Orientation")), /It began with a spike[\s\S]*spike-report[\s\S]*The spike's code was not taken over\. This feature is built through its gates\./);

  assert.deepEqual([runGit(r.w.repo, "rev-parse", "HEAD"), runGit(r.w.repo, "status", "--porcelain")], before, "the person's clone is as it was");
  assert.doesNotMatch(JSON.stringify(await showRecord(r.w.storeDir)), /Can the export be faster/, "the question stays private");
}, { steps: [file("export.mjs", "console.log('took 41 ms');\n"), run("node export.mjs", "to time it"), "It is written and timed."] }));
