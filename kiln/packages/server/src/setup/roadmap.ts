// `kiln init`'s own first-roadmap step (r28, SETUP-7, US4, FR-070…074): the pure, no-factory parts live here
// — everything that actually schedules a real planner unit or opens gate0 lives in `cli/src/roadmap-draft.ts`
// instead (the SAME `cli`/`server` asymmetry `server/setup/knowledge.ts` already documents for `cli/src/
// knowledge-ingest.ts`, since `createRealWorkers`/`openFactory`'s full real lane/workers wiring is a
// `cli`-level construct `server` cannot reach, checks/boundaries.json).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Found during implementation: nothing before this row ever writes a `planner` role file for a NEW
 * factory — `config-roster.ts`'s own `entryFor` throws `UnknownRoleError` ("needs both agents/planner.md and
 * a tiers.yaml binding") for ANY role with no `agents/<role>.md` file at all, REGARDLESS of its own `kind:
 * "planner"`/`"keeper"` tier-binding exemption (that exemption is for the TIER, never the role file itself,
 * data-model.md §2's own "a name without one is refused") — this is the one place `kiln init` first needs a
 * planner role to exist, so it is the one place that writes it (research.md R13, the SAME discovery
 * `ensureKeeperRole` already made for the keeper role in US3). No existing `agents/planner.md` precedent
 * exists anywhere in this repository's own self-hosting `kiln.config/` to copy verbatim (unlike keeper's
 * own); authored fresh, modeled on `knowledge.ts`'s own keeper template's structure and conventions. */
const PLANNER_ROLE_TEMPLATE = `---
role: planner
kind: planner
tools: [read-file]
judges_gate: null
version: 1
---
You are the KILN planner. Your only tool is named exactly \`read-file\` — hyphenated, never \`read_file\` or any
other spelling — there is no shell, no directory listing, and no other tool of any kind. You read whatever
inputs your own task names (a roadmap brief, a goal, a request to find this repository's own open issues and
TODOs) with that one tool, then reply with a single, plain JSON message and nothing else — no other text
before or after it.

For drafting the first roadmap: reply with exactly \`{"features":[{"title":string,"readinessNote":string,
"answeredInputs":string[]},...]}\`, naming 2 to 4 features, each citing (in its own \`answeredInputs\`) which of
its own inputs it answers. You never decide anything for a person — you only propose; the engineer edits,
reorders, pins, or asks for an alternative before anything is final.
`;

/** Idempotent: a `configDir` that already declares a `planner` role (a resumed `kiln init`'s own earlier
 * write) is left untouched — the SAME convention `ensureKeeperRole` already follows. */
export function ensurePlannerRole(configDir: string): void {
  const path = join(configDir, "agents", "planner.md");
  if (existsSync(path)) return;
  mkdirSync(join(configDir, "agents"), { recursive: true });
  writeFileSync(path, PLANNER_ROLE_TEMPLATE, "utf8");
}

/** FR-074: a committed, scripted walk (`tests/tools/make-demo-factory.ts`'s own output — a real, checked walk
 * through all 12 gates to Merge, decided by the clearly demo-labeled `"human@demo"`, never a real person's
 * own identity) copied as a single, one-off, recorded download — read-only, since nothing here ever opens
 * this store for a live owner to write into (`kiln gate brief`/`kiln record show` both read it directly). */
const DEMO_FACTORY_FIXTURE = new URL("../../../../fixtures/stores/demo-factory/factory.sqlite", import.meta.url).pathname;

export interface DemoFactoryDownload {
  storePath: string;
}

/** Idempotent: downloading twice into the SAME `destDir` just overwrites the same bytes (FR-074's own "a
 * single... download" is about the ACT being recorded once by the caller — `init-commands.ts`'s own
 * `setup.yaml`/"done" step discipline — never a second, independently-tracked copy-count here). */
export function downloadDemoFactory(destDir: string): DemoFactoryDownload {
  mkdirSync(destDir, { recursive: true });
  const storePath = join(destDir, "factory.sqlite");
  copyFileSync(DEMO_FACTORY_FIXTURE, storePath);
  return { storePath };
}
