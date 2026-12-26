// r36 T018 (designs 2, 2b, 2c, 2d): Insights: what the records say in numbers, and behind each number exactly the cases that it counts. Which numbers may be shown is decided by the server: where there are too few cases, it sends the cases and no number.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, note = kit.note, button = kit.button, header = kit.header, many = kit.many;
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); }, a = function (href, text, props) { return h("a", Object.assign({ href: href }, props), text); };
  var TABS = [["gates", "Gates"], ["time", "Time"], ["models", "Models"], ["judges", "Judges and fixes"], ["not", "Not measured"]], DAYS = [["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last year"], ["0", "All of it"]], SAY = "What the record says about your factories. It is for you to judge. KILN changes nothing because of it.";
  var q = {}, tables = {}, chosenRole = null, data = null, turn = 0, narrow = matchMedia("(max-width: 719px)");
  function readAddress() { var u = new URLSearchParams(location.hash.slice(1)); q = { tab: TABS.some(function (t) { return t[0] === u.get("tab"); }) ? u.get("tab") : "gates", factory: u.get("factory") || "", days: DAYS.some(function (d) { return d[0] === u.get("days"); }) ? u.get("days") : "90", of: u.get("of"), group: u.get("group"), which: u.get("which") || "all" }; }
  function address(more) { var p = Object.assign({}, q, { of: null, group: null, which: null }, more), u = new URLSearchParams(); Object.keys(p).forEach(function (k) { if (p[k] && !(k === "days" && p[k] === "90") && !(k === "which" && p[k] === "all")) u.set(k, p[k]); }); return "#" + (u.toString() || "tab=gates"); }
  var asked = function (more) { return Object.assign({ days: q.days }, q.factory ? { factory: q.factory } : {}, more); };
  var spell = function (unit, v) { return unit === "ms" ? (v <= 0 ? "0 min" : kit.lasting(v)) : unit === "usd" ? kit.usd(v) : String(Math.round(v * 10) / 10); };
  var journey = function (c) { return "/f/" + encodeURIComponent(c.factory) + "/feature#/" + encodeURIComponent(c.feature); }, entry = function (c) { return "/f/" + encodeURIComponent(c.factory) + "/record#/entry/" + c.seq; };
  var measure = function (id) { return data.measures.find(function (m) { return m.id === id; }); }, day = function (at) { return new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); };
  var short = function (g) { return g.form === "rate" ? ", small sample" : ""; }, behind = function (m, g) { return address({ of: m.id, group: g.key }); };

  // ── one measure: bars, or the same numbers as a table ──
  /** Too few for a number: the cases themselves. */
  function few(m, g) { var out = [h("a", { href: behind(m, g) }, many(g.cases, "case")), ": "]; g.list.forEach(function (c, i) { if (i) out.push(", "); out.push(a(c.seq ? entry(c) : journey(c), m.kind === "value" ? spell(m.unit, c.value) : c.what, { "aria-label": c.name + ": " + (m.kind === "value" ? spell(m.unit, c.value) : c.what) })); }); return h("small", {}, out, ". Too few for a " + (m.kind === "value" ? "middle" : "rate") + "."); }
  function figureOf(m, g) { return a(behind(m, g), m.kind === "value" ? [spell(m.unit, g.middle) + (m.unit === "count" ? "," : ""), " ", h("small", {}, (m.unit === "count" ? "the middle of " : "of ") + g.cases + short(g))] : [g.hits + " of " + g.cases, " ", h("small", {}, "(" + g.percent + "%)" + short(g))]); }
  var called = function (m, g) { return g.name === "All" ? m.words ? m.words[0].charAt(0).toUpperCase() + m.words[0].slice(1) : "All of them" : g.name; };
  function bars(m) {
    var top = Math.max.apply(null, m.groups.map(function (g) { return g.form === "list" || m.kind !== "value" ? 0 : g.middle; }).concat([m.kind === "value" ? 0 : 1])); // a share is drawn against the whole, a time against the longest
    return h("table", { cls: "bars" }, h("caption", { cls: "visually-hidden" }, m.name), h("tbody", {}, m.groups.map(function (g) {
      var name = h("th", { scope: "row" }, called(m, g), g.flows ? h("small", {}, " from " + g.flows + " flows") : null); if (g.form === "list") return h("tr", {}, name, h("td", { colspan: "2" }, few(m, g)));
      var bar = h("i", { cls: "c1" }), v = m.kind === "value" ? g.middle : g.hits / g.cases; bar.style.width = (top > 0 ? Math.max(v > 0 ? 1 : 0, (v / top) * 100) : 0) + "%"; return h("tr", {}, name, h("td", { "aria-hidden": "true" }, bar), h("td", { cls: "num" }, figureOf(m, g)));
    })));
  }
  function plain(m) {
    var value = m.kind === "value"; return kit.table(m.name + ", can be scrolled", [m.groups.some(function (g) { return g.name !== "All"; }) ? "What" : "", "Cases"].concat(value ? ["The middle"] : [m.words[0].charAt(0).toUpperCase() + m.words[0].slice(1), "Share"], [""]), m.groups.map(function (g) {
      var name = g.name === "All" ? "All" : g.name; return [name, a(behind(m, g), String(g.cases), { "aria-label": name + ": " + many(g.cases, "case") })].concat(g.form === "list" ? [few(m, g)].concat(value ? [] : [""]) : value ? [spell(m.unit, g.middle)] : [String(g.hits), g.percent + "%"], [g.form === "rate" ? "small sample" : ""]);
    }));
  }
  function limits(m) { return [m.since === "none" ? note("KILN records this from now on. There is no case yet.") : m.since ? note("Recorded since " + day(m.since) + ". Earlier steps are not in it.") : null, m.leftOut.length ? note("Left out: " + m.leftOut.map(function (l) { return many(l.cases, "case") + ", because " + l.why; }).join("; ") + ".") : null, m.note ? note(m.note) : null]; }
  function toggle(id) { return button(tables[id] ? "As bars" : "As a table", "quiet", function () { tables[id] = !tables[id]; draw(); }, { cls: "linklike", "data-key": "as-" + id, "aria-pressed": tables[id] ? "true" : "false" }); }
  function head(title, right) { return h("div", { cls: "measure" }, h("h2", {}, title), right || null); }
  function measured(id, more) { var m = measure(id); return h("section", { cls: "card", "aria-label": m.name }, head(m.name, m.groups.some(function (g) { return g.form !== "list"; }) ? toggle(id) : null), h("p", { cls: "means" }, m.means), m.groups.length ? tables[id] ? plain(m) : bars(m) : m.since === "none" ? null : h("p", {}, "No case in this time."), limits(m), more || null); }

  // ── the tabs ──
  var stat = function (label, value, detail) { return h("div", { cls: "stat-card" }, h("p", { cls: "stat-card__label" }, label), h("p", { cls: "stat-card__value" }, value), h("p", { cls: "stat-card__detail" }, detail)); };
  var listed = function (l) { return l.filter(Boolean).join(", "); };
  /** Every merged feature is a dot. The table beside it says the same. */
  function dots() {
    var m = measure("admission-merge"), id = "dots"; if (!data.dots) return measured("admission-merge");
    var box = h("div", {}), W = narrow.matches ? 316 : 560, H = 190, L = 48, T = 12, B = 26, from = data.dots[0].at, to = data.dots[data.dots.length - 1].at, most = Math.max.apply(null, data.dots.map(function (d) { return d.value; })), unit = most > 2 * 86400000 ? 86400000 : most > 2 * 3600000 ? 3600000 : 60000, letter = unit === 86400000 ? " d" : unit === 3600000 ? " h" : " min";
    var step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000].find(function (s) { return most / unit / s <= 4; }) || Math.ceil(most / unit / 4), top = Math.ceil(most / unit / step) * step, x = function (at) { return L + (to > from ? (at - from) / (to - from) : 0.5) * (W - L - 12); }, y = function (v) { return T + (1 - v / unit / top) * (H - T - B); };
    if (tables[id]) box.append(kit.table("From admission to merge, can be scrolled", ["Feature", "Factory", "Merged", "It took"], data.dots.slice().reverse().map(function (d) { return [a(journey(d), d.name), d.factoryName, day(d.at), spell("ms", d.value)]; })));
    else {
      var svg = kit.el("svg", { viewBox: "0 0 " + W + " " + H, class: "dots", role: "group", "aria-label": "From admission to merge, one dot for each of " + data.dots.length + " features" });
      for (var v = 0; v <= top; v += step) { kit.el("line", { x1: L, x2: W, y1: y(v * unit), y2: y(v * unit) }, svg); kit.el("text", { x: L - 8, y: y(v * unit) + 4, "text-anchor": "end" }, svg).textContent = v + letter; }
      kit.el("text", { x: L, y: H - 4 }, svg).textContent = day(from); if (to > from) kit.el("text", { x: W, y: H - 4, "text-anchor": "end" }, svg).textContent = day(to);
      data.dots.forEach(function (d) { var text = d.name + ": " + spell("ms", d.value) + ", merged " + day(d.at), l = kit.el("a", { href: journey(d), "aria-label": text }, svg); kit.el("circle", { class: "dots__hit", cx: x(d.at), cy: y(d.value), r: 11 }, l); kit.el("circle", { cx: x(d.at), cy: y(d.value), r: 5 }, l); kit.el("title", {}, l).textContent = text; });
      box.append(svg);
    }
    return h("section", { cls: "card", "aria-label": m.name }, head(m.name, button(tables[id] ? "As a picture" : "As a table", "quiet", function () { tables[id] = !tables[id]; draw(); }, { cls: "linklike", "data-key": "as-dots" })), h("p", { cls: "means" }, tables[id] ? "Each row is one merged feature." : "Each dot is one merged feature. Press it to open its journey."), box, note(many(data.dots.length, "feature") + ". Given up ones are not here. The middle: ", figureOf(m, m.groups[0]), "."), limits(m));
  }
  function delegation() {
    var row = function (id, what) { var m = measure(id), g = m.groups[0]; return [what, g ? g.form === "list" ? few(m, g) : figureOf(m, g) : "none in this time"]; };
    return h("section", { cls: "card", "aria-label": "Delegation" }, head("Delegation"), h("p", { cls: "means" }, "Gates that KILN approved in your name, or in that of a colleague."), kit.facts([row("delegated", "Passed"), row("delegation-ended", "Ended by an objection")]));
  }
  function own() {
    var o = data.own, to = address({ of: "own", group: "own" }); if (!o.decided) return card("Your own decisions", [h("p", {}, "You decided no gate in this time."), note("Only you see this. KILN shows no figures about other people.")]);
    return card("Your own decisions", [kit.facts([["Decided", many(o.decided, "gate")], ["Waited for you", o.cases === 0 ? "not known" : o.form === "list" ? few({ id: "own", kind: "value", unit: "ms" }, o) : a(to, [spell("ms", o.middle) + ", the middle of " + o.cases, h("small", {}, short(o))])]]), note("Only you see this. KILN shows no figures about other people.")]);
  }
  function gates() {
    var b = data.begun, d = data.decided, whole = measure("admission-merge").groups[0];
    return [h("div", { cls: "stat-row" }, stat("Features begun", String(b.all), listed([b.merged + " merged", b.givenUp ? b.givenUp + " given up" : null, b.open ? b.open + " under way" : null])), stat("Gates decided", String(d.all), listed([d.people + " by people", d.delegation + " by delegation", d.other ? d.other + " by a script" : null])),
      stat("Admission to merge", whole && whole.form !== "list" ? spell("ms", whole.middle) : "–", !whole ? "no feature was merged in this time" : whole.form === "list" ? "only " + many(whole.cases, "merged feature") + ": too few for a middle" : "the middle of " + whole.cases + " merged features" + short(whole))),
      h("div", { cls: "halves" }, h("div", { cls: "stack" }, measured("gate-wait", note("Nights are in it. Waiting never decides anything.")), dots(), measured("gate-again")), h("div", { cls: "stack" }, measured("gate-back"), delegation(), own(), measured("gate-applied")))];
  }
  function time() { return h("div", { cls: "halves" }, h("div", { cls: "stack" }, measured("gate-work"), measured("step-time")), h("div", { cls: "stack" }, measured("gate-most", note("Where the time of one feature went, its journey says.")))); }
  function spent() {
    var m = measure("spent"), g = m.groups[0]; if (!g) return h("section", { cls: "card", "aria-label": m.name }, head(m.name), h("p", { cls: "means" }, m.means), h("p", {}, "No feature used a model elsewhere in this time, so nothing was charged."));
    var top = data.costly[0].value; return h("section", { cls: "card", "aria-label": m.name }, head(m.name, g.form === "list" ? null : toggle("spent")), h("p", { cls: "means" }, m.means), tables.spent && g.form !== "list" ? plain(m) : h("table", { cls: "bars" }, h("caption", { cls: "visually-hidden" }, "What cost the most"), h("tbody", {}, data.costly.map(function (c) { var bar = h("i", { cls: "c1" }); bar.style.width = (top > 0 ? Math.max(1, (c.value / top) * 100) : 0) + "%"; return h("tr", {}, h("th", { scope: "row" }, a(journey(c), c.name)), h("td", { "aria-hidden": "true" }, bar), h("td", { cls: "num" }, kit.usd(c.value))); }))),
      g.form === "list" ? note(a(behind(m, g), many(g.cases, "feature")), " used a model elsewhere. Too few for a middle.") : note("The middle of all: ", figureOf(m, g), g.cases > 5 ? ". The five that cost the most are shown." : "."));
  }
  /** The same role on several models, side by side. No order by what is better, and no word that says so. */
  function compared() {
    var all = data.compared; if (!all.length) return card("The same role on two models", [h("p", {}, "No role worked on more than one model in this time."), limits(measure("step-time-model"))]);
    var c = all.find(function (x) { return x.role === chosenRole; }) || all[0], pick = h("select", { "aria-label": "Role", "data-key": "role", on: { change: function () { chosenRole = pick.value; draw(); } } }, all.map(function (x) { return h("option", { value: x.role }, x.name); })); pick.value = c.role;
    var cell = function (id, key) { var m = measure(id), g = m.groups.find(function (x) { return x.key === key; }); if (!g) return "–"; if (g.form === "list") return h("small", {}, a(behind(m, g), many(g.cases, "case")), ": " + (m.kind === "value" ? g.list.map(function (x) { return spell(m.unit, x.value); }).join(", ") : "too few")); return m.kind === "value" ? figureOf(m, g) : figureOf(m, g); };
    var rows = [["Steps", null], ["Objected", "judge-objected-model"], ["Work went back after it", "judge-back-model"], ["Approved in spite of it", "judge-despite-model"], ["Findings per verdict", "judge-findings-model"], ["Time per step", "step-time-model"], ["Cost per step", "step-cost-model"]].filter(function (r) { return !r[1] || c.models.some(function (m) { return measure(r[1]).groups.some(function (g) { return g.key === m.key; }); }); });
    return h("section", { cls: "card", "aria-label": "The same role on two models" }, head("The same role on " + (c.models.length === 2 ? "two" : c.models.length) + " models", pick), h("p", { cls: "means" }, "Side by side, for you to judge. Never as a winner."), kit.table("The role " + c.name + ", can be scrolled", [""].concat(c.models.map(function (m) { return m.model + ", " + m.place; })), rows.map(function (r) { return [r[0]].concat(c.models.map(function (m) { return r[1] ? cell(r[1], m.key) : [String(m.steps), m.steps < data.limits.rate ? h("small", {}, " too few to compare") : m.steps < data.limits.full ? h("small", {}, " small sample") : null]; })); })), c.differ ? note(c.differ) : null, limits(measure("step-time-model")).slice(0, 1));
  }
  function used() { return card("What models were used for", data.used.length ? [kit.table("What models were used for, can be scrolled", ["Role", "Model", "Where", "Requests", "Tokens", "Features", "Cost"], data.used.map(function (u) { return [u.role, u.model, u.place, a(address({ of: "used", group: u.key }), String(u.requests), { "aria-label": many(u.requests, "request") + " of " + u.role }), u.tokens.toLocaleString(), String(u.features), kit.usd(u.usd)]; }))] : [h("p", {}, "No request to a model ended in this time.")]); }
  function models() { return [h("div", { cls: "halves" }, h("div", { cls: "stack" }, spent(), compared()), h("div", { cls: "stack" }, measured("step-failed"))), used()]; }
  function judges() { return h("div", { cls: "halves" }, h("div", { cls: "stack" }, ["judge-objected", "judge-back", "judge-despite"].map(function (i) { return measured(i); })), h("div", { cls: "stack" }, ["judge-findings", "fix-rounds", "fix-passed"].map(function (i) { return measured(i); }))); }
  function not() { return card("Not measured, and why", [data.notMeasured.map(function (n) { return h("div", { cls: "not" }, h("p", {}, h("strong", {}, n.name)), h("p", {}, n.why)); }), note("KILN leaves these out and does not estimate them. There is also no score that adds the others up.")]); }

  // ── around them ──
  function choice(label, name, options) { var s = h("select", { "aria-label": label, "data-key": name, on: { change: function () { var c = {}; c[name] = s.value; location.hash = address(c); } } }, options.map(function (o) { return h("option", { value: o[0] }, o[1]); })); s.value = q[name]; return s; }
  function left() { return data.left.map(function (l) { return h("div", { cls: "standing", role: "note" }, h("p", {}, h("strong", {}, l.name + " is left out.")), h("p", {}, l.why + (/not whole/.test(l.why) ? " Numbers from it would not be true." : "") + (data.counted.length ? " " + (data.counted.length === 1 ? "One other factory is" : data.counted.length + " other factories are") + " counted." : "")), /no record yet/.test(l.why) ? null : h("p", {}, a("/f/" + encodeURIComponent(l.id) + "/record", "Look at its record"))); }); }
  function beginning() {
    if (!data.begun.all) return card("No numbers yet", [h("p", {}, q.days === "0" ? "No feature was begun yet." : "No feature was begun in this time."), h("p", {}, "Here you will see how long gates wait, how often work goes back, and what models cost. Each number will lead to its cases.")]);
    return [card("Not many cases yet", h("p", {}, (data.begun.all === 1 ? "One feature" : data.begun.all + " features") + (q.days === "0" ? " so far. " : " in this time. ") + "KILN shows them one by one. Rates begin at " + data.limits.rate + " cases, trends at " + data.limits.full + ".")),
      card("One by one", kit.table("Features, can be scrolled", ["Feature", "Factory", "Admission to merge", "Gates that sent it back", "Spent"], data.few.map(function (f) { return [a(journey(f), f.name), f.factoryName, f.ms === null ? f.state : spell("ms", f.ms), f.back.map(function (b) { return b.gate + (b.times > 1 ? ", " + b.times + " times" : ""); }).join("; ") || "none", kit.usd(f.usd)]; })))];
  }
  function draw() {
    var some = data.few === null, body = q.tab === "time" ? time() : q.tab === "models" ? models() : q.tab === "judges" ? judges() : q.tab === "not" ? not() : gates;
    kit.renew(host(), [h("div", { cls: "seek seek--plain" }, choice("Factory", "factory", [["", data.factories.length === 1 ? data.factories[0].name : "All " + data.factories.length + " factories"]].concat(data.factories.length > 1 ? data.factories.map(function (f) { return [f.id, f.name]; }) : [])), choice("Time", "days", DAYS)), left(),
      some ? [h("nav", { "aria-label": "Insights" }, h("ul", { cls: "tabs" }, TABS.map(function (t) { return h("li", {}, a(address({ tab: t[0] }), t[1], { "aria-current": t[0] === q.tab ? "page" : null, "data-key": "tab-" + t[0] })); }))), h("div", { cls: "stack" }, typeof body === "function" ? body() : body)] : beginning()]);
  }
  var hosted = null; function host() { if (!hosted || !hosted.isConnected) { hosted = h("div", { id: "insights" }); kit.place([header(["Workshop"], "Insights", SAY, [feed()]), hosted]); } return hosted; }

  // ── behind a number ──
  function cases(d, before) {
    var m = d.measure, g = d.group, value = m.kind === "value", all = before.concat(d.cases), tab = TABS.find(function (t) { return t[0] === m.tab; }), title = g && g.name !== "All" && g.key !== "own" ? g.name + ": " + m.name.charAt(0).toLowerCase() + m.name.slice(1) : m.name, span = q.days === "0" ? "in all this time" : "in the last " + q.days + " days", where = q.factory ? "in " + ((d.counted[0] || {}).name || "one factory") : "in " + many(d.counted.length, "factory", "factories");
    var says = !g ? many(d.every, m.of) : g.form === "list" ? many(g.cases, m.of) + ", too few for a " + (value ? "middle" : "rate") : value ? spell(m.unit, g.middle) + ", the middle of " + many(g.cases, m.of) + short(g) : g.hits + " of " + many(g.cases, m.of) + " (" + g.percent + "%)" + short(g), has = function (k) { return all.some(function (c) { return c[k] !== undefined; }); };
    var cols = [["Feature", function (c) { return a(journey(c), c.name); }], ["Factory", function (c) { return c.factoryName; }], has("gate") && !(g && all.every(function (c) { return c.gate === g.name; })) ? ["Gate", function (c) { return c.gate || ""; }] : null, has("round") ? ["Round", function (c) { return c.round || ""; }] : null, ["What", function (c) { return c.what; }], value ? [m.unit === "ms" ? "How long" : m.unit === "usd" ? "Cost" : "How many", function (c) { return spell(m.unit, c.value); }] : null, has("by") ? ["By", function (c) { return c.by || ""; }] : null, ["When", function (c) { return c.seq ? a(entry(c), kit.clock(c.at), { "aria-label": "The entry of " + kit.clock(c.at) }) : kit.clock(c.at); }]].filter(Boolean);
    var pick = function (w, text) { return a(address({ of: q.of, group: q.group, which: w }), text, { "aria-current": q.which === w ? "true" : null }); }, words = m.words;
    kit.place([header([a(address({}), "Insights"), a(address({ tab: m.tab }), tab ? tab[1] : "")], title, says + ", " + span + ", " + where + ".", [feed()]),
      h("div", { cls: "wide" }, h("section", { cls: "card", "aria-label": "Cases" }, h("p", { cls: "section-label" }, "What is behind it"), words && g && g.form !== "list" ? h("ul", { cls: "tabs tabs--small" }, h("li", {}, pick("all", "All " + g.cases)), h("li", {}, pick("hits", words[0].charAt(0).toUpperCase() + words[0].slice(1) + " " + g.hits)), h("li", {}, pick("rest", words[1].charAt(0).toUpperCase() + words[1].slice(1) + " " + (g.cases - g.hits)))) : null,
        all.length ? kit.table("Cases, can be scrolled", cols.map(function (c) { return c[0]; }), all.map(function (c) { return cols.map(function (x) { return x[1](c); }); })) : h("p", {}, "None."), note(all.length + " of " + d.found + "."), d.more !== null ? h("div", { cls: "row" }, button("Show more", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.get("/insights/cases", asked({ measure: q.of, group: q.group, which: q.which, from: String(d.more) }), true).then(function (n) { cases(n, all); }); }); }, { "data-key": "more" })) : null),
        h("div", { cls: "stack" }, card("What this counts", h("p", {}, m.means)), card("What it does not say", h("p", {}, m.doesNotSay)), card("Counted from", [kit.facts([["Factories", d.counted.map(function (f) { return f.name; }).join(", ")], ["Recorded since", m.since && m.since !== "none" ? day(m.since) : "the first entry"], ["Read up to", kit.clock(d.to)]]), m.leftOut.length ? note("Left out at this measure, over all: " + m.leftOut.map(function (l) { return many(l.cases, "case") + ", because " + l.why; }).join("; ") + ".") : null])))], before.length > 0); hosted = null;
  }
  function failed(e) { hosted = null; kit.place([header([a("#tab=gates", "Insights")], "Insights", null, [feed()]), card("Insights", [h("p", {}, "This cannot be shown now: " + e.message + "."), h("div", { cls: "row" }, button("Try again", "secondary", function () { show(); }))])]); }
  function show() {
    readAddress(); var mine = ++turn; if (q.of) return kiln.get("/insights/cases", asked({ measure: q.of, group: q.group || "all", which: q.which }), true).then(function (d) { if (mine === turn) cases(d, []); }).catch(function (e) { if (mine === turn) failed(e); });
    var key = JSON.stringify(asked()); if (data && data.key === key && hosted) return draw(); return kiln.get("/insights", asked(), true).then(function (d) { if (mine !== turn) return; data = d; data.key = key; draw(); }).catch(function (e) { if (mine === turn) failed(e); });
  }
  narrow.addEventListener("change", function () { if (data && hosted && hosted.isConnected) draw(); }); // the picture is drawn for the room that it has
  window.addEventListener("hashchange", show); kiln.again(show); show();
})();
