# Trying it

1. `cd kiln && node --test packages/server/tests/journey.test.ts packages/server/tests/insights.test.ts`: numbers against those worked out by hand; every measure with 0, 4, 5, 19 and 20 cases.
2. `packages/server/tests/past.test.ts`: a played factory; each entry then and now.
3. `packages/server/tests/trace.test.ts` and `trace-export.test.ts`: known steps, requests and tools, also with a stop; a played collector, a slow one and none.
4. `packages/cli/tests/observability-content.test.ts`: planted phrases and names appear nowhere.
5. In the browser: `/insights`, a feature's *Journey* and *Trace*, `/f/<factory>/record`, *Flows* under Models & policy.
6. In the terminal: `kiln feature journey`, `kiln feature trace`, `kiln insights`, `kiln record at`, `kiln record why`, `kiln flow list`, `kiln trace export`.
