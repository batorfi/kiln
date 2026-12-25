// T003 (tasks.md): S1 Workshop overview's own fixture, transcribed from the already-approved static
// markup (data-model.md §1) — does not touch index.html (research.md R1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s1-workshop-overview"] = {
  headline: "3 decisions are waiting for you",
  subtext: "Nothing is wrong. orders-api and billing are stopped at gates; mobile has not started.",
  needsYouNow: [
    {
      waited: "waited 40 min",
      question: "Which features go into version 3?",
      meta: "Roadmap gate · orders-api",
      chips: ["version 3 · 6 features", "checked"],
      briefHref: "s6-gate-brief.html?f=orders-api"
    },
    {
      waited: "waited 2 h",
      question: "Is the retry change ready to merge?",
      meta: "Code review · billing · judged",
      chips: ["judge: 2 findings, none blocking", "128 tests passed"],
      briefHref: "s6-gate-brief.html?f=billing"
    },
    {
      waited: "waited 1 day",
      question: "Is this the right structure for offline sync?",
      meta: "Architecture · mobile · judged",
      chips: ["judge: 1 blocking finding"],
      briefHref: "s6-gate-brief.html?f=mobile"
    }
  ],
  whileAway: [
    { title: "Recovered after a crash", detail: "billing resumed 14 min ago at the last committed step" },
    { title: "Delegation stopped", detail: "Anna objected at Documentation in orders-api" },
    { title: "Overlap found", detail: "shared/config.ts touched by Anna's factory and yours" },
    { title: "Blocked by policy", detail: "a request to a cloud model was refused for billing" }
  ],
  factories: [
    {
      name: "orders-api", statusKind: "info", statusGlyph: "ⓘ", statusWord: "Working",
      headline: "Retry limits as a setting", meta: "local-only · Roadmap v3 · 2 of 6 done",
      dots: ["done", "done", "done", "done", "done", "current", "waiting", "", "", "", ""],
      footer: "Today: 3 h 10 min machine time · 4 swaps"
    },
    {
      name: "billing", statusKind: "wait", statusGlyph: "●", statusWord: "Waiting for you",
      headline: "Invoice retries", meta: "hybrid · Roadmap v2 · 4 of 5 done",
      dots: ["done", "done", "done", "done", "done", "done", "waiting", "", "", "", ""],
      footer: "Today: 3 h 10 min machine time · 4 swaps"
    },
    {
      name: "mobile", statusKind: "neutral", statusGlyph: "–", statusWord: "New",
      headline: "No feature admitted yet", meta: "local-only · no roadmap yet",
      dots: ["", "", "", "", "", "", "", "", "", "", ""],
      footer: "Today: 3 h 10 min machine time · 4 swaps"
    }
  ]
};
