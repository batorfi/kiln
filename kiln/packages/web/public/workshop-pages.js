// r61 T010, T012: Models & policy, Team space and People, from the front door's own answers. They were pages with samples. What can be done on them comes with parts 2, 4 and 5; until then they show, and say where it is done.
"use strict";
(function () {
  var kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, header = kit.header, place = kit.place, page = document.querySelector("main").dataset.page;
  var LOOK = { warning: "wait" }, pillOf = function (p) { return pill(LOOK[p.kind] || p.kind, p.glyph, p.word); };
  var feed = function () { return kit.button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); };
  var rows = function (list, none, make) { return list.length ? h("ul", { cls: "plain-list" }, list.map(function (x) { return h("li", {}, make(x)); })) : h("p", {}, none); };
  var line = function (title, more, right) { return h("div", { cls: "row row--between" }, h("div", {}, h("strong", {}, title), more ? h("p", { cls: "meta" }, more) : null), right || null); };
  var table = function (label, heads, body) { return h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": label }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, heads.map(function (x) { return h("th", { scope: "col" }, x); }))), h("tbody", {}, body.map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, c); })); })))); };
  var terminal = function (text) { return note("In the terminal: ", h("code", {}, text)); };

  // ── Models & policy ──
  function policy(d) {
    place([header(["Workshop"], "Where your models run, and what may leave", "It is enforced, not advice.", [feed()]),
      h("div", { cls: "halves" },
        card("Where things run", [rows(d.whereThingsRun, "Nothing is set.", function (r) { return line(r.name, r.detail); }), h("p", {}, "Requests blocked so far: " + d.blockedCount)]),
        card("Roles and models", [rows(d.roles, "No role is set.", function (r) { return line(r.name, r.meta); }), d.policyNote ? h("p", {}, pillOf(d.policyNote.pill), " " + d.policyNote.text) : null]),
        card("Budgets and spend", rows(d.budgets, "No budget is set.", function (b) { return line(b.name, null, h("span", {}, b.spent)); })),
        card("Models and their checks", rows(d.catalog, "No model is known yet.", function (c) { return line(c.name, c.detail, pillOf(c)); }))),
      card("Changes", [rows(d.changes, "Nothing was changed yet.", function (c) { return line(c.title, (c.time ? c.time + " · " : "") + c.detail); }), d.changes.some(function (c) { return c.title === "Watched folder of the Feed"; }) ? note("Which folder it is stands only in your Feed.") : null]),
      h("div", { cls: "after" }, note("Changing them here comes with part 4 of the work on the browser."), terminal("kiln factory set-profile, kiln check config --apply"))]);
  }

  // ── Team space and People ──
  function team(d) {
    var nobody = !d.workshops.length;
    place([header(["Workshop"], nobody ? "Your team space is not confirmed" : "Your team: " + kit.many(d.workshops.length, "workshop"), "Each person keeps their own workshop and gates.", [d.headerPills.map(pillOf), feed()]),
      nobody ? null : h("div", { cls: "thirds" }, d.workshops.map(function (w) { return h("section", { cls: "card", "aria-label": w.name }, h("h2", { cls: "doc-title" }, w.name), h("p", {}, w.factories === "—" ? "KILN does not know its factories." : "Factories: " + w.factories), w.host === "—" ? null : note(w.host)); })),
      h("div", { cls: "halves" },
        card("Team roadmap", [rows(d.teamRoadmap, "Nothing is on it.", function (r) { return line(r.title, r.tag, pillOf(r)); }), d.proposal ? h("p", {}, h("strong", {}, d.proposal.title), " " + d.proposal.note) : null]),
        card("Requests", h("p", {}, d.requestsNote || "Nobody asks for your opinion now.")),
        card("Published", rows(d.published, "Nothing is published yet.", function (p) { return p; })),
        card("Team rules", h("p", {}, d.teamRulesNote)),
        card("Claims", rows(d.claims, "Nobody claims anything now.", function (c) { return line(c.path, c.owner, pillOf(c)); }))),
      h("div", { cls: "after" }, h("p", {}, h("a", { href: "/people" }, "The people of this workshop")), note("Signing, answering and claiming here comes with part 5 of the work on the browser."), terminal("kiln team"))]);
  }
  function people(d) {
    place([header([h("a", { href: "/team" }, "Team space")], "People", "Everyone who may act in this workshop.", [feed()]),
      card("People", d.people.length ? table("People, can be scrolled", ["Person", "Role"], d.people.map(function (p) { return [h("strong", {}, p.name), p.role]; })) : h("p", {}, "Nobody is named in the settings yet."))]);
  }
  function none(name, e) { var not = e.status === 404 || e.status === 503; place([header(["Workshop"], name, null, [feed()]), card(name, [h("p", {}, e.message + (/[.?!]$/.test(e.message) ? "" : ".")), not && page === "team" ? terminal("kiln team") : null])]); }

  var of = { policy: ["/models-and-policy", policy, "Models & policy"], team: ["/team-space", team, "Team space"], people: ["/people", people, "People"] }[page];
  var show = function () { kit.get(of[0]).then(of[1]).catch(function (e) { none(of[2], e); }); };
  window.kiln.again(show); show();
})();
