// S3 Coming back's own fixture, transcribed from the already-approved static markup (tasks.md T005).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s3-coming-back"] = {
  headline: "Welcome back — here is what happened while you were away",
  subtext: "You left Friday 17:40 and are back Monday 08:12.",
  recoveryStatus: { kind: "info", glyph: "ⓘ", word: "Recovered after a crash" },
  stats: [
    { label: "In flight", value: "3 steps", detail: "were running when the machine stopped, Saturday 02:14" },
    { label: "Resumed", value: "3 steps", detail: "restarted from their last committed point at 02:16" },
    { label: "Kept waiting", value: "2 gates", detail: "stayed exactly where they were — unchanged" }
  ],
  byFactory: [
    { name: "orders-api", line: "worked 9 h 20 min", detail: "delegated passes: 0 · 4 steps done · $0.00" },
    { name: "billing", line: "worked 6 h 05 min", detail: "recovered once · 1 step redone · $1.84 cloud" },
    { name: "mobile", line: "idle", detail: "nothing started" },
    { name: "Blocked requests", line: "billing tried a cloud model on invoices/ — refused by the local-only rule. Named, not smoothed over." }
  ],
  whatNeedsYouNow: [
    { title: "Code review · billing", detail: "judged, waited longest" },
    { title: "Roadmap gate · orders-api", detail: "waiting 40 min" },
    { title: "Policy stop · billing", detail: "one step held" }
  ],
  timeline: [
    { time: "Sat 02:14", event: "Machine stopped; 3 steps in flight" },
    { time: "Sat 02:16", event: "Resumed from last committed step" },
    { time: "Sun 11:05", event: "Delegation ended in orders-api (objection)" },
    { time: "Mon 08:12", event: "You returned" }
  ]
};
