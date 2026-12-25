// T015 (tasks.md): S13 Flows' own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s13-flows"] = {
  flows: [
    { name: "Full flow", gateCount: 12, appliesWhen: "touches the interface", kind: "built-in" },
    { name: "No-UI flow", gateCount: 10, appliesWhen: "no interface change", kind: "built-in" },
    { name: "Hotfix flow", gateCount: 5, appliesWhen: "patch to a merged feature", kind: "built-in" },
    { name: "Docs-only flow", gateCount: 3, appliesWhen: "touches only docs/", kind: "custom · orders-api" }
  ],
  detail: {
    name: "No-UI flow",
    description: "Used when a change has no interface change recorded. UI review is skipped and shown as Not applicable — never hidden.",
    gates: [
      { label: "Roadmap", state: "ok" },
      { label: "Concept", state: "ok" },
      { label: "Arch.", state: "ok" },
      { label: "Spec", state: "ok" },
      { label: "Plan", state: "ok" },
      { label: "Build", state: "ok" },
      { label: "Review", state: "ok" },
      { label: "UI (n/a)", state: "na" },
      { label: "Verify", state: "pending" },
      { label: "Merge", state: "pending" }
    ]
  }
};
