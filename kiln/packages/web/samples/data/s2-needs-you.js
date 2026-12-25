// S2 Needs you's own fixture, transcribed from the already-approved static markup (tasks.md T004).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s2-needs-you"] = {
  headline: "4 things are waiting on you",
  subtext: "Two of them are stopping a factory. The rest can wait.",
  waitingOnYou: [
    {
      statusKind: "wait", statusGlyph: "●", statusWord: "Gate",
      waited: "stops billing · waited 2 h",
      question: "Is the retry change ready to merge?",
      meta: "billing · Code review · judged: 2 findings, none blocking",
      href: "s6-gate-brief.html?f=billing"
    },
    {
      statusKind: "wait", statusGlyph: "●", statusWord: "Gate",
      waited: "stops orders-api · waited 40 min",
      question: "Which features go into version 3?",
      meta: "orders-api · Roadmap gate · checked · 6 features",
      href: "s6-gate-brief.html?f=orders-api"
    },
    {
      statusKind: "danger", statusGlyph: "✕", statusWord: "Policy stop",
      waited: "stops one step · waited 3 h",
      question: "billing asked a cloud model to read invoices/",
      meta: "Blocked by the local-only rule · allow once, or keep blocked",
      href: "s4-factory-live.html?f=billing"
    },
    {
      statusKind: "info", statusGlyph: "ⓘ", statusWord: "Question",
      waited: "waited 1 day",
      question: "Should the retry limit be a setting?",
      meta: "From the Specification step in orders-api · answer in your words",
      href: "s4-factory-live.html?f=orders-api"
    }
  ],
  suggestions: [
    {
      title: "Promote a spike to a candidate",
      body: "The swap-cost spike answered its question. Add it to the roadmap candidates, or leave it.",
      href: "s7-roadmap.html",
      linkWord: "Look at it"
    }
  ],
  worthKnowing: [
    {
      title: "Delegation ended in orders-api",
      body: "Anna objected at Documentation. The gate is back with you, waiting like any other."
    }
  ]
};
