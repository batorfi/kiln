# Quickstart: validating r25 end to end

Prerequisites: two separate `kiln.config/`-rooted checkouts (or two factory stores under one checkout) able to
each run `kiln owner start` independently — "several factories" needs at least two real, concurrently-running
factory processes to exercise most of this row.

## 1. A single factory, no supervisor, is unchanged (US1/US2, FR-017/051)

```sh
kiln owner start --store ./factory-a &
kiln gate move ...   # anything that already worked before r25
```
Expect: identical behaviour to before this row shipped — no `kiln.host/` directory is created, no new process is
needed, no registration is attempted (research.md R2).

## 2. Starting the supervisor and registering two factories (US1, FR-001-002)

```sh
kiln workshop start &
kiln owner start --store ./factory-a --name alpha &
kiln owner start --store ./factory-b --name beta &
kiln workshop registry list
```
Expect: both `alpha` and `beta` listed, each auto-registered at its own startup with no separate registration
command — `workshop.factory-registered` committed twice in `kiln.host/`'s own record.

## 3. A model shared by two factories loads once (US2, FR-010-011, SC-002)

Configure both factories with the SAME model tier, then trigger a generation on each at close to the same time
(e.g. two gates each requesting a judge/planner step). Expect:
```sh
ollama ps              # exactly one entry for that model
kiln workshop host status
```
`host status` (or `kiln check record` on `kiln.host/`) shows exactly one `host.model-loaded` for that model and
TWO `host.lease-granted` entries (the second with `shared: true`) — never a second load.

## 4. A lease that would exceed the budget queues, never fails (US2, FR-012, SC-003)

Configure a small `budgetBytes` and request two different, large-enough models from the two factories at once.
Expect: the second request's own unit stays visibly pending (not errored) until the first factory releases its
model — `host.lease-queued` committed, no refusal of any kind returned to the caller.

## 5. A role-gated move is refused without the right role (US3, FR-020-025, SC-004)

```sh
echo 'people: [{ actor: human@someone, roles: [observer] }]' > kiln.config/people.yaml
kiln gate move --gate <id> --key <k> --kind approve --by human@someone ...
```
Expect: `refused("not-authorized", ...)` — `human@someone` holds Observer, not Decider. Add `decider` to their
roles in `people.yaml`, retry the SAME move: it now settles. Delete `people.yaml` entirely and retry any
role-gated action under any actor name: unconditionally allowed again (FR-025).

## 6. One inbox, two factories (US4, FR-030-033, SC-001)

With `alpha` and `beta` both registered and each holding one item waiting on the same person:
```sh
kiln needs --by human@batorfi
```
Expect: both items listed, each labelled with its own factory, ordered together by the existing stakes/waiting-
time rules (never split into two separate lists). Stop `beta`'s own process and retry: `alpha`'s item still
appears; `beta`'s is simply absent from that one poll, with no error.

## 7. Two factories, two worktrees, one overlap signal (US5, FR-040-044, SC-005)

```sh
kiln workshop worktree list
```
Expect: one worktree per registered factory, each with its own `kiln/<factory>/<row>` branch per currently open
feature. Admit a feature in `alpha` and a second feature in `beta` that both touch the same file path, then:
```sh
kiln workshop overlaps list
```
Expect: one `OverlapSignal` naming both features and the shared file — and confirm neither feature's own gates
were blocked, delayed, or auto-resolved by its presence (constitution V).

## 8. Retiring a factory cleans up, without touching its history (FR-003/043)

```sh
kiln workshop retire beta
kiln workshop registry list        # beta no longer listed as active
kiln workshop worktree list        # beta's own worktree directory is gone
kiln check record --store ./factory-b   # beta's own historical record is untouched
```

## 9. Boundary and config checks stay green

```sh
cd kiln && npm run check   # boundaries (now with workshop/host populated, not just pre-declared), config, flow, record, network-lint
npm test                   # full suite, including the new packages/workshop/tests and packages/host/tests
```
