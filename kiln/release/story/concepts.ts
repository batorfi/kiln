// r70: what is played for the screens of the part on concept engineering. Mara works out with the concept-maker what "booking" means, beside the three pages that a new product needs. Mara, Ben and every number are invented; the page `concept-engineering/a-talk-with-the-concept-maker.md` quotes it, and a test compares the two.
import { writeFileSync } from "node:fs";
import type { Room } from "../walk.ts";
import { BOOK, type Play } from "./booking.ts";

const PAGES: Record<string, string> = {
  vision: `# Vision

A tea shop where nobody calls in vain. A guest who wants a table knows within a minute whether there is one, and Ben stays with the guests who are there.

## Why it exists

In one week Ben counted 26 calls for a table, and 11 of them came while the shop was full.

## Who it is for

Guests who want to come on a certain day, and the two people who serve them.

## What we believe

A guest who sees a free table takes it without calling.

## What it is not

It is no page for orders, and no list of customers for advertising.

**In one sentence:** A table is found without a call.
`,
  brief: `# Product brief

The booking service of a small tea shop, described in the [[vision]].

## Problem

Ben leaves the counter for each call, and some guests give up.

## Users

Guests with a phone, and the two people in the shop.

## Outcomes

Fewer calls for a table, and no guest who arrives and finds the promised table taken.

## Non-goals

Payment, orders and accounts for guests.

## Constraints

Two people look after it in the evening. It has to cost less than ten dollars a month.

## Quality attributes

A table is never given away twice. This comes before speed and before looks.

## Success measures

Ben counts the calls again four weeks after the start.

**In one sentence:** Guests book by themselves, and no table is given away twice.
`,
  booking: `# Booking

Guests book a table by themselves. Ben answers the phone only when something is special. It serves the promise of the [[vision]].

## Why it is needed

In one week Ben counted 26 calls for a table, and 11 came while the shop was full.

**In one sentence:** A guest books a table without a call.
`,
  prd: `# Product requirements

What the service must do, drawn from [[vision]] and [[booking]].

## Goals

- Guests find a table without a call. [[vision]]

## Requirements

- **BOOK-1** (Must) A guest sees at once whether there is a table. → [[booking]]
- **BOOK-2** (Must) A table is never given away twice. → [[booking]]
- **BOOK-3** (Should) A guest can cancel without calling. → [[booking]]

**In one sentence:** Three requirements about one table.
`,
};
export const MESSAGE = "They must see at once if a table is free. Ben says people stay an hour and a half. Can you draw it?";
export const REPLY = {
  say: "You said two things that the page does not say yet. Both are suggestions now, in your words. The drawing follows the way you described it.",
  question: { text: "What does a guest do who finds everything taken?", why: "It decides whether the page only says no, or offers another time." },
  proposals: [
    { op: "add", section: "Principles", text: "A guest sees at once whether there is a table.", reason: "You said so, and the page does not say it yet." },
    { op: "add", section: "How it works", text: "A table is free again an hour and a half after a booking begins.", reason: "This is Ben's number." },
    { op: "picture", kind: "flow", section: "How it works", source: "sequenceDiagram\n  participant G as Guest\n  participant P as The page\n  participant B as Ben\n  G->>P: Saturday, 14:30\n  P->>G: One table is free\n  G->>P: I take it\n  P->>B: Seen in the morning", sentence: "The guest asks, sees a free table and takes it, and Ben sees it in the morning.", reason: "You asked for it." },
  ],
  open: ["Who may cancel a booking"], tooDeep: "How the tables are saved belongs to the architecture.",
};
export const CONCEPTS: Play = { ...BOOK, script: (h) => (h.role === "concept-maker" ? [{ say: JSON.stringify(REPLY) }] : BOOK.script(h)) };
/** Mara writes the page `name` in her own editor. */
async function begin(r: Room, name: string): Promise<void> { await r.must("concept", "start", name); const at = (await r.must("concept", "edit", name)).trim(); writeFileSync(at, PAGES[name]!); }
async function approve(r: Room, name: string): Promise<void> { const more = name === "brief" ? ["--interface", "true"] : [], said = await r.must("concept", "check", name, ...more), digest = /--digest (\S+)/.exec(said)?.[1]; if (!digest) throw new Error(`"${name}" cannot be approved:\n${said}`); await r.must("concept", "approve", name, "--digest", digest, ...more); }
/** Vision and brief are approved, and the draft of "booking" has an answer that waits. */
export async function talk(r: Room): Promise<void> {
  await r.must("concept", "setup", "--local", "--research", "off", "--yes");
  for (const n of ["vision", "brief"]) { await begin(r, n); await approve(r, n); } await begin(r, "booking"); await r.must("concept", "say", "booking", MESSAGE);
}
/** Everything is taken in and approved, and the requirements too. */
export async function whole(r: Room): Promise<void> { await talk(r); await r.must("concept", "accept", "booking", "--all"); await approve(r, "booking"); await begin(r, "prd"); await approve(r, "prd"); }
