# Quickstart: validating r26 end to end

Prerequisites: a factory with `kiln.config/agents/` already populated (r17) and at least one merged feature to
replay against. No second factory or workshop supervisor is required — this row is entirely single-factory
scoped except where it reuses r25's own `kiln.host/` for try-run records.

## 1. A factory with no added gates or flow files is unchanged (FR-062, SC-005)

```sh
kiln check flow
kiln feature admit ...   # anything that already worked before r26
```
Expect: identical output and behaviour to before this row shipped — no `kiln.config/gates/` or `kiln.config/
flows/` directory is required to exist.

## 2. An added gate is checked and refused when it breaks a rule (US1, FR-001-005, FR-010-016, SC-001)

```sh
mkdir -p kiln.config/gates kiln.config/flows
cat > kiln.config/gates/license-check.md <<'EOF'
---
id: license-check
name: Licence check
question: Does every new dependency carry a licence this project accepts?
phase: release
after: 7-verification
author: licence-scanner
moves:
  approve: { label: "Clear" }
  reject: { label: "Blocked" }
delegable: never
version: 1
---
Scan new dependencies against the approved licence list.
EOF
cat > kiln.config/flows/standard-plus-license.yaml <<'EOF'
extends: standard
add: [license-check]
version: 1
EOF
kiln check flow
```
Expect: `PASS flow`, now examining 13 gates for this flow. Then edit the gate file to set `delegable: never` →
`armsTail: true` by hand (an illegal field for an added gate) and re-run: expect `FAIL`, naming
`flow-arming-added-gate` for `license-check`.

## 3. A feature is proposed and pinned to the custom flow (US2, FR-020-023, SC-002)

```sh
kiln feature admit --factory default --paths "package.json" --flow standard-plus-license
kiln feature state --feature <key>
```
Expect: the Roadmap gate's own proposal names `standard-plus-license` as a reason-carrying option; once decided,
every later `kiln feature state` call for that feature shows the SAME `FlowRef` (`custom`, `standard-plus-
license`, version 1) regardless of any later edit to the flow file.

## 4. A team-required gate cannot be dropped (US1, FR-003, FR-014, SC-001)

```sh
# edit kiln.config/gates/license-check.md: add `team_required: { paths: ["package.json"] }`
cat > kiln.config/flows/no-license.yaml <<'EOF'
extends: standard
version: 1
EOF
kiln check flow
```
Expect: `PASS` for `no-license` alone (it adds nothing, so it has nothing to be missing), but admitting a feature
touching `package.json` under `no-license` while `license-check` is `team_required` for that path fails at
proposal time, naming `flow-required-gate-missing` — the feature cannot be pinned to a flow that drops it.

## 5. A judge version needs a try-run before it applies (US3, FR-030-035, SC-003)

```sh
# bump kiln.config/agents/security-critic.md's own version with new instructions
kiln check config --apply
```
Expect: refused, naming the missing try-run for `security-critic`'s new version (`security-critic` is a judge
role; a producer role's own version bump would apply immediately with no such check).

```sh
kiln gates try threat-model --on <a-past-feature-key>
kiln check config --apply
```
Expect: the try-run's brief is printed (the same ten-part shape a real gate brief has); the second `--apply`
now succeeds, and `<a-past-feature-key>`'s own record shows zero new events (SC-004).

## 6. The Agents screen shows roles, versions, and a try-run control (US4, FR-040-044, SC-006)

Open the web front door's single page; from the workshop overview, open "Agents." Expect every configured role
listed with its current version and tier; opening `security-critic` shows every prior version, each marked
whether a try-run exists for it; launching a try-run from there against the same past feature produces the same
brief step 5's CLI command did.
