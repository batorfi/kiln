// T018 (tasks.md): S16 Insights' own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s16-insights"] = {
  measurements: [
    { name: "Time to merge", thisMonth: "2 d 3 h", lastMonth: "2 d 14 h", trend: "faster" },
    { name: "Gate rounds per feature", thisMonth: "1.6", lastMonth: "1.9", trend: "fewer" },
    { name: "Waiting on humans", thisMonth: "5 h 05 min", lastMonth: "6 h 40 min", trend: "less" },
    { name: "Cloud spend", thisMonth: "$3.20", lastMonth: "$5.80", trend: "lower" }
  ],
  weeklyBars: [
    { label: "W1", heightPct: 70 },
    { label: "W2", heightPct: 85 },
    { label: "W3", heightPct: 55 },
    { label: "W4", heightPct: 40 }
  ]
};
