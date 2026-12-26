# Data: Observability in full

| Thing | Where | Fields |
|---|---|---|
| `unit.settled` (extended) | the factory's record | optional `role`, `model`, `verdict` (approve, objection), `findings` (number) |
| `server.started` (now written) | the factory's record | as in the catalog |
| `model.request-settled` (extended) | the workshop's events | optional `unit`, `ms` |
| `trace.settings-changed` (new) | the workshop's events | `factory`, `export` (on, off), `port`, `keepDays`, by whom |
| Tools of a feature | `traces/<factory>/<feature>.jsonl` in the workshop's folder | `unit`, `tool`, `at`, `ms`, `failed` |
| Export setting and cursor | `traces/export.json` in the workshop's folder | per factory: `on`, `port`, `by`, `at`, `sentTo` (entry) |

**Worked out, never stored**: journey, measure, case, moment, trace.

- **Journey**: per gate its rounds (move, by, target, note, begin, end) and three times: `worked`, `waited`, `neither`, of which `off` when KILN did not run. The three add up to the whole.
- **Measure**: `id`, `name`, `means`, `since`, `leftOut` with reasons, and groups. A group has its cases, and exactly one form: `list` (under 5), `rate` (5 to 19), `full` (20 and more). The form is decided in one function, on the server, so that a page never gets a rate that it must not show.
- **Case**: factory, feature, entry number, value. `by` is "you" or "a colleague".
- **Moment**: factory and entry number.
- **Part of a trace**: number, parent, kind, name, begin, end, and for a request model, place, tokens, cost.
