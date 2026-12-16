// S9 Models & policy's own fixture, transcribed from the already-approved static markup (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s9-models-and-policy"] = {
  whereThingsRun: [
    { name: "orders-api", detail: "local-only · nothing leaves" },
    { name: "billing", detail: "hybrid · writer may use a cloud model, not for invoices/" },
    { name: "mobile", detail: "local-only · nothing leaves" }
  ],
  blockedCount: 3,
  roles: [
    { name: "Planner", meta: "gemma-3 · local" },
    { name: "Writer", meta: "claude · cloud (billing) / qwen3 · local" },
    { name: "Code reviewer · judge", meta: "qwen3-coder · local · strongest" },
    { name: "Verifier · judge", meta: "qwen3-coder · local · strongest" }
  ],
  policyNote: {
    pill: { kind: "danger", glyph: "✗", word: "Refused: a weaker judge" },
    text: "Judges are pinned to the strongest model."
  },
  budgets: [
    { name: "orders-api", spent: "$0.00 of $5.00", percent: 1 },
    { name: "billing", spent: "$3.20 of $10.00", percent: 32 },
    { name: "mobile", spent: "$0.00 of $5.00", percent: 1 }
  ],
  catalog: [
    { name: "gemma-3 12B", detail: "fits · 9 GB · reads images", kind: "ok", glyph: "✓", word: "checked" },
    { name: "qwen3-coder 32B", detail: "fits · 21 GB · text only", kind: "ok", glyph: "✓", word: "checked" },
    { name: "claude (cloud)", detail: "policy: hybrid only", kind: "info", glyph: "ⓘ", word: "by policy" }
  ],
  changes: [
    { time: "Oct 24 16:40", title: "billing egress rule", detail: "invoices/ blocked → blocked (unchanged), writer allowed cloud · by Zsolt" },
    { time: "Oct 23 09:10", title: "billing budget", detail: "$5.00 → $10.00 · by Zsolt" },
    { time: "Oct 20 11:02", title: "judge model", detail: "qwen3-coder pinned for both judges · by Zsolt" }
  ]
};
