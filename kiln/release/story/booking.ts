// r70 T016 (FR-011, FR-014, FR-015): what is played for the screens of the documentation's example, the booking service of the tea shop. Only the documents before the code are here: nobody builds this service. Mara, Ben and every number are invented.
import type { Heard, Script, Step } from "../played-models.ts";
import { numbers, roundOf, verdict, write, type Decision } from "./words.ts";

/** What a room plays: the goal, the feature that is begun, the words of the roles, and what the person does. */
export interface Play { goal: string; feature: string; before: Record<string, string>; script: Script; decisions: readonly Decision[] }
const GOAL = "Guests book a table by themselves, and Ben knows in the morning who comes";
const ROWS = [
  { title: "Book a table", reason: "Ben counted 26 calls for a table in one week, and 11 of them came while the shop was full. It also shows whether guests book on a page at all.", readinessNote: "How long a guest stays, and what happens on a holiday.", answeredInputs: ["Goal"] },
  { title: "The page for the staff", reason: "A booking that nobody in the shop sees is worse than a call.", readinessNote: "Who may open it, and on which device.", answeredInputs: ["Goal"] },
  { title: "Change or cancel a booking", reason: "Guests who cannot cancel do not come, and the table stays empty.", readinessNote: "How a guest shows that the booking is theirs.", answeredInputs: ["Goal"] },
  { title: "Reminders", reason: "Ben guesses that one table in ten stays empty. Nobody has counted it.", readinessNote: "By text message or by mail, and what it costs.", answeredInputs: ["Goal"] },
];
/** What the walking skeleton left behind: one booking is saved and shown. */
const BEFORE: Record<string, string> = {
  "README.md": "# Bookings of the tea shop\n\nOne thin path through everything: a page that saves one booking and shows it. Plain JavaScript modules, no packages.\n\n- `src/bookings.mjs` keeps the bookings in a file.\n- `src/page.mjs` writes the page.\n\nTests: `npm test`.\n",
  "package.json": `${JSON.stringify({ name: "tea-shop", private: true, type: "module", scripts: { test: "node --test tests/" } }, null, 2)}\n`,
  "src/bookings.mjs": "import { existsSync, readFileSync, writeFileSync } from \"node:fs\";\n\nexport const all = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, \"utf8\")) : []);\nexport function add(file, booking) { writeFileSync(file, JSON.stringify([...all(file), booking])); }\n",
  "src/page.mjs": "/** The bookings, as text. */\nexport const page = (bookings) => `<!doctype html>\\n<title>Bookings</title>\\n<ul>${bookings.map((b) => `<li>${b.day} ${b.time}, ${b.guests}</li>`).join(\"\")}</ul>\\n`;\n",
  "tests/page.test.mjs": "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { page } from \"../src/page.mjs\";\n\ntest(\"a booking is on the page\", () => {\n  assert.match(page([{ day: \"2027-03-02\", time: \"15:00\", guests: 2 }]), /15:00, 2/);\n});\n",
};
const CHECKLIST = (title: string): string => `# Specification Quality Checklist: ${title}\n\n- [x] No implementation details\n- [x] Requirements are testable and unambiguous\n- [x] Success criteria are measurable\n- [x] Edge cases are identified\n- [x] Scope is clearly bounded\n`;

const KNOWN = `# What is known: Book a table

## In short

One booking can be saved and shown. Nothing checks yet whether a table is free, and no page lets a guest choose.

## What is there today

- \`src/bookings.mjs\` keeps all bookings in one file, and writes the whole file each time.
- \`src/page.mjs\` shows the bookings as a list. It has no form.

## What speaks for it

- Ben counted one week: 26 calls for a table, 11 of them while the shop was full.

## What speaks against it

- Two regular guests told Ben that they like to call.

## What nobody has written down

- How long a guest stays.
- What the shop does on public holidays.
`;
const CONCEPT = (r: number): string => `# Concept: Book a table

## In short

A guest chooses a day, a time and a number of people, and has a table. It is for guests who call today while Ben is serving. Two of three premises are proven. The strongest reason against it: a table that is given away twice is worse than a call.

## The problem

Guests call to book, and Ben leaves the counter. When he cannot answer, the guest does not know whether there is a table. An invented example: Mrs Lind calls three times on a Saturday and then goes somewhere else.

## What changes for them

They see at once when a table is free, and book it in less than a minute. They can still call. Ben writes a booking by phone into the same page.

## Premises

- Guests book on a page. **Not proven.** The cheapest way to find out: this feature, and a count after four weeks.
- Many calls are for a table. Proven by Ben's count: 26 in one week.
- The shop has twelve tables, and no guest asks for a certain one. Proven by Ben.

## In scope and out of scope

In scope: one shop, twelve tables, up to eight people. Out of scope: paying, choosing a certain table, and the second shop that Ben dreams of.

## The smallest useful version

A day, a time, a number of people, a name and a phone number.

## Reasons not to build it

- A table that is given to two guests costs the shop both of them.
- Older guests call, and they have to be as welcome as before.

## Open questions

- Q: How long is a table taken? → ${r === 1 ? "suggested: 90 minutes | until the shop closes" : "A: 90 minutes"}
- Q: Is the telephone number needed? → ${r === 1 ? "suggested: yes, for a question back | no" : "A: yes, for a question back"}
`;
const DESIGN = (settled: boolean): string => `# Design: Book a table

## In short

One part knows the tables and the time, and it alone may save a booking. The page only asks it. Nothing new is needed besides Node. The biggest risk is two guests who want the last table at the same moment.

## Picture

\`\`\`mermaid
flowchart LR
  page[page] -->|what is free| tables[tables]
  page -->|book| tables
  tables --> bookings[bookings]
  tables --> days[closed days]
\`\`\`

## Parts

- **\`src/tables.mjs\`**, new: what is free, and the only way to save a booking. ${settled ? "It looks and saves in one step, and takes one booking after the other." : "It looks whether a table is free. The page then saves the booking."}
- **\`src/bookings.mjs\`**, changed: keeps each booking with its length.
- **\`data/days.json\`**, new: the hours, the closed days and the public holidays. Ben can change it.
- **\`src/page.mjs\`**, changed: the form, and the page after it.

## How it runs

1. A guest chooses a day and a number of people.
2. The page asks \`tables\` which times are free, and shows them.
3. The guest sends the form. ${settled ? "`tables` looks once more and saves, or says that the table is gone." : "The page saves the booking."}

## Alternatives

1. **One part that looks and saves** (chosen). Gives: a table is never given away twice. Costs: one booking waits for the other, for a few thousandths of a second.
2. **A database**, the usual way. Gives: room for many shops. Costs: something that has to be run and backed up, for forty bookings a day.
3. **A booking service on the internet**. Gives: nothing to build. Costs: a fee each month, and the names of the guests lie elsewhere.

## What it changes for others

Bookings get a length. The one booking of the skeleton is given 90 minutes. To go back, undo the merge.

## Risks and open questions

- If a second shop comes, \`tables\` has to know in which shop a table stands.
`;
const style = "body{font:17px/1.5 system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#26302b}h1{font-size:1.5rem}label,legend{font-weight:600}input,select,button{font:inherit;padding:.5rem;border:1px solid #6b776f;border-radius:6px}button{background:#26302b;color:#fff}.time{display:inline-block;margin:.25rem;padding:.5rem .8rem;border:1px solid #6b776f;border-radius:6px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.5rem;border-bottom:1px solid #c9d0cb}";
const mock = (title: string, body: string): string => `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${style}</style></head>\n<body>\n<h1>${title}</h1>\n${body}\n</body>\n</html>\n`;
const EXPERIENCE = `# Experience: Book a table

## In short

One page with a short form, and one that says it worked. A guest sees only times at which a table is free. Nothing here is against a rule of the project.

## Screens

**Book a table.** Purpose: “Is there a table when I want to come?” Its regions in order: day and people, the free times, name and telephone, one button.

**Your table.** Purpose: “Did it work?” Day, time, people, and what to do if something comes up.

## States

| State | What the guest learns | Mockup |
|---|---|---|
| Free times | When a table is free | \`book\` |
| Full or closed | Why there is none, and the next day with a table | \`book-closed\` |
| Done | That the table is theirs | \`booked\` |

If the last table goes while the guest types, the page says so, keeps what was typed, and shows the free times again.

## For everybody

- The free times are buttons that can be reached with the keyboard.
- Full and closed are said in words, and not by colour alone.

## New against the rules

Nothing.
`;
const FORM = '<p><label>Day <input value="Saturday, 6 March"></label> <label>People <input value="2" size="2"></label></p>';
const MOCKUPS = {
  "mockups/book.html": mock("Book a table", `${FORM}\n<p><strong>Free on this day</strong></p>\n<p><span class="time">14:00</span><span class="time">14:30</span><span class="time">16:00</span></p>\n<p><label>Name <input></label></p>\n<p><label>Telephone <input></label></p>\n<p><button>Book this table</button></p>`),
  "mockups/book-closed.html": mock("Book a table", `${FORM.replace("Saturday, 6 March", "Monday, 29 March")}\n<p>We are closed on this day: Easter Monday. The next day with a free table is Tuesday, 30 March.</p>`),
  "mockups/booked.html": mock("Your table", "<p>Saturday, 6 March, 14:30, for 2 people. We keep it for 90 minutes.</p>\n<p>If something comes up, please call us.</p>"),
};
const SPEC = (r: number): string => `# Feature Specification: Book a table

**Feature Branch**: \`book-a-table\`
**Created**: 2027-02-15
**Status**: Draft

## In short

A guest books one of twelve tables on a page, up to 30 days ahead. A table is never given away twice. There is no payment and no choice of a certain table. There are 9 requirements.

## User Scenarios & Testing

### User Story 1 - A table for Saturday (Priority: P1)

A guest opens the page on a phone and wants to come with a friend.

**Acceptance Scenarios**:

1. **Given** a Saturday with free tables, **When** a guest chooses 14:30 for two people, **Then** the page says that the table is theirs, with day and time.
2. **Given** a time at which twelve tables are taken, **When** a guest looks at the day, **Then** this time is not offered.
${r === 1 ? "" : "3. **Given** Easter Monday, **When** a guest chooses it, **Then** the page says “Easter Monday”, and names the next day with a free table.\n"}
### User Story 2 - The last table (Priority: P1)

**Acceptance Scenarios**:

1. **Given** one free table, **When** two guests book it at the same moment, **Then** one of them gets it, and the other reads that it is gone.

### Edge Cases

- A guest who sends the form twice has one booking, and not two.

## Requirements

### Functional Requirements

- **FR-001**: The page MUST show only times at which the shop is open and a table is free for the whole 90 minutes.
- **FR-002**: A guest MUST be able to book for one to eight people, up to 30 days ahead.
- **FR-003**: ${r === 1 ? "On a day on which the shop is closed the page MUST NOT offer a booking." : "On a public holiday the page MUST NOT offer a booking, and MUST name the holiday."}
- **FR-004**: The same table MUST NOT be given to two guests, also when both book at the same moment.
- **FR-005**: If a table is gone, the page MUST say so, keep what was typed, and show the free times again.
- **FR-006**: A booking MUST have a name and a telephone number, and nothing else about the guest.
- **FR-007**: After booking, the page MUST show day, time and number of people.
- **FR-008**: A form that is sent twice MUST lead to one booking.
- **FR-009**: The page MUST be usable with the keyboard alone.

## Success Criteria

### Measurable Outcomes

- **SC-001**: A guest who sees the page for the first time books a table in less than one minute.

## Assumptions

- A group of more than eight people calls.
- All tables are good for up to eight people, because Ben moves chairs.

## Open questions

- Q: How far ahead can a guest book? → ${r === 1 ? "suggested: 30 days | a year" : "A: 30 days"}
`;

const book: Script = (h: Heard): readonly Step[] => {
  const r = roundOf(h), again = /Your earlier objections/.test(h.brief);
  switch (h.role) {
    case "planner": return [{ say: JSON.stringify({ features: ROWS }) }];
    case "feature-researcher": return write(h, { "known.md": KNOWN }, "The file is written.");
    case "concept-writer": return write(h, { "concept.md": CONCEPT(r) }, "The file is written.");
    case "architecture-designer": { const o = numbers(h, "O"); return write(h, { "design.md": DESIGN(o.length > 0) }, `The file is written.\n\n${o.map((n) => `${n}: changed — one part looks and saves in one step, so the second guest is told that the table is gone`).join("\n")}`); }
    case "architecture-critic": return again ? verdict(true, "Looking and saving are one step now. Nothing else has to change before building.", { earlier: [{ n: 1, state: "settled" }] }) : verdict(false, "A table can be given away twice. The rest is as simple as the concept asks for.", { findings: [{ text: "Two guests can both see the last table as free, and both bookings are saved. Between looking and saving there is a gap. One part has to look and save in one step.", basis: ["design"] }] });
    case "ux-designer": return write(h, { "experience.md": EXPERIENCE, ...MOCKUPS }, "The files are written. Nobody has looked at the mockups yet.");
    case "design-critic": return verdict(true, "All three states have a mockup. Full and closed are said in words.");
    case "spec-writer": return write(h, { "spec.md": SPEC(r), "checklists/requirements.md": CHECKLIST("Book a table") }, `The file is written, and no point of the checklist is open.\n\n${numbers(h, "C").map((n) => `${n}: changed — the page names the holiday, and a scenario shows it`).join("\n")}`);
    default: return [{ say: "Nothing to add." }];
  }
};
export const BOOK: Play = { goal: GOAL, feature: "Book a table", before: BEFORE, script: book, decisions: [
  { gate: "1-concept", answers: ["a", "a"], move: "approve" }, { gate: "2-architecture", move: "approve" }, { gate: "2a-experience", move: "approve" },
  { gate: "3-spec", answers: ["a"], comments: [["FR-003", "Name the holiday. Guests ask us every time."]], move: "revise" }, { gate: "3-spec", move: "approve" },
] };

const STAFF_KNOWN = KNOWN.replace("Book a table", "The page for the staff").replace("One booking can be saved and shown. Nothing checks yet whether a table is free, and no page lets a guest choose.", "Guests book on a page. Nobody in the shop sees the bookings yet, unless they open the file.").replace("- `src/page.mjs` shows the bookings as a list. It has no form.", "- `src/tables.mjs` knows what is free and is the only part that saves.").replace("- Ben counted one week: 26 calls for a table, 11 of them while the shop was full.", "- In the first week 19 tables were booked on the page, and Ben asked Mara each morning who comes.").replace("- Two regular guests told Ben that they like to call.", "- Ben would rather have it on paper.").replace("- How long a guest stays.\n- What the shop does on public holidays.", "- Who may see the names of the guests.");
const STAFF_CONCEPT = `# Concept: The page for the staff

## In short

In the morning Ben sees who comes today, and when. During the day he sees who has arrived. It is for the two or three people behind the counter. The strongest reason against it: a list on paper works without electricity.

## The problem

Bookings lie in a file. Ben asks Mara each morning, and a guest who booked at noon for the afternoon surprises him.

## What changes for them

One page shows the bookings of today in the order of time. A tap marks a guest who has arrived. Ben can print it.

## Premises

- Ben looks at a page while he works. **Not proven.** The cheapest way to find out: one week with the tablet beside the till.
- He needs today and tomorrow, and nothing more. Proven by what he asked Mara in the first week.

## In scope and out of scope

In scope: today, tomorrow, who has arrived, and printing. Out of scope: changing a booking, and numbers about the month.

## The smallest useful version

The list of today, in the order of time.

## Reasons not to build it

- A printed list each morning would also do, and needs no tablet.

## Open questions

None.
`;
const STAFF_DESIGN = `# Design: The page for the staff

## In short

One new page asks the part that knows the tables, and marks who has arrived. Nothing else changes. The biggest risk is that the tablet shows an old list.

## Picture

\`\`\`mermaid
flowchart LR
  staff[staff page] -->|today and tomorrow| tables[tables]
  staff -->|has arrived| tables
  tables --> bookings[bookings]
\`\`\`

## Parts

- **\`src/staff.mjs\`**, new: writes the list as a page.
- **\`src/tables.mjs\`**, changed: gives the bookings of a day, and keeps who has arrived.

## How it runs

1. Ben opens the page, and it asks for the bookings of today.
2. It asks again each minute, and says when it last did.

## Alternatives

1. **A page that asks each minute** (chosen). Gives: simple, and it works after a break. Costs: a booking can be a minute late.
2. **A message for each booking**. Gives: at once. Costs: it rings while Ben is serving.

## What it changes for others

Nothing. To go back, undo the merge.

## Risks and open questions

- If the tablet has no connection, the list is old. The page says from when it is.
`;
const STAFF_EXPERIENCE = (settled: boolean): string => `# Experience: The page for the staff

## In short

One page with the guests of today in the order of time. ${settled ? "Who is late is said in words, so it can also be read on paper." : "Who is late has a red line."} Nothing here is against a rule of the project.

## Screens

**Today.** Purpose: “Who comes next?” Its regions in order: the day, how many guests are still to come, the list, and when it was last brought up to date.

## States

| State | What Ben learns | Mockup |
|---|---|---|
| A usual day | Who comes, when, and how many | \`today\` |
| Nobody yet | That there is no booking, and not a fault | \`today-empty\` |

If there is no connection, the list stays, and above it stands from when it is.

## For everybody

- A line can be marked with the keyboard as well as with a finger.
- ${settled ? "Late is a word in the line, and colour only adds to it." : "Late is shown in red."}

## New against the rules

Nothing.
`;
const rows = (late: string): string => `<table><tr><th>Time</th><th>Name</th><th>People</th><th></th></tr>${[["14:00", "Lind", "2", "has arrived"], ["14:30", "Hofer", "4", late], ["15:00", "Maier", "3", ""]].map((x) => `<tr>${x.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
const staff: Script = (h: Heard): readonly Step[] => {
  const again = /Your earlier objections/.test(h.brief), o = numbers(h, "O");
  switch (h.role) {
    case "planner": return [{ say: JSON.stringify({ features: ROWS.slice(1) }) }];
    case "feature-researcher": return write(h, { "known.md": STAFF_KNOWN }, "The file is written.");
    case "concept-writer": return write(h, { "concept.md": STAFF_CONCEPT }, "The file is written.");
    case "architecture-designer": return write(h, { "design.md": STAFF_DESIGN }, "The file is written.");
    case "architecture-critic": return verdict(true, "One page and one question to a part that is there. Nothing simpler would do.");
    case "ux-designer": return write(h, { "experience.md": STAFF_EXPERIENCE(o.length > 0), "mockups/today.html": mock("Today, Saturday, 6 March", `<p>7 guests are still to come.</p>\n${rows(o.length > 0 ? "late since 14:45" : '<span style="color:#b3261e">●</span>')}\n<p>Brought up to date at 14:52.</p>`), "mockups/today-empty.html": mock("Today, Tuesday, 2 March", "<p>Nobody has booked for today yet.</p>\n<p>Brought up to date at 09:58.</p>") }, `The files are written.\n\n${o.map((n) => `${n}: changed — the line says “late since 14:45”, on the screen and on paper`).join("\n")}`);
    case "design-critic": return again ? verdict(true, "Late is a word now. Both states have a mockup.", { earlier: [{ n: 1, state: "settled" }] }) : verdict(false, "The list is short and in the right order. One thing is said by colour alone.", { findings: [{ text: "Who is late is shown only by a red point. Ben prints this list in black and white, and not everybody can see the difference between red and green. Say it in words.", basis: ["design"] }] });
    default: return [{ say: "Nothing to add." }];
  }
};
export const STAFF: Play = { goal: GOAL, feature: "The page for the staff", before: { ...BEFORE, "src/tables.mjs": "import { add, all } from \"./bookings.mjs\";\n\n/** The only part that saves a booking. */\nexport const book = (file, booking) => add(file, booking);\nexport const onDay = (file, day) => all(file).filter((b) => b.day === day);\n" }, script: staff, decisions: [{ gate: "1-concept", move: "approve" }, { gate: "2-architecture", move: "approve" }, { gate: "2a-experience", move: "approve" }] };
