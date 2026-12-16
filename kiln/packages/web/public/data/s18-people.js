// tasks.md: S18 People's own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s18-people"] = {
  people: [
    { name: "Zsolt", factories: "orders-api, billing", host: "studio-m5", role: "Owner" },
    { name: "Anna", factories: "payments, mobile", host: "annas-mini", role: "Member" },
    { name: "Bence", factories: "docs-site", host: "gpu-01", role: "Member" }
  ],
  detail: {
    name: "Zsolt",
    rows: [
      { label: "Factories", meta: "orders-api, billing" },
      { label: "Host", meta: "studio-m5" },
      { label: "Role", meta: "Owner · can change team rules" }
    ]
  }
};
