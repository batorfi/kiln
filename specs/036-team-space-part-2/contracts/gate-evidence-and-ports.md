# Contract: Ports, gate-brief evidence, and screens (PPL-1, TEAM-6, TEAM-7, S10, S18)

## `TeamApi` (`durable/src/types.ts`) — two new methods

```ts
export interface TeamApi {
  roadmapItems(): Promise<TeamRoadmapItem[] | null>;          // unchanged (r38)
  claims(): Promise<TeamClaim[] | null>;                        // NEW — null when no team space joined
  overlapFor(paths: string[]): Promise<{ claim: TeamClaim; blocking: boolean }[]>; // NEW, pure over claims()
}
```

## `PullRequestApi` (`durable/src/types.ts`) — three new methods

```ts
export interface PullRequestApi {
  open(feature: string): Promise<...>;                          // unchanged (r31)
  teammateEdits(feature: string, prUrl: string): Promise<...>;  // unchanged (r31)
  postReview(feature: string, prUrl: string, approval: { by: string; decision: "approve" }):
    Promise<{ status: "posted" } | { status: "failed"; failureReason: string }>;              // NEW
  requiredChecks(feature: string, prUrl: string):
    Promise<{ name: string; status: "pending" | "passed" | "failed" }[]>;                     // NEW
  queuePosition(feature: string, prUrl: string):
    Promise<{ position: number; total: number } | "no-queue">;                                // NEW
}
```

Every new method follows the SAME "absent port degrades to not-yet-available, never an error" discipline
`open`/`teammateEdits` already document for themselves.

## `full-brief.ts` evidence additions

| Gate | Field | Replaces / adds |
|---|---|---|
| `gate0` | `evidence.claims`, `evidence.overlap` | adds, alongside existing `evidence.teamRoadmap` |
| `"4-plan"` | `evidence.claims`, `evidence.overlap` | adds |
| `"6-review"` (code-reviewer judge feed) | territory-outside finding (r31, unchanged) + claim-overlap finding | adds |
| `"9-pr"` | `evidence.ciResult` | REPLACES the literal `"not yet available"` with a real `requiredChecks()` call when `s.pullRequest` is present |
| `"9-pr"` | `evidence.requiredReviewers` | REPLACES the literal with a real list, resolved from matching `required-review` `TeamRule`s plus their own outstanding/satisfied `requests/` state |
| `"9-pr"` | `evidence.requiredReviews` | NEW — every matching rule, outstanding or satisfied, by name (FR-021) |
| `"9-pr"` | `evidence.queuePosition` | NEW — `queuePosition()` or `"no-queue"` (FR-031/FR-032) |

`evidence.rebase` (r31) is read unchanged — no new field, no new logic; this row only places new evidence
alongside it (FR-033).

## Roster check (`record/src/config/roster.ts`) — pure, no port

```ts
export interface RosterEntry { person: string; roles: string[]; }
export function rosterEntries(workshop: WorkshopConfigFile | undefined): RosterEntry[];
export function roleFor(entries: RosterEntry[], actor: string, role: string): boolean;
export function canEditRoster(entries: RosterEntry[], actor: string, rosterConfigured: boolean): boolean;
```

Called directly (no port, no closure injection) from:
- `durable/src/gate/move.ts`'s `submitMove` — refuses `not-authorized` before any other check runs, against the
  role the target gate's own flow definition already names as its decider role.
- `durable/src/gate/delegation.ts`'s `armDelegation`/`disarmDelegation` — same check, Decider role.
- The wiki-edit command path — same check, Curator role (exact call site resolved at `/speckit-tasks` time).
- `cli/src/roster-commands.ts` (new) — `canEditRoster` gates `grant`/`revoke` themselves (contracts/team-
  space-files.md).

## Screens — read-only data-source contracts

`cli/src/team-space-screen.ts` exports one function returning the exact shape `data/s10-team-space.js`'s own
fixture already uses, populated from `TeamApi.claims()`/`overlapFor()`, `TeamRule`s, `requests/` (pending ones
addressed to or from this workshop), and `TeamApi.roadmapItems()` — all already-available reads, no new port.

`cli/src/people-screen.ts` exports one function returning the exact shape `data/s18-people.js`'s own fixture
already uses, populated from `rosterEntries()` alone (R3) — independent of whether a team space exists (FR-013).

Neither module performs a write; both are called the same way `models-and-policy-screen.ts`'s own S9 module
already is, from whichever route/handler currently serves the two screens' own mock data today.
