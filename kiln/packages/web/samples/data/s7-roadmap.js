// S7 Roadmap's own fixture, transcribed from the already-approved static markup (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s7-roadmap"] = {
  breadcrumb: "orders-api › Roadmap",
  headline: "Which features do we build, in what order?",
  subtext: "Proposed version 3 · checked · compare with version 2",
  headerPill: { kind: "wait", glyph: "●", word: "Waiting for you" },
  inputs: [
    "Goal: customers can pay by invoice",
    "Must have: retry limits as a setting",
    "Constraint: no new cloud dependency",
    "Order: onboarding progress before CSV export"
  ],
  journeyCoverage: [
    { label: "J1 Decide at a gate", kind: "ok", glyph: "✓", word: "complete" },
    { label: "J3 Shape the roadmap", kind: "wait", glyph: "●", word: "partial" },
    { label: "J10 Ask the knowledge", kind: "neutral", glyph: "–", word: "deferred" }
  ],
  journeyNote: "5 checks · 1 gap shown · never blocking",
  factoryRunNote: "Profile local-only · egress none · budget $5.00 · host studio-m5 (fit: measured, 41 of 64 GB).",
  roadmapItems: [
    { title: "1 Invoice payments", tag: "from you", kind: "ok", glyph: "✓", word: "ready" },
    { title: "2 Retry limits as a setting", tag: "from your feed", kind: "ok", glyph: "✓", word: "ready" },
    { title: "3 Show progress in onboarding", tag: "from your feed", kind: "wait", glyph: "●", word: "thin" },
    { title: "4 Offline cart", tag: "from the planner", kind: "neutral", glyph: "–", word: "unknown" },
    { title: "5 Export to CSV", tag: "from the planner", kind: "ok", glyph: "✓", word: "ready" }
  ]
};
