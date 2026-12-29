// r68 T004 (FR-002, FR-008, FR-009, SC-001): every command has one skill, one kind and its words, and nothing that decides, costs, sends or deletes counts as harmless.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMANDS, filled, meantBy, namesNothing, SKILLS, type Command, type What } from "../src/command-list.ts";
import { PLACES } from "../src/places.ts";

/** What is wrong with a list. The same look is taken at the real one and at three prepared mistakes. */
function wrong(list: Record<string, Command>, known: readonly string[]): string[] {
  const out = [...known.filter((n) => !Object.hasOwn(list, n)).map((n) => `${n} has no skill`), ...Object.keys(list).filter((n) => !known.includes(n)).map((n) => `${n} is not a command`)];
  for (const [n, c] of Object.entries(list)) { if (!(SKILLS as readonly string[]).includes(c.skill)) out.push(`${n}: no such skill`); for (const w of [c, ...Object.values(c.when ?? {})] as What[]) { if (!["reads", "own", "person", "terminal"].includes(w.kind)) out.push(`${n}: no such kind`); if (w.does.trim().length < 8 || /[.:]$/.test(w.does)) out.push(`${n}: no sentence`); if (w.kind !== "person" && (w.costs || w.sends || w.deletes)) out.push(`${n}: it costs, sends or deletes, and is not for the person`); } }
  return out;
}
test("the list names the commands that exist, each once, with a skill, a kind and a sentence", () => {
  assert.deepEqual(wrong(COMMANDS, Object.keys(PLACES)), []);
  for (const s of SKILLS) assert.ok(Object.values(COMMANDS).filter((c) => c.skill === s).length >= 8, s);
});
test("three prepared mistakes are found: a command without a skill, one that is not there, and one that costs and counts as harmless", () => {
  const { now: _, ...without } = COMMANDS, known = Object.keys(PLACES);
  assert.deepEqual(wrong(without, known), ["now has no skill"]);
  assert.deepEqual(wrong({ ...COMMANDS, "gate sleep": COMMANDS.now! }, known), ["gate sleep is not a command"]);
  assert.deepEqual(wrong({ ...COMMANDS, now: { ...COMMANDS.now!, costs: "money" } }, known), ["now: it costs, sends or deletes, and is not for the person"]);
});
test("a command that the browser counts as an act, and that is not for the person, is named here with its reason", () => {
  const mild = Object.entries(PLACES).filter(([n, p]) => "act" in p && p.act && COMMANDS[n]!.kind !== "person" && COMMANDS[n]!.kind !== "terminal").map(([n]) => n).sort();
  // reads, and only an option or a word makes it an act; or a draft, a note or an opened page of the person's own
  assert.deepEqual(mild, ["agent leave", "candidate edit", "candidate evidence", "candidate propose", "check config", "concept accept", "concept correct", "concept edit", "concept import", "concept links", "concept start", "concept take", "doctor", "editor copy", "explore correct", "explore keep", "factory spec-kit", "feed settings", "gate commands", "here ask", "note", "note add", "note link", "note settings", "note suggestions", "research back-to", "research comment", "research edit", "research plan", "research source", "roadmap ask", "spike measure", "trace export", "trace keep", "wiki findings", "wiki for-zed", "wiki links"]);
});
const kind = (line: string): string => meantBy(line.split(" ")).kind;
test("a word or an option changes what a command is, wherever it stands; what the list does not know is for the person", () => {
  for (const [line, is] of [["check config", "reads"], ["factory spec-kit", "reads"], ["factory spec-kit --to-main", "person"], ["check config --apply", "person"], ["check config --store x --apply", "person"], ["wiki links --store x", "reads"], ["wiki links accept 3", "person"], ["wiki links --store x accept 3", "person"], ["roadmap brief show", "reads"], ["roadmap brief edit", "person"], ["roadmap brief edit --config-dir show", "person"], ["roadmap brief", "person"],
    ["team claim list --by a", "reads"], ["team claim make x --by list", "person"], ["note settings", "reads"], ["note settings --remote-keeper=on", "person"], ["note add --web https://x.test", "person"], ["note add --text hello", "own"], ["wiki read page --strange", "person"], ["wiki read page -x", "person"], ["concept opinion a --last", "reads"], ["confirm --list", "reads"], ["confirm 3", "person"], ["confirm 3 --list", "reads"],
    ["gate comment s1 text", "own"], ["gate approve --yes", "person"], ["owner --store x", "terminal"], ["nothing", "person"], ["", "person"], ["gate", "person"], ["gate strange", "person"], ["constructor", "person"], ["feed list --waiting", "reads"]] as const) assert.equal(kind(line), is, line);
  assert.equal(meantBy([]).kind, "person"); assert.equal(meantBy(["_knowledge-ingest-worker"]).name, null);
});
test("a command that names nothing is known as such, unless an option says what is meant; where it is a list then, it reads", () => {
  const none = (line: string): boolean => namesNothing(meantBy(line.split(" ")));
  for (const line of ["spike pause", "spike pause --store /x", "spike pause --yes --in billing", "wiki links accept", "roster grant"]) assert.equal(none(line), true, line);
  for (const line of ["spike pause s-1", "spike pause --store /x s-1", "wiki links accept 3", "research new --question Why?", "health snooze --all", "gate approve", "spike take"]) assert.equal(none(line), false, line);
  assert.equal(kind("spike take"), "reads"); assert.equal(kind("spike take --store /x"), "reads"); for (const line of ["spike take s-1", "spike take --store /x s-1", "spike take --minutes 90"]) assert.equal(kind(line), "person", line);
});
test("the sentence has the words of the command in it, and leaves out what was not said", () => {
  const say = (...a: string[]): string => { const m = meantBy(a); return filled(m.does, m.rest); };
  assert.equal(say("gate", "reject", "--target", "2-architecture", "--note", "x"), "rejects it. The work goes back to 2-architecture"); assert.equal(say("research", "go-on", "r-1", "--most", "2.50"), "the research r-1 goes on, up to $2.50"); assert.equal(say("research", "go-on", "r-1"), "the research r-1 goes on");
  assert.equal(say("roster", "grant", "ben", "--role=reviewer"), "ben gets the role reviewer"); assert.equal(say("agent", "allow", "X", "--about", "a", "--about", "b"), "X may ask about a, b"); assert.equal(say("unit", "steer", "--unit", "u1"), "tells the worker of u1");
});
test("when an agent asks how a command is written, no command runs. A stand-in notes what would have run: only the first word of a group, which alone is no command and says its usage", async (t) => {
  const { asAgent } = await import("../src/prepared-commands.ts"), ran: string[][] = [], said: string[] = []; t.mock.method(console, "log", (x: unknown) => void said.push(String(x)));
  for (const n of new Set(Object.keys(COMMANDS).flatMap((n) => [n, n.split(" ")[0]!]))) if (n !== "confirm") assert.equal(await asAgent("Claude Code", [...n.split(" "), "--help"], (argv) => { ran.push([...argv]); return 0; }), 0, n);
  assert.deepEqual(ran.filter(([w, ...more]) => more.length > 0 || Object.hasOwn(COMMANDS, w!)), []); assert.ok(ran.length > 10);
  assert.ok(said.some((x) => x.includes("kiln init  sets KILN up. In a terminal of the person"))); assert.ok(said.some((x) => x.includes("kiln health bundle  writes what helps") && x.includes("Prepared, and the person confirms it")));
});
