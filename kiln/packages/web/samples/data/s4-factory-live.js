// S4 Factory live's own fixture (orders-api state), transcribed from the already-approved static
// markup (tasks.md T006). Query-string variants (?f=billing, ?f=mobile) are out of scope for this
// row — FR-007 forbids routing logic; this fixture covers the single state currently rendered.
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s4-factory-live"] = {
  breadcrumb: "orders-api › Retry limits as a setting",
  headline: "Verifier is checking the feature against the specification",
  subtext: "Nothing needs you here. You will be asked at Documentation.",
  status: { kind: "info", glyph: "ⓘ", word: "Working" },
  runChip: "local-only",
  gateTrack: [
    { label: "Roadmap", state: "ok" },
    { label: "Concept", state: "ok" },
    { label: "Arch.", state: "ok" },
    { label: "Exp.", state: "ok" },
    { label: "Spec", state: "ok" },
    { label: "Plan", state: "ok" },
    { label: "Build", state: "ok" },
    { label: "Review", state: "current" },
    { label: "UI", state: "pending" },
    { label: "Verify", state: "pending" },
    { label: "Docs", state: "pending" },
    { label: "Merge", state: "pending" }
  ],
  runningStep: {
    name: "Verifier",
    model: "local model · gemma-3",
    lane: "lane held",
    log: [
      { time: "14:02", text: "read specs/012/spec.md and the diff (14 files)" },
      { time: "14:03", text: "ran the test suite: 128 passed, 0 failed" },
      { time: "14:05", text: "checked requirement R3 against tests/retry.test.ts" }
    ],
    terminal: [
      { variant: "prompt", text: "$ kiln verify --requirement R3" },
      { variant: "ok", text: "R3 retry limit comes from settings … pass" },
      { variant: "plain", text: "R4 limit validated on save … running" },
      { variant: "muted", text: "R5 limit change is recorded … waiting" }
    ]
  },
  delegation: {
    title: "Not armed",
    note: "Arm it at a gate if you want to; any objection ends it."
  },
  upNext: {
    title: "Documentation gate",
    note: "Stops for you. No model swap needed — the writer is already resident."
  },
  bigStats: [
    { value: "3 h 10 min", label: "machine time" },
    { value: "4", label: "model swaps" },
    { value: "$0.00", label: "spend of $5.00 budget" },
    { value: "0", label: "requests left the machine" }
  ]
};
