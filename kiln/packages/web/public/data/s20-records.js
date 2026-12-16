// tasks.md: S20 Records' own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s20-records"] = {
  records: [
    { name: "Invoice retries", factory: "billing", outcomeKind: "ok", outcomeGlyph: "✓", outcomeWord: "merged", merged: "21 October", deciders: "Zsolt", href: "s5-feature-record.html" },
    { name: "Checkout retry limit", factory: "orders-api", outcomeKind: "ok", outcomeGlyph: "✓", outcomeWord: "merged", merged: "19 October", deciders: "Zsolt, Anna", href: "s5-feature-record.html" },
    { name: "Legacy PDF export", factory: "orders-api", outcomeKind: "danger", outcomeGlyph: "✗", outcomeWord: "dropped", merged: "14 October", deciders: "Zsolt", href: "s5-feature-record.html" },
    { name: "Idempotency keys", factory: "mobile", outcomeKind: "ok", outcomeGlyph: "✓", outcomeWord: "merged", merged: "8 October", deciders: "Anna", href: "s5-feature-record.html" }
  ]
};
