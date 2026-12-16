// r27 (FR-024/FR-025, data-model.md §5): a local, content-free diagnostic bundle — host-level supervisor
// tables and the committed `host.*`/`workshop.*` event log only, which by construction never carry feature
// content (research.md R2/R3; a factory's own store, with its prompts/transcripts/code, is never touched here).
// `formatVersion: 1` so a later bundle shape change never needs guessing an earlier one's layout.
import { readFileSync, readdirSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { sha256Hex } from "#durable/canonical.ts";
import { readEvents, type SimpleLogEvent } from "#durable/record/simple-log.ts";
import { EVENTS_LOG_NAME } from "#workshop/registry.ts";
import type { HealthHeartbeat, HealthSignal, WorkshopStore } from "#workshop/store.ts";

const KILN_PACKAGE_JSON = new URL("../../../../package.json", import.meta.url);
/** A bounded recent window (data-model.md §5: "a bounded recent window") — never the whole log. */
const RECENT_SYSTEM_EVENTS_LIMIT = 200;

export interface DiagnosticBundle {
  formatVersion: 1;
  generatedAt: string;
  kilnVersion: string;
  host: string;
  configHashes: Record<string, string>;
  signals: HealthSignal[];
  heartbeats: HealthHeartbeat[];
  recentSystemEvents: SimpleLogEvent[];
}

function kilnVersion(): string {
  try {
    return (JSON.parse(readFileSync(KILN_PACKAGE_JSON, "utf8")) as { version?: string }).version ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** Every top-level `*.yaml` file directly in `configDir` (health.yaml, tiers.yaml, models.yaml — never a
 * role/provider file's own content, which `checkRole`'s own system prompt bodies are text a person wrote, not
 * configuration this row's "no prompts" promise should ever touch). Absent entirely when `configDir` itself
 * does not exist (no `kiln.config/` tree at all is valid — every default applies). */
function configHashes(configDir: string): Record<string, string> {
  let names: string[];
  try {
    names = readdirSync(configDir).filter((n) => n.endsWith(".yaml"));
  } catch {
    return {};
  }
  const hashes: Record<string, string> = {};
  for (const name of names) {
    try {
      hashes[name] = sha256Hex(readFileSync(join(configDir, name), "utf8"));
    } catch {
      /* a file listed by readdirSync but gone by readFileSync (a race with another process editing it): skip it, never fail the whole bundle for one file */
    }
  }
  return hashes;
}

export function buildDiagnosticBundle(hostDir: string, store: WorkshopStore, configDir: string, now: number): DiagnosticBundle {
  const events = readEvents(join(hostDir, EVENTS_LOG_NAME)).filter((e) => e.type.startsWith("host.") || e.type.startsWith("workshop."));
  return {
    formatVersion: 1,
    generatedAt: new Date(now).toISOString(),
    kilnVersion: kilnVersion(),
    host: hostname(),
    configHashes: configHashes(configDir),
    signals: [...store.listSignals(), ...store.listSignals({ state: "resolved" })],
    heartbeats: store.listHeartbeats(),
    recentSystemEvents: events.slice(-RECENT_SYSTEM_EVENTS_LIMIT),
  };
}
