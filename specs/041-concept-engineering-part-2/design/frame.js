/* The frame every KILN screen shares (S0), with the proposed "Concepts" item. Same markup as the real screens. */
(function () {
  // a state of the page is chosen by the part after "#": #empty, #waiting, #failed …
  var state = location.hash.slice(1);
  document.querySelectorAll("[data-when]").forEach(function (e) { e.hidden = e.dataset.when.split(" ").indexOf(state || "-") === -1; });
  if (state === "chosen" || state === "stopped") document.querySelectorAll("[data-chosen]").forEach(function (e) { e.checked = true; });
  window.addEventListener("hashchange", function () { location.reload(); });
  var here = document.querySelector("main").dataset.nav || "Concepts";
  var item = function (href, name, extra) { return '<li><a class="nav-rail__item" href="' + href + '"' + (name === here ? ' aria-current="page"' : "") + ">" + name + (extra || "") + "</a></li>"; };
  var badge = function (n, what) { return ' <span class="nav-rail__badge" aria-label="' + n + " " + what + '">' + n + "</span>"; };
  var factory = function (name, color, state) { return '<li><a class="nav-rail__factory" href="#"><span class="nav-rail__factory-row"><span class="nav-rail__dot" style="background:' + color + '"></span><span class="nav-rail__factory-name">' + name + '</span></span><span class="nav-rail__factory-state">' + state + "</span></a></li>"; };
  var nav = document.createElement("nav");
  nav.className = "nav-rail"; nav.setAttribute("aria-label", "KILN");
  nav.innerHTML = '<div><div class="nav-rail__brand"><span class="nav-rail__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.6"><path d="M4 20V11a8 8 0 0 1 16 0v9" stroke="#2DD4BF"/><path d="M8 20v-7a4 4 0 0 1 8 0v7" stroke="#2DD4BF"/></svg></span><span class="nav-rail__wordmark">KILN</span></div><p class="nav-rail__context">Workshop · this machine</p></div>' +
    '<ul class="nav-rail__list">' + item("#", "Needs you", badge(document.querySelector("main").dataset.needs || 1, "waiting")) + item("#", "Feed") + item("#", "Factories") + item(document.querySelector("main").dataset.stage ? "9-team.html" : "1-set.html", "Concepts") + item("#", "Team space") + item("#", "Record") + item("#", "Knowledge") + item("#", "Bench") + item("#", "Insights") + item("#", "Models &amp; policy") + "</ul>" +
    '<p class="nav-rail__section-label">Factories</p><ul class="nav-rail__list nav-rail__list--factories">' + factory("orders-api", "#2DD4BF", "working") + factory("billing", "#F2B24A", "waiting") + factory("inspections", "#8FB0F5", "new") + "</ul>" +
    '<div class="nav-rail__spacer"></div><div class="nav-rail__host"><strong>This machine</strong>memory 41 of 64 GB in use<div class="nav-rail__meter"><div class="nav-rail__meter-fill" style="width:64%"></div></div></div>';
  document.querySelector(".app").prepend(nav);
  var note = document.createElement("p");
  note.className = "study-note"; note.textContent = "Design study for r60, stage " + (document.querySelector("main").dataset.stage || "2") + " · illustrative, not an approved design";
  document.querySelector("main").append(note);
})();
