// T001 (tasks.md, Phase 1 Setup): the one shared-frame fixture + render function every one of the 20
// screens loads before its own screen-specific data/<id>.js (contracts/data-source-module.md). Classic
// script, no `export`/`import` — both break under `file://` (research.md R2), the reason index.html's
// own script (r19-r55) is written the same way.
window.KILN_FIXTURES = window.KILN_FIXTURES || {};
window.KILN_FIXTURES["_frame"] = {
  needsYouCount: 3,
  feedCount: 4,
  factories: [
    { name: "orders-api", state: "working", dot: "#2DD4BF" },
    { name: "billing", state: "waiting", dot: "#F2B24A" },
    { name: "mobile", state: "new", dot: "#8FB0F5" }
  ],
  host: { memoryUsedGb: 41, memoryTotalGb: 64 }
};

// Escaping discipline copied verbatim from index.html (r19-r55) — every value here is free-form text
// that must not be assumed safe to drop into innerHTML unescaped.
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// Matches the status-pill markup already approved across every screen (C:status-pill): glyph wrapped in
// its own span for every kind except "neutral", which has no glyph wrapper at all — both forms already
// exist in the approved static markup, so the helper reproduces both rather than normalizing one away.
function statusPill(kind, glyph, word) {
  if (kind === "neutral") {
    return '<span class="status-pill status-pill--neutral">' + escapeHtml(glyph) + ' ' + escapeHtml(word) + '</span>';
  }
  return '<span class="status-pill status-pill--' + kind + '"><span class="status-pill__glyph" aria-hidden="true">' +
    escapeHtml(glyph) + '</span> ' + escapeHtml(word) + '</span>';
}

function renderFrame(data) {
  var needsBadge = document.getElementById("frame-needs-badge");
  if (needsBadge) needsBadge.textContent = String(data.needsYouCount);

  var feedBadge = document.getElementById("frame-feed-badge");
  if (feedBadge) feedBadge.textContent = String(data.feedCount);

  var factoriesList = document.getElementById("frame-factories-list");
  if (factoriesList) {
    factoriesList.innerHTML = data.factories.map(function (f) {
      return '<li><a class="nav-rail__factory" href="s4-factory-live.html?f=' + encodeURIComponent(f.name) + '">' +
        '<span class="nav-rail__factory-row"><span class="nav-rail__dot" style="background:' + f.dot + '"></span>' +
        '<span class="nav-rail__factory-name">' + escapeHtml(f.name) + '</span></span>' +
        '<span class="nav-rail__factory-state">' + escapeHtml(f.state) + '</span></a></li>';
    }).join("");
  }

  var memoryText = document.getElementById("frame-host-memory");
  if (memoryText) memoryText.textContent = data.host.memoryUsedGb + " of " + data.host.memoryTotalGb + " GB";

  var meter = document.getElementById("frame-host-meter");
  if (meter) meter.style.width = Math.round((data.host.memoryUsedGb / data.host.memoryTotalGb) * 100) + "%";
}
