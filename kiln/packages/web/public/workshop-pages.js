// r61 T010, T012: Factories, Models & policy, Team space and People, from the front door's own answers. They were pages with samples. What can be done on them comes with parts 2, 4 and 5; until then they show, and say where it is done.
"use strict";
(function () {
  var kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, header = kit.header, place = kit.place, page = document.querySelector("main").dataset.page;
  var LOOK = { warning: "wait" }, pillOf = function (p) { return pill(LOOK[p.kind] || p.kind, p.glyph, p.word); };
  var feed = function () { return kit.button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); };
  var rows = function (list, none, make) { return list.length ? h("ul", { cls: "plain-list" }, list.map(function (x) { return h("li", {}, make(x)); })) : h("p", {}, none); };
  var line = function (title, more, right) { return h("div", { cls: "row row--between" }, h("div", {}, h("strong", {}, title), more ? h("p", { cls: "meta" }, more) : null), right || null); };
  var table = function (label, heads, body) { return h("div", { cls: "scroll", tabindex: "0", role: "group", "aria-label": label }, h("table", { cls: "plain" }, h("thead", {}, h("tr", {}, heads.map(function (x) { return h("th", { scope: "col" }, x); }))), h("tbody", {}, body.map(function (r) { return h("tr", {}, r.map(function (c) { return h("td", {}, c); })); })))); };
  var terminal = function (text) { return note("In the terminal: ", h("code", {}, text)); };

  // ── Factories ──
  var PILL = { working: ["info", "ⓘ", "Working"], waiting: ["wait", "●", "A gate waits"], idle: ["ok", "✓", "Nothing to do"], "not running": ["neutral", "–", "Not running"], "cannot be read": ["danger", "!", "Cannot be read"] };
  var number = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"], say = function (n) { return number[n] || String(n); };
  function title(f) {
    var n = function (s) { return f.factories.filter(function (x) { return x.state === s; }).length; }, works = n("working"), waits = n("waiting"), all = f.factories.length;
    if (!all) return "No factory yet";
    if (!works && !waits) return f.waits ? (f.waits === 1 ? "One thing waits for you" : say(f.waits) + " things wait for you") : all === 1 ? "Your factory has nothing to do" : "No factory has anything to do";
    var parts = []; if (works) parts.push(say(works) + (works === 1 ? " factory works" : " factories work")); if (waits) parts.push((works ? say(waits).toLowerCase() : say(waits) + (waits === 1 ? " factory" : " factories")) + (waits === 1 ? " waits for you" : " wait for you"));
    return parts.join(", ");
  }
  function doing(x) {
    if (x.state === "waiting") return x.gates.map(function (g) { return h("p", {}, h("strong", {}, g.feature || "A decision"), " waits at " + g.name, g.since ? h("span", { cls: "meta" }, " · since " + kit.when(g.since)) : null); });
    if (x.state === "working") return h("p", {}, "It " + x.doing);
    if (x.state === "not running") return h("p", {}, "To start it, in a terminal: ", h("code", {}, "kiln owner"));
    if (x.state === "cannot be read") return h("p", {}, "Its folder is not there, or another KILN made it. KILN changed nothing there.");
    return h("p", {}, "It works when a feature is chosen.");
  }
  var shown = "";
  function factories(f) {
    var key = JSON.stringify(f.factories); if (key === shown) return; var first = shown === ""; shown = key;
    place([header(["Workshop"], title(f), f.waits && f.factories.some(function (x) { return x.state === "waiting" || x.state === "working"; }) ? kit.many(f.waits, "thing waits", "things wait") + " for you." : null, [feed()]),
      f.factories.length ? h("div", { cls: "thirds" }, f.factories.map(function (x) {
        var p = PILL[x.state] || ["neutral", "–", x.state];
        return h("section", { cls: "card", "aria-label": x.name }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, x.name), pill(p[0], p[1], p[2])), doing(x), h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: window.kiln.to("", x.id), "aria-label": "Open " + x.name }, "Open")));
      })) : card("Your first factory", [h("p", {}, "A factory builds one product. It belongs to a folder with your code."), terminal("kiln init")])], !first);
  }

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

  if (page === "factories") { window.kiln.watch(factories); return; }
  var of = { policy: ["/models-and-policy", policy, "Models & policy"], team: ["/team-space", team, "Team space"], people: ["/people", people, "People"] }[page];
  var show = function () { kit.get(of[0]).then(of[1]).catch(function (e) { none(of[2], e); }); };
  window.kiln.again(show); show();
})();
