// r61 T064 (designs 6d and 6e): Explore. Looking at a repository in a private copy: its modules, what enters it, where it changes, its tests, and questions about it. All of it was read from code that somebody else may have written, so it is set as text.
"use strict";
(function () {
  var kiln = window.kiln, space = "", kit = window.kilnScreen({ link: function (name, label) { return h("a", { href: at(space, "page", name) }, label || name); } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, field = kit.field, clock = kit.clock, many = kit.many, asking = 0, timer = null, quietly = false;
  var asked = function () { var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } }); return { space: p[0] || "", tab: p[1] || "map", id: p[2] || "" }; };
  function at(s, tab, id) { return "#/" + encodeURIComponent(s) + (tab ? "/" + tab + (id ? "/" + encodeURIComponent(id) : "") : ""); }
  var send = function (body) { return function (yes) { return kiln.post("/explore/act", Object.assign({}, body, yes)); }; }, feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); }, start = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  var list = function (all) { return all.length < 2 ? all.join("") : all.slice(0, -1).join(", ") + " and " + all[all.length - 1]; }, input = function (props) { return h("input", Object.assign({ type: "text", autocomplete: "off", spellcheck: "false" }, props)); }, submit = function (text, props) { return button(text, "primary", null, Object.assign({ type: "submit" }, props)); };
  var form = function (label, children, run) { return h("form", { "aria-label": label, on: { submit: function (e) { e.preventDefault(); run(e.submitter || e.currentTarget.querySelector("button[type=submit]")); } } }, children); }, get = function (what, q) { return kiln.get(what, Object.assign({ space: space }, q)); };
  /** To a page of this screen, with a word about what was done. */
  function go(to, said) { var tell = function () { if (said) kit.say(said); }; if (location.hash === to) return show(true).then(tell); quietly = true; if (to) location.hash = to; else { quietly = false; history.replaceState(null, "", location.pathname); } return show().then(tell); }
  function stale(e) { if (!e.body || !e.body.stale) return false; show(true).then(function () { kit.trouble(e); kit.say("Not done: " + e.message); }); return true; }

  // ── a place in the code: pressed, its lines stand below it ──
  var spot = function (p) { return p.file + ":" + p.from + (p.to && p.to !== p.from ? "–" + p.to : ""); };
  function place(p) {
    var out = h("div", {}), b = h("button", { type: "button", cls: "linklike", "aria-expanded": "false", on: { click: function () {
      if (out.firstChild) { out.replaceChildren(); b.setAttribute("aria-expanded", "false"); return; }
      kit.run(b, function () { return get("/explore/place", { file: p.file, from: p.from, to: p.to || p.from, commit: p.commit || "" }); }, function (r) { var pre = kit.sourceLines(r.lines.map(function (t, n) { return { text: t || " ", cls: r.first + n >= r.from && r.first + n <= r.to ? "here" : null }; }), "Lines of " + r.file); Array.from(pre.children).forEach(function (s, n) { s.setAttribute("data-n", String(r.first + n)); }); out.replaceChildren(pre); b.setAttribute("aria-expanded", "true"); });
    } } }, h("code", {}, spot(p))); return h("span", {}, b, out);
  }

  // ── opening one ──
  function opening(first) {
    var where = input({ maxlength: "1000", placeholder: "~/code/that-program" }), name = input({ maxlength: "50" }), out_ = h("textarea", { rows: "2", spellcheck: "false" }), out = h("div", {});
    return form("Open a repository", [field("Folder of the repository", where, "On this machine. KILN only reads it."), h("details", {}, h("summary", {}, "More"), field("Another name", name, "Empty: the name of its folder."), field("Folders to leave out", out_, "One on a line, for example docs/old")), h("div", { cls: "row row--gap" }, submit("Look at it first", first ? null : { cls: "button button--secondary" })), out], function (b) {
      kit.twice(b, out, "Yes, copy it", send({ act: "open", repository: where.value, name: name.value, exclude: out_.value }), function (r) { return go(at(r.name), "KILN copies " + r.name + "."); });
    });
  }
  function none(d) {
    kit.place([kit.header(["Workshop"], "Explore a repository", "Understand a program before you change it, or before you make a factory of it.", [feed()]), h("div", { cls: "halves" }, card("Open a repository", [trouble(d), opening(true)]), card("What you get", [h("ul", { cls: "plain-list" }, ["A map of its modules, and what each one uses.", "What enters it: requests, jobs, events and commands, each followed to where it ends.", "The files that change often and are hard to read.", "Answers to your questions, each with its place in the code."].map(function (t) { return h("li", {}, t); })), h("p", {}, "KILN works on a private copy. It writes nothing into the repository, and it runs none of its commands unless you say yes to exactly these.")]))]);
  }
  var trouble = function (d) { return d.opening.map(function (o) { return o.state === "failed" ? kit.standing("danger", o.name + " could not be opened.", start(o.said || "") + ".") : kit.standing("info", "KILN copies " + o.name + ".", "A big history takes some minutes."); }); };
  var READ = { "not read": "not read yet", running: "is being read", interrupted: "reading was interrupted", opening: "is being opened", removing: "is being removed" };
  function spaces(d) {
    return card("Spaces", [trouble(d), h("ul", { cls: "plain-list" }, d.spaces.map(function (s) { return h("li", {}, s.state === "opening" || s.state === "removing" ? s.name : h("a", { href: at(s.name), "aria-current": s.name === space ? "page" : null }, s.name), h("p", { cls: "meta" }, READ[s.state] || "read " + clock(s.read) + (s.behind ? ", " + many(s.behind, "commit") + " behind" : ""), s.found === false ? ". Its repository is not there any more" : null)); })), h("details", { "data-key": "open" }, h("summary", {}, "Open a repository…"), opening())]);
  }

  // ── the head of a space, and reading it ──
  var TABS = [["map", "Map"], ["ask", "Ask"], ["enters", "What enters"], ["hot", "Hot spots"], ["tests", "Tests"], ["questions", "Questions"]];
  var job = function (s, what) { return s.work.find(function (w) { return w.what === what; }); }, runs = function (s, what) { var w = job(s, what); return !!w && w.state === "running"; }, busy = function (s) { return s.scan.state === "running" || s.work.some(function (w) { return w.state === "running"; }); };
  var stop = function (body, words) { return button(words || "Stop", "secondary", function (e) { kit.run(e.currentTarget, function () { return send(Object.assign({ act: "stop" }, body))(); }, function () { return go(location.hash, "It stops."); }, stale); }); };
  function reading(s) {
    var out = h("div", {}), w = job(s, "scan"), long = s.scan.estimateMs ? "That takes about " + (s.scan.estimateMs < 90000 ? Math.max(1, Math.round(s.scan.estimateMs / 1000)) + " seconds" : kit.long(s.scan.estimateMs)) + " without a model" : "How long that takes is not known";
    var begin = function (words, alone, look) { return button(words, look, function (e) { kit.twice(e.currentTarget, out, "Yes, let it read", send({ act: "scan", space: s.name, alone: alone }), function () { return go(location.hash, "KILN reads " + s.name + "."); }, stale); }); };
    if (runs(s, "scan") || s.scan.state === "running") return h("div", {}, kit.standing("info", "KILN reads " + s.name + ".", (s.scan.doing || "Starting") + "."), h("div", { cls: "row row--gap" }, s.scan.elsewhere && !runs(s, "scan") ? note("It was started in another place, such as a terminal. It can be stopped there.") : w && w.stopping ? note("It stops after what it is doing now.") : stop({ space: s.name, what: "scan" })));
    var both = function (first, look) { return h("div", { cls: "row row--gap" }, begin(first, false, look), begin("Without a model", true, "quiet")); }, model = s.model ? s.model.id + ", " + s.model.place + ", describes the modules." : "A model on this machine describes the modules, if one is installed.", failed = w && w.state === "failed" ? kit.standing(w.stopping ? "quiet" : "danger", w.stopping ? "You stopped it." : "It ended early: " + (w.said || "no reason was given") + ".", "What was finished is kept.") : null;
    if (!s.scanned) return card(s.scan.state === "interrupted" ? "Reading was interrupted" : "KILN has not read it yet", [failed, h("p", {}, "It reads modules, history, tests and what enters the program. " + long + ". " + model + " That takes longer."), both(s.scan.state === "interrupted" || failed ? "Go on" : "Read it now", "primary"), out]);
    var more = s.scan.state === "interrupted" ? "A newer reading was interrupted." : s.behind ? "The repository has " + many(s.behind, "newer commit") + "." : s.without.length ? "No description for " + list(s.without.slice(0, 4).map(function (u) { return u.module; })) + (s.without.length > 4 ? " and " + (s.without.length - 4) + " more" : "") + "." : null;
    return more || failed ? h("div", {}, failed, more ? kit.standing("", more, "What stands here is about commit " + s.commit + ".") : null, both(s.scan.state === "interrupted" ? "Go on" : "Read it again", "secondary"), out) : null;
  }
  function top(s, title, on, crumbs) {
    return [kit.header([h("a", { href: "/explore" }, "Explore"), s.name].concat(crumbs || []), title, on === "ask" || on === "questions" ? "Only you see questions and answers until you keep one." : "A private copy at commit " + s.commit + ". KILN writes nothing into the repository.", [feed()]), s.found ? null : kit.standing("", "Its repository is not at " + s.repository + " any more.", "What was read stays here."),
      h("nav", { "aria-label": s.name }, h("ul", { cls: "tabs" }, TABS.map(function (t) { return h("li", {}, h("a", { href: at(s.name, t[0]), "aria-current": t[0] === on ? "page" : null }, t[1])); })))];
  }
  function tests(s, small) {
    var t = s.tests, out = h("div", {}), w = job(s, "tests"), WORD = { passing: ["ok", "✓", "Passes"], failing: ["danger", "!", "Fails"], flaky: ["wait", "●", "Fails now and then"], "timed-out": ["wait", "●", "Did not end in time"] }; if (!t) return null;
    var boxes = t.commands.map(function (c) { return h("input", { type: "checkbox", checked: true, value: c, "data-key": "run:" + c }); }), setup = input({ maxlength: "1000" }), env = input({ maxlength: "1000" });
    var ask = function (b, more) { return kit.twice(b, out, t.commands.length === 1 && !(more && more.setup) ? "Yes, run this" : "Yes, run these", send(Object.assign({ act: "tests", space: s.name }, more)), function () { return go(location.hash, "The tests run in a copy."); }, stale); };
    if (runs(s, "tests")) return card("The tests run", [h("p", {}, "In a copy of the repository. Each command runs up to three times."), w.stopping ? note("They stop.") : stop({ space: s.name, what: "tests" })]);
    var failed = w && w.state === "failed" ? kit.standing(w.stopping ? "quiet" : "danger", w.stopping ? "You stopped them." : "They did not run to the end.", start(w.said || "") + (/[.?!]$/.test(w.said || "") ? "" : ".")) : null, ran = t.ran ? h("ul", { cls: "plain-list" }, t.ran.tests.map(function (x) { var k = WORD[x.status] || ["neutral", "–", x.status]; return h("li", {}, h("div", { cls: "row row--between" }, h("code", {}, x.name), pill(k[0], k[1], k[2])), x.failed ? h("p", { cls: "meta" }, x.failed + " of " + many(x.of, "run") + " failed") : null); })) : null;
    if (!t.commands.length) return card("Tests", [h("p", {}, "KILN found no command that runs tests in this repository.")]);
    if (small) return card(t.ran ? "Tests" : "Tests have not run", [failed, ran ? [ran, h("p", { cls: "meta" }, "At commit " + t.ran.commit + ", " + clock(t.ran.at))] : h("p", {}, "They are commands of that repository. KILN shows them first, and runs them in a copy."), ran ? null : h("pre", { cls: "command", tabindex: "0", "aria-label": "Commands" }, t.commands.join("\n")), h("div", { cls: "row" }, button(ran ? "Run again" : t.commands.length === 1 ? "Run this" : t.commands.length === 2 ? "Run these two" : "Run these " + t.commands.length, "secondary", function (e) { ask(e.currentTarget); }), h("a", { href: at(s.name, "tests") }, "Change them")), out]);
    return [card("Run the tests", form("Run the tests", [failed, h("p", {}, "These commands stand in the repository. They tell what works before you change anything."), h("fieldset", {}, h("legend", {}, "Which of them?"), boxes.map(function (b) { return h("label", { cls: "check" }, b, " ", h("code", {}, b.value)); })), field("Run this first, once", setup, "A copy has no installed packages. Write here what installs them, for example npm ci"), h("details", { "data-key": "env" }, h("summary", {}, "Pass on more variables"), field("Their names", env, "KILN passes on only a few variables of its own surroundings. Write names, not values.")), h("div", { cls: "row row--gap" }, submit("Show me what runs")), out], function (b) { ask(b, { commands: boxes.filter(function (x) { return x.checked; }).map(function (x) { return x.value; }), setup: setup.value, env: env.value }); })),
      card("The last time", ran ? [ran, h("p", { cls: "meta" }, "At commit " + t.ran.commit + ", " + clock(t.ran.at))] : h("p", {}, "They have not run."))];
  }
  function done(s) {
    var out = h("div", {}), keep = h("input", { type: "checkbox", "data-key": "keep" });
    return card("Done with it?", [h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: "/setup#/space/" + encodeURIComponent(s.name) }, "Make a factory of it")), h("details", { "data-key": "remove" }, h("summary", {}, "Remove the space…"), h("label", { cls: "check" }, keep, " Keep a copy of its pages"), h("div", { cls: "row row--gap" }, button("Show me what goes", "secondary", function (e) { kit.twice(e.currentTarget, out, "Yes, remove it", send({ act: "remove", space: s.name, keep: keep.checked }), function (r) { space = ""; return go("", "The space is removed." + (r.kept ? " Its pages are in " + r.kept + "." : "")); }, stale); })), out)]);
  }

  // ── the map ──
  /** Who uses stands left of what it uses. A circle in the code is broken where it was found. */
  function drawing(all, chosen) {
    var W = 164, H = 56, GX = 54, GY = 22, here = {}, depth = {}, open = {}; all.forEach(function (m) { here[m.id] = m; }); var used = function (m) { return m.uses.filter(function (u) { return here[u.module] && u.module !== m.id; }); };
    function far(m) { if (depth[m.id] !== undefined) return depth[m.id]; if (open[m.id]) return -1; open[m.id] = true; var d = 0; used(m).forEach(function (u) { d = Math.max(d, far(here[u.module]) + 1); }); delete open[m.id]; return (depth[m.id] = d); }
    all.forEach(far); var tied = {}; all.forEach(function (m) { used(m).forEach(function (u) { tied[m.id] = tied[u.module] = true; }); }); var most = Math.max.apply(null, [0].concat(all.map(function (m) { return depth[m.id]; }))), columns = [], spot_ = {};
    all.filter(function (m) { return tied[m.id]; }).forEach(function (m) { var c = most - depth[m.id]; (columns[c] = columns[c] || []).push(m); }); columns = columns.filter(Boolean);
    columns.forEach(function (c, n) { if (n) { var mean = function (m) { var y = columns[n - 1].map(function (p, i) { return used(p).some(function (u) { return u.module === m.id; }) ? i : -1; }).filter(function (i) { return i >= 0; }); return y.length ? y.reduce(function (a, b) { return a + b; }, 0) / y.length : 99; }; c.sort(function (a, b) { return mean(a) - mean(b); }); } });
    var tall = Math.max.apply(null, [0].concat(columns.map(function (c) { return c.length; }))) * (H + GY); columns.forEach(function (c, n) { c.forEach(function (m, i) { spot_[m.id] = { x: 10 + n * (W + GX), y: 10 + (tall - c.length * (H + GY)) / 2 + i * (H + GY) }; }); });
    var alone = all.filter(function (m) { return !tied[m.id]; }), wide = Math.max(3, columns.length); alone.forEach(function (m, i) { spot_[m.id] = { x: 10 + (i % wide) * (W + GX), y: 10 + tall + Math.floor(i / wide) * (H + GY) }; });
    var width = Math.max(columns.length, Math.min(alone.length, wide)) * (W + GX) - GX + 20, height = tall + Math.ceil(alone.length / wide) * (H + GY) - GY + 20, svg = kit.el("svg", { viewBox: "0 0 " + width + " " + height, width: width, role: "img", "aria-label": "Map of the modules. The list below says the same in words.", "class": "scene" }); svg.style.minWidth = Math.round(width * 0.75) + "px";
    kit.el("path", { d: "M0 0L10 5L0 10z", "class": "scene__point" }, kit.el("marker", { id: "uses", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, markerUnits: "userSpaceOnUse", orient: "auto" }, kit.el("defs", {}, svg)));
    all.forEach(function (m) { used(m).forEach(function (u) { var a = spot_[m.id], b = spot_[u.module], y1 = a.y + H / 2, y2 = b.y + H / 2, x1 = a.x + W, x2 = b.x, bend = Math.max(28, Math.abs(x2 - x1) / 2); if (x2 < x1) { x1 = a.x + W / 2; y1 = a.y + H; x2 = b.x + W / 2; y2 = b.y + H; } kit.el("path", { d: x2 === b.x ? "M" + x1 + " " + y1 + "C" + (x1 + bend) + " " + y1 + " " + (x2 - bend) + " " + y2 + " " + x2 + " " + y2 : "M" + x1 + " " + y1 + "C" + x1 + " " + (y1 + 20) + " " + x2 + " " + (y2 + 20) + " " + x2 + " " + y2, "class": "scene__line" + (u.tests ? " scene__line--dashed" : "") + (chosen && (m.id === chosen || u.module === chosen) ? "" : " scene__line--quiet"), "marker-end": "url(#uses)" }, svg); }); });
    all.forEach(function (m) {
      var p = spot_[m.id], g = kit.el("g", { "class": "scene__pick" }, svg), name = m.id.length > 18 ? "…" + m.id.slice(-17) : m.id; kit.el("rect", { x: p.x, y: p.y, width: W, height: H, rx: 8, "class": "scene__box scene__box--" + (m.id === chosen ? "chosen" : m.hot ? "note" : "plain") }, g);
      kit.el("text", { x: p.x + 12, y: p.y + 23, "font-size": 14, "class": "scene__text" + (m.id === chosen ? " scene__text--strong" : "") }, g).textContent = name; kit.el("text", { x: p.x + 12, y: p.y + 42, "font-size": 12, "class": "scene__text scene__text--quiet" }, g).textContent = many(m.files, "file") + (m.hot ? " · changes often" : ""); kit.el("title", {}, g).textContent = m.id; g.addEventListener("click", function () { location.hash = at(space, "map", m.id); });
    });
    return kit.frame(svg);
  }
  function map(s, id, keep) {
    return Promise.all([get("/explore/map"), id ? get("/explore/module", { module: id }) : null, get("/explore/page")]).then(function (all) {
      var d = all[0], one = d.modules.find(function (m) { return m.id === id; }), about = all[1], group = d.groups && (d.groups.find(function (g) { return one && g.modules.indexOf(one.id) >= 0; }) || d.groups[0]), part = h("select", { "data-key": "part", on: { change: function () { shownMap(part.value); } } }, (d.groups || []).map(function (g) { return h("option", { value: g.name, selected: g === group }, g.name + " (" + g.modules.length + ")"); })), picture = h("div", {}), words = h("div", {});
      var link = function (m) { return h("a", { href: at(space, "map", m) }, m); }, links = function (names) { return names.length ? names.flatMap(function (m, n) { return n ? [", ", link(m)] : [link(m)]; }) : null; };
      function shownMap(name) {
        var g = d.groups && d.groups.find(function (x) { return x.name === name; }), mine = g ? d.modules.filter(function (m) { return g.modules.indexOf(m.id) >= 0; }) : d.modules; picture.replaceChildren(mine.length ? drawing(mine, id) : h("p", {}, "KILN found no module in it."));
        words.replaceChildren(kit.table("Modules, can be scrolled", ["Module", "Uses", "Used by"], mine.map(function (m) { return [[link(m.id), h("small", {}, [m.language, many(m.files, "file"), m.hot ? "changes often" : null].filter(Boolean).join(" · "))], links(m.uses.map(function (u) { return u.module; })) || "none", links(m.usedBy) || "none"]; })));
      }
      shownMap(group && group.name); var miss = [d.unresolved ? many(d.unresolved, "import") + " could not be resolved" : null, d.notParsed.length ? "not parsed: " + list(d.notParsed) : null, d.leftOut ? many(d.leftOut, "file") + " left out" : null].filter(Boolean), pages = all[2].pages, answers = pages.filter(function (p) { return p.answer; }), rest = pages.filter(function (p) { return !p.answer && !p.module; }), pagesOf = function (l) { return h("ul", { cls: "links" }, l.map(function (p) { return h("li", {}, h("a", { href: at(space, "page", p.name) }, p.title)); })); };
      put(top(s, s.name, "map").concat(h("div", { cls: "wide" }, h("div", { cls: "stack" }, reading(s), card("Modules", [d.groups ? field("Part of the program", part, "It has more modules than fit in one picture.") : null, picture, note("An arrow leads to what a module uses" + (d.modules.some(function (m) { return m.uses.some(function (u) { return u.tests; }); }) ? ". It is dashed where only tests use it" : "") + ". Measured from the imports" + (miss.length ? "; " + list(miss) : "") + "."), h("details", { "data-key": "words", open: !one }, h("summary", {}, "The same in words"), words)]),
        one ? card(one.id, [about.says ? h("p", { cls: "as-written" }, kit.inline(about.says)) : null, kit.facts([["Used by", links(one.usedBy) || "nothing here"], ["Uses", one.uses.length ? h("ul", { cls: "links" }, one.uses.map(function (u) { return h("li", {}, link(u.module), u.tests ? " (only in tests)" : null, u.at ? [", at ", place(u.at)] : null); })) : "no other module"], ["Starts at", one.starts.length ? one.starts.map(function (x, n) { return [n ? ", " : null, h("code", {}, x)]; }) : null], ["Changes", one.changes ? "its files were changed " + many(one.changes, "time") + (one.hot ? ", and one of them is a hot spot" : "") : "none in the history that was read"], ["Folder", h("code", {}, one.folder || "the top folder")]]), h("div", { cls: "row row--gap" }, about.page ? h("a", { href: at(space, "page", about.page) }, "Open its page") : null, h("a", { href: at(space, "ask") }, "Ask about it"))], { id: "one", tabindex: "-1" }) : null),
        h("div", { cls: "stack" }, spaces(data.list), tests(s, true), card("What was written about it", [pagesOf(rest.slice(0, 8)), rest.length > 8 ? h("details", { "data-key": "pages" }, h("summary", {}, (rest.length - 8) + " more"), pagesOf(rest.slice(8))) : null, answers.length ? [h("h2", { cls: "part-title" }, "Kept answers"), pagesOf(answers)] : null, s.drifted.length ? kit.standing("", many(s.drifted.length, "page") + " may not hold any more:", list(s.drifted.map(function (x) { return x.page; })) + ". The code has changed since.") : null]), done(s)))), keep);
      if (one && !keep) document.getElementById("one").scrollIntoView({ block: "nearest" });
    });
  }

  // ── a page of its knowledge base ──
  function page(s, name, keep) {
    return get("/explore/page", { name: name }).then(function (p) {
      var wrong = h("textarea", { rows: "2", maxlength: "2000" }), right = h("textarea", { rows: "2", maxlength: "2000" }), LABEL = { measured: pill("ok", "✓", "Measured"), inferred: pill("wait", "●", "Inferred") };
      put([kit.header([h("a", { href: "/explore" }, "Explore"), h("a", { href: at(s.name) }, s.name), "Page"], p.title, p.label === "measured" ? "Read from the code by KILN itself." : p.label === "inferred" ? "A model wrote it. Check it before you rely on it." : null, [LABEL[p.label] || null, feed()]), p.drifted ? kit.standing("", "It may not hold any more.", start(p.drifted) + ".") : null, h("div", { cls: "wide" }, card("Page", kit.text(p.parts, p.title)), h("div", { cls: "stack" }, card("Something is not right?", form("Correct it", [field("What stands there", wrong, "Copied word for word, from one line."), field("What is right", right), h("div", { cls: "row row--gap" }, submit("Correct it", { cls: "button button--secondary" })), note("It stands on the page as said by you, stays when the code is read again, and later answers follow it.")], function (b) {
        kit.run(b, function () { return send({ act: "correct", space: s.name, page: p.name, replaces: wrong.value, text: right.value })(); }, function (r) { return go(location.hash, r.already ? "This correction was there already." : "Corrected, as said by you." + (r.measured ? " KILN read the old statement from the code. If it finds it again, the page shows both." : "")); });
      }))))], keep);
    });
  }

  // ── asking, and the answer ──
  function askForm(s, keep) {
    var words = h("textarea", { rows: "4", maxlength: "2000", "data-key": "question" }, keep || ""), out = h("div", {}), m = s.model, box = h("div", {});
    return card("Ask", form("Ask", [field("Your question", words), kit.standing("quiet", m ? m.id + " answers, " + m.place + "." : "KILN takes a model of this machine.", m && m.left ? "It reads your question and parts of the code. It costs: " + m.price + "." : m ? null : "The first answer takes longer: it is tried out first."), h("div", { cls: "row row--gap" }, submit("Ask")), out, h("details", { "data-key": "model", on: { toggle: function (e) { if (e.currentTarget.open && !box.firstChild) models(s, box); } } }, h("summary", {}, "Another model"), box)], function (b) { kit.twice(b, out, "Yes, ask", send({ act: "ask", space: s.name, question: words.value }), function (r) { return go(at(s.name, "ask", r.id), "KILN looks for the answer."); }, stale); }));
  }
  function models(s, box) {
    return get("/explore/models").then(function (m) {
      var out = h("div", {}), all = m.installed.map(function (x) { return [x, x + ", on this machine"]; }).concat(m.elsewhere.map(function (x) { return [x.id, x.id + ", elsewhere"]; })), which = h("select", {}, all.map(function (x) { return h("option", { value: x[0], selected: !!m.now && m.now.id === x[0] }, x[1]); }));
      box.replaceChildren(all.length ? h("div", {}, field("Model", which, "For this space alone. One on this machine is tried out first, which can take a minute."), h("div", { cls: "row row--gap" }, button("Use it", "secondary", function (e) { kit.twice(e.currentTarget, out, "Yes, let it read", send({ act: "model", space: s.name, model: which.value }), function (r) { return go(location.hash, r.model + " is used from now on."); }, stale); })), out) : h("p", {}, "No model is installed on this machine, and none is set up elsewhere. Look at ", h("a", { href: "/policy" }, "Models & policy"), "."));
    }).catch(function (e) { box.replaceChildren(h("p", {}, start(e.message) + ".")); });
  }
  function forgetting(body, words, to) { var out = h("div", {}); return [button(words, "quiet", function (e) { kit.twice(e.currentTarget, out, words === "Forget all" ? "Yes, forget all" : "Yes, forget it", send(body), function () { return go(to, "Forgotten."); }, stale); }), out]; }
  function before(s, all, id) {
    var rest = all.filter(function (q) { return q.id !== id; }), f = forgetting({ act: "forget-all", space: s.name }, "Forget all", at(s.name, "ask")); return card("Asked before", rest.length ? [h("ul", { cls: "links" }, rest.slice(0, 6).map(function (q) { return h("li", {}, h("a", { href: at(s.name, "ask", q.id) }, titled(q))); })), h("div", { cls: "row row--gap" }, rest.length > 6 ? h("a", { href: at(s.name, "questions") }, "All " + all.length) : null, f[0]), f[1]] : h("p", {}, "Nothing else yet."));
  }
  var KIND = { "from a person": ["info", "ⓘ", "From a person"], measured: ["ok", "✓", "Measured"], inferred: ["wait", "●", "Inferred"] };
  function claim(c, n) {
    var k = c.sure ? KIND[c.label] || ["neutral", "–", c.label] : ["neutral", "–", "Not confirmed"];
    return h("li", {}, c.gap ? kit.standing("", "A gap.", start(c.gap) + ".") : null, h("div", { cls: "row row--between" }, h("p", { cls: "as-written" }, h("strong", {}, n + ". "), c.does ? h("em", {}, c.does + ": ") : null, kit.inline(c.text)), pill(k[0], k[1], k[2])), c.instead ? h("p", { cls: "meta" }, "In place of: " + c.instead) : null, c.sure ? null : h("p", { cls: "meta" }, start(c.why || "nothing in the code shows it") + "."), c.places.map(function (p) { return h("p", {}, p.file ? place(p) : p.page ? h("a", { href: at(space, "page", p.page) }, p.words) : p.words); }));
  }
  function steps(t, words) { return card("Follow it through the code", [h("ol", {}, t.steps.map(function (p) { return h("li", {}, p.name + " · ", place(p)); })), t.picture ? h("details", { "data-key": "drawn" }, h("summary", {}, "As a picture"), kit.figure(t.picture)) : null, t.stopped.length ? h("p", {}, h("strong", {}, "Where it stopped: "), t.stopped.map(function (x) { return start(x) + ". "; })) : null, words ? note(words) : null]); }
  /** `http POST /pay (src/web.ts:21)` is how KILN finds the start again. */
  function titled(q) { return q.mode === "trace" ? "Where " + q.text.replace(/^(http|job|event|command) /, "").replace(/ \([^()]*\)$/, "") + " leads" : q.text; }
  function answer(s, q) {
    var a = q.answer, as = input({ maxlength: "120" }), f = forgetting({ act: "forget", question: q.id }, "Forget it", at(s.name, "ask"));
    if (q.waits) return card(q.mode === "trace" ? "KILN follows it" : "KILN looks for the answer", [h("p", {}, "It reads the code, step by step. On this machine that can take some minutes. You can leave this page."), stop({ question: q.id })]);
    var end = [h("div", { cls: "row row--gap" }, a && a.known && !q.kept ? button("Keep as a page", "secondary", function (e) { kit.run(e.currentTarget, function () { return send({ act: "keep", question: q.id, as: as.value })(); }, function (r) { return go(at(s.name, "page", r.page), r.already ? "It is a page already." : "Kept. Everyone who can read this knowledge base can read the question and the answer."); }); }) : null, q.kept ? h("a", { href: at(s.name, "page", q.kept) }, "Open the page it was kept as") : null, f[0]), f[1], a && a.known && !q.kept ? h("details", { "data-key": "as" }, h("summary", {}, "Give the page another name"), field("Name of the page", as)) : null];
    if (!a) return h("div", { cls: "stack" }, card("There is no answer", [h("p", {}, start(q.why || "it was never begun") + "."), end]), q.alone ? steps(q.alone, "KILN found these calls by itself. It does not say what each step does.") : null);
    return h("div", { cls: "stack" }, card("Answer", [a.says ? h("p", { cls: "as-written" }, kit.inline(a.says)) : h("p", {}, h("strong", {}, "KILN does not know."), " " + (a.failed ? start(a.failed) + "." : a.known ? "What stands below is what a person has said." : "Nothing in what it read answers this.")), a.claims.length ? h("ul", { cls: "plain-list" }, a.claims.map(function (c, n) { return claim(c, n + 1); })) : null, a.unknown.length ? h("p", {}, h("strong", {}, "Not found: "), a.unknown.join("; ")) : null, end,
      h("p", { cls: "meta" }, a.model + " · commit " + q.commit + " · " + clock(q.at) + " · each quotation was looked up again. Whether it proves the statement is for you to judge."), a.notLookedAt.length ? h("p", { cls: "meta" }, "Not looked at: " + a.notLookedAt.join("; ") + ".") : null, a.read.length ? h("details", { "data-key": "read" }, h("summary", {}, "What was read for it"), h("ul", { cls: "links" }, a.read.map(function (r) { return h("li", {}, h("code", {}, r)); }))) : null]), q.alone ? steps(q.alone, "KILN found these calls by itself. It does not say what each step does.") : a.trace ? steps(a.trace) : null);
  }
  function ask(s, id, keep) {
    return Promise.all([get("/explore/questions"), id ? kiln.get("/explore/question", { id: id }) : null]).then(function (all) {
      var q = all[1], typed = keep && kit.view.querySelector('[data-key="question"]'); if (q && q.waits) again(1000);
      put(top(s, q ? titled(q) : "Ask about " + s.name, "ask", q ? ["Ask"] : null).concat(h("div", { cls: "wide" }, q ? answer(s, q) : card("How KILN answers", [h("p", {}, "It reads the code and what was written about it, and names the place of each statement. You press a place and see its lines."), h("ul", { cls: "plain-list" }, [["Measured", "KILN read it from the code itself."], ["Inferred", "A model says so, and what it quotes stands there."], ["Not confirmed", "A model says so, and KILN did not find it."]].map(function (x) { return h("li", {}, h("strong", {}, x[0]), h("p", { cls: "meta" }, x[1])); })), h("p", {}, "To follow a request or a job to where it ends, choose it under ", h("a", { href: at(s.name, "enters") }, "What enters"), ".")]), h("div", { cls: "stack" }, askForm(s, typed ? typed.value : ""), before(s, all[0].questions, id)))), keep);
    });
  }
  function questions(s, keep) {
    return get("/explore/questions").then(function (d) {
      var f = forgetting({ act: "forget-all", space: s.name }, "Forget all", at(s.name, "questions")); if (d.questions.some(function (q) { return q.waits; })) again(1500);
      put(top(s, "Your questions", "questions").concat(card("Your questions", d.questions.length ? [kit.table("Your questions, can be scrolled", ["Question", "State", "Asked"], d.questions.map(function (q) { return [[h("a", { href: at(s.name, "ask", q.id) }, titled(q)), q.mode === "trace" ? h("small", {}, "followed through the code") : null], q.word, clock(q.at)]; })), h("div", { cls: "row row--gap" }, h("a", { cls: "button button--secondary", href: at(s.name, "ask") }, "Ask"), f[0]), f[1]] : [h("p", {}, "You have asked nothing about it yet."), h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: at(s.name, "ask") }, "Ask"))])), keep);
    });
  }

  // ── what enters, and hot spots ──
  function enters(s, keep) {
    return get("/explore/enters").then(function (d) {
      var KINDS = [["http", "Requests"], ["job", "Jobs"], ["event", "Events"], ["command", "Commands"]], from = input({ maxlength: "1000", placeholder: "src/orders/pay.ts:88" }), out = h("div", {}), find = input({ type: "search", "data-key": "find", on: { input: function () { rows(); } } }), found = h("div", {});
      var follow = function (b, what, to) { return kit.twice(b, to, "Yes, follow it", send({ act: "trace", space: s.name, from: what }), function (r) { return go(at(s.name, "ask", r.id), "KILN follows it."); }, stale); };
      function rows() {
        var low = find.value.toLowerCase(), hit = d.entries.filter(function (e) { return [e.name, e.file, e.handler].join(" ").toLowerCase().indexOf(low) >= 0; });
        found.replaceChildren.apply(found, hit.length ? KINDS.flatMap(function (k) { var mine = hit.filter(function (e) { return e.kind === k[0]; }), most = 200; return mine.length ? [h("h2", { cls: "part-title" }, k[1] + " (" + mine.length + ")"), h("ul", { cls: "plain-list" }, mine.slice(0, most).map(function (e) { var o = h("div", {}); return h("li", {}, h("div", { cls: "row row--between" }, h("div", {}, h("strong", { cls: "as-written" }, e.name), h("p", {}, place({ file: e.file, from: e.line }), e.handler ? " · " + e.handler : null)), button("Follow it", "quiet", function (x) { follow(x.currentTarget, e.kind + " " + e.name + " (" + e.file + ":" + e.line + ")", o); }, { "aria-label": "Follow " + e.name })), o); })), mine.length > most ? note("The first " + most + ". Search to see others.") : null] : []; }).filter(Boolean) : [h("p", {}, d.entries.length ? "Nothing has that in it." : "KILN found nothing that enters it. It knows the ways of common web frameworks, job runners and event libraries, and commands.")]);
      }
      rows(); put(top(s, "What enters " + s.name, "enters").concat(h("div", { cls: "wide" }, card("Where it begins", [d.entries.length > 8 ? field("Search", find) : null, found]), card("Follow any line", form("Follow any line", [field("Place in the code", from, "A file and a line, with a colon between."), h("div", { cls: "row row--gap" }, submit("Follow it", { cls: "button button--secondary" })), out, note("KILN follows the calls itself. A model says what each step does" + (s.model ? ": " + s.model.id + ", " + s.model.place : "") + ".")], function (b) { follow(b, from.value, out); })))), keep);
    });
  }
  function hot(s, keep) {
    return get("/explore/hot").then(function (d) {
      var p = d.period; put(top(s, "Hot spots", "hot").concat(card("Files that change often and are complex", d.failed ? h("p", {}, "The history could not be read: " + d.failed + ".") : [h("p", {}, d.files.length ? "This is where a change most often goes wrong." : "No file was changed more than once and is complex."), d.files.length ? kit.table("Hot spots, can be scrolled", ["File", "Changed", "Complexity"], d.files.slice(0, 100).map(function (f) { return [place({ file: f.file, from: 1 }), many(f.changes, "time"), String(f.complexity)]; })) : null, p ? note("Counted from " + many(p.commits, "commit") + (p.from ? ", " + p.from + " to " + p.to : "") + (p.shallow ? ". Older changes are missing in this copy of the history" : "") + ". This is about files, not about people.") : null])), keep);
    });
  }

  // ── which page ──
  var data = null;
  function put(all, keep) { if (keep) { kit.quiet(); kit.refresh(kit.view, all); } else kit.place(all); }
  /** Looks again while something goes on, and not while somebody writes. */
  function again(ms) { clearTimeout(timer); timer = setTimeout(function () { var a = document.activeElement; if (a && kit.view.contains(a) && /^(TEXTAREA|SELECT|INPUT)$/.test(a.tagName) && a.type !== "checkbox") return again(ms); show(true); }, ms); }
  function unread(s, tab, keep) { put(top(s, s.name, tab).concat(h("div", { cls: "wide" }, h("div", { cls: "stack" }, reading(s)), h("div", { cls: "stack" }, spaces(data.list), done(s)))), keep); }
  function show(keep) {
    var mine = ++asking, w = asked(); clearTimeout(timer);
    return kiln.get("/explore").then(function (l) {
      if (mine !== asking) return; data = { list: l }; var going = l.opening.some(function (o) { return o.state === "running"; }), ready = l.spaces.filter(function (s) { return s.state !== "opening" && s.state !== "removing"; }); if (going) again(1000);
      var one = w.space ? ready.find(function (s) { return s.name === w.space; }) : ready[0]; space = one ? one.name : "";
      if (!one && w.space && (going || l.opening.some(function (o) { return o.name === w.space; }) || l.spaces.some(function (s) { return s.name === w.space; }))) return put([kit.header([h("a", { href: "/explore" }, "Explore")], w.space, "KILN makes a private copy of it.", [feed()]), h("div", { cls: "halves" }, spaces(l))], keep);
      if (!one) return w.space && ready.length ? go("") : none(l);
      return get("/explore/space").then(function (s) {
        if (mine !== asking) return; if (busy(s)) again(1500);
        if (w.tab === "questions") return questions(s, keep); if (w.tab === "ask") return ask(s, w.id, keep); if (w.tab === "page" && w.id) return page(s, w.id, keep); if (!s.scanned) return unread(s, w.tab, keep);
        if (w.tab === "enters") return enters(s, keep); if (w.tab === "hot") return hot(s, keep); if (w.tab === "tests") return put(top(s, "The tests of " + s.name, "tests").concat(h("div", { cls: "session" }, tests(s) || card("Tests", h("p", {}, "Read the repository again to see its tests.")))), keep); return map(s, w.tab === "map" ? w.id : "", keep);
      });
    }).catch(function (e) { if (mine === asking) kit.place([kit.header([h("a", { href: "/explore" }, "Explore")], "This cannot be shown", null, [feed()]), card("What KILN says", [h("p", {}, start(e.message) + (/[.?!]$/.test(e.message) ? "" : ".")), h("p", {}, h("a", { href: "/explore" }, "All spaces"))])]); });
  }
  window.addEventListener("hashchange", function () { if (quietly) { quietly = false; return; } kit.say(""); show(); }); kiln.again(function () { show(true); }); show();
})();
