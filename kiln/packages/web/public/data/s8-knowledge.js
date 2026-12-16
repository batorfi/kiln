// S8 Knowledge's own fixture, transcribed from the already-approved static markup (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s8-knowledge"] = {
  pages: [
    { title: "Retry policy", source: "from a person" },
    { title: "Billing module", source: "from KILN" },
    { title: "Invoice formats", source: "from a source" },
    { title: "Idempotency keys", source: "from a person" },
    { title: "Checkout flow", source: "from KILN" }
  ],
  pageTags: [
    { kind: "wait", glyph: "●", word: "2 stale" },
    { kind: "danger", glyph: "✗", word: "1 contradicted" }
  ],
  openPage: {
    title: "Retry policy",
    source: "from a person",
    body: "Payments retry up to three times with exponential backoff. The limit is read from settings; the default is 3. Invoice payments never retry on a declined card.",
    citations: ["Cited at src/retry.ts:41", "commit c322d12", "Specification v2"],
    snippetFile: "src/retry.ts:41",
    snippetCode: "const limit = settings.get('retries.limit', 3)",
    footnote: "Context for steps — never an authority."
  },
  answer: {
    text: "Three, by default: the limit lives in settings (retry policy, citation 1) and defaults to 3 (citation 2).",
    links: ["[1] Retry policy", "[2] src/retry.ts:41"],
    pill: { kind: "info", glyph: "ⓘ", word: "Draft by a step" }
  },
  findings: [
    { label: "Checkout flow — stale" },
    { label: "Idempotency keys — orphaned" },
    { label: "Retry policy vs spec — contradicted" }
  ]
};
