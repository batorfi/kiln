// r27 (checks/boundaries.json: `cli` may not import `workshop` directly — only `server` may): the one
// pass-through `kiln health`'s own CLI command needs to read/write the workshop's health store offline,
// whether or not `kiln workshop start` is running (research.md R7). A thin re-export, nothing more — every
// real method lives in `workshop/src/store.ts`/`health-telemetry.ts`.
export { BrokenGuaranteeNeverSnoozed, WorkshopStore, type HealthSignal, type RaiseSignalInput } from "#workshop/store.ts";
export { acknowledgeSignal, raiseSignal, resolveSignal, snoozeSignal, writeHeartbeat } from "#workshop/health-telemetry.ts";
