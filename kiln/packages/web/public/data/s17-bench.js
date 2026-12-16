// tasks.md: S17 Bench's own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s17-bench"] = {
  experiments: [
    { name: "Judge model swap", role: "Code reviewer", candidates: "qwen3-coder vs qwen3-32b", statusKind: "ok", statusGlyph: "✓", statusWord: "decided" },
    { name: "Writer prompt v6", role: "Writer", candidates: "v5 vs v6", statusKind: "info", statusGlyph: "ⓘ", statusWord: "running" },
    { name: "Planner on gemma-3 vs qwen3", role: "Planner", candidates: "gemma-3 vs qwen3", statusKind: "neutral", statusGlyph: "–", statusWord: "queued" }
  ],
  detail: {
    name: "Judge model swap",
    statusLabel: "decided",
    summary: "20 past code reviews replayed against both candidates. qwen3-coder agreed with the human decision in 19 of 20; qwen3-32b in 15 of 20.",
    rows: [
      { label: "Candidates", meta: "qwen3-coder 32B vs qwen3 32B (general)" },
      { label: "Agreement with human", meta: "19/20 vs 15/20" },
      { label: "Decision", meta: "qwen3-coder pinned for both judges · by Zsolt" }
    ],
    sideNotePrefix: "Recorded as the Oct 20 change in ",
    sideNoteLinkText: "Models & policy",
    sideNoteHref: "s9-models-and-policy.html"
  }
};
