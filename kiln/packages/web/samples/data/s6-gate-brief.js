// S6 Gate brief's own fixture (billing · Is the retry change ready to merge?), transcribed from the
// already-approved static markup (tasks.md T008).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s6-gate-brief"] = {
  breadcrumb: "billing › Invoice retries",
  headline: "Is the retry change ready to merge?",
  subtext: "Code review · judged · round 1 · waited 2 h · decided so far by Zsolt",
  status: { kind: "wait", glyph: "●", word: "Waiting for you" },
  runChip: "hybrid",
  gateTrack: [
    { label: "Roadmap", dotModifier: "ok", glyph: "✓" },
    { label: "Concept", dotModifier: "ok", glyph: "✓" },
    { label: "Arch.", dotModifier: "ok", glyph: "✓" },
    { label: "Exp.", dotModifier: "ok", glyph: "✓" },
    { label: "Spec", dotModifier: "ok", glyph: "✓" },
    { label: "Plan", dotModifier: "ok", glyph: "✓" },
    { label: "Build", dotModifier: "ok", glyph: "✓" },
    { label: "Review", dotModifier: "wait", glyph: "●", current: true },
    { label: "UI" },
    { label: "Verify" },
    { label: "Docs" },
    { label: "Merge" }
  ],
  decision: "Approving commits the change to the Documentation gate. It does not commit to merging. At stake if wrong: a retry limit that cannot be configured.",
  work: {
    summary: "Retry limits are now read from settings instead of a constant. 14 files changed; the default stays 3.",
    diffDel: "- const RETRY_LIMIT = 3;",
    diffAdd: "+ const limit = settings.get('retries.limit', 3);",
    diffFile: "src/retry.ts:41"
  },
  yardstick: "Specification v2 (approved 9 Oct) · Constitution 2.1.0, Principle VI · Charter pinned 0.1.0 · Knowledge: retry policy page, cited.",
  evidenceChips: [
    { kind: "wait", glyph: "●", word: "2 findings · none blocking" },
    { kind: "ok", glyph: "✓", word: "128 passed" }
  ],
  evidenceNote: "Judge: retry limit validated on save is untested in one path. Staging checkout flow could not run on this machine — shown as missing, not passed.",
  risks: "Overlap with Anna's factory on shared/config.ts · no staging evidence",
  optionsNote: "No move is selected. You decide as Zsolt.",
  provenance: "writer · cloud · billing host · steered once by you",
  history: "round 1 · delegation off · stopped: judged gate"
};
