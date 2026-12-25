// S5 Feature record's own fixture (billing · Invoice retries), transcribed from the already-approved
// static markup (tasks.md T007).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s5-feature-record"] = {
  factoryName: "billing",
  headline: "Invoice retries — merged 21 October",
  subtext: "Rebuilt from the record alone. Every decision names who made it.",
  status: { kind: "ok", glyph: "✓", word: "Merged" },
  runChip: "hybrid",
  totals: [
    { value: "2 d 3 h", label: "from admission to merge" },
    { value: "14 h 40 min", label: "machine time · 22 swaps" },
    { value: "$3.20", label: "of $10.00 budget" },
    { value: "5 h 05 min", label: "waiting on humans" }
  ],
  gates: [
    { name: "Roadmap", decider: "Zsolt", statusKind: "ok", statusGlyph: "✓", statusWord: "Decided by a human", detail: "admitted version 2, feature 3 of 5" },
    { name: "Architecture", decider: "Zsolt", statusKind: "ok", statusGlyph: "✓", statusWord: "Decided by a human", detail: "approved after 1 revise: “keep retries in one module”" },
    { name: "Specification", decider: "Delegation (Zsolt)", statusKind: "delegated", statusGlyph: "◆", statusWord: "Passed under delegation", detail: "armed Tue 09:12; no objection" },
    { name: "Implementation", decider: "Zsolt", statusKind: "ok", statusGlyph: "✓", statusWord: "Decided by a human", detail: "approved" },
    { name: "Code review", decider: "Zsolt", statusKind: "ok", statusGlyph: "✓", statusWord: "Decided by a human", detail: "2 rounds; objection: “limit not a setting” → fixed" },
    { name: "UI review", decider: "Not applicable", statusKind: "neutral", statusGlyph: "–", statusWord: "Not applicable", detail: "no interface change recorded" }
  ],
  leftMachine: [
    { time: "11:20", detail: "writer · cloud model · 2 KB · rule hybrid-1" },
    { time: "11:52", detail: "writer · cloud model · 3 KB · rule hybrid-1" },
    { time: "14:03", detail: "request blocked by local-only rule" }
  ],
  secretsNote: "Secrets scan: clean",
  blockedNote: "1 request blocked by policy",
  steps: [
    { name: "Planner", detail: "local · gemma-3 · 3 steps · 12 min" },
    { name: "Writer", detail: "cloud · claude · 9 steps · 4 h 10 min" },
    { name: "Code reviewer", detail: "local · qwen3 · judge · strongest model" },
    { name: "Verifier", detail: "local · qwen3 · judge · strongest model" }
  ],
  judgeNote: "Judges ran on a different family than the author."
};
