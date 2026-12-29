// `kiln init`'s own first-roadmap step (r28, SETUP-7, US4, FR-070…074): the pure, no-factory parts live here
// — everything that actually schedules a real planner unit or opens gate0 lives in `cli/src/roadmap-draft.ts`
// instead (the SAME `cli`/`server` asymmetry `server/setup/knowledge.ts` already documents for `cli/src/
// knowledge-ingest.ts`, since `createRealWorkers`/`openFactory`'s full real lane/workers wiring is a
// `cli`-level construct `server` cannot reach, checks/boundaries.json).
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PROGRAM } from "#record/release.ts";

/** FR-074: a committed, scripted walk (`tests/tools/make-demo-factory.ts`'s own output — a real, checked walk
 * through all 12 gates to Merge, decided by the clearly demo-labeled `"human@demo"`, never a real person's
 * own identity) copied as a single, one-off, recorded download — read-only, since nothing here ever opens
 * this store for a live owner to write into (`kiln gate brief`/`kiln record show` both read it directly). */
const DEMO_FACTORY_FIXTURE = join(PROGRAM, "kiln/fixtures/stores/demo-factory/factory.sqlite");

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
