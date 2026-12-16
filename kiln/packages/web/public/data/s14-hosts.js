// T016 (tasks.md): S14 Hosts' own fixture, transcribed from the already-approved static markup
// (data-model.md §1).
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["s14-hosts"] = {
  hosts: [
    { name: "studio-m5", memory: "64 GB", inUse: "41 GB", fitKind: "ok", fitGlyph: "✓", fitWord: "fits qwen3-coder 32B" },
    { name: "annas-mini", memory: "24 GB", inUse: "18 GB", fitKind: "wait", fitGlyph: "●", fitWord: "fits gemma-3 only" },
    { name: "gpu-01", memory: "48 GB · 1 GPU", inUse: "6 GB", fitKind: "ok", fitGlyph: "✓", fitWord: "fits qwen3-coder 32B" }
  ],
  detail: {
    name: "studio-m5",
    description: "64 GB unified memory. Currently running orders-api and billing. Measured fit, not estimated.",
    memoryInUse: "41 of 64 GB",
    largestModel: "qwen3-coder 32B · 21 GB",
    factories: "orders-api, billing"
  }
};
