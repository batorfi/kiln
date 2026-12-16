// T014 (tasks.md): S12 Agents' own fixture, transcribed from the already-approved static markup
// (data-model.model §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s12-agents"] = {
  roles: [
    { role: "Planner", prompt: "planner.v3.md", model: "gemma-3", kind: "local" },
    { role: "Writer", prompt: "writer.v5.md", model: "claude / qwen3", kind: "cloud (billing) / local" },
    { role: "Code reviewer", prompt: "judge.v2.md", model: "qwen3-coder", kind: "local · strongest" },
    { role: "Verifier", prompt: "judge.v2.md", model: "qwen3-coder", kind: "local · strongest" },
    { role: "Documentation writer", prompt: "docs.v1.md", model: "gemma-3", kind: "local" }
  ],
  detail: {
    eyebrow: "Code reviewer · judge",
    title: "Code reviewer",
    description: "Reads the diff against the specification and the yardstick, runs the test suite, and files findings by severity. Never decides the gate.",
    prompt: "judge.v2.md",
    model: "qwen3-coder · local · strongest",
    policy: "judges are pinned to the strongest model"
  }
};
