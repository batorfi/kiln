// tasks.md: S19 Feed's own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s19-feed"] = {
  headline: "4 things you fed are sorted and waiting for your say",
  filters: [
    { label: "All", count: 11, pressed: false },
    { label: "Waiting for you", count: 4, pressed: true },
    { label: "Kept as notes", count: 5, pressed: false },
    { label: "Done", count: 2, pressed: false }
  ],
  items: [
    {
      icon: "IMG",
      title: "The checkout page loses the cart when switching from card to invoice",
      meta: "shot + link + ticket · today 14:12",
      proposals: [
        { text: "Feature candidate · orders-api", href: "#" },
        { text: "Knowledge page", href: "#" },
        { text: "Keep as note", href: "#" }
      ],
      statusKind: "wait", statusGlyph: "●", statusWord: "Waiting for you",
      openHref: "s6-gate-brief.html"
    },
    {
      icon: "NOTE",
      title: "Retry limits should be a setting, not a constant",
      meta: "note · yesterday 17:40",
      proposals: [
        { text: "Roadmap input", href: "#" },
        { text: "Knowledge page", href: "#" }
      ],
      statusKind: "wait", statusGlyph: "●", statusWord: "Waiting for you",
      openHref: "#"
    },
    {
      icon: "FILE",
      title: "legacy-export-spec.pdf",
      meta: "file · 3 days ago",
      proposals: [
        { text: "Knowledge page · cited from the spec", href: "#" },
        { text: "Evidence for BILL-440", href: "#" }
      ],
      statusKind: "wait", statusGlyph: "●", statusWord: "Waiting for you",
      openHref: "#"
    },
    {
      icon: "NOTE",
      title: "“We should stop shipping on Fridays”",
      meta: "note · Sunday",
      proposals: [
        { text: "Suggestion to the constitution (you decide the wording)", href: "#" },
        { text: "Keep as note", href: "#" }
      ],
      statusKind: "wait", statusGlyph: "●", statusWord: "Waiting for you",
      openHref: "#"
    },
    {
      icon: "LINK",
      title: "Article on idempotency keys",
      meta: "link · 2 days ago",
      proposals: [
        { text: "Saved in your notebook · you chose this", muted: true }
      ],
      statusKind: "neutral", statusGlyph: "●", statusWord: "Kept as a note",
      openHref: "#"
    },
    {
      icon: "REC",
      title: "Voice note: onboarding screens should show progress",
      meta: "voice · last week",
      proposals: [
        { text: "Became roadmap input in orders-api v3", muted: true }
      ],
      statusKind: "ok", statusGlyph: "●", statusWord: "Done",
      openHref: "#"
    }
  ]
};
