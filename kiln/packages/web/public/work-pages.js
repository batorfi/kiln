// r61 T021, T022, T026, T027: Factories, Needs you, Records and Coming back: what is true over all factories, from the front door's own answers. Nothing is decided on these pages. Each thing leads to the page where everything about it stands.
"use strict";
(function () {
  var kiln = window.kiln, kit = window.kilnScreen({ link: function (name, label) { return label || name; } }), h = kit.h, card = kit.card, pill = kit.pill, note = kit.note, button = kit.button, header = kit.header, many = kit.many, when = kit.when, page = document.querySelector("main").dataset.page, host = null, track = window.kilnTrack ? window.kilnTrack(kit) : null;
  var feed = function () { return button("Feed KILN", "secondary", function (e) { window.kilnFeed(e.currentTarget); }, { "aria-haspopup": "dialog", "data-feed": true }); };
  var a = function (href, text, look) { return h("a", { href: href, cls: look ? "button button--" + look : null }, text); }, feature = function (f, name) { return "/f/" + encodeURIComponent(f) + "/feature#/" + encodeURIComponent(name); };
  var number = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"], say = function (n) { return number[n] || String(n); };
  /** The page once, and its parts again each time: what is under a hand stays. */
  function show(top, parts) { if (!host) { host = h("div", {}); kit.place([h("div", { id: "top" }, top), host]); } else kit.refresh(document.getElementById("top"), [top]); kit.refresh(host, parts); var t = document.querySelector("h1"); document.title = "KILN — " + t.textContent; }
  function failed(name) { return function (e) { if (host) return kit.say("Not read again: " + e.message); kit.place([header(["Workshop"], name, null, [feed()]), card(name, [h("p", {}, "This cannot be shown now: " + e.message), h("div", { cls: "row" }, button("Try again", "secondary", function () { location.reload(); }))])]); }; }

  // ── Factories ──
  var PILL = { working: ["info", "ⓘ", "Working"], waiting: ["wait", "●", "A gate waits"], stopped: ["danger", "!", "Stopped"], asks: ["wait", "●", "Waits for you"], held: ["neutral", "‖", "Waits for a feature"], idle: ["ok", "✓", "Nothing to do"], "not running": ["neutral", "–", "Not running"], "cannot be read": ["danger", "!", "Cannot be read"] };
  function title(f) {
    var n = function (s) { return f.factories.filter(function (x) { return x.state === s; }).length; }, works = n("working"), waits = n("waiting") + n("stopped") + n("asks"), all = f.factories.length;
    if (!all) return "No factory yet";
    if (!works && !waits) return f.waits ? (f.waits === 1 ? "One thing waits for you" : say(f.waits) + " things wait for you") : all === 1 ? "Your factory has nothing to do" : "No factory has anything to do";
    var parts = []; if (works) parts.push(say(works) + (works === 1 ? " factory works" : " factories work")); if (waits) parts.push((works ? say(waits).toLowerCase() : say(waits) + (waits === 1 ? " factory" : " factories")) + (waits === 1 ? " waits for you" : " wait for you"));
    return parts.join(", ");
  }
  /** r63 T044: each feature with its way through the gates, as the factory says it. Until it has said it, the line from the frame stands there. */
  function doing(x, flow) {
    if (!track || !flow || !flow.features.length || x.state === "not running" || x.state === "cannot be read") return said(x);
    return flow.features.map(function (f) { return track.small(f.track, f.name, f.cost ? kit.usd(f.cost.spentUsd) + " of " + kit.usd(f.cost.limitUsd) : null); }).concat(flow.more ? note(many(flow.more, "more feature")) : []);
  }
  function said(x) {
    var at = function (page) { return "/f/" + encodeURIComponent(x.id) + "/" + page; };
    if (x.state === "held") return h("p", {}, "It waits for another feature. Nothing is asked of you now.");
    if (x.state === "waiting") return x.gates.filter(function (g) { return !g.held; }).map(function (g) { return h("p", {}, g.gateId ? a(at("gate#/" + encodeURIComponent(g.gateId)), g.feature || "A decision") : h("strong", {}, g.feature || "A decision"), " waits at " + g.name, g.since ? h("span", { cls: "meta" }, " · since " + when(g.since)) : null); });
    if (x.state === "working") return h("p", {}, "It " + x.doing);
    if (x.state === "not running") return h("p", {}, "Its record can be read. To start it, in a terminal: ", h("code", {}, "kiln owner"));
    if (x.state === "cannot be read") return h("p", {}, "Its folder is not there, or another KILN made it. KILN changed nothing there.");
    return h("p", {}, "It works when a feature is chosen.");
  }
  /** Which factories stand here. Neither act touches a file of a factory. */
  function adding(after) {
    var box = h("div", {}), folder = h("input", { type: "text", autocomplete: "off", spellcheck: "false" }), name = h("input", { type: "text", autocomplete: "off", maxlength: "60" }), off = h("div", {}), done = function (said) { return function () { box.replaceChildren(); after(said); }; };
    var add = function (e, body, said) { kit.run(e.currentTarget, function () { return kiln.post("/factories/act", Object.assign({ act: "add" }, body)); }, done(said)); };
    var open = button("Add a factory", "secondary", function () {
      if (box.firstChild) { box.replaceChildren(); return; }
      box.replaceChildren(card("Add a factory", [h("p", {}, "A factory that is on this machine already, and not on the list. Nothing in its folder is changed."), h("div", { cls: "two" }, kit.field("Its folder", folder, "The whole path, for example /Users/anna/kiln/factories/shop"), kit.field("Its name", name)), h("div", { cls: "row" }, button("Put it on the list", "primary", function (e) { add(e, { folder: folder.value, name: name.value }, "It is on the list."); })), off, note("The first factory of a workshop is made in ", h("a", { href: "/setup" }, "Setup"), ".")])); folder.focus();
      kiln.get("/factories").then(function (l) { off.replaceChildren.apply(off, l.off.length ? [h("p", { cls: "section-label" }, "Taken off before"), h("ul", { cls: "plain-list" }, l.off.map(function (f) { return h("li", { cls: "row row--between" }, h("div", {}, h("strong", {}, f.name), h("p", { cls: "meta" }, f.folder)), f.there ? button("Put it back", "quiet", function (e) { add(e, { folder: f.folder, name: f.name }, f.name + " is on the list again."); }, { "aria-label": "Put " + f.name + " back" }) : h("span", { cls: "meta" }, "its folder is not there")); }))] : []); }).catch(function (e) { off.replaceChildren(note("What was taken off before cannot be read: " + e.message)); });
    }, { "data-key": "add" });
    return { button: open, box: box };
  }
  function taking(x, after) { var out = h("div", {}); return [h("details", { "data-key": "more:" + x.id }, h("summary", {}, "More"), h("div", { cls: "row row--gap" }, button("Take it off the list", "quiet", function (e) { kit.twice(e.currentTarget, out, "Yes, take it off", function (yes) { return kiln.post("/factories/act", Object.assign({ act: "take-off", factory: x.id }, yes)); }, function () { after(x.name + " is off the list. Its files stay where they are."); }); }, { "aria-label": "Take " + x.name + " off the list", "data-key": "off:" + x.id })), out)]; }
  /** r66 (FR-021, design f4): each meeting of this machine once, and who waits for whom. */
  function meetings(m) {
    if (!m.meetings.length && !m.waits.length) return null; var meet = window.kilnMeet(kit, { gate: null }), more = m.meetings.length > 12;
    var row = function (x) {
      var runs = x.sides.find(function (s) { return s.at && s.runs; }), sides = x.sides.map(function (s) { return h("div", {}, h("strong", {}, s.at && s.feature ? a(feature(s.at, s.feature), s.name) : s.name === null ? "Another feature" : s.name), h("small", {}, s.factory + ", " + s.does.what.charAt(0).toLowerCase() + s.does.what.slice(1) + ", " + s.does.more)); });
      return [x.project, meet.path(x.path), sides, [x.since ? when(x.since) : "not known", x.waits ? h("small", {}, x.waits) : null], runs ? button("Needs no warning", "quiet", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/gate/act", { act: "no-warning", key: kit.newKey(), path: x.path, on: true }, runs.at); }, function () { kit.say(x.path + " needs no warning in this project. In a terminal it can be taken back: kiln factories --no-warning, with --undo."); return kiln.get("/factories/meetings").then(function (n) { met_(n); }); }); }, { "data-key": ["quiet", x.project, x.path, x.sides[0].id, x.sides[1].id].join(":"), "aria-label": x.path + " needs no warning" }) : null];
    };
    return card("Where features meet", [m.meetings.length ? meet.table("Where features meet, can be scrolled", ["Project", "Where", "Features", "Since", ""], m.meetings.slice(0, 12).map(row)) : null, m.waits.map(function (w) { return h("p", {}, w); }), more ? note("And " + (m.meetings.length - 12) + " more. In a terminal: ", h("code", {}, "kiln factories --meetings")) : null, note(m.compared.map(function (c) { return many(c.features, "feature") + " of the project “" + c.project + "”"; }).join(", ") + (m.compared.length === 1 && m.compared[0].features === 1 ? " was" : " were") + " compared at " + when(m.at) + ".")], { cls: "card mt-meetings" });
  }
  var met_ = function () {};
  function overview() {
    var frame = null, today = null, flows = {}, met = null, shown = "", told = function (said) { kit.say(said); }, more = adding(told);
    function draw() {
      if (!frame) return; var key = JSON.stringify([frame.factories, frame.waits, today, flows, met && [met.meetings, met.waits, met.compared]]); if (key === shown) return; shown = key; var away = today && today.away;
      show(header(["Workshop"], title(frame), frame.waits ? [a("/needs", many(frame.waits, "thing waits", "things wait") + " for you"), "."] : null, [feed()]), [
        away ? h("div", { cls: "standing" }, h("p", {}, h("strong", {}, "You were away since " + kit.clock(away.since) + "."), " " + (away.delegated ? many(away.delegated, "gate was", "gates were") + " decided under your delegation." : "Nothing was decided for you."), " ", a("/coming-back", "What happened"))) : null,
        met && !frame.alone ? meetings(met) : null,
        frame.factories.length ? h("div", { cls: "thirds thirds--wide" }, frame.factories.map(function (x) {
          var p = PILL[x.state] || ["neutral", "–", x.state], off = x.state === "not running", flow = flows[x.id], first = flow && track && !off && x.state !== "cannot be read" && flow.features.length === 1 ? flow.features[0] : null, gate = first && first.gateId;
          return h("section", { cls: "card", "aria-label": x.name }, h("div", { cls: "row row--between" }, h("h2", { cls: "doc-title" }, x.name), first ? track.word(first.track) : pill(p[0], p[1], p[2])), doing(x, flow), x.state === "cannot be read" ? null : h("div", { cls: "row" }, h("a", { cls: "button button--secondary", href: gate ? "/f/" + encodeURIComponent(x.id) + "/gate#/" + encodeURIComponent(gate) : kiln.to(off ? "record" : "", x.id), "data-key": "open:" + x.id, "aria-label": (off ? "Read the record of " : "Open ") + x.name }, off ? "Read its record" : gate ? "Read and decide" : first && first.track.is === "stopped" ? "See what failed" : "Open")), taking(x, told));
        })) : card("Your first factory", [h("p", {}, "A factory builds one product. It belongs to a folder with your code."), h("div", { cls: "row" }, h("a", { cls: "button button--primary", href: "/setup" }, "Go to setup"))]),
        today && today.factories.length ? card("Today", kit.table("Today, can be scrolled", ["Factory", "Steps finished", "Gates decided", "Left this machine", "Spent"], today.factories.map(function (t) { return t.trouble ? [t.name, t.trouble, "", "", ""] : [t.name, String(t.steps), String(t.gates), many(t.left, "request"), kit.usd(t.usd)]; }))) : null,
        h("div", { cls: "row row--gap" }, a("/coming-back", "Coming back", "quiet"), a("/records", "Records", "quiet"), frame.alone ? null : more.button), more.box]);
    }
    var read = function () { kiln.get("/factories/meetings").then(function (m) { met = m; draw(); }, function () { /* the page stands without it */ }); kiln.get("/flows").then(function (r) { flows = {}; r.factories.forEach(function (x) { flows[x.id] = x; }); draw(); }, function () { /* the line from the frame stands there */ }); return kiln.get("/today").then(function (t) { today = t; draw(); }, function (e) { kit.say("What happened today cannot be shown: " + e.message); }); }, soon = kit.live(read);
    met_ = function (n) { met = n; draw(); }; kiln.watch(function (f) { frame = f; draw(); soon(); }); kiln.again(read);
  }

  // ── Needs you ──
  var KIND = { command: ["danger", "!", "Command"], gate: ["wait", "●", "Gate"], stopped: ["danger", "!", "Stopped"], decided: ["info", "ⓘ", "Decided"], team: ["info", "ⓘ", "Team"], concept: ["wait", "●", "Concept"], bench: ["wait", "●", "Bench"], feed: ["info", "ⓘ", "Feed"], rule: ["info", "ⓘ", "Rule"], correction: ["info", "ⓘ", "Correction"], differences: ["info", "ⓘ", "Concept and code"] };
  var OPEN = { command: "Read it and decide", gate: "Open the brief", stopped: "See why, and what can be done", team: "Read it", concept: "Read it", bench: "Read it", feed: "Open it in the Feed", rule: "Open the rules", correction: "Look at it", differences: "See the differences" };
  var one = function (n, big) {
    var k = KIND[n.kind] || ["info", "ⓘ", "Notice"], go = h("a", { href: n.to, "data-key": "need:" + n.to, cls: "button button--" + (big ? "secondary" : "quiet"), "aria-label": (OPEN[n.kind] || "Open it") + ": " + n.text }, OPEN[n.kind] || "Open it");
    return h("section", { cls: "card gate-card", "aria-label": n.text }, h("div", { cls: "gate-card__top" }, pill(k[0], k[1], k[2]), h("span", { cls: "gate-card__waited" }, n.since ? "waits " + kit.long(Date.now() - n.since) : "")), h("p", { cls: "gate-card__question as-written" }, n.text), n.about ? h("p", { cls: "gate-card__meta as-written" }, n.about) : null,
      h("p", { cls: "gate-card__meta" }, [n.from, n.judged ? "a judge has looked at it" : null, n.held ? "its step stands until you say" : null, n.decidedBy ? "decided by " + n.decidedBy : null].filter(Boolean).join(" · ")), last_(n), n.to ? h("div", { cls: "gate-card__footer" }, go) : null);
  };
  /** r68 (FR-014): what was prepared for this gate stands with it, and counts nowhere. */
  var steps_ = [], last_ = function (n) { return steps_.filter(function (s) { return s.to && s.to === n.to; }).map(function (s) { return h("p", { cls: "gate-card__meta as-written" }, s.client + " prepared: " + s.says); }); };
  /** What belongs to no gate that waits here. */
  var elsewhere_ = function (items) { var rest = steps_.filter(function (s) { return !items.some(function (n) { return n.to && n.to === s.to; }); }); return rest.length ? card("Prepared, and not done", [h("ul", { cls: "plain-list" }, rest.slice(0, 5).map(function (s) { return h("li", {}, h("p", { cls: "as-written" }, s.says), h("p", { cls: "meta" }, [s.about, "with " + s.client, when(s.at)].filter(Boolean).join(" · "))); })), h("p", {}, h("a", { href: "/prepared", "data-key": "prepared" }, rest.length === 1 ? "Look at it and confirm it" : "Look at all " + rest.length + " and confirm each"))]) : null; };
  function needs() {
    var only = "", last = null;
    function draw() {
      steps_ = last.prepared || []; var d = last, fits = function (n) { return !only || (only === "team" ? n.factory === null : n.factory === only); }, of = function (s) { return d.items.filter(function (n) { return n.section === s && fits(n); }); }, all = d.items.filter(function (n) { return n.section === "waiting"; }), waits = of("waiting"), ideas = of("suggestion"), known = of("worth-knowing");
      if (only && !d.items.some(fits)) { only = ""; return draw(); }
      var chip = function (id, text) { var n = d.items.filter(function (x) { return x.section === "waiting" && (id === "" || (id === "team" ? x.factory === null : x.factory === id)); }).length; return h("button", { type: "button", cls: "chip--seg", "aria-pressed": only === id ? "true" : "false", "data-key": "chip:" + id, on: { click: function () { only = id; draw(); } } }, text + " " + n); };
      var from = d.factories.filter(function (f) { return d.items.some(function (n) { return n.factory === f.id; }); }), team = d.items.some(function (n) { return n.factory === null; });
      show(header(["Workshop"], all.length === 0 ? (d.silent.length ? "Nothing waits in the factories that answer" : "Nothing waits for you") : all.length === 1 ? "One thing waits for you" : (all.length < 10 ? say(all.length) : all.length) + " things wait for you", "Waiting decides nothing. No gate runs out of time.", [feed()]), [
        from.length + (team ? 1 : 0) > 1 ? h("div", { cls: "filter-row", role: "group", "aria-label": "Show what waits in" }, chip("", "All"), from.map(function (f) { return chip(f.id, f.name); }), team ? chip("team", "Team and workshop") : null, h("span", { cls: "filter-row__order" }, "Order: " + d.order)) : all.length > 1 ? note("Order: " + d.order + ".") : null,
        d.silent.map(function (s) { return h("div", { cls: "standing standing--quiet" }, h("p", {}, h("strong", {}, s.name), " " + s.why + ".")); }),
        h("div", { cls: "session" }, h("div", { cls: "stack" }, waits.length ? waits.map(function (n) { return one(n, true); }) : card("Waiting for you", h("p", {}, "Nothing. The factories go on by themselves."))),
          h("div", { cls: "stack" }, elsewhere_(d.items), card("Suggestions", ideas.length ? h("ul", { cls: "plain-list" }, ideas.map(line)) : h("p", {}, "None.")), card("Worth knowing", known.length ? h("ul", { cls: "plain-list" }, known.map(line)) : h("p", {}, "Nothing new."))))]);
    }
    var line = function (n) { return h("li", {}, h("p", { cls: "as-written" }, n.text), h("p", { cls: "meta" }, [n.from, n.decidedBy ? "decided by " + n.decidedBy : null, n.since ? when(n.since) : null].filter(Boolean).join(" · ")), n.to ? h("p", {}, h("a", { href: n.to, "data-key": "need:" + n.to }, OPEN[n.kind] || "Open it")) : null); };
    var read = function () { return Promise.all([kiln.get("/needs"), kiln.get("/prepared").then(function (p) { return p.steps; }, function () { return []; })]).then(function (x) { last = x[0]; last.prepared = x[1]; draw(); }); }, soon = kit.live(read); kiln.again(read); read().then(function () { kiln.watch(soon); }, failed("Needs you"));
  }

  // ── Coming back ──
  function comingBack() {
    var early = false; // read before every factory was up: it is read again when one comes
    function read() { return kiln.get("/coming-back").then(function (d) {
      early = d.needs.silent.length > 0;
      var sum = function (k) { return d.factories.reduce(function (n, f) { return n + (Array.isArray(f[k]) ? f[k].length : f[k]); }, 0); }, waits = d.needs.items.filter(function (n) { return n.section === "waiting"; }), stat = function (label, value, detail) { return h("div", { cls: "stat-card" }, h("p", { cls: "stat-card__label" }, label), h("p", { cls: "stat-card__value" }, String(value)), h("p", { cls: "stat-card__detail" }, detail)); };
      var times = d.factories.flatMap(function (f) { return f.times.map(function (t) { return { at: t.at, what: t.what, name: f.name, id: f.factory, feature: t.feature }; }); }).sort(function (x, y) { return y.at - x.at; }), more = sum("moreTimes"), quietOnes = !times.length && !sum("steps");
      var close = button("I have read it", "secondary", function (e) { kit.run(e.currentTarget, function () { return kiln.post("/coming-back/close", { at: d.at, seen: d.seen }); }, function () { location.href = waits.length ? "/needs" : "/"; }); });
      show(header(["Workshop"], quietOnes ? "Nothing happened since you were here" : "What happened since you were here", (d.awaySince ? "You were away since " + kit.clock(d.awaySince) + ". " : "") + "This account begins on " + kit.clock(d.since) + ".", [close, feed()]), [
        h("section", { cls: "card", "aria-label": "Decided for you" }, h("p", { cls: "section-label" }, "Decided for you"), d.delegated.length === 0 ? h("p", {}, h("strong", {}, "Nothing was approved while you were away."), " Every gate that waited still waits for you.") : [h("p", {}, h("strong", {}, many(d.delegated.length, "gate was", "gates were") + " decided under your delegation.")), h("ul", { cls: "plain-list" }, d.delegated.map(function (x) { return h("li", {}, a(feature(x.factory, /^gate:([^:]+):/.exec(x.gateId)[1]), x.feature), ": " + x.gate + ", " + x.move, h("p", { cls: "meta" }, x.factoryName + " · " + kit.clock(x.at))); }))],
          h("div", { cls: "stat-row" }, stat("Went on after a stop", sum("recovered"), sum("recovered") ? "Steps that KILN took up again" : "No step was interrupted"), stat("Steps finished", sum("steps"), sum("failed") ? many(sum("failed"), "step") + " failed" : "None failed"), stat("Left this machine", sum("left"), "Requests to models elsewhere, " + kit.usd(sum("usd"))))),
        h("div", { cls: "session" },
          h("div", { cls: "stack" }, card("By factory", h("ul", { cls: "plain-list" }, d.factories.map(function (f) {
            var said = f.trouble ? [f.trouble] : [f.steps ? many(f.steps, "step") + " finished" : null, f.came.length ? many(f.came.length, "gate") + " came to you" : null, f.decided.length ? many(f.decided.length, "gate") + " decided" : null, f.failed.length ? many(f.failed.length, "step") + " failed" : null].concat(f.ended.map(function (x) { return x.feature + " " + x.how; }), f.delegationEnded.map(function (x) { return "the delegation of " + x.feature + " ended: " + x.why; })).filter(Boolean);
            return h("li", {}, h("strong", {}, f.name), h("p", { cls: "as-written" }, said.length ? said.join("; ") + "." : "Nothing happened."));
          }))), card("What needs you now", [waits.length ? [h("ul", { cls: "plain-list" }, waits.slice(0, 5).map(function (n) { return h("li", {}, h("a", { href: n.to }, n.text), h("p", { cls: "meta" }, n.from)); })), h("p", {}, a("/needs", waits.length > 5 ? "All " + waits.length : "Needs you"))] : d.needs.silent.length ? null : h("p", {}, "Nothing waits for you."), d.needs.silent.map(function (s) { return h("p", {}, h("strong", {}, s.name), " " + s.why + "."); })])),
          card("One after the other", times.length ? [h("ol", { cls: "timeline" }, times.slice(0, 60).map(function (t) { return h("li", {}, h("strong", {}, kit.clock(t.at)), t.feature ? a(feature(t.id, t.feature), t.what) : t.what, h("span", {}, " " + t.name)); })), more || times.length > 60 ? note(many(more + Math.max(0, times.length - 60), "older line") + " are in the records.") : null] : h("p", {}, "Nothing.")))]);
    }).catch(failed("Coming back")); }
    read().then(function () { kiln.watch(function () { if (early) { early = false; read(); } }); });
  }

  // ── Records ──
  var OUT = { "under way": ["info", "ⓘ"], waits: ["wait", "●"], stopped: ["danger", "!"], merged: ["ok", "✓"], "given up": ["neutral", "–"], "not admitted": ["neutral", "–"] };
  function records() {
    var past = window.kilnPast(kit), at = new URLSearchParams(location.hash.slice(1)).get("at"); if (at && /^\d{1,15}$/.test(at)) { window.addEventListener("hashchange", function () { location.reload(); }); past.workshop(at).catch(failed("The workshop as it was")); return; }
    var asked = new URLSearchParams(location.hash.slice(1)), q = { factory: asked.get("factory") || "", outcome: asked.get("outcome") || "", text: "" }, rows = [], last = null, turn = 0, list = h("div", {}), wholes = h("div", { cls: "after" });
    var select = function (name, first, options) { var s = h("select", { name: name, on: { change: function () { q[name] = s.value; read(false); } } }, h("option", { value: "" }, first), options.map(function (o) { return h("option", { value: o[0] }, o[1]); })); s.value = q[name]; return s; }, soon = null;
    function draw() {
      kit.renew(list, [h("section", { cls: "card", "aria-label": "Features" }, h("p", { cls: "section-label" }, "Features"),
        last.trouble.map(function (t) { return h("p", { cls: "missing" }, "The record of " + t.name + " cannot be read now, so its features are not in this list."); }),
        rows.length ? kit.table("Features, can be scrolled", ["Feature", "Factory", "State", "Gates decided by", "Cost"], rows.map(function (l) { var o = OUT[l.outcome] || OUT.waits; return [a(feature(l.factory, l.feature), l.name), l.factoryName, [pill(o[0], o[1], l.outcome.charAt(0).toUpperCase() + l.outcome.slice(1)), h("small", {}, l.now), l.ended ? h("small", {}, when(l.ended)) : null], l.decided.map(function (d) { return d.by + " " + d.gates; }).join(", ") || "nobody yet", kit.usd(l.usd)]; })) : h("p", {}, last.all ? "No feature fits this." : "No feature was begun yet."),
        rows.length ? note(rows.length === last.all ? many(last.all, "feature") + "." : rows.length + " of " + many(last.found, "feature") + (last.found === last.all ? "" : " that fit, " + last.all + " in all") + ".") : null, last.older !== null ? h("div", { cls: "row row--gap" }, button("Show older ones", "secondary", function (e) { kit.run(e.currentTarget, function () { return read(true); }); }, { "data-key": "older" })) : null)]);
    }
    function read(more) {
      var mine = ++turn, ask = {}; Object.keys(q).forEach(function (k) { if (q[k]) ask[k] = q[k]; }); if (more) ask.from = String(last.older);
      return kiln.get("/records", ask).then(function (d) { if (mine !== turn) return; rows = more ? rows.concat(d.features) : d.features; var begin = !last; last = d; if (begin) build(); draw(); if (!begin && !more) kit.say(many(d.found, "feature") + " found."); });
    }
    function build() {
      var text = h("input", { type: "search", name: "text", on: { input: function () { clearTimeout(soon); soon = setTimeout(function () { q.text = text.value; read(false).catch(kit.trouble); }, 250); } } });
      kit.place([header(["Workshop"], "Records", "Every feature of your factories, from the record alone.", [feed()]), h("div", { cls: "seek", role: "search" }, kit.field("Search by name", text), kit.field("Factory", select("factory", "All factories", last.factories.map(function (f) { return [f.id, f.name]; }))), kit.field("Outcome", select("outcome", "All outcomes", [["under way", "Under way"], ["merged", "Merged"], ["given up", "Given up"], ["not admitted", "Not admitted"]]))), list, wholes]); wholes.append(past.door(function (q) { location.hash = "at=" + q.time; location.reload(); }, 0, "See all factories as they were at a time. Nothing changes by looking."));
      wholes.append(card("Is a record whole?", [h("p", {}, "KILN can read a record from its beginning and say whether an entry is missing or was changed."), h("ul", { cls: "plain-list" }, last.factories.map(function (f) { return h("li", {}, h("div", { cls: "row row--between" }, h("strong", {}, f.name), a("/f/" + encodeURIComponent(f.id) + "/record", "Check it, and read entry by entry"))); }))]));
    }
    read(false).catch(failed("Records"));
  }
  ({ factories: overview, needs: needs, "coming-back": comingBack, records: records })[page]();
})();
