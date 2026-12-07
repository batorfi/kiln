// The ten-part brief, as readable plain text (WEB-6, FR-027) — the ONE renderer `kiln gate brief` uses, mirroring main.ts's own `render()` for `kiln check` (never a second, divergent text format
// invented per command, research.md R10). The CLI and the browser read the exact same JSON (durable's `assembleBrief`, via the owner channel's `gate.brief` op) — this file only formats it.
interface GateBriefResult {
  headline: { gateId: string; gateKey: string; feature: string; waitingSince: number };
  briefRef: string;
  stateVersion: string;
  orientation: unknown;
  decision: unknown;
  work: unknown;
  yardstick: unknown;
  evidence: unknown;
  risks: unknown;
  provenance: unknown;
  history: unknown;
  options: unknown;
  otherActions: unknown;
}

const section = (title: string, body: unknown): string => `${title}\n${JSON.stringify(body, null, 2)}`;

export function renderBrief(b: GateBriefResult): string {
  return [
    `${b.headline.gateKey} of ${b.headline.feature} (${b.headline.gateId})`,
    `brief-ref: ${b.briefRef}`,
    `state-version: ${b.stateVersion}`,
    "",
    section("1. Orientation", b.orientation),
    section("2. The decision", b.decision),
    section("3. The work", b.work),
    section("4. The yardstick", b.yardstick),
    section("5. The evidence", b.evidence),
    section("6. Risks and open issues", b.risks),
    section("7. Provenance", b.provenance),
    section("8. History", b.history),
    section("9. The options", b.options),
    section("10. Other actions", b.otherActions),
  ].join("\n");
}
