# Contract: First run — `kiln doctor`, `kiln init`, the setup listener's own routes, and the events it commits

## `kiln doctor` (also run as part of `kiln init`'s own step 1)

```sh
$ kiln doctor
PASS  hardware — 64 GB memory, Apple M3 Max (measured: up to 3 factories, judge up to 70B-class, concurrency 2)
PASS  ollama — 0.6.2
PASS  git — 2.45.0
PASS  node — v22.19.0
PASS  specify — 1.0.6 (uv 0.5.1, python 3.12.4)
PASS  network — reachable
note: local-only host — ollama cloud features checked: off
```

A failing, blocking check (git or Node absent or below range):

```sh
$ kiln doctor
FAIL  node — not found. Install Node 22.19+ or 24.1+: https://nodejs.org
...
$ kiln init
setup cannot continue past "the machine" until this is fixed. Run `kiln doctor` again once it's installed.
```

`--json` emits the same `checks`/`recommendation` shape as `data-model.md` §2, for the browser listener's own `GET /api/machine` route below to reuse directly rather than re-parsing text output.

## `kiln init` (terminal path)

```sh
$ kiln init --no-browser
Step 1 of 6 — the machine
  [... kiln doctor's own report ...]
  Continue? [Y/n]

Step 2 of 6 — models
  Found installed: llama3.1:70b, qwen2.5-coder:32b
  Recommended for this hardware: llama3.1:70b (judge), qwen2.5-coder:32b (work)
  Pick local-only or remote-capable? [local-only]
  ...
```

Resuming after an interruption:

```sh
$ kiln init --no-browser
Resuming — the machine and models are already done.
Step 3 of 6 — workshop and storage
  ...
```

Rerunning one step on demand:

```sh
$ kiln init --step models --no-browser
Re-running "models". Current bindings: judge=llama3.1:70b, work=qwen2.5-coder:32b. Change? [y/N]
```

## `kiln init` (browser path)

```sh
$ kiln init
Setup is open at http://127.0.0.1:4873/?secret=9f2a... (loopback only, one-time secret)
```

The listener (`server/setup/listener.ts`) serves:

| Route | Method | Auth | Returns |
|---|---|---|---|
| `/` | GET | secret (query, then cookie — same convention as `kiln owner`'s own listener) | the current step's own HTML view (`s11-first-run.html` for step 4, a sibling file for every other step) |
| `/data/s11-*.js` | GET | cookie (set on first successful request, per r58's own fix) | real setup state, in the exact shape the existing mock fixtures already use — `window.KILN_FIXTURES["s11-first-run"] = { found: [...], stayLocalNote: "..." }` becomes a real value, not a committed fixture |
| `/api/machine` | GET | secret/cookie | `MachineReport` (data-model.md §2), same shape `kiln doctor --json` emits |
| `/api/step/:name` | POST | secret/cookie | applies that step's own submitted choice (e.g. `{profile: "local-only"}` for step 4), returns the updated `SetupState` entry for that step |
| `/api/step/:name/back` | POST | secret/cookie | moves the wizard's own "current step" pointer back one, writes nothing |

No route here is a new authentication mechanism — every one dispatches through the same `checkRequest`/`startWebServer` pair `kiln owner`'s own front door already uses (research.md R2); a request missing the secret and the cookie gets the identical `403` an unknown `kiln owner` route already returns today.

## Events this row commits

```json
{"type": "setup.step-completed", "step": "machine", "choicesRef": "setup/machine", "choicesDigest": "sha256:…"}
{"type": "setup.step-completed", "step": "models", "choicesRef": "setup/models", "choicesDigest": "sha256:…"}
{"type": "model.checked", "modelId": "llama3.1:70b", "capabilities": ["tool-calling", "context-size"], "ok": true}
{"type": "factory.created", "factoryId": "my-app", "profile": "local-only"}
{"type": "speckit.adopted", "specifyVersion": "1.0.6", "integration": "pi", "templateChanges": []}
{"type": "constitution.approved", "approvedBy": "zsolt", "origin": "drafted", "version": "1.0.0"}
{"type": "charter.approved", "approvedBy": "zsolt", "origin": "discovered-confirmed", "version": "1.0.0"}
{"type": "design-system.approved", "approvedBy": "zsolt", "origin": "drafted", "version": "1.0.0"}
{"type": "wiki.ingest_completed", "sourcesTicked": ["README.md", "docs/"], "pagesProduced": ["index.md", "overview.md"]}
{"type": "setup.step-completed", "step": "first_roadmap", "choicesRef": "setup/first_roadmap", "choicesDigest": "sha256:…"}
```

Found during implementation: this row's own first-run.md §13 quotes `setup.step_completed` with an underscore and a plain, embedded `choices` object — neither survives contact with the real catalog. `catalog.test.ts`'s own naming rule refuses the underscore (the same divergence `team.ts` already found for `team.roadmap_vote`), so the real, committed name is hyphenated: `setup.step-completed`. And every other event already keeps free-form text out of the permanently-replayed record via a `contentPair` (a `{field}Ref`/`{field}Digest` pair, R5/FR-006) — `choices` follows the same discipline rather than being the one exception, so a step's own real choices live in exactly one place (`kiln.config/setup.yaml`), never duplicated into the event itself.

`setup.step-completed`, `speckit.adopted`, `speckit.initialized`, and `constitution.approved` are new catalog entries (`contracts/src/events/catalog/setup.ts`). `charter.approved`/`charter.amended`/`design-system.approved`/`design-system.amended` already exist in `contracts/src/events/catalog/experience.ts` as `emitted: false` placeholders — the lines above are their first real commit sites, flipping that flag to `true`. `model.checked`, `factory.created`, and `wiki.ingest_completed` already exist and already have real commit sites elsewhere (`kiln check model`, workshop registration, the knowledge package's own ingest) — this row's own new call sites use them exactly as they already are, never a parallel event for the same fact.

Per `research.md` R8 (and its own "found during implementation" correction): `setup.step-completed` is a workshop-lifecycle fact for all seven steps alike, committed through `durable/record/simple-log.ts`'s own `appendEvent` (the SAME mechanism `team.*` events already use) — never a factory's own `openAdminWriter`. For `machine` and `models` this commits the moment the workshop's own directory exists (end of step 3, workshop and storage) — not before, since nothing exists to append to before that — but naming the real choices made during those two earlier steps, held until then in `kiln.config/setup.yaml` (data-model.md §1). Every other new type above (`speckit.*`, `constitution.approved`, and the `charter.*`/`design-system.*` flips) is about one specific factory, not the workshop as a whole, so each commits through that factory's own `openAdminWriter` instead, exactly like `model.checked`/`factory.created` already do.
