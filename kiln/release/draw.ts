// r70 T005 (FR-010, research R5): the diagrams of the documentation, with one look. A file holds its own colours for light and dark. usage: node release/draw.ts [<folder>]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Kind = "back" | "box" | "kiln" | "you" | "judge";
const escape = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const STYLE = `text{font:13.5px Inter,system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;fill:#14201F}.m{fill:#56625F;font-size:12.5px}.s{fill:#56625F;font-size:11.5px}.h{font-weight:650}.dash{stroke-dasharray:4 4}.c{text-anchor:middle}.e{text-anchor:end}.frame{fill:none;stroke:#7F8985}.back{fill:#FAF8F3}.box{fill:#FFFFFF;stroke:#7F8985}.kiln{fill:#DCEEEA;stroke:#0F766E}.you{fill:#FBEBCB;stroke:#8A4B04}.judge{fill:#ECE5F9;stroke:#5B33B0}.l{stroke:#56625F;fill:none;stroke-width:1.4}.a{fill:#56625F}
@media (prefers-color-scheme:dark){text{fill:#E9EFEC}.m,.s{fill:#9DB1AC}.back{fill:#0B1514}.box{fill:#152624;stroke:#5E7873}.frame{stroke:#5E7873}.kiln{fill:#16403B;stroke:#2DD4BF}.you{fill:#3A2A0E;stroke:#F2B24A}.judge{fill:#2A1F4A;stroke:#C2A9F5}.l{stroke:#9DB1AC}.a{fill:#9DB1AC}}`;
const words = (x: number, y: number, s: string, c = ""): string => `<text x="${x}" y="${y}"${c ? ` class="${c}"` : ""}>${escape(s)}</text>`;
/** A box with one or two lines of words in its middle. */
const box = (x: number, y: number, w: number, h: number, kind: Kind, a: string, b = ""): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" class="${kind}"/>${words(x + w / 2, y + h / 2 + (b ? -3 : 5), a, "c h")}${b ? words(x + w / 2, y + h / 2 + 15, b, "c m") : ""}`;
const arrow = (d: string): string => `<path d="${d}" class="l" marker-end="url(#a)"/>`;
const drawing = (w: number, h: number, title: string, parts: string[]): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -14 ${w + 32} ${h + 28}" width="${w + 32}" height="${h + 28}" role="img"><title>${escape(title)}</title><style>${STYLE}</style><defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8z" class="a"/></marker></defs><rect x="-16" y="-14" width="${w + 32}" height="${h + 28}" rx="10" class="back"/>\n${parts.join("\n")}\n</svg>\n`;

/** Who says what to whom, from top to bottom. A step is [from, to, words]; the same one twice is work of its own, and -1 is a line of words across all. */
type Step = readonly [number, number, string];
const sequence = (title: string, who: readonly (readonly [string, Kind])[], steps: readonly Step[]): string => {
  const gap = 692 / who.length, at = (i: number): number => Math.round(gap * (i + 0.5)), high = 62 + steps.length * 40, p: string[] = who.map((_, i) => `<path d="M${at(i)} 38V${high}" class="l dash" style="opacity:.55"/>`);
  who.forEach(([name, kind], i) => p.push(box(at(i) - 66, 0, 132, 38, kind, name)));
  steps.forEach(([a, b, say], i) => {
    const y = 78 + i * 40; if (a < 0) { p.push(`<rect x="10" y="${y - 20}" width="672" height="28" rx="6" class="kiln"/>`, words(346, y - 1, say, "c m")); return; }
    if (a === b) { const w = Math.max(90, say.length * 6.6 + 20), x = Math.min(Math.max(at(a) - w / 2, 0), 692 - w); p.push(`<rect x="${x}" y="${y - 20}" width="${w}" height="28" rx="6" class="box"/>`, words(x + w / 2, y - 1, say, "c m")); return; }
    const mid = (at(a) + at(b)) / 2, w = say.length * 6.4 + 8; p.push(`<rect x="${mid - w / 2}" y="${y - 20}" width="${w}" height="17" class="back"/>`, words(mid, y - 7, say, "c m"), arrow(`M${at(a)} ${y}H${at(b) + (b > a ? -2 : 2)}`));
  });
  return drawing(692, high, title, p);
};
/** Boxes one below the other, each with what it is for beside it. */
const ladder = (title: string, rows: readonly (readonly [Kind, string, string, string])[], back = ""): string => {
  const p: string[] = []; rows.forEach(([kind, a, b, c], i) => { const y = i * 66; p.push(box(24, y, 220, 46, kind, a, b), words(264, y + 28, c, "m")); if (i < rows.length - 1) p.push(arrow(`M134 ${y + 46}V${y + 64}`)); });
  const end = (rows.length - 1) * 66 + 23; if (back) p.push(arrow(`M24 ${end}H0V23H22`), words(0, end + 46, back, "s")); return drawing(692, rows.length * 66 - 20 + (back ? 26 : 0), title, p);
};

export const DRAWINGS: Record<string, () => string> = {
  "three-ways-to-work-with-a-model": () => {
    const p = [words(0, 20, "An assistant", "h"), words(0, 38, "You ask, it answers", "m"), box(160, 4, 110, 44, "you", "You ask"), arrow("M270 26H308"), box(310, 4, 130, 44, "box", "A model writes"), arrow("M440 26H478"), box(480, 4, 210, 44, "you", "You check every line"),
      words(0, 106, "An agent alone", "h"), words(0, 124, "You ask once", "m"), box(160, 90, 110, 44, "you", "You ask"), arrow("M270 112H308"), box(310, 90, 190, 44, "box", "It plans, writes, tests", "and judges itself"), arrow("M500 112H538"), box(540, 90, 150, 44, "you", "You see the end"),
      words(0, 206, "A factory", "h"), words(0, 224, "You decide on the way", "m")];
    ["Architecture", "Code", "Proof"].forEach((name, i) => {
      const x = 160 + i * 215; p.push(words(x + 50, 176, name, "c m"), box(x, 184, 100, 38, "box", "Agent"), arrow(`M${x + 50} 222V240`), box(x, 242, 100, 38, "judge", "Judge"), arrow(`M${x + 50} 280V298`), box(x, 300, 100, 38, "you", "You decide"));
      if (i < 2) p.push(arrow(`M${x + 100} 319H${x + 157}V203H${x + 213}`));
    });
    p.push(box(160, 356, 530, 32, "kiln", "The record: who decided what, when, and why"));
    return drawing(692, 390, "Three ways to work with a model", p);
  },
  "the-twelve-gates": () => {
    const gates = ["Roadmap", "Concept", "Architecture", "Experience", "Specification", "Work plan", "Implementation", "Code review", "UI review", "Verification", "Documentation", "Merge"], p: string[] = [];
    for (const [name, from, to] of [["Choose", 0, 1], ["Agree", 1, 6], ["Build and prove", 6, 10], ["Release", 10, 12]] as const) { const x = from * 100, w = (to - from) * 100 - 6; p.push(`<rect x="${x}" y="0" width="${w}" height="120" rx="10" class="kiln" style="fill-opacity:.55"/>`, words(x + w / 2, 24, name, "c h")); }
    p.push('<path d="M14 66H1180" class="l"/>');
    gates.forEach((g, i) => { const x = 47 + i * 100; p.push(`<circle cx="${x}" cy="66" r="11" class="you"/><path d="M${x - 4} 66l3 4l6-8" class="l"/>`, words(x, 100, g, "c s")); });
    return drawing(1194, 120, "The twelve gates in four groups", p);
  },
  "the-gates-one-by-one": () => {
    const rows = [["Choose", "what is built next", ["Roadmap"]], ["Agree", "before code is written", ["Concept", "Architecture", "Experience design", "Specification", "Work plan"]], ["Build and prove", "", ["Implementation", "Code review", "UI review", "Verification"]], ["Release", "", ["Documentation", "Merge"]]] as const, judged = ["Architecture", "Experience design", "Code review", "UI review", "Verification"], p: string[] = []; let y = 0, n = 0;
    for (const [name, , gates] of rows) { const h = gates.length > 3 ? 108 : 58; p.push(`<rect x="0" y="${y}" width="692" height="${h}" rx="10" class="kiln" style="fill-opacity:.4"/>`, words(16, y + 34, name, "h")); gates.forEach((g, i) => p.push(box(140 + (i % 3) * 182, y + 10 + Math.floor(i / 3) * 50, 172, 38, judged.includes(g) ? "judge" : "box", `${++n}  ${g}`))); y += h + 10; }
    p.push('<rect x="140" y="376" width="14" height="14" rx="3" class="judge"/>', words(162, 388, "a judge reads it first. At every gate a person decides", "m"));
    return drawing(692, 394, "The twelve gates, one by one", p);
  },
  "the-agentic-lifecycle": () => {
    const stages = [["Decide", "what to build", "Work that nobody asked for"], ["Agree", "what counts as done", "Everybody understands it differently"], ["Build", "step by step", "Hundreds of decisions nobody saw"], ["Check", "by somebody else", "The model says its own work is fine"], ["Remember", "what and why", "Reasons in a chat that was closed"]] as const, p = [words(100, 12, "The work", "c h"), words(480, 12, "What is lost if nobody manages it", "c h")];
    stages.forEach(([a, b, c], i) => { const y = 28 + i * 66; p.push(box(20, y, 160, 46, i === 0 || i === 1 ? "you" : i === 3 ? "judge" : "box", a, b), `<path d="M180 ${y + 23}H296" class="l dash"/>`, box(300, y, 360, 46, "back", c)); if (i < 4) p.push(arrow(`M100 ${y + 46}V${y + 64}`)); });
    p.push(arrow("M20 315H-2V51H18")); return drawing(670, 342, "The agentic lifecycle, and what is lost without management", p);
  },
  "one-requirement-through-the-work": () => {
    const p = [box(0, 62, 150, 52, "you", "FR-003", "name the holiday"), arrow("M150 88H188"), box(190, 62, 130, 52, "box", "Task 4", "in the work plan"), '<path d="M320 88H340" class="l"/>', box(360, 0, 130, 48, "box", "Code", "does it"), box(360, 128, 130, 48, "box", "Test", "shows it"), arrow("M340 88V24H358"), arrow("M340 88V152H358"), box(540, 62, 150, 52, "judge", "Judge", "compares"), arrow("M490 24H516V80H538"), arrow("M490 152H516V96H538"), arrow("M75 114V214H615V116"), words(345, 206, "measured against the requirement, and not against taste", "c m")];
    return drawing(692, 218, "One requirement through the work", p);
  },
  "kiln-on-one-page": () => {
    const p = [box(0, 0, 330, 44, "box", "Your project, in git"), box(362, 0, 330, 44, "box", "Models, on your Mac or elsewhere"), '<rect x="0" y="66" width="692" height="286" rx="12" class="frame"/>', words(18, 90, "Your workshop", "h"), '<rect x="18" y="104" width="656" height="232" rx="10" class="kiln" style="fill-opacity:.4"/>', words(36, 128, "A factory, with one feature at a time", "h"),
      box(36, 146, 150, 52, "box", "Agent", "writes"), arrow("M186 172H226"), box(228, 146, 150, 52, "judge", "Judge", "checks"), arrow("M378 172H418"), box(420, 146, 150, 52, "you", "You", "decide"), arrow("M570 172H606"), words(634, 168, "next", "c m"), words(634, 184, "gate", "c m"), arrow("M495 198V222H111V200"), words(303, 216, "sent back", "c m"),
      box(36, 244, 302, 44, "box", "Knowledge: what is true about the project"), box(354, 244, 302, 44, "box", "Record: who decided what, and why"), words(187, 308, "each feature begins with it, and adds to it", "c m"), words(505, 308, "written with every step", "c m")];
    return drawing(692, 352, "KILN on one page", p);
  },
  "workshop-factory-feature": () => {
    const factory = (x: number, name: string, now: string): string[] => [`<rect x="${x}" y="122" width="320" height="196" rx="10" class="kiln" style="fill-opacity:.4"/>`, words(x + 16, 146, name, "h"), box(x + 16, 158, 288, 40, "box", "Repository, in a copy of its own"), box(x + 16, 206, 140, 40, "box", "Knowledge"), box(x + 164, 206, 140, 40, "box", "Record"), box(x + 16, 256, 288, 48, "you", "One feature", now)];
    const p = ['<rect x="0" y="0" width="692" height="334" rx="12" class="frame"/>', words(18, 26, "Your workshop: what is common to all", "h"), ...["You", "Models", "Agents", "Bench", "Common knowledge"].map((w, i) => box([18, 120, 222, 324, 426]![i]!, 42, [94, 94, 94, 94, 248]![i]!, 40, "box", w)), words(18, 108, "Factories: one for each product", "h"), ...factory(18, "The shop's page", "“Book a table”"), ...factory(354, "The till", "“Print the daily sum”")];
    return drawing(692, 334, "Workshop, factory and feature", p);
  },
  "agents-and-judges": () => {
    const p = [box(0, 84, 130, 52, "box", "An agent", "writes"), arrow("M130 110H168"), box(170, 84, 150, 52, "box", "The work", "a document or code"), arrow("M320 96H342V56H368"), box(370, 30, 130, 52, "judge", "A judge", "only reads"), words(435, 8, "measures it against what was agreed", "c m"), arrow("M500 56H610V82"), words(560, 48, "objections", "c m"), arrow("M320 118H538"), words(430, 136, "the work itself", "c m"), box(540, 84, 150, 52, "you", "You", "decide"), arrow("M615 136V180H65V138"), words(340, 173, "sent back to the writer", "c m")];
    return drawing(692, 186, "Agents, judges and you", p);
  },
  "the-documents-of-a-feature": () => {
    const docs = [["Concept", "why", 104], ["Design", "which structure", 118], ["Experience", "which screens", 112], ["Specification", "what counts as done", 138], ["Plan, tasks", "which pieces", 112]] as const, p: string[] = []; let x = 0;
    docs.forEach(([a, b, w], i) => { p.push(box(x, 0, w, 54, i === 3 ? "you" : "box", a, b)); x += w; if (i < 4) { p.push(arrow(`M${x} 27H${x + 25}`)); x += 27; } });
    p.push(arrow("M635 54V98"), box(566, 100, 126, 54, "box", "Code and tests", "task by task"), arrow("M566 127H524"), box(382, 100, 140, 54, "judge", "Judges", "compare"), arrow("M484 54V98"), words(476, 82, "measured against it", "e m"), arrow("M382 127H340"), box(188, 100, 150, 54, "box", "Pull request", "goes to your project"));
    return drawing(692, 156, "The documents of a feature", p);
  },
  "models-and-policy": () => {
    const p = [box(0, 90, 130, 52, "box", "An agent", "has a request"), arrow("M130 116H168"), box(170, 76, 180, 80, "kiln", "The policy", "looks at every request"), arrow("M260 76V24H398"), box(400, 0, 290, 48, "box", "Stopped", "looks like a secret, or is restricted"), arrow("M350 116H398"), box(400, 92, 290, 48, "box", "A model elsewhere", "only kinds of text that you allowed"), arrow("M260 156V208H398"), box(400, 184, 290, 48, "box", "A model on your Mac", "everything else"), box(0, 262, 690, 34, "kiln", "The record: what went where, by which rule, and what it cost")];
    return drawing(692, 296, "Where a request may go", p);
  },
  "one-feature-from-start-to-merge": () => sequence("One feature from start to merge", [["You", "you"], ["KILN", "kiln"], ["Agents, judges", "box"], ["Code host", "box"]], [
    [0, 1, "this feature, at most $5"], [1, 1, "a branch and a copy"], [1, 2, "write the concept"], [2, 0, "the concept, with questions"], [0, 1, "answers, comments, yes"], [-1, -1, "the same for Architecture, Experience design, Specification and Work plan"], [0, 1, "these commands may run"],
    [1, 2, "one task"], [2, 1, "code"], [1, 1, "runs the tests, commits"], [-1, -1, "again for each task"], [1, 2, "review it, and prove it"], [2, 0, "findings and evidence"], [0, 1, "yes, at each gate"], [1, 2, "documents, pull request"], [0, 1, "ship it"], [1, 3, "branch and pull request"], [0, 1, "merge"]]),
  "a-gate-with-a-document": () => sequence("How a document comes to a gate", [["You", "you"], ["KILN", "kiln"], ["Writer", "box"], ["Judge", "judge"]], [
    [1, 2, "task, approved documents"], [2, 1, "the document"], [1, 1, "checks its form"], [1, 3, "look for weak points"], [3, 2, "objections"], [2, 3, "an answer to each, once"], [3, 1, "what is still open"], [1, 0, "document and objections"], [0, 1, "comments: once more"], [-1, -1, "the writer answers each comment, as often as you like"], [0, 1, "approve"], [1, 1, "commits the document"]]),
  "building-task-by-task": () => sequence("How a task is built", [["KILN", "kiln"], ["Worker", "box"], ["The copy", "box"]], [
    [0, 1, "one task, and what it needs"], [1, 2, "writes code and tests"], [0, 2, "runs your commands, without a network"], [2, 0, "failed"], [0, 1, "the output, to repair it"], [-1, -1, "at most two repairs. Then the feature stops and asks you"], [2, 0, "passed"], [0, 2, "one commit for this task"]]),
  "from-the-merge-gate-to-main": () => sequence("From the Merge gate to the main branch", [["You", "you"], ["KILN", "kiln"], ["Code host", "box"], ["Colleagues", "box"]], [
    [1, 0, "text of the pull request"], [0, 1, "approve"], [1, 1, "looks for secrets"], [1, 2, "branch, pull request"], [2, 3, "please review"], [3, 2, "remarks, approval"], [2, 1, "checks and reviews"], [1, 0, "what stands there"], [0, 1, "merge"], [1, 2, "exactly this commit"]]),
  "an-objection-at-verification": () => sequence("An objection at Verification", [["You", "you"], ["KILN", "kiln"], ["Worker", "box"], ["Verifier", "judge"]], [
    [3, 1, "FR-004 is not proven"], [1, 2, "the finding"], [2, 1, "a repair"], [1, 1, "runs the commands"], [1, 3, "look again"], [-1, -1, "two rounds, or as many as you set: none to three"], [3, 1, "still open: FR-004"], [1, 0, "the gate, with what is open"], [0, 1, "accept it, or reject"]]),
  "a-new-codebase": () => ladder("From an empty repository to the first features", [["you", "Vision, brief, PRD", "what and why", "For a small product, one short page each"], ["you", "Constitution", "the rules", "With screens also an experience charter and a design system"], ["you", "Technology decisions", "language, storage, tests", "Each one with its reason, after research or a spike if needed"], ["box", "Walking skeleton", "the first feature", "One thin path through everything, with tests. It runs from a fresh copy"], ["box", "Features", "each one usable", "The riskiest first"]]),
  "an-existing-codebase": () => ladder("From looking to working in an existing codebase", [["kiln", "Explore", "KILN only reads", "A map, hot spots, questions about the code. Your repository stays as it is"], ["kiln", "Knowledge", "you correct it", "Pages about the code, and what only people know"], ["you", "Rules and tests", "what has to stay", "A constitution from what is there, and commands that prove it still works"], ["box", "A small feature", "in a place you know", "Through your usual pull request, with the usual review"], ["box", "More", "where it went well", "You widen the area, feature by feature"]]),
  "from-feature-to-product": () => ladder("How a product grows", [["you", "Ideas", "bench and Feed", "Notes, requests, findings. Nothing is promised yet"], ["you", "Candidates", "an idea with reasons", "What speaks for it, and what it assumes"], ["you", "Roadmap", "the order", "You decide at the Roadmap gate which one is next"], ["box", "A feature", "twelve gates", "Built, proven and merged"], ["kiln", "What was learned", "knowledge", "Surprises, decisions, and what users say now"]], "What you learned changes the next ideas, and sometimes the order."),
  "where-concepts-stand": () => ladder("Where concepts stand", [["you", "What you bring", "ideas, notes, research", "In any form. Nobody judges it"], ["box", "A conversation", "you and the concept-maker", "It asks and suggests. You decide on each sentence"], ["kiln", "The concept set", "approved by a person", "What the product is, and what it is not"], ["you", "PRD and roadmap", "what it must do, in which order", "Each requirement leads back to a concept"], ["box", "Features", "twelve gates each", "The specification says when one is done"]], "What was learned, and what has come to differ"),
  "how-a-sentence-gets-on-the-page": () => sequence("How a sentence gets on the page", [["You", "you"], ["KILN", "kiln"], ["The concept-maker", "box"], ["Your page", "box"]], [[0, 1, "what you have in mind"], [1, 2, "your message and the page"], [2, 1, "a question, three ideas"], [1, 1, "keeps them beside the page"], [1, 0, "1, 2 and 3: yes or no?"], [0, 1, "1 and 2, not 3"], [1, 3, "1 and 2, accepted by you"]]),
  "from-the-vision-to-the-commit": () => ladder("From the vision to the commit", [["you", "Vision", "why it exists", "“A table is found without a call”"], ["you", "Concept", "Booking", "“A guest sees at once whether there is a table”"], ["you", "Requirement", "BOOK-2 in the PRD", "“A table is never given away twice”"], ["you", "Feature", "on the roadmap", "“Book a table” serves BOOK-1 and BOOK-2"], ["kiln", "Specification", "FR-004 of this feature", "What is tested. Only here it binds"], ["box", "Commit", "in the code", "The change that makes it true"]]),
  "when-idea-and-code-differ": () => {
    const p = [box(0, 0, 250, 52, "you", "The concept says", "“Kept for 30 days”"), box(442, 0, 250, 52, "box", "The merged code says", "KEEP_DAYS = 10"), box(216, 92, 260, 52, "kiln", "KILN shows both", "and changes neither"), arrow("M125 52V118H214"), arrow("M567 52V118H478"), arrow("M346 144V182"), words(360, 169, "you choose", "m")];
    [["Revise", "the code is right"], ["Propose a feature", "the concept is right"], ["Accept it", "with a reason"]].forEach(([a, b], i) => p.push(box(i * 236, 184, 220, 52, "you", a!, b))); return drawing(692, 236, "When the concept and the code say different things", p);
  },
  "two-copies": () => drawing(692, 226, "Two copies of one repository", [box(0, 0, 290, 56, "you", "Your folder", "your editor, your branches"), box(402, 0, 290, 56, "kiln", "The factory’s copy", "its agents, a branch for each feature"), box(196, 150, 300, 56, "box", "The main branch", "where both meet, as with two people"), arrow("M145 56V178H194"), arrow("M547 56V178H498"), words(157, 84, "places from the knowledge base open here", "m"), words(535, 120, "places from a gate open here", "m e")]),
  "who-decides-in-a-team": () => ladder("Who decides what in a team", [["you", "Your gates", "you alone", "The record names you, and nobody else can decide there"], ["box", "Opinion and review", "a colleague answers", "You read it, and you decide"], ["kiln", "Roadmap and rules of the team", "more than half", "Of those who decide. Each of them signs"], ["box", "Main branch", "your code host", "Its rules hold for all, such as a review before the merge"]]),
  "from-the-team-roadmap-to-the-merge": () => ladder("From the roadmap of the team to the merge", [["kiln", "Team roadmap", "what you agreed on", "Features that nobody has taken are open"], ["you", "Claim", "“I take it”", "The others see it when you publish"], ["you", "Paths", "after the work plan", "You name where you will work, as narrow as is true"], ["kiln", "Hint", "who else works there", "Nobody is stopped. You talk"], ["box", "Merge", "give the claim up", "The paths are free for the others"]]),
  "when-two-features-meet": () => sequence("When two features change the same file", [["Feature one", "box"], ["KILN", "kiln"], ["Feature two", "box"], ["You", "you"]], [[0, 1, "will change book.ts"], [2, 1, "will change book.ts too"], [1, 3, "both change it: who goes first?"], [3, 1, "two waits for one"], [0, 1, "merged"], [1, 2, "the new main branch"], [1, 3, "the gate of two is open again"]]),
  "the-way-of-a-rule": () => ladder("The way of a rule", [["you", "Constitution", "holds for every feature", "You write and approve it"], ["box", "Design and specification", "get the constitution", "They say what the rule means here"], ["box", "Worker", "does not get it", "It builds what these documents say"], ["judge", "Judges", "get the constitution", "They object when a rule is broken"]], "A rule that never helps is taken out, and a missing one is added"),
  "where-the-experience-is-decided": () => ladder("Where the experience is decided", [["you", "Experience charter", "for the whole product", "For whom, on which ways, and how it behaves"], ["you", "Design system", "for the whole product", "Colours, sizes and parts, each with a name"], ["judge", "Experience design", "a gate of one feature", "Its screens, states and words, drawn before the code"], ["judge", "UI review", "a gate of one feature", "The built pages beside the drawings"]], "What you learned about the people who use it"),
  "three-kinds-of-tokens": () => drawing(692, 112, "Three kinds of tokens", [box(0, 0, 200, 56, "box", "Primitive: what there is", "green-700 = #2F6B4F"), arrow("M200 28H244"), box(246, 0, 200, 56, "kiln", "Semantic: what it is for", "action = green-700"), arrow("M446 28H490"), box(492, 0, 200, 56, "you", "Component: where", "button takes action"), words(346, 98, "Change the shop’s green in one place, and every button follows", "c m")]),
  "from-a-feeling-to-a-screen": () => ladder("From a feeling to a screen", [["you", "Concept", "how it should feel", "“You know within a minute whether there is a table”"], ["you", "Charter", "a rule for all screens", "“Free or taken comes first”"], ["judge", "Drawing", "one screen of a feature", "The free times stand above the form"], ["box", "Code", "what people use", "Built, compared with the drawing, and tried by you"]]),
  "the-last-table": () => sequence("Two guests want the last table", [["Mrs Lind", "you"], ["The page", "box"], ["The tables", "kiln"], ["Mr Hofer", "you"]], [
    [0, 1, "Saturday, 14:30"], [3, 1, "Saturday, 14:30"], [1, 2, "what is free?"], [2, 1, "one table"], [0, 1, "I take it"], [3, 1, "I take it"], [1, 2, "book, for both"], [2, 2, "looks and saves in one step, one after the other"], [1, 0, "it is yours"], [1, 3, "it is gone, here are others"]]),
  "a-change-to-old-code": () => ladder("A change that nobody notices who has one shop", [["kiln", "Look", "map, hot spots, questions", "Where does the code believe that there is only one shop?"], ["box", "Hold on to today", "a test for what it does now", "It is green before anything is changed"], ["box", "Make room", "each booking has a shop", "All old bookings belong to the first. The test stays green"], ["you", "The second shop", "what guests see", "Only now something is new on the page"]]),
  "two-people-one-product": () => {
    const one = (x: number, name: string, what: string): string[] => [`<rect x="${x}" y="0" width="290" height="150" rx="10" class="kiln" style="fill-opacity:.4"/>`, words(x + 16, 26, name, "h"), box(x + 16, 40, 258, 48, "box", "A factory of their own", what), box(x + 16, 96, 258, 40, "you", "Their own gates")];
    const p = [...one(0, "Mara’s Mac", "“Gift vouchers”"), ...one(402, "Ben’s Mac", "“Opening hours of each shop”"), box(246, 186, 200, 52, "box", "The team space", "who builds what, and where"), arrow("M100 150V212H244"), arrow("M592 150V212H448"), box(196, 276, 300, 52, "box", "The repository", "two pull requests, one main branch"), arrow("M50 150V302H194"), arrow("M642 150V302H498")];
    return drawing(692, 330, "Two people, two factories, one product", p);
  },
  "where-the-time-went": () => {
    const rows = [["Book a table", 150, 85], ["The page for the staff", 205, 120], ["Change or cancel", 95, 50], ["Reminders", 170, 75]] as const, p: string[] = ['<rect x="190" y="0" width="14" height="14" rx="3" class="you"/>', words(212, 12, "Mara", "m"), '<rect x="270" y="0" width="14" height="14" rx="3" class="kiln"/>', words(292, 12, "KILN", "m"), words(0, 12, "Minutes", "m")];
    rows.forEach(([name, kiln, mara], i) => { const y = 34 + i * 44; p.push(words(0, y + 20, name, "h"), `<rect x="190" y="${y}" width="${mara * 1.5}" height="28" rx="4" class="you"/>`, words(190 + mara * 0.75, y + 19, String(mara), "c m"), `<rect x="${194 + mara * 1.5}" y="${y}" width="${kiln * 1.5}" height="28" rx="4" class="kiln"/>`, words(194 + mara * 1.5 + kiln * 0.75, y + 19, String(kiln), "c m")); });
    return drawing(692, 196, "Where the time went, feature by feature", p);
  },
  "documents-knowledge-record": () => {
    const p: string[] = []; ([["Your documents", "box", "What did somebody write?", "README, notes, e-mails", "They age, and nobody", "tells you which ones"], ["Knowledge base", "kiln", "What is true today?", "Pages with sources and links", "Corrected by people,", "extended with each feature"], ["Record", "box", "What happened?", "Decisions, with who and when", "Never changed", "afterwards"]] as const).forEach(([name, kind, asks, holds, a, b], i) => { const x = i * 236; p.push(`<rect x="${x}" y="0" width="220" height="176" rx="10" class="${kind}"/>`, words(x + 110, 28, name, "c h"), words(x + 110, 60, asks, "c"), words(x + 110, 92, holds, "c m"), words(x + 110, 126, a, "c m"), words(x + 110, 144, b, "c m")); });
    return drawing(692, 176, "Documents, knowledge base and record", p);
  },
  "how-knowledge-comes-to-be": () => sequence("How a source becomes pages", [["You", "you"], ["KILN", "kiln"], ["Keeper", "box"], ["Knowledge base", "box"]], [
    [0, 1, "add this document"], [1, 1, "a secret? may it leave?"], [1, 3, "keeps it, word for word"], [1, 2, "make pages from it"], [2, 3, "reads what is there"], [2, 1, "new and changed pages"], [1, 3, "one commit"], [1, 0, "what changed"], [0, 1, "fine, or take it back"]]),
  "knowledge-about-code": () => {
    const p = [box(0, 0, 200, 50, "box", "The code as it is", "read at one commit"), arrow("M200 25H248"), box(250, 0, 200, 50, "kiln", "Map and module pages", "what is where"), box(0, 84, 200, 50, "you", "Each decided gate", "a page is added at once"), arrow("M200 109H248"), box(250, 84, 200, 50, "kiln", "Story of the feature", "why it is as it is"), box(0, 168, 200, 50, "box", "Code review, Verification", "what was really built"), arrow("M200 193H248"), box(250, 168, 200, 50, "kiln", "Overview, guide, reasons", "how it works"),
      box(510, 84, 182, 50, "box", "You, the next feature", "other assistants"), arrow("M450 25H601V82"), arrow("M450 109H508"), arrow("M450 193H601V136")]; return drawing(692, 218, "Where knowledge about the code comes from", p);
  },
  "whose-knowledge": () => {
    const p: string[] = []; ([["Notebook", "you", "only you", "Thoughts, half sentences, links"], ["Factory", "kiln", "everybody in this factory", "This product: its code, its rules, its reasons"], ["Workshop", "kiln", "all your factories", "What holds for each of them: models, tools, habits"], ["Team", "box", "every member", "What colleagues have chosen to share, signed"]] as const).forEach(([name, kind, who, what], i) => { const y = i * 66; p.push(box(0, y, 210, 46, kind, name, who), words(230, y + 28, what, "m")); if (i < 3) p.push(arrow(`M105 ${y + 46}V${y + 64}`)); });
    p.push(words(0, 270, "Nothing moves down this way by itself. A person passes it on.", "s")); return drawing(692, 274, "Whose knowledge it is, and how it is passed on", p);
  },
};

export function draw(folder: string): string[] { mkdirSync(folder, { recursive: true }); return Object.entries(DRAWINGS).map(([name, make]) => { const at = join(folder, `${name}.svg`); writeFileSync(at, make()); return at; }); }
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const at of draw(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "../../docs/site/pictures"))) console.log(at);
