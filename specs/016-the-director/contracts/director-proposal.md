# Contract: accepting or rejecting a proposal

Covers FR-020–023 (the planner only proposes; people decide), FR-032 (existing idempotent commands unaffected). The one genuinely new DIR-3 command this row adds (Clarifications, Question 1).

## Channel

The owner's live channel (research.md R8), not the ownerless admin writer r17 used for `config.changed`/`model.checked` — a proposal belongs to a specific feature's in-flight state, and only the owner is allowed to write to it.

**New channel op** (`durable/src/channel/protocol.ts`'s `ChannelRequest` union and `OPS` array gain one member, in the exact shape of the existing five):

```ts
{ id: number; op: "proposal.decide"; key: Key; proposalId: string; decision: "accepted" | "rejected"; decidedBy: string }
```

Dispatched in `channel/server.ts` next to the existing `case "gate.move":` line, to a new `decideProposal` handler on the owner's handler set (`owner.ts`), which commits through the same exactly-once ledger (`key` + request-hash) every other channel-committed write already uses.

## CLI surface

`kiln director accept <proposalId> --store <dir> --by <actor> --key <key>` / `kiln director reject <proposalId> --store <dir> --by <actor> --key <key> [--reason <text>]`, dispatched from `main.ts` next to `owner`/`gate`/`feature` (dynamic `import()`, since it needs `durable`). Follows `gate-commands.ts`'s own convention exactly: `connect(channelSocketPath(f.store))` → one op → print one JSON line → `client.close()`.

| Exit code | Meaning |
|---|---|
| `0` | any **answered** request, including a refusal — "a refusal is an answer" (`gate-commands.ts`'s own comment, reused verbatim) |
| `2` | usage error |
| `3` | the owner cannot be reached |
| `4` | outcome unknown — the caller retries the same `key` |

## Outcomes

| Outcome | When |
|---|---|
| `"applied"` | the proposal was `"pending"`; its `decision` flips, exactly the `targetRef` it names changes (accept) or stays unchanged (reject — FR-022), and `director.proposal-decided` commits |
| `"repeat"` | the identical request (same `key`, same hash), retried — the original outcome is returned, no second effect (FR-021, SC-004) |
| `refused: "key-conflict"` | the same `key` was used for a different request |
| `refused: "stale"` | the proposal's `targetRef`'s live content digest no longer matches `originalDigest` (data-model.md §4) — the target was edited directly since the draft; the accept is refused by name, never silently applied over the newer value (spec Edge Cases, FR-021) |

**Guarantee:** accepting a proposal changes exactly the thing it names and nothing else; rejecting one leaves the original value in effect and records the decline — never an automatic retry (FR-022, SC-002). No proposal decision, by itself, ever commits a gate's own deciding move (FR-023, constitution I/VI) — if a proposal happens to be accepted at a point that also affects a gate's brief, the gate's own person-decided move is still a separate, later act.
