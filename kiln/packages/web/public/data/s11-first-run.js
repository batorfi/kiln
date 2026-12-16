// S11 First run's own fixture, transcribed from the already-approved static markup (data-model.md §1).
// This screen's nav-rail is the setup wizard's own (no "Needs you"/Factories/host-memory frame elements
// exist yet pre-onboarding) — renderFrame() is still called per contracts/data-source-module.md, but it
// no-ops here since none of its target ids are present.
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s11-first-run"] = {
  found: [
    { kind: "ok", glyph: "✓", word: "present", label: "git 2.45" },
    { kind: "ok", glyph: "✓", word: "present", label: "Node 22" },
    { kind: "ok", glyph: "✓", word: "present", label: "Ollama · 2 models" },
    { kind: "danger", glyph: "✗", word: "missing", label: "Spec Kit" }
  ],
  stayLocalNote: "Nothing leaves this machine. 3 files written so far · 6 minutes in."
};
