# Quickstart: Health and broken guarantees

Validates the row end to end against a real, running workshop. Run from `kiln/`.

## Prerequisites

- A workshop host directory (`--host-dir`), fresh or existing.
- At least one registered factory (`kiln workshop register --store <path> --name demo`).

## 1. Ordinary signal: raise, evidence, auto-resolve (US1)

```sh
kiln workshop start --host-dir ./hostdir &
kiln health --host-dir ./hostdir            # no signals yet — nothing has observed an outlier
# force a condition the watcher's models-domain tick measures (e.g. a slow load) by loading a
# model through the scheduler under a tiny configured threshold in ./hostdir/kiln.config/health.yaml
kiln health --host-dir ./hostdir            # expect: one warning signal, full anatomy (contracts/health-signals.md)
# let the condition clear (model load completes normally next time)
kiln health --host-dir ./hostdir            # expect: signal gone — resolved automatically (FR-006)
```

**Expected**: the signal in the middle step shows all ten anatomy parts; the baseline cites the SAME figure a
manual recomputation from `health_baseline` would show (FR-032).

## 2. Broken guarantee: two store owners (US2)

```sh
kiln workshop start --host-dir ./hostdir &     # first owner
kiln workshop start --host-dir ./hostdir       # second — refused by owner-lock.ts, unchanged
kiln health --host-dir ./hostdir               # expect: one CRITICAL, permanent signal, "two-store-owners"
kiln health snooze <signal-id> --for 1h        # expect: refused — broken-guarantee signals cannot be snoozed
kiln health ack <signal-id>                    # expect: accepted — acknowledging is allowed
```

**Expected**: `kiln record show --host-dir ./hostdir` (or equivalent) shows a `health.broken_guarantee` event that
never prunes; the second `workshop start` process still exits non-zero exactly as it did before this row (FR-043
— no behavioural change beyond the new signal/event).

## 3. Watching the watcher (US3)

```sh
kiln workshop start --host-dir ./hostdir &
PID=$!
kiln health --host-dir ./hostdir          # expect: watcher heartbeat recent
kill -9 $PID                               # simulate a crash
kiln health --host-dir ./hostdir          # expect: "unknown since <time>" for the watcher — never "healthy"
kiln workshop start --host-dir ./hostdir & # restart
kiln health --host-dir ./hostdir          # expect: a recovery report line, once
```

## 4. Diagnostic bundle (US3)

```sh
kiln health bundle --host-dir ./hostdir --out ./bundle.tar
```

**Expected**: the manifest is printed to the terminal before the file is written; `./bundle.tar` contains no
prompts, code, transcripts, or secrets (SC-005) — only what data-model.md §5 names.

## 5. Pause-only director rule (US3)

```sh
cat >> ./hostdir/kiln.config/health.yaml <<'EOF'
rules:
  - name: pause-on-repeated-model-timeout
    when: models.load-timeout
    action: pause
EOF
# trigger the models.load-timeout condition repeatedly against a real factory under ./hostdir
kiln feature state <feature>   # expect: paused at its next step boundary, attributed to the rule by name
```

**Expected**: no gate settles, skips, or reopens; no model changes; only the factory pauses, and only resumes
when a person or the rule's own later logic says so — never on the triggering condition's own clearing
(Edge Cases).

## 6. A quiet workshop behaves exactly as before (SC-007)

```sh
kiln check                 # expect: identical output to before this row, for a tree with no health.yaml
kiln health --host-dir ./fresh-hostdir   # expect: every domain "unknown" (no watcher history yet), not "healthy"
```
