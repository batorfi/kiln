// S10 Team space's own fixture, transcribed from the already-approved static markup (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s10-team-space"] = {
  headerPills: [
    { kind: "ok", glyph: "✓", word: "Synced" },
    { kind: "ok", glyph: "✓", word: "All signatures valid" }
  ],
  workshops: [
    { name: "Zsolt", factories: "orders-api, billing", host: "host studio-m5" },
    { name: "Anna", factories: "payments, mobile", host: "host annas-mini" },
    { name: "Bence", factories: "docs-site", host: "host gpu-01" }
  ],
  teamRoadmap: [
    { title: "Invoice payments", tag: "Zsolt · in Code review", kind: "info", glyph: "ⓘ", word: "Active" },
    { title: "Offline cart", tag: "Anna · claimed", kind: "neutral", glyph: "–", word: "Claimed" },
    { title: "Docs search", tag: "Bence · merged", kind: "ok", glyph: "✓", word: "Merged" }
  ],
  proposal: {
    title: "Proposed change: add “Export to CSV” — signed by Anna, Bence",
    note: "1 of 2 needed · your signature makes the quorum"
  },
  requestsNote: "Anna asks your opinion on the retry settings design. Your answer is her evidence — never a decision for her.",
  published: [
    "Bence published a feature story: Docs search.",
    "Anna published her gate record for payments."
  ],
  teamRulesNote: "Merge needs one other approval · policy floor: local-only for secrets · protected paths include the constitution, charter and design system — changes by pull request, approved by their named owners.",
  claims: [
    { path: "src/payments/**", owner: "Anna · advisory", kind: "neutral", glyph: "–", word: "Advisory" },
    { path: "shared/config.ts", owner: "Zsolt and Anna · overlap", kind: "wait", glyph: "●", word: "Overlap" },
    { path: "db/migrations/**", owner: "protected · exclusive to Zsolt", kind: "info", glyph: "ⓘ", word: "Protected" }
  ]
};
