// r32 T023: what each role of the tea shop's feature says and writes, round by round, and what Mara decides. Mara runs the workshop, Ben runs the shop. Nobody of them exists.
import type { Heard, Script, Step } from "../played-models.ts";
import { DOCUMENTED, FEATURE, MOCKUPS, REPAIR, TASKS } from "./shop.ts";

export const ROADMAP = [
  { title: FEATURE, reason: "Most calls to the shop ask when it is open. The page says “most days from ten”, which is wrong on two days of the week.", readinessNote: "Who changes the hours before a holiday, and where.", answeredInputs: ["Goal"] },
  { title: "Order tea by the box", reason: "Guests from other towns ask for it, and today they write letters.", readinessNote: "How they pay, and who packs.", answeredInputs: ["Goal"] },
  { title: "A page for each tea", reason: "Ben explains the same forty teas every day.", readinessNote: "Who writes the texts.", answeredInputs: ["Goal"] },
];
const KNOWN = `# What is known: Opening hours on the first page

## In the project

- The hours are one sentence in \`src/page.mjs\`: “Open most days from ten.” They are kept nowhere else.
- \`src/serve.mjs\` writes the page anew for each guest, so it can depend on the time of day.
- There are no packages and no data files yet. Tests run with \`npm test\`.

## Outside of it

- Ben keeps the hours of the year on a sheet of paper beside the till. Three holidays are marked on it.
- He counted the calls of one week: 31 calls, and 19 of them asked when the shop is open.

## Not written down anywhere

- Whether the hours change in summer.
- Who changes the page when Ben is away.
`;
const CONCEPT = (round: number): string => `# Concept: Opening hours on the first page

## In short

The first page shows the hours of the week, and whether the shop is open now. It is for guests who would otherwise call. Two of three premises are proven. The strongest reason against it: a page with wrong hours is worse than one without.

## The problem

Guests want to know whether it is worth walking over. Today they call, and Ben leaves the counter. An invented example: Mrs Lind reads “most days from ten”, comes on a Monday, and stands before a closed door.

## What changes for them

They see the hours of each day, and one sentence that says whether the shop is open at this moment. On a holiday they see the hours of that day. Ben changes the hours himself.

## Premises

- Ben keeps the hours up to date. **Not proven.** The cheapest way to find out: he changes them once for the next holiday, while nobody helps him.
- Most calls are about the hours. Proven by Ben's count: 19 of 31 calls in one week.
- The page can say something that depends on the time. Proven by \`src/serve.mjs\`: it writes the page for each guest.

## In scope and out of scope

In scope: one shop, the hours of a week, and holidays. Out of scope: the hours of the second shop, a calendar to download, and a page in which Ben can click.

## The smallest useful version

The week, today, and the sentence. A page for Ben could follow, if the file turns out to be too hard.

## Reasons not to build it

- Hours that nobody keeps up to date send guests to a closed door, and the page is blamed.
- A machine that answers the phone would also help, and needs no change to the page.

## Open questions

- Q: Who changes the hours? → ${round === 1 ? "suggested: Ben, in one file | whoever writes the code" : "A: Ben, in one file"}
- Q: Does the second shop belong to this? → ${round === 1 ? "suggested: no, later | yes" : "A: no, later"}
`;
const DESIGN = (round: number): string => `# Design: Opening hours on the first page

## In short

The hours stand in one data file. One part knows the hours and the clock, another writes them as a piece of the page. Nothing new is needed besides Node. The biggest risk is a mistake in the file, so the page does not start with one.

## Picture

\`\`\`mermaid
flowchart LR
  file[data/hours.json] --> read[read-hours]
  read --> serve[serve]
  serve -->|time and hours| page[page]
  page --> view[hours-view]
  view -->|asks| hours[hours]
\`\`\`

## Parts

- **\`data/hours.json\`**, new: the hours of the week, the holidays, and the time zone of the shop. No rules.
- **\`src/hours.mjs\`**, new: which hours a date has, and whether the shop is open at a moment. ${round === 1 ? "It writes no HTML." : "The only part that knows what day it is. It writes no HTML."}
- **\`src/read-hours.mjs\`**, new: reads the file, and refuses one with a mistake.
- **\`src/hours-view.mjs\`**, new: writes the hours as a piece of the page. ${round === 1 ? "It works out by itself which day is today, to mark it." : "Which day is today it asks \`src/hours.mjs\`."}
- **\`src/page.mjs\`** and **\`src/serve.mjs\`**, changed: they pass the time and the hours on.

## How it runs

1. At the start, \`serve\` lets \`read-hours\` read the file.
2. For each guest it hands the time and the hours to the page.
3. The view asks for the seven days and for the sentence.

If the file is wrong, the start ends with the day that is wrong. The page that ran before goes on until somebody ends it, so nobody sees half a file.

## Alternatives

1. **A data file, read at the start** (chosen). Gives: Ben can change it, and a mistake is found at once. Costs: the page has to be started again.
2. **The hours in the code**, the smallest. Gives: no new file. Costs: Ben needs somebody who writes code, and that is the problem.
3. **A calendar on the internet.** Gives: a page to click in. Costs: the first page depends on somebody else, and guests are seen there.

## What it changes for others

\`firstPage\` now needs the time and the hours. To go back, undo the merge: no data is changed.

## Risks and open questions

- Summer time. The clock of the shop comes from its time zone, and not from the server.
- That Ben keeps the hours up to date is a risk of the concept.
`;
const EXPERIENCE = `# Experience: Opening hours on the first page

## In short

One screen changes: the first page. A guest sees at once whether the shop is open, and below it the whole week. Nothing here is against a rule of the project, because it has no charter yet.

## Screens

**The first page.** Purpose: “Is it worth walking over now?” Its regions in order: the name of the shop, one sentence about it, the heading “Opening hours”, the sentence about now, the seven days from Monday. A guest reads and does nothing else here.

## States

| State | What the guest learns | Mockup |
|---|---|---|
| Open | Open now, and until when | \`first-page-open\` |
| Closed | Closed now, and when it opens next | \`first-page-closed\` |
| Holiday | The hours of this day, and the name of the holiday | \`first-page-holiday\` |

There is no loading and no empty state: the page comes whole, or it does not start.

## For everybody

- The days are a table with a heading for each row, so a screen reader says the day before the hours.
- Today is marked with a colour, with bold letters and with the word “today”.
- On a narrow screen the table keeps two columns, and nothing has to be moved sideways.

## New against the rules

Nothing.
`;
const SPEC = (round: number): string => `# Feature Specification: Opening hours on the first page

**Feature Branch**: \`opening-hours-on-the-first-page\`
**Created**: 2027-01-04
**Status**: Draft

## In short

The first page shows the hours of the week and says whether the shop is open now. Ben changes the hours in one file. It does not show the second shop. There are 9 requirements.

## User Scenarios & Testing

### User Story 1 - Is it worth walking over? (Priority: P1)

A guest opens the page on a phone, on the way.

**Acceptance Scenarios**:

1. **Given** a Tuesday at 10:30, **When** a guest opens the page, **Then** it says “We are open now, until 18:00.”
2. **Given** a Saturday at 16:00, **When** a guest opens the page, **Then** it says that the shop is closed, and opens on Tuesday at 10:00.
3. **Given** Epiphany, **When** a guest opens the page, **Then** the day has the hours 12:00 to 16:00${round === 1 ? "" : " and the name Epiphany"}.

### User Story 2 - Ben changes the hours (Priority: P2)

**Acceptance Scenarios**:

1. **Given** the file with the hours, **When** Ben writes that Friday ends before it begins, **Then** the page does not start, and he reads that Friday is wrong.

### Edge Cases

- If the shop is closed for a month or more, the page says that it does not know when it opens again.

## Requirements

### Functional Requirements

- **FR-001**: The first page MUST show the hours of each day of this week, beginning with Monday.
- **FR-002**: The page MUST mark today with a word, and not by colour alone.
- **FR-003**: On a day that is a public holiday the page MUST show the hours of that day, and ${round === 1 ? "say that they differ." : "name the holiday."}
- **FR-004**: The page MUST say in words whether the shop is open now, and until when.
- **FR-005**: While the shop is closed, the page MUST say on which day and at what time it opens next.
- **FR-006**: A day on which the shop does not open MUST have the word “Closed”.
- **FR-007**: The hours, the holidays and the time zone MUST stand in one file without code.
- **FR-008**: ${round === 1 ? "If the file is wrong, the page MUST NOT start." : "If the file is wrong, the page MUST NOT start, and MUST name the day that is wrong."}
- **FR-009**: “Now” and “today” MUST be those of the clock in the shop, also in summer time.

## Success Criteria

### Measurable Outcomes

- **SC-001**: A guest who sees the page for the first time says within five seconds whether the shop is open.

## Assumptions

- A week begins on Monday.
- The shop opens at most once a day.

## Open questions

- Q: What does a guest see on a day that is closed? → ${round === 1 ? "suggested: the word “Closed” | the day is left out" : "A: the word “Closed”"}
- Q: What happens if Ben makes a mistake in the file? → ${round === 1 ? "suggested: the page does not start | the page shows the day without hours" : "A: the page does not start"}
- Q: How far ahead does the page look for the next opening? → ${round === 1 ? "suggested: a month | a week" : "A: a month"}
`;
const CHECKLIST = "# Specification Quality Checklist: Opening hours on the first page\n\n- [x] No implementation details\n- [x] Requirements are testable and unambiguous\n- [x] Success criteria are measurable\n- [x] Edge cases are identified\n- [x] Scope is clearly bounded\n";
const PLAN = `# Implementation Plan: Opening hours on the first page

## Summary

The design has four new parts, and each becomes one file in \`src/\`. The hours come first, because everything else asks them. The page comes last. Nothing is added to \`package.json\`.

## How it is proven

Each requirement has a test that needs no server: \`firstPage\` and the parts below it get the time as a value. The clock of the shop is tested on one day in winter and one in summer.

## The riskiest piece

Which day it is. A server in another country is already in tomorrow while the shop is still open. So one function knows the clock, and the others ask it.
`;
const PLANNED = `# Tasks: Opening hours on the first page

- [ ] T001 [test] The hours of a date
  Files: \`tests/hours.test.mjs\`
  Serves: FR-001, FR-003, FR-006, FR-008
  Done when: tests ask \`hoursOn(date, hours)\` for a day of the week, a closed day and a holiday, and \`checked(hours)\` for four mistakes, each named with its day. They fail, because \`src/hours.mjs\` is not there.
- [ ] T002 The file with the hours, and which hours a date has
  Files: \`data/hours.json\`, \`src/hours.mjs\`
  Serves: FR-001, FR-003, FR-006, FR-007, FR-008
  Done when: the file has the week, three holidays and the time zone, and the tests of T001 pass.
- [ ] T003 [test] Whether the shop is open at a moment
  Files: \`tests/hours.test.mjs\`
  Serves: FR-004, FR-005, FR-009
  Done when: tests ask \`standing(now, hours)\` one minute before and at each limit, before opening, over a weekend, and in summer time. They fail.
- [ ] T004 The clock of the shop, open or closed, and when it opens next
  Files: \`src/hours.mjs\`
  Serves: FR-004, FR-005, FR-009
  Done when: \`standing\` says until when it is open, or the next day with hours, at most a month ahead, and the tests of T003 pass.
- [ ] T005 A file that is wrong ends the start
  Files: \`src/read-hours.mjs\`, \`tests/read-hours.test.mjs\`
  Serves: FR-007, FR-008
  Done when: \`readHours(file)\` gives the checked hours, or ends with one sentence that a person without knowledge of code understands.
- [ ] T006 The hours on the first page
  Files: \`src/hours-view.mjs\`, \`src/page.mjs\`, \`src/serve.mjs\`, \`site/shop.css\`, \`tests/hours-view.test.mjs\`, \`tests/page.test.mjs\`
  Serves: FR-001, FR-002, FR-003, FR-004, FR-005, FR-006
  Done when: the page shows the week from Monday, with today marked by a word, and the sentence about now, as in the mockups.
`;
const DOCS = `# Documentation: Opening hours on the first page

## Changed

- \`README.md\`: a reader now finds how to change the opening hours, with an example, and what happens when something in the file is wrong. The sentence that one needs somebody who writes code is gone, because it is no longer true.

## Not described

Nothing.

## Differs from the specification

Nothing.
`;
const PR = `# The first page shows when the shop is open

## What changes

Guests see the hours of the week, and one sentence that says whether the shop is open now. Ben changes the hours in \`data/hours.json\`. Begin with \`src/hours.mjs\`.

## How it was checked

All 13 tests pass. 9 of 9 requirements are proven. The one success criterion was tried by a person: two guests found the answer at once.

## What to watch

- Nobody can check whether Ben keeps the hours up to date.
- After a change in the file the page has to be started again.

## How to go back

Undo this merge. No data and no settings are affected.
`;
const PROOFS: Record<string, string> = {
  "FR-001": "“the week begins with Monday, and today is marked in words” compares all seven rows.", "FR-002": "The same test expects “Tuesday, today”.", "FR-003": "“a holiday counts more than its day of the week, and has its name”", "FR-004": "“it is open from the first minute until just before the last”, and the sentence in the test of the view.",
  "FR-005": "“after it closed, the next time skips the days on which it is closed”", "FR-006": "Monday and Sunday are “Closed” in the test of the view.", "FR-007": "All tests read data/hours.json, and it holds no code.", "FR-008": "“a mistake in the file is said with its day” tries four mistakes.", "FR-009": "“the clock is the one in the shop, also when summer time begins”",
};
export const verdict = (approve: boolean, note: string, more: object = {}): Step[] => [{ call: "submit-verdict", with: { verdict: approve ? "approve" : "objection", note, ...more } }];
export const roundOf = (h: Heard): number => Number(/it is the gate [^,]+, round (\d+)/.exec(h.brief)?.[1] ?? 1);
export const folderOf = (h: Heard): string => /The documents of the feature are in (\S+?)\/?\.(?:\s|$)/.exec(h.brief)?.[1] ?? "";
export const numbers = (h: Heard, letter: string): string[] => [...new Set([...(new RegExp(`To answer: ([^\\n.]*${letter}\\d+[^\\n.]*)`).exec(h.brief)?.[1] ?? "").matchAll(new RegExp(`${letter}\\d+`, "g"))].map((m) => m[0]))];
/** Only the files that KILN asks this role for now. */
export function write(h: Heard, all: Record<string, string>, said: string): Step[] {
  const at = folderOf(h), only = /Write only these files: ([^\n]+?)\. Leave/.exec(h.brief)?.[1] ?? "", files = Object.fromEntries(Object.entries(all).map(([p, text]): [string, string] => [`${at}/${p}`, text]).filter(([p]) => only === "" || only.includes(p) || (p.includes("/mockups/") && /mockups/.test(only)))); return [{ files }, { say: said }];
}
export const story: Script = (h) => {
  const r = roundOf(h);
  switch (h.role) {
    case "planner": return [{ say: JSON.stringify({ features: ROADMAP }) }];
    case "feature-researcher": return write(h, { "known.md": KNOWN }, "The file is written.");
    case "concept-writer": return write(h, { "concept.md": CONCEPT(r) }, "The file is written.");
    case "architecture-designer": return write(h, { "design.md": DESIGN(r) }, `The file is written.\n\n${numbers(h, "O").map((n) => `${n}: changed — only src/hours.mjs knows which day it is, and the view asks it`).join("\n")}`);
    case "architecture-critic": return r === 1 ? verdict(false, "Two parts know what day it is. The rest is as simple as the concept asks for.", { findings: [{ text: "Both the hours and the view work out which day is today. Around midnight, or on a server in another country, the page could mark one day and speak of another. One part has to know the clock, and the other has to ask it.", basis: ["design"] }] }) : verdict(true, "Only one part knows the clock now. Nothing else has to change before building.", { earlier: [{ n: 1, state: "settled" }] });
    case "ux-designer": return write(h, { "experience.md": EXPERIENCE, ...MOCKUPS }, "The files are written. Nobody has looked at the mockups yet.");
    case "design-critic": return verdict(true, "All three states that can happen have a mockup. Today is marked by a word, not only by colour.");
    case "spec-writer": return write(h, { "spec.md": SPEC(r), "checklists/requirements.md": CHECKLIST }, `The file is written, and no point of the checklist is open.\n\n${numbers(h, "C").map((n, i) => `${n}: changed — ${i === 0 ? "the page names the holiday, and a scenario shows it" : "it names the day that is wrong"}`).join("\n")}`);
    case "plan-writer": return write(h, { "plan.md": PLAN, "tasks.md": PLANNED }, "The hours come first, then the clock, the file and the page. The riskiest task is T004.");
    case "worker": {
      const id = /Your part: the task (T\d+)/.exec(h.brief)?.[1]; if (id !== undefined) return [{ files: TASKS[id] ?? {} }, { say: "Nothing to add." }];
      return [{ files: REPAIR }, { say: `Look first at the colour of the row for today.\n\n${numbers(h, "O").map((n) => `${n}: changed — today has the dark colour of the text now`).join("\n")}` }];
    }
    case "code-reviewer": return verdict(true, "Each requirement has a test that would fail without it. One part knows the clock, as the design says.", /Your earlier objections/.test(h.brief) ? { earlier: [] } : {});
    case "ui-reviewer": return /Your earlier objections/.test(h.brief) ? verdict(true, "All three states are built, and today has the colour that was approved.", { earlier: [{ n: 1, state: "settled" }] }) : verdict(false, "All three states are built as approved. One colour is not.", { findings: [{ text: "Guests who see little contrast cannot read the row for today, the one that matters most: light green letters on a light green ground. The mockup has the dark colour of the text there.", basis: ["design"], places: [{ file: "site/shop.css", from: 9, to: 9 }] }] });
    case "verifier": return verdict(true, "9 of 9 requirements are proven, and one success criterion is for a person.", { requirements: [...Object.entries(PROOFS).map(([id, shows]) => ({ id, state: "proven", shows, command: "node --test tests/" })), { id: "SC-001", state: "for-person", shows: "It is about what a guest understands. Show somebody the page for five seconds." }], findings: [] });
    case "techwriter": { const [first, last] = write(h, { "documentation.md": DOCS }, "The README says how to change the hours."); return [{ files: { ...(first as { files: object }).files, ...DOCUMENTED } }, last!]; }
    case "pr-writer": return write(h, { "pr.md": PR }, "Nobody could check whether the hours are kept up to date.");
    default: return [{ say: "Nothing to add." }];
  }
};
/** What Mara does at each gate, in order. What comes first is done first; the last word is the decision. */
export interface Decision { gate: string; answers?: string[]; comments?: [part: string, text: string][]; move: "approve" | "revise"; note?: string; looked?: string }
export const DECISIONS: readonly Decision[] = [
  { gate: "1-concept", answers: ["a", "a"], move: "approve", note: "Ben tries the file before Epiphany. Then we know." },
  { gate: "2-architecture", move: "revise", note: "The critic is right: one clock, and everybody asks it." }, { gate: "2-architecture", move: "approve" }, { gate: "2a-experience", move: "approve" },
  { gate: "3-spec", answers: ["a", "a", "a"], comments: [["FR-003", "Name the holiday. Guests ask us every time."], ["FR-008", "Ben has to know which day is wrong, or he calls me."]], move: "revise" }, { gate: "3-spec", move: "approve" },
  { gate: "4-plan", move: "approve" }, { gate: "5-checkpoint", move: "approve" }, { gate: "6-review", move: "approve" }, { gate: "6a-ui-review", move: "revise", note: "Take the colour of the mockup. This is the row that people look for." }, { gate: "6a-ui-review", move: "approve" },
  { gate: "7-verification", looked: "SC-001: met", move: "approve" }, { gate: "8-docs", move: "approve" }, { gate: "9-pr", move: "approve" },
];
