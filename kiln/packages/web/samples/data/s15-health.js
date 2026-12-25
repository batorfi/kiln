// T017 (tasks.md): S15 Health's own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s15-health"] = {
  checks: [
    { kind: "ok", glyph: "✓", word: "passing", detail: "Disk space · 120 GB free" },
    { kind: "ok", glyph: "✓", word: "passing", detail: "Model server reachable · Ollama" },
    { kind: "ok", glyph: "✓", word: "passing", detail: "Git worktree clean · orders-api" },
    { kind: "wait", glyph: "●", word: "degraded", detail: "Git worktree · billing · 1 step redone on last recovery" },
    { kind: "danger", glyph: "✗", word: "failing", detail: "Secrets scanner · binary not found on PATH" }
  ],
  recoverySummary: "Last crash recovery: Saturday 02:16. 3 steps resumed from their last committed point; 2 gates stayed exactly where they were."
};
