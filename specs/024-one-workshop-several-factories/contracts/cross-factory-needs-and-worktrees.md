# Contract: cross-factory Needs You and workspace isolation (DIR-6, WORK-6, FR-030-044)

## One inbox, fanned out over the existing channel, re-sorted once (research.md R6)

`kiln needs` (and the browser's own S2 "Needs you"), when a supervisor is reachable, routes to `workshop.needs`
(data-model.md §7) instead of one factory's own `person.needs`. The supervisor:

1. Reads its own `FactoryRegistryEntry` list (contract: registry-and-host-scheduler.md), filtering to
   `status: "active"`.
2. For each, `connect(channelSocketPath(entry.store)).needs(order)` — the SAME, completely unmodified call the
   CLI already makes against one factory today (`client.ts:154-159`).
3. Tags every returned item with `factoryId` (data-model.md §6's `CrossFactoryNeedsItem`), concatenates every
   factory's list, and re-sorts the WHOLE thing with `durable/src/needs/order.ts`'s existing, unmodified
   `orderNeeds` (FR-032) — never a per-factory ordering, never a second rule.
4. A factory that does not answer within the existing `DEFAULT_TIMEOUT_MS` is simply omitted from THAT poll
   (its items reappear on the next poll once it is reachable again) — never surfaced as an error to the person
   reading their inbox.

Acting on an item (FR-033) still goes through THAT item's own `factoryId` → that factory's own, completely
unchanged channel — the supervisor never intermediates a move, only the read-side aggregation.

## S1/S2 extend their existing data; no third screen (spec Assumptions)

The browser's existing Workshop overview (S1) and Needs you (S2) routes (`packages/server/src/needs.ts`,
`read-model.ts`) are extended to read from the supervisor when one is configured, exactly mirroring the CLI path
above — the SAME `makeNeedsApi`/`workshopStatusOf` shapes, now optionally fed by `workshop.needs`/
`workshop.registry.list` instead of one `ReadModel`. No new route, no new screen.

## Workspace isolation (WORK-6, research.md R10/R11)

1. **Factory worktree** (once, at factory setup): the supervisor creates the factory's own persistent worktree
   directory, records a `WorktreeRecord` (data-model.md §1.2), commits `workshop.worktree-created`.
2. **Feature branch** (at every admission, inside the FACTORY's own existing admission code, no supervisor
   round-trip): when `WalkInput.real.workspace` is omitted (data-model.md §5), `git worktree add -b
   kiln/<factory>/<row> <path> <base>` cuts the feature's own branch inside the factory's worktree from step 1,
   and fills in `real.workspace` before the admission commits (FR-041).
3. **Overlap check** (at the same admission moment): `git diff --name-only <base>...<branch>` on the
   just-cut branch, sent to the supervisor alongside registration of this feature's touched-file set; the
   supervisor intersects it against every OTHER currently-open feature's own set (across every registered
   factory) and, on a non-empty intersection, commits `workshop.overlap-detected` and records an `OverlapSignal`
   (data-model.md §1.3) — surfaced, never auto-resolved (FR-044; constitution V).
4. **Branch removal** (after merge, or tagging if abandoned — inside the factory's own existing merge-step code,
   again no supervisor round-trip): the row task's own last step removes the branch on merge, or tags it on
   abandonment (FR-042).
5. **Worktree removal** (only on retirement — contract: registry-and-host-scheduler.md's own retirement step):
   the supervisor removes the directory recorded in step 1's `WorktreeRecord`, sets `removedAt`, commits
   `workshop.worktree-removed` (FR-043).
