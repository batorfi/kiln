/* The frame every KILN screen shares (S0), as r61 proposes it: one address for the workshop, with all its factories. */
(function () {
  var main = document.querySelector("main"), here = main.dataset.nav || "", setup = main.dataset.setup;
  var item = function (href, name, extra) { return '<li><a class="nav-rail__item" href="' + href + '"' + (name === here ? ' aria-current="page"' : "") + ">" + name + (extra || "") + "</a></li>"; };
  var badge = function (n, what) { return ' <span class="nav-rail__badge" aria-label="' + n + " " + what + '">' + n + "</span>"; };
  var factory = function (href, name, color, state) { return '<li><a class="nav-rail__factory" href="' + href + '"' + (main.dataset.factory === name ? ' aria-current="true" style="background:var(--color-surface-rail-raised)"' : "") + '><span class="nav-rail__factory-row"><span class="nav-rail__dot" style="background:' + color + '"></span><span class="nav-rail__factory-name">' + name + '</span></span><span class="nav-rail__factory-state">' + state + "</span></a></li>"; };
  var nav = document.createElement("nav");
  nav.className = "nav-rail"; nav.setAttribute("aria-label", "KILN");
  var brand = '<div><div class="nav-rail__brand"><span class="nav-rail__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.6"><path d="M4 20V11a8 8 0 0 1 16 0v9" stroke="#2DD4BF"/><path d="M8 20v-7a4 4 0 0 1 8 0v7" stroke="#2DD4BF"/></svg></span><span class="nav-rail__wordmark">KILN</span></div><p class="nav-rail__context">' + (setup ? "Setup" : "Workshop") + " · this machine</p></div>";
  if (setup) nav.innerHTML = brand + '<ol class="setup-steps">' + ["Machine", "Models", "Workshop and storage", "First factory", "Knowledge", "First roadmap", "Team (optional)"].map(function (s, i) { return '<li class="setup-step' + (i + 1 < +setup ? " setup-step--done" : i + 1 === +setup ? " setup-step--current" : "") + '"' + (i + 1 === +setup ? ' aria-current="step"' : "") + '><span class="setup-step__icon" aria-hidden="true">' + (i + 1 < +setup ? "✓" : "") + "</span>" + s + "</li>"; }).join("") + "</ol>";
  else nav.innerHTML = brand + '<ul class="nav-rail__list">' + item("2-needs-you.html", "Needs you", badge(4, "waiting")) + item("#", "Feed", badge(3, "waiting for your say")) + item("1-overview.html", "Factories") + item("#", "Concepts") + item("#", "Knowledge") + item("#", "Bench") + item("1-journey.html", "Records") + item("2-insights.html", "Insights") + item("6d-explore.html", "Explore") + item("5-team.html", "Team space") + item("4b-policy.html", "Models &amp; policy") + item("4-health.html", "Health", badge(1, "problem")) + "</ul>" +
    '<p class="nav-rail__section-label">Factories</p><ul class="nav-rail__list nav-rail__list--factories">' + factory("2d-live.html", "orders-api", "#2DD4BF", "working") + factory("2b-gate.html", "billing", "#F2B24A", "a gate waits") + factory("3-roadmap.html", "shop-web", "#F2B24A", "a gate waits") + factory("6b-foundations.html", "inspections", "#8FB0F5", "being set up") + factory("#", "mobile", "#9DB1AC", "not running") + "</ul>" +
    '<div class="nav-rail__spacer"></div><div class="nav-rail__host"><strong>This machine</strong>memory 41 of 64 GB in use<div class="nav-rail__meter"><div class="nav-rail__meter-fill" style="width:64%"></div></div></div>';
  document.querySelector(".app").prepend(nav);
  var note = document.createElement("p");
  note.className = "study-note"; note.textContent = "Design study for r36 · names and numbers are invented";
  main.append(note);
})();
